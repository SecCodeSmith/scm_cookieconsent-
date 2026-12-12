<?php
/**
 * Audit F4 (design D47, D48): the sequence of one consent record request (signed-id verify, legacy cutoff, limiter, budgets,
 * decision, store) now lives in ScmConsentRecordFlow, so it is tested here with the REAL classes over one in-memory SQL world.
 * The world understands exactly the statements these classes send (rate and budget counters, consent records, banner versions).
 *
 * Mutants of the audit that these rows kill (old controller ids, mapped onto ScmConsentRecordFlow):
 *   S1 (signed id not verified), S2/S3 (fixed shop id), L1-L4 (legacy cutoff), M18, M18a-d (rate stage and Retry-After),
 *   M19, M19b, M19c (400 stage), B1-B8 (per-id cap, known ceiling and its order, duplicate path, per-client cap, daily budget).
 * B9 (daily client-key rotation) lives in the controller and is not covered here.
 */
use PHPUnit\Framework\TestCase;

final class ScmFlowWorld implements ScmSqlRowsExecutor
{
    const RATE    = 'ps_scm_cookie_rate';
    const RECORD  = 'ps_scm_cookie_consent_record';
    const VERSION = 'ps_scm_cookie_banner_version';

    /** @var int[] "<bucket_key>|<window_start>" => hits */
    public $counters = [];
    /** @var array[] stored records: shop, consent_id, recorded_at, action, granted, banner_version, choice_page */
    public $records = [];
    /** @var string[] "<banner_version>|<id_shop>" */
    public $versions = [];
    /** @var int[] "<bucket_key>|<window_start>" => the value the next read of that bucket answers (a race with another request) */
    public $staleNextRead = [];
    /** @var string[] */
    public $statements = [];
    /** @var bool when true, a record INSERT fails */
    public $failRecordInsert = false;

    public function hits($key, $window)
    {
        return isset($this->counters[$key . '|' . $window]) ? $this->counters[$key . '|' . $window] : 0;
    }

    public function setHits($key, $window, $hits)
    {
        $this->counters[$key . '|' . $window] = $hits;
    }

    public function addRecord($shop, $consentId, $recordedAt, $action, $granted, $version)
    {
        $this->records[] = ['shop' => $shop, 'consent_id' => $consentId, 'recorded_at' => $recordedAt, 'action' => $action,
            'granted' => $granted, 'banner_version' => $version, 'choice_page' => null];
    }

    public function statementsOn($table)
    {
        return array_values(array_filter($this->statements, function ($statement) use ($table) {
            return strpos($statement, '`' . $table . '`') !== false;
        }));
    }

    public function execute($sql)
    {
        $this->statements[] = $sql;
        if (strpos($sql, '`' . self::RATE . '`') !== false) {
            return $this->executeOnRate($sql);
        }
        if (strpos($sql, 'INSERT INTO `' . self::RECORD . '`') === 0) {
            if ($this->failRecordInsert) {
                return false;
            }
            $quoted = $this->quotedValues($sql);
            preg_match('/VALUES \((\d+),/', $sql, $shop);
            $this->records[] = ['shop' => (int) $shop[1], 'consent_id' => $quoted[0], 'recorded_at' => $quoted[1], 'action' => $quoted[2],
                'granted' => $quoted[3], 'banner_version' => $quoted[4], 'choice_page' => isset($quoted[5]) ? $quoted[5] : null];

            return true;
        }
        throw new RuntimeException('The flow world does not know this statement: ' . $sql);
    }

    public function affectedRows()
    {
        return 0;
    }

