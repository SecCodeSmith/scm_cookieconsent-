<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D6 (daily budget of new consent ids), Q-7 (20000, a code constant).
 *
 * Contract assumed here (the design fixes the class, the constant, the bucket key and the table; the rest is recorded here):
 *  - new ScmNewIdBudget(ScmSqlExecutor $sql, $table, callable $clock), like ScmRateLimiter; table is the rate table;
 *  - take(): true when a unit of today's budget was available (the 20000th call of a day), false afterwards;
 *  - bucket key 'day:<Y-m-d>' (the key is 14 characters, the column is VARCHAR(32)); the day bucket row uses window_start 0,
 *    because the date is already in the key (so a purge of 'day:' keys by date and the e2e test E-R7 agree on the row);
 *  - the count is kept with one upsert (`hits` = `hits` + 1) and one SELECT of `hits`; a refused attempt may undo its own
 *    increment (`hits` = `hits` - 1) or skip the increment, but the stored count must never grow past the limit by more than
 *    one request's worth (the simulated database below counts exactly that).
 */
use PHPUnit\Framework\TestCase;

/** Tiny in-memory stand-in for the rate table: understands the upsert (+1), a compensating decrement and the hits SELECT. */
final class CountingBudgetSqlExecutor implements ScmSqlExecutor
{
    /** @var int[] bucket key => stored hits */
    public $hits = [];
    /** @var string[] */
    public $statements = [];
    /** @var int[] bucket key => window_start of the last write */
    public $windowStarts = [];

    public function execute($sql)
    {
        $this->statements[] = $sql;
        $key = $this->keyIn($sql);
        if ($key === null) {
            return true;
        }
        if (preg_match('/`hits`\s*=\s*`hits`\s*\+\s*1/', $sql) === 1) {
            $this->hits[$key] = ($this->hits[$key] ?? 0) + 1;
            if (preg_match('/VALUES\s*\(\s*\'[^\']*\'\s*,\s*([0-9]+)\s*,/', $sql, $parts) === 1) {
                $this->windowStarts[$key] = (int) $parts[1];
            }
        } elseif (preg_match('/`hits`\s*=\s*`hits`\s*-\s*1/', $sql) === 1 || preg_match('/`hits`\s*=\s*GREATEST\(/i', $sql) === 1) {
            $this->hits[$key] = max(0, ($this->hits[$key] ?? 0) - 1);
        }

        return true;
    }

    public function affectedRows()
    {
        return 1;
    }

    public function fetchRow($sql)
    {
        $this->statements[] = $sql;
        $key = $this->keyIn($sql);

        return $key !== null && isset($this->hits[$key]) ? ['hits' => (string) $this->hits[$key]] : null;
    }

    public function quote($value)
    {
        return "'" . str_replace(["\\", "'"], ["\\\\", "''"], (string) $value) . "'";
    }

    private function keyIn($sql)
    {
        if (preg_match('/VALUES\s*\(\s*\'([^\']*)\'/', $sql, $parts) === 1
            || preg_match('/`bucket_key`\s*=\s*\'([^\']*)\'/', $sql, $parts) === 1
        ) {
            return $parts[1];
        }

        return null;
    }
}

final class ScmNewIdBudgetTest extends TestCase
{
    const TABLE = 'ps_scm_cookie_rate';
    const NOON = 1789992000; // 2026-09-21 12:00:00 UTC

    /** @var int */
    private $now;

    protected function setUp(): void
    {
        date_default_timezone_set('UTC');
        $this->now = self::NOON;
    }

    private function budget(CountingBudgetSqlExecutor $sql)
    {
        return new ScmNewIdBudget($sql, self::TABLE, function () {
            return $this->now;
        });
    }

    private function today()
    {
        return 'day:' . date('Y-m-d', $this->now);
    }

    public function testTheDailyLimitIsTwentyThousand()
    {
        $this->assertSame(20000, ScmNewIdBudget::DAILY_LIMIT);
    }