    public function fetchRow($sql)
    {
        $this->statements[] = $sql;
        if (strpos($sql, 'SELECT `hits` FROM `' . self::RATE . '`') === 0) {
            $quoted = $this->quotedValues($sql);
            preg_match('/`window_start` = (\d+)/', $sql, $window);
            $slot = $quoted[0] . '|' . $window[1];
            if (isset($this->staleNextRead[$slot])) {
                $stale = $this->staleNextRead[$slot];
                unset($this->staleNextRead[$slot]);

                return ['hits' => (string) $stale];
            }

            return isset($this->counters[$slot]) ? ['hits' => (string) $this->counters[$slot]] : null;
        }
        if (strpos($sql, 'SELECT 1 FROM `' . self::RECORD . '`') === 0) {
            return $this->anyRecordMatches($sql) ? ['1' => '1'] : null;
        }
        if (strpos($sql, 'SELECT `banner_version` FROM `' . self::VERSION . '`') === 0) {
            $quoted = $this->quotedValues($sql);
            preg_match('/`id_shop` = (\d+)/', $sql, $shop);

            return in_array($quoted[0] . '|' . $shop[1], $this->versions, true) ? ['banner_version' => $quoted[0]] : null;
        }
        throw new RuntimeException('The flow world does not know this read: ' . $sql);
    }

    public function fetchAll($sql)
    {
        $this->statements[] = $sql;

        return [];
    }

    public function quote($value)
    {
        return "'" . str_replace(["\\", "'"], ["\\\\", "''"], (string) $value) . "'";
    }

    private function executeOnRate($sql)
    {
        if (strpos($sql, 'INSERT INTO') === 0) {
            $quoted = $this->quotedValues($sql);
            preg_match('/VALUES \(\'[^\']*\', (\d+), 1\)/', $sql, $window);
            $slot = $quoted[0] . '|' . $window[1];
            $this->counters[$slot] = (isset($this->counters[$slot]) ? $this->counters[$slot] : 0) + 1;

            return true;
        }
        if (strpos($sql, 'UPDATE') === 0) {
            $quoted = $this->quotedValues($sql);
            preg_match('/`window_start` = (\d+)/', $sql, $window);
            $slot = $quoted[0] . '|' . $window[1];
            $this->counters[$slot] = max(0, (isset($this->counters[$slot]) ? $this->counters[$slot] : 0) - 1);

            return true;
        }
        throw new RuntimeException('The flow world does not know this rate statement: ' . $sql);
    }

    private function anyRecordMatches($sql)
    {
        preg_match('/`id_shop` = (\d+)/', $sql, $shop);
        $quoted = $this->quotedValues($sql);
        $consentId = $quoted[0];
        $identical = strpos($sql, '`action` =') !== false;
        $before    = strpos($sql, '`recorded_at` <') !== false;
        foreach ($this->records as $record) {
            if ($record['shop'] !== (int) $shop[1] || $record['consent_id'] !== $consentId) {
                continue;
            }
            if ($identical) {
                if ($record['action'] === $quoted[1] && $record['granted'] === $quoted[2] && $record['banner_version'] === $quoted[3]
                    && $record['recorded_at'] >= $quoted[4]) {
                    return true;
                }
                continue;
            }
            if ($before && !($record['recorded_at'] < $quoted[1])) {
                continue;
            }

            return true;
        }

        return false;
    }

    /** @return string[] the single-quoted literals of the statement, in order */
    private function quotedValues($sql)
    {
        preg_match_all("/'((?:[^'\\\\]|''|\\\\.)*)'/", $sql, $matches);

        return $matches[1];
    }
}

final class ScmConsentRecordFlowTest extends TestCase
{
    const SHOP         = 1;
    const OTHER_SHOP   = 2;
    const SECRET       = 'flow-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
    const CLIENT       = '0123456789abcdef0123456789abcdef';
    const KNOWN_ID     = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const VERSION      = '0123456789abcdef';
    const OTHER_VERSION = 'fedcba9876543210';
    const CUTOFF       = '2026-11-01 00:00:00';
    const NOW          = 1795000830;
    const OPTIONAL_IDS = [2, 3, 4, 5];