    public function testThe20000thTakeSucceedsAndThe20001stIsRefused()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);

        for ($take = 1; $take <= 20000; $take++) {
            if (!$budget->take()) {
                $this->fail('take #' . $take . ' must succeed');
            }
        }

        $this->assertFalse($budget->take());
    }

    public function testRefusedAttemptsDoNotRaiseTheStoredCountBeyondOneRequestPastTheLimit()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $sql->hits[$this->today()] = ScmNewIdBudget::DAILY_LIMIT;
        $budget = $this->budget($sql);

        for ($attempt = 0; $attempt < 50; $attempt++) {
            $this->assertFalse($budget->take());
        }

        $this->assertLessThanOrEqual(ScmNewIdBudget::DAILY_LIMIT + 1, $sql->hits[$this->today()]);
    }

    public function testANewDayStartsAtZero()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $sql->hits[$this->today()] = ScmNewIdBudget::DAILY_LIMIT;
        $budget = $this->budget($sql);
        $this->assertFalse($budget->take());

        $this->now += 86400;

        $this->assertTrue($budget->take());
        $this->assertSame(1, $sql->hits[$this->today()]);
    }

    public function testTheBucketKeyIsTheDayAndTheRowIsKeptForTheWholeDay()
    {
        $sql = new CountingBudgetSqlExecutor();
        $this->budget($sql)->take();

        $this->assertSame([$this->today() => 1], $sql->hits);
        $this->assertSame([$this->today() => 0], $sql->windowStarts);
        $this->assertMatchesRegularExpression('/^day:[0-9]{4}-[0-9]{2}-[0-9]{2}\z/', $this->today());
    }

    public function testTheLastSecondOfADayAndTheFirstOfTheNextUseDifferentBuckets()
    {
        $sql = new CountingBudgetSqlExecutor();
        $this->now = strtotime('2026-09-21 23:59:59 UTC');
        $this->budget($sql)->take();
        $this->now = strtotime('2026-09-22 00:00:00 UTC');
        $this->budget($sql)->take();

        $this->assertSame(['day:2026-09-21' => 1, 'day:2026-09-22' => 1], $sql->hits);
    }

    public function testAFailingStatementThrows()
    {
        $failing = new class() implements ScmSqlExecutor {
            public function execute($sql)
            {
                return false;
            }

            public function affectedRows()
            {
                return 0;
            }

            public function fetchRow($sql)
            {
                return null;
            }

            public function quote($value)
            {
                return "'" . $value . "'";
            }
        };

        $this->expectException(RuntimeException::class);
        (new ScmNewIdBudget($failing, self::TABLE, function () {
            return self::NOON;
        }))->take();
    }

    // ---- harden-privacy-and-consent-register D28 (S2 H1): a daily cap of stored records for ONE signed id ----
    //
    // Contract assumed (D28 names the constant and the bucket, not the method): ScmNewIdBudget::takeForConsentId($id32): bool,
    // PER_ID_DAILY_LIMIT = 10 units a day, bucket key 'cid:...' with window_start 0 and the date inside the key (Q-9 style).
    // NOTE for the implementer: 'cid:' + 32 hex is already 36 characters and `bucket_key` is VARCHAR(32); the key must be
    // shortened (a prefix of the id, or a hash) or the column widened. The test below pins the key length to the column.

    const SIGNED_ID = '0123456789abcdef0123456789abcdef';
    const OTHER_ID  = 'fedcba9876543210fedcba9876543210';

    public function testThePerIdDailyLimitIsTen()
    {
        $this->assertSame(10, ScmNewIdBudget::PER_ID_DAILY_LIMIT);
    }

    public function testThe10thStoredRecordOfOneIdSucceedsAndThe11thIsRefused()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);

        for ($record = 1; $record <= 10; $record++) {
            $this->assertTrue($budget->takeForConsentId(self::SIGNED_ID), 'record #' . $record);
        }

        $this->assertFalse($budget->takeForConsentId(self::SIGNED_ID), 'the 11th record of one id in a day');
        $this->assertFalse($budget->takeForConsentId(self::SIGNED_ID));
    }

    public function testADifferentIdIsUnaffectedByAnExhaustedOne()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);
        for ($record = 1; $record <= 15; $record++) {
            $budget->takeForConsentId(self::SIGNED_ID);
        }

        $this->assertTrue($budget->takeForConsentId(self::OTHER_ID), 'a different id starts at zero');
    }

    public function testThePerIdBudgetStartsAgainTheNextDay()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);
        for ($record = 1; $record <= 11; $record++) {
            $budget->takeForConsentId(self::SIGNED_ID);
        }
        $this->assertFalse($budget->takeForConsentId(self::SIGNED_ID));

        $this->now += 86400;

        $this->assertTrue($budget->takeForConsentId(self::SIGNED_ID));
    }

    public function testThePerIdBucketKeyFitsTheColumnAndSeparatesIdsAndDays()
    {
        $sql = new CountingBudgetSqlExecutor();
        $this->budget($sql)->takeForConsentId(self::SIGNED_ID);
        $this->budget($sql)->takeForConsentId(self::OTHER_ID);
        $this->now += 86400;
        $this->budget($sql)->takeForConsentId(self::SIGNED_ID);

        $keys = array_keys($sql->hits);
        $this->assertCount(3, $keys, 'one counter per id and per day');
        foreach ($keys as $key) {
            $this->assertStringStartsWith('cid:', $key);
            $this->assertLessThanOrEqual(32, strlen($key), 'bucket_key is VARCHAR(32)');
            $this->assertSame(0, $sql->windowStarts[$key]);
        }
    }

    public function testRefusedPerIdAttemptsDoNotGrowTheStoredCountBeyondOneRequest()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);
        for ($attempt = 1; $attempt <= 60; $attempt++) {
            $budget->takeForConsentId(self::SIGNED_ID);
        }

        $this->assertLessThanOrEqual(ScmNewIdBudget::PER_ID_DAILY_LIMIT + 1, max($sql->hits));
    }

    public function testThePerIdBudgetNeverTouchesTheShopWideDayBucket()
    {
        $sql = new CountingBudgetSqlExecutor();
        $this->budget($sql)->takeForConsentId(self::SIGNED_ID);

        $this->assertArrayNotHasKey($this->today(), $sql->hits);
    }

    /** @dataProvider malformedConsentIdProvider */
    public function testAMalformedConsentIdIsRejectedBeforeAnySql($consentId)
    {
        $sql = new CountingBudgetSqlExecutor();

        try {
            $this->budget($sql)->takeForConsentId($consentId);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function malformedConsentIdProvider()
    {
        return [['' ], [strtoupper(self::SIGNED_ID)], [self::SIGNED_ID . '.' . self::OTHER_ID], ["' OR '1'='1"], [null]];
    }
}