    /** @var ScmFlowWorld */
    private $world;
    /** @var FakeSettings */
    private $settings;
    /** @var ScmConsentIdSigner */
    private $signer;

    protected function setUp(): void
    {
        $this->world    = new ScmFlowWorld();
        $this->settings = new FakeSettings([ScmConsentIdSigner::SIGNED_SINCE_SETTING => self::CUTOFF]);
        $this->signer   = new ScmConsentIdSigner(self::SECRET);
        $this->world->versions = [self::VERSION . '|' . self::SHOP, self::VERSION . '|' . self::OTHER_SHOP];
    }

    private function flow(array &$optionalCalls = null)
    {
        $clock = function () {
            return self::NOW;
        };
        $calls = &$optionalCalls;

        return new ScmConsentRecordFlow(
            $this->signer,
            $this->settings,
            new ScmRateLimiter($this->world, ScmFlowWorld::RATE, $clock),
            new ScmNewIdBudget($this->world, ScmFlowWorld::RATE, $clock),
            new ScmConsentRecordStore($this->world, ScmFlowWorld::RECORD, $clock),
            new ScmBannerVersionStore($this->world, ScmFlowWorld::VERSION, $clock),
            function () use (&$calls) {
                if (is_array($calls)) {
                    $calls[] = 1;
                }

                return self::OPTIONAL_IDS;
            }
        );
    }

    private static function record(array $overrides = [])
    {
        $body = array_merge([
            'action'         => 'save_selection',
            'granted'        => [3],
            'banner_version' => self::VERSION,
        ], $overrides);
        foreach ($body as $key => $value) {
            if ($value === null) {
                unset($body[$key]);
            }
        }

        return ScmConsentRecordRequest::parse(json_encode($body));
    }

    private function process(array $recordOverrides = [], $idShop = self::SHOP, $clientId = self::CLIENT)
    {
        return $this->flow()->process(self::record($recordOverrides), $clientId, $idShop);
    }

    private function window()
    {
        return self::NOW - (self::NOW % 60);
    }

    private function shortDay()
    {
        return date('ymd', self::NOW);
    }

    private function clientBucket($clientId = self::CLIENT)
    {
        return ScmNewIdBudget::CLIENT_KEY_PREFIX . $this->shortDay() . substr($clientId, 0, ScmNewIdBudget::HEX_PART_LENGTH);
    }

    private function perIdBucket($consentId)
    {
        return ScmNewIdBudget::CONSENT_ID_KEY_PREFIX . $this->shortDay() . substr($consentId, 0, ScmNewIdBudget::HEX_PART_LENGTH);
    }

    private function dayBucket()
    {
        return ScmNewIdBudget::KEY_PREFIX . date('Y-m-d', self::NOW);
    }

    private function signed($consentId, $idShop = self::SHOP)
    {
        return $this->signer->sign($consentId, $idShop);
    }

    private function assertRefused($status, $retryAfter, ScmConsentRecordOutcome $outcome, $message = '')
    {
        $this->assertFalse($outcome->isAnswered(), $message . ' refused');
        $this->assertSame($status, $outcome->refusalStatus(), $message . ' status');
        $this->assertSame($retryAfter, $outcome->retryAfterSeconds(), $message . ' Retry-After');
        $this->assertSame([], $this->world->records, $message . ' nothing stored');
    }

    // ---- stored: new and known visitors ----

    public function testTheConstants()
    {
        $this->assertSame(60, ScmConsentRecordFlow::RETRY_AFTER_SECONDS);
        $this->assertSame(3600, ScmConsentRecordFlow::DAILY_RETRY_AFTER_SECONDS);
        $this->assertSame(['dailyBudgetAllowed', 'clientNewIdAllowed', 'perIdAllowed'], ScmConsentRecordFlow::DAILY_CAP_FACTS);
    }

    public function testANewVisitorGetsAServerIssuedSignedIdAndOneStoredRecord()
    {
        $outcome = $this->process(['choice_page' => 'landing']);

        $this->assertTrue($outcome->isAnswered());
        $id = $this->signer->verify($outcome->signedConsentId(), self::SHOP);
        $this->assertNotNull($id, 'the answer is a signed id of this shop');
        $this->assertCount(1, $this->world->records);
        $this->assertSame($id, $this->world->records[0]['consent_id']);
        $this->assertSame(self::SHOP, $this->world->records[0]['shop']);
        $this->assertSame('landing', $this->world->records[0]['choice_page']);
        $this->assertSame('3', $this->world->records[0]['granted']);
    }

    /** B5, B6, B7: a new id takes one unit of the per-client cap, the shop budget and its own per-id cap. */
    public function testAStoredNewIdSpendsTheClientCapTheDailyBudgetAndItsFirstPerIdUnit()
    {
        $outcome = $this->process();

        $id = $this->signer->verify($outcome->signedConsentId(), self::SHOP);
        $this->assertSame(1, $this->world->hits($this->clientBucket(), 0));
        $this->assertSame(1, $this->world->hits($this->dayBucket(), 0));
        $this->assertSame(1, $this->world->hits($this->perIdBucket($id), 0), 'B7: the record that issues an id is its first');
    }

    public function testAKnownVisitorKeepsItsIdAndGetsTheSameSignedIdBack()
    {
        $wire = $this->signed(self::KNOWN_ID);

        $outcome = $this->flow()->process(self::record(['consent_id' => $wire]), self::CLIENT, self::SHOP);

        $this->assertSame($wire, $outcome->signedConsentId());
        $this->assertCount(1, $this->world->records);
        $this->assertSame(self::KNOWN_ID, $this->world->records[0]['consent_id']);
        $this->assertSame(0, $this->world->hits($this->dayBucket(), 0), 'a known visitor spends no new-id budget');
        $this->assertSame(0, $this->world->hits($this->clientBucket(), 0));
        $this->assertSame(1, $this->world->hits($this->perIdBucket(self::KNOWN_ID), 0));
        $this->assertSame(1, $this->world->hits('known', $this->window()), 'and one unit of the known ceiling');
    }

    public function testAKnownVisitorIsNotRefusedByTheFullNewVisitorGlobalBucket()
    {
        $this->world->setHits('*', $this->window(), 5000);

        $outcome = $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertTrue($outcome->isAnswered());
    }

    // ---- S1, S2, S3: the signed id ----

    /** S1 */
    public function testABareIdWithoutATagIsNeverKeptAndTheClientDoesNotChooseTheId()
    {
        $outcome = $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID]), self::CLIENT, self::SHOP);

        $this->assertTrue($outcome->isAnswered());
        $this->assertCount(1, $this->world->records);
        $this->assertNotSame(self::KNOWN_ID, $this->world->records[0]['consent_id']);
    }

    /** S1 */
    public function testAWireIdWithAWrongTagGetsAFreshId()
    {
        $forged = self::KNOWN_ID . '.' . str_repeat('0', 32);

        $this->flow()->process(self::record(['consent_id' => $forged]), self::CLIENT, self::SHOP);

        $this->assertNotSame(self::KNOWN_ID, $this->world->records[0]['consent_id']);
    }

    /** S2: the tag covers the shop, so the id signed for shop 2 is kept in shop 2 and fresh in shop 1. */
    public function testAnIdSignedForAnotherShopIsKnownThereAndForeignHere()
    {
        $wireOfShopTwo = $this->signed(self::KNOWN_ID, self::OTHER_SHOP);

        $this->flow()->process(self::record(['consent_id' => $wireOfShopTwo]), self::CLIENT, self::OTHER_SHOP);
        $this->assertSame(self::KNOWN_ID, $this->world->records[0]['consent_id'], 'kept in shop 2');
        $this->assertSame(self::OTHER_SHOP, $this->world->records[0]['shop']);

        $this->world->records = [];
        $this->flow()->process(self::record(['consent_id' => $wireOfShopTwo]), self::CLIENT, self::SHOP);
        $this->assertNotSame(self::KNOWN_ID, $this->world->records[0]['consent_id'], 'foreign in shop 1');
    }

    /** S3: the duplicate answer is signed for the request's shop. */
    public function testTheDuplicateAnswerIsSignedForTheShopOfTheRequest()
    {
        $this->world->addRecord(self::OTHER_SHOP, self::KNOWN_ID, date('Y-m-d H:i:s', self::NOW - 30), 'save_selection', '3', self::VERSION);

        $outcome = $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID, self::OTHER_SHOP)]), self::CLIENT, self::OTHER_SHOP);

        $this->assertSame($this->signed(self::KNOWN_ID, self::OTHER_SHOP), $outcome->signedConsentId());
        $this->assertCount(1, $this->world->records, 'nothing new is stored');
    }

    // ---- L1-L4: a bare legacy id ----

    public function testABareIdWithARowFromBeforeTheCutoffIsKept()
    {
        $this->world->addRecord(self::SHOP, self::KNOWN_ID, '2026-10-20 10:00:00', 'accept_all', '2,3,4,5', self::VERSION);

        $outcome = $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID]), self::CLIENT, self::SHOP);

        $this->assertSame($this->signed(self::KNOWN_ID), $outcome->signedConsentId(), 'upgraded to the signed form');
        $this->assertSame(self::KNOWN_ID, $this->world->records[1]['consent_id']);
    }

    /** L1 */
    public function testABareIdWithoutAnyRowIsNotTrusted()
    {
        $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID]), self::CLIENT, self::SHOP);

        $this->assertNotSame(self::KNOWN_ID, $this->world->records[0]['consent_id']);
    }

    /** L1: a row of another shop does not make the id known here. */
    public function testABareIdWithARowOfAnotherShopIsNotTrusted()
    {
        $this->world->addRecord(self::OTHER_SHOP, self::KNOWN_ID, '2026-10-20 10:00:00', 'accept_all', '2,3,4,5', self::VERSION);

        $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID]), self::CLIENT, self::SHOP);

        $this->assertNotSame(self::KNOWN_ID, $this->world->records[1]['consent_id']);
    }

    /** L4: a row recorded after the cutoff does not upgrade a bare id. */
    public function testABareIdWhoseOnlyRowIsFromAfterTheCutoffIsNotTrusted()
    {
        $this->world->addRecord(self::SHOP, self::KNOWN_ID, '2026-11-10 10:00:00', 'accept_all', '2,3,4,5', self::VERSION);

        $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID]), self::CLIENT, self::SHOP);

        $this->assertNotSame(self::KNOWN_ID, $this->world->records[1]['consent_id']);
    }

    /** L2: without a valid cutoff setting no bare id is trusted, and nothing throws. */
    public function testWithoutAValidCutoffNoBareIdIsTrusted()
    {
        foreach (['', 'garbage', '2026-11-01'] as $cutoff) {
            $this->world->records = [];
            $this->world->counters = [];
            $this->world->addRecord(self::SHOP, self::KNOWN_ID, '2026-10-20 10:00:00', 'accept_all', '2,3,4,5', self::VERSION);
            $this->settings->values[ScmConsentIdSigner::SIGNED_SINCE_SETTING] = $cutoff;

            $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID]), self::CLIENT, self::SHOP);

            $this->assertNotSame(self::KNOWN_ID, $this->world->records[1]['consent_id'], 'cutoff "' . $cutoff . '"');
        }
    }

    /** L3: a wire form with a wrong tag is no bare id, so it never reaches the register lookup. */
    public function testAWireIdWithAWrongTagDoesNotReachTheLegacyLookup()
    {
        $this->world->addRecord(self::SHOP, self::KNOWN_ID, '2026-10-20 10:00:00', 'accept_all', '2,3,4,5', self::VERSION);

        $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID . '.' . str_repeat('0', 32)]), self::CLIENT, self::SHOP);

        $this->assertNotSame(self::KNOWN_ID, $this->world->records[1]['consent_id']);
    }

    // ---- M18: the rate stage, before any other query ----

    /** M18, M18a, M18d */
    public function testANewVisitorOverThePerClientLimitIsRefusedBeforeAnyOtherQuery()
    {
        $this->world->setHits(self::CLIENT, $this->window(), 10);
        $optionalCalls = [];

        $outcome = $this->flow($optionalCalls)->process(self::record(), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 60, $outcome);
        $this->assertSame([], $optionalCalls, 'the category list is not even asked');
        $this->assertSame([], $this->world->statementsOn(ScmFlowWorld::RECORD));
        $this->assertSame([], $this->world->statementsOn(ScmFlowWorld::VERSION));
    }

    /** M18b */
    public function testAKnownVisitorOverThePerClientLimitIsRefused()
    {
        $this->world->setHits(self::CLIENT, $this->window(), 10);

        $outcome = $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 60, $outcome);
    }

    /** M18c */
    public function testANewVisitorIsRefusedWhenTheNewVisitorGlobalBucketIsFull()
    {
        $this->world->setHits('*', $this->window(), 600);

        $outcome = $this->flow()->process(self::record(), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 60, $outcome);
    }

    // ---- M19: the 400 stage ----

    /** M19 */
    public function testAGrantedKeyOutsideTheOptionalCategoriesIsABadRequest()
    {
        $outcome = $this->flow()->process(self::record(['granted' => [3, 99]]), self::CLIENT, self::SHOP);

        $this->assertRefused(400, null, $outcome);
    }

    /** M19b */
    public function testAnUnknownBannerVersionIsABadRequest()
    {
        $outcome = $this->flow()->process(self::record(['banner_version' => self::OTHER_VERSION]), self::CLIENT, self::SHOP);

        $this->assertRefused(400, null, $outcome);
    }

    public function testABannerVersionKnownOnlyToAnotherShopIsABadRequest()
    {
        $this->world->versions = [self::VERSION . '|' . self::OTHER_SHOP];

        $this->assertRefused(400, null, $this->flow()->process(self::record(), self::CLIENT, self::SHOP));
    }

    /** M19c */
    public function testAnActionThatDisagreesWithTheGrantedKeysIsABadRequest()
    {
        $this->assertRefused(400, null, $this->flow()->process(self::record(['action' => 'reject_optional', 'granted' => [3]]), self::CLIENT, self::SHOP));
        $this->assertRefused(400, null, $this->flow()->process(self::record(['action' => 'accept_all', 'granted' => []]), self::CLIENT, self::SHOP));
    }

    public function testABadRequestSpendsNoNewIdUnit()
    {
        $this->flow()->process(self::record(['banner_version' => self::OTHER_VERSION]), self::CLIENT, self::SHOP);

        $this->assertSame(0, $this->world->hits($this->dayBucket(), 0));
        $this->assertSame(0, $this->world->hits($this->clientBucket(), 0));
    }

    // ---- B: the volume caps and their order ----

    /** B5 */
    public function testANewVisitorOverThePerClientNewIdCapIsRefusedForADay()
    {
        $this->world->setHits($this->clientBucket(), 0, ScmNewIdBudget::NEW_IDS_PER_CLIENT_PER_DAY);

        $outcome = $this->flow()->process(self::record(), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 3600, $outcome);
        $this->assertSame(ScmNewIdBudget::NEW_IDS_PER_CLIENT_PER_DAY, $this->world->hits($this->clientBucket(), 0), 'the refused unit is given back');
    }

    /** B5: the 50th new id is still allowed. */
    public function testTheFiftiethNewIdOfAClientIsAllowed()
    {
        $this->world->setHits($this->clientBucket(), 0, ScmNewIdBudget::NEW_IDS_PER_CLIENT_PER_DAY - 1);

        $this->assertTrue($this->flow()->process(self::record(), self::CLIENT, self::SHOP)->isAnswered());
    }

    /** B8: the per-client cap is asked first, so its refusal leaves the shop budget untouched. */
    public function testTheClientCapRefusalDoesNotSpendTheShopBudget()
    {
        $this->world->setHits($this->clientBucket(), 0, ScmNewIdBudget::NEW_IDS_PER_CLIENT_PER_DAY);
        $this->world->setHits($this->dayBucket(), 0, 5);

        $this->flow()->process(self::record(), self::CLIENT, self::SHOP);

        $this->assertSame(5, $this->world->hits($this->dayBucket(), 0));
    }

    /** B6: the shop budget runs out between the read of the guard and the take (another request took the last unit). */
    public function testTheShopWideDailyBudgetRefusesWhenItIsSpentDuringTheRequest()
    {
        $this->world->setHits($this->dayBucket(), 0, ScmNewIdBudget::DAILY_LIMIT);
        $this->world->staleNextRead[$this->dayBucket() . '|0'] = ScmNewIdBudget::DAILY_LIMIT - 1;

        $outcome = $this->flow()->process(self::record(), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 3600, $outcome);
        $this->assertSame(ScmNewIdBudget::DAILY_LIMIT, $this->world->hits($this->dayBucket(), 0), 'the refused unit is given back');
    }

    public function testASpentShopBudgetCreatesNoPerClientRow()
    {
        $this->world->setHits($this->dayBucket(), 0, ScmNewIdBudget::DAILY_LIMIT);

        $outcome = $this->flow()->process(self::record(), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 3600, $outcome);
        $this->assertSame(0, $this->world->hits($this->clientBucket(), 0));
    }

    /** B1 */
    public function testAKnownIdOverThePerIdDailyCapIsRefusedForADay()
    {
        $this->world->setHits($this->perIdBucket(self::KNOWN_ID), 0, ScmNewIdBudget::PER_ID_DAILY_LIMIT);

        $outcome = $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 3600, $outcome);
    }

    /** B1: the tenth record of an id is still stored. */
    public function testTheTenthRecordOfAnIdIsStored()
    {
        $this->world->setHits($this->perIdBucket(self::KNOWN_ID), 0, ScmNewIdBudget::PER_ID_DAILY_LIMIT - 1);

        $this->assertTrue($this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP)->isAnswered());
        $this->assertCount(1, $this->world->records);
    }

    /** B2: the known ceiling refuses for a minute, not a day. */
    public function testAKnownIdAtTheKnownCeilingIsRefusedForAMinute()
    {
        $this->world->setHits('known', $this->window(), ScmRateLimiter::KNOWN_GLOBAL_LIMIT_PER_MINUTE);

        $outcome = $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertRefused(429, 60, $outcome);
    }

    /** B3: an identical record is answered even at the ceiling, and spends nothing. */
    public function testADuplicateIsAnsweredAtTheKnownCeilingAndSpendsNothing()
    {
        $this->world->addRecord(self::SHOP, self::KNOWN_ID, date('Y-m-d H:i:s', self::NOW - 30), 'save_selection', '3', self::VERSION);
        $this->world->setHits('known', $this->window(), ScmRateLimiter::KNOWN_GLOBAL_LIMIT_PER_MINUTE);

        $outcome = $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertTrue($outcome->isAnswered());
        $this->assertCount(1, $this->world->records, 'nothing new is stored');
        $this->assertSame(ScmRateLimiter::KNOWN_GLOBAL_LIMIT_PER_MINUTE, $this->world->hits('known', $this->window()));
        $this->assertSame(0, $this->world->hits($this->perIdBucket(self::KNOWN_ID), 0), 'and no per-id unit');
    }

    /** B4: the duplicate answer comes before the per-id cap. */
    public function testADuplicateIsAnsweredEvenWhenThePerIdCapIsSpent()
    {
        $this->world->addRecord(self::SHOP, self::KNOWN_ID, date('Y-m-d H:i:s', self::NOW - 30), 'save_selection', '3', self::VERSION);
        $this->world->setHits($this->perIdBucket(self::KNOWN_ID), 0, ScmNewIdBudget::PER_ID_DAILY_LIMIT);

        $outcome = $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertTrue($outcome->isAnswered());
        $this->assertCount(1, $this->world->records);
    }

    public function testAnIdenticalRecordOlderThanTheDuplicateWindowIsStoredAgain()
    {
        $this->world->addRecord(self::SHOP, self::KNOWN_ID, date('Y-m-d H:i:s', self::NOW - ScmConsentRecordStore::DUPLICATE_WINDOW_SECONDS - 60), 'save_selection', '3', self::VERSION);

        $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertCount(2, $this->world->records);
    }

    /** B3b: a record refused by the per-id cap takes no unit of the known ceiling. */
    public function testARecordRefusedByThePerIdCapDoesNotSpendTheKnownCeiling()
    {
        $this->world->setHits($this->perIdBucket(self::KNOWN_ID), 0, ScmNewIdBudget::PER_ID_DAILY_LIMIT);

        $this->flow()->process(self::record(['consent_id' => $this->signed(self::KNOWN_ID)]), self::CLIENT, self::SHOP);

        $this->assertSame(0, $this->world->hits('known', $this->window()));
    }

    /** B20 through the flow: a new visitor never gets the duplicate bypass. */
    public function testANewVisitorOverTheClientCapIsRefusedEvenWithAnIdenticalRecordInTheRegister()
    {
        $this->world->addRecord(self::SHOP, self::KNOWN_ID, date('Y-m-d H:i:s', self::NOW - 30), 'save_selection', '3', self::VERSION);
        $this->world->setHits($this->clientBucket(), 0, ScmNewIdBudget::NEW_IDS_PER_CLIENT_PER_DAY);

        $outcome = $this->flow()->process(self::record(['consent_id' => self::KNOWN_ID . '.' . str_repeat('0', 32)]), self::CLIENT, self::SHOP);

        $this->assertFalse($outcome->isAnswered());
        $this->assertSame(429, $outcome->refusalStatus());
    }

    // ---- failures ----

    public function testAFailedRecordInsertIsARuntimeException()
    {
        $this->world->failRecordInsert = true;

        $this->expectException(RuntimeException::class);
        $this->process();
    }

    /** Audit S3b: the answer of a stored record is signed for the shop of the request. */
    public function testTheAnswerOfAStoredRecordIsSignedForTheShopOfTheRequest()
    {
        $wire = $this->signed(self::KNOWN_ID, self::OTHER_SHOP);

        $outcome = $this->flow()->process(self::record(['consent_id' => $wire]), self::CLIENT, self::OTHER_SHOP);

        $this->assertSame($wire, $outcome->signedConsentId());
        $this->assertSame(self::OTHER_SHOP, $this->world->records[0]['shop']);
    }

    /** Audit S3c: a new id is issued for the shop of the request, so its tag fails in another shop. */
    public function testANewIdIsIssuedForTheShopOfTheRequest()
    {
        $outcome = $this->flow()->process(self::record(), self::CLIENT, self::OTHER_SHOP);

        $this->assertNotNull($this->signer->verify($outcome->signedConsentId(), self::OTHER_SHOP));
        $this->assertNull($this->signer->verify($outcome->signedConsentId(), self::SHOP));
        $this->assertSame(self::OTHER_SHOP, $this->world->records[0]['shop']);
    }
}
