<?php
/**
 * OpenSpec change add-consent-records, design.md "Test contract" C2 (ScmConsentRecordStore) and C11.
 * ScmConsentRecordStore is pure PHP 7.1 talking to a ScmSqlRowsExecutor; the tests use FakeRowsSqlExecutor.
 *
 * Whitespace in statements is normalised before comparing. Statements that C2 spells out are compared literally;
 * the SELECT of findByConsentId/listBetween is checked by its parts (the contract fixes the row keys and the order,
 * not the column list order or the order of the WHERE conditions).
 *
 * Not in the contract, so not tested here: deleteByConsentId() with a malformed ID (suggested: InvalidArgumentException).
 */
use PHPUnit\Framework\TestCase;

final class ScmConsentRecordStoreTest extends TestCase
{
    const TABLE = 'ps_scm_cookie_consent_record';
    const NOW = 1790000000;
    const CONSENT_ID = '0123456789abcdef0123456789abcdef';
    const VERSION = 'fedcba9876543210';

    /** @var int */
    private $now;

    protected function setUp(): void
    {
        date_default_timezone_set('UTC');
        $this->now = self::NOW;
    }

    private function store(FakeRowsSqlExecutor $sql)
    {
        return new ScmConsentRecordStore($sql, self::TABLE, function () {
            return $this->now;
        });
    }

    private static function oneLine($sql)
    {
        return trim(preg_replace('/\s+/', ' ', $sql));
    }

    private static function allLines(FakeRowsSqlExecutor $sql)
    {
        return array_map([self::class, 'oneLine'], $sql->statements);
    }

    // ---- insert ----

    public function testInsertWritesOnlyTheSixContractedColumns()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->insert(2, self::CONSENT_ID, 'save_selection', [3, 4], self::VERSION);

        $expected = 'INSERT INTO `' . self::TABLE . '` (`id_shop`, `consent_id`, `recorded_at`, `action`, `granted`, `banner_version`)'
            . " VALUES (2, '" . self::CONSENT_ID . "', '" . date('Y-m-d H:i:s', self::NOW) . "', 'save_selection', '3,4', '" . self::VERSION . "')";
        $this->assertSame([$expected], self::allLines($sql));
    }

    public function testInsertQuotesEveryStringThroughTheExecutor()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->insert(1, self::CONSENT_ID, 'accept_all', [3], self::VERSION);

        $this->assertSame(
            [self::CONSENT_ID, date('Y-m-d H:i:s', self::NOW), 'accept_all', '3', self::VERSION],
            $sql->quoted
        );
    }

    public function testInsertSortsGrantedNumericallyAndJoinsWithCommas()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->insert(1, self::CONSENT_ID, 'save_selection', [10, 9, 3], self::VERSION);

        $this->assertStringContainsString("'3,9,10'", $sql->statements[0]);
    }

    public function testInsertWritesAnEmptyGrantedStringForAnEmptyList()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->insert(1, self::CONSENT_ID, 'reject_optional', [], self::VERSION);

        $this->assertSame(
            [self::CONSENT_ID, date('Y-m-d H:i:s', self::NOW), 'reject_optional', '', self::VERSION],
            $sql->quoted
        );
    }

    /** @dataProvider badInsertProvider */
    public function testInsertRejectsBadInputBeforeAnySql($consentId, $action, array $granted, $version)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->insert(1, $consentId, $action, $granted, $version);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
            $this->assertSame([], $sql->quoted);
        }
    }

    public function badInsertProvider()
    {
        $id = self::CONSENT_ID;
        $version = self::VERSION;

        return [
            'consent id too short' => [substr($id, 0, 31), 'accept_all', [], $version],
            'consent id too long' => [$id . '0', 'accept_all', [], $version],
            'consent id upper case' => [strtoupper($id), 'accept_all', [], $version],
            'consent id not hex' => [str_repeat('g', 32), 'accept_all', [], $version],
            'consent id with trailing line feed' => [substr($id, 0, 31) . "\n", 'accept_all', [], $version],
            'consent id with a quote' => ["0123456789abcdef0123456789abcd'", 'accept_all', [], $version],
            'consent id empty' => ['', 'accept_all', [], $version],
            'unknown action' => [$id, 'accept_some', [], $version],
            'action in upper case' => [$id, 'ACCEPT_ALL', [], $version],
            'empty action' => [$id, '', [], $version],
            'version too short' => [$id, 'accept_all', [], substr($version, 0, 15)],
            'version too long' => [$id, 'accept_all', [], $version . '0'],
            'version upper case' => [$id, 'accept_all', [], strtoupper($version)],
            'version with trailing line feed' => [$id, 'accept_all', [], substr($version, 0, 15) . "\n"],
            'duplicate key' => [$id, 'save_selection', [3, 3], $version],
            'zero key' => [$id, 'save_selection', [0], $version],
            'negative key' => [$id, 'save_selection', [-1], $version],
            'string key that is not a number' => [$id, 'save_selection', ['3; DROP TABLE x'], $version],
            'float key' => [$id, 'save_selection', [1.5], $version],
        ];
    }

    public function testInsertThrowsWhenTheStatementFails()
    {
        $sql = new FakeRowsSqlExecutor([], [false]);

        $this->expectException(RuntimeException::class);
        $this->store($sql)->insert(1, self::CONSENT_ID, 'accept_all', [3], self::VERSION);
    }

    // ---- lookup ----

    public function testFindByConsentIdFiltersByIdAndShopAndOrdersByTime()
    {
        $row = [
            'id_record' => '7',
            'consent_id' => self::CONSENT_ID,
            'recorded_at' => '2026-11-01 10:00:00',
            'action' => 'accept_all',
            'granted' => '3,4',
            'banner_version' => self::VERSION,
        ];
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [[$row]];

        $rows = $this->store($sql)->findByConsentId(self::CONSENT_ID, 2);

        $this->assertSame([$row], $rows);
        $this->assertCount(1, $sql->statements);
        $statement = self::oneLine($sql->statements[0]);
        $this->assertStringStartsWith('SELECT ', $statement);
        $this->assertStringContainsString('FROM `' . self::TABLE . '`', $statement);
        $this->assertStringContainsString('`id_shop` = 2', $statement);
        $this->assertStringContainsString("`consent_id` = '" . self::CONSENT_ID . "'", $statement);
        $this->assertStringContainsString('ORDER BY `recorded_at` ASC, `id_record` ASC', $statement);
        foreach (['id_record', 'consent_id', 'recorded_at', 'action', 'granted', 'banner_version'] as $column) {
            $this->assertStringContainsString('`' . $column . '`', $statement);
        }
    }

    public function testFindByConsentIdReturnsAnEmptyListWhenNoneMatch()
    {
        $sql = new FakeRowsSqlExecutor();

        $this->assertSame([], $this->store($sql)->findByConsentId(self::CONSENT_ID, 1));
    }

    public function testFindByConsentIdRejectsAMalformedId()
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->findByConsentId("abc' OR '1'='1", 1);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    // ---- list by date range ----

    public function testListBetweenUsesInclusiveDayBounds()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->listBetween(3, '2026-11-01', '2026-11-30');

        $this->assertCount(1, $sql->statements);
        $statement = self::oneLine($sql->statements[0]);
        $this->assertStringContainsString('FROM `' . self::TABLE . '`', $statement);
        $this->assertStringContainsString('`id_shop` = 3', $statement);
        $this->assertStringContainsString("`recorded_at` >= '2026-11-01 00:00:00' AND `recorded_at` <= '2026-11-30 23:59:59'", $statement);
        $this->assertStringContainsString('ORDER BY `id_record` ASC', $statement);
        $this->assertStringEndsWith('LIMIT 5000', $statement);
    }

    public function testListBetweenReturnsTheRows()
    {
        $row = ['id_record' => '1', 'consent_id' => self::CONSENT_ID, 'recorded_at' => '2026-11-01 10:00:00',
            'action' => 'reject_optional', 'granted' => '', 'banner_version' => self::VERSION];
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [[$row]];

        $this->assertSame([$row], $this->store($sql)->listBetween(1, '2026-11-01', '2026-11-01'));
    }

    /** @dataProvider badRangeProvider */
    public function testListBetweenRejectsMoreThan366DaysAndReversedOrMalformedDates($from, $to)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->listBetween(1, $from, $to);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function badRangeProvider()
    {
        return [
            'a 367 day inclusive range' => ['2025-11-21', '2026-11-22'],
            'far too long' => ['2020-01-01', '2026-11-21'],
            'reversed' => ['2026-11-30', '2026-11-01'],
            'month 13' => ['2026-13-01', '2026-13-02'],
            'day that does not exist' => ['2026-02-30', '2026-03-01'],
            'no leading zeros' => ['2026-1-1', '2026-1-2'],
            'text' => ['abc', 'def'],
            'empty from' => ['', '2026-11-01'],
            'empty to' => ['2026-11-01', ''],
            'sql in the date' => ["2026-11-01' OR '1'='1", '2026-11-02'],
            'trailing line feed' => ["2026-11-01\n", '2026-11-02'],
        ];
    }

    public function testListBetweenAllows366DaysInclusive()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->listBetween(1, '2025-11-21', '2026-11-21');

        $this->assertCount(1, $sql->statements);
    }

    // ---- choice_page (fix-consent-gaps-and-cookieless-measurement, design D8) ----
    //
    // Assumptions recorded here because the contract does not spell them out:
    //  - insert(..., $choicePage = null) with null writes the unchanged six-column statement (the column default is NULL, so an
    //    older script's record is stored with an unknown page and testInsertWritesOnlyTheSixContractedColumns stays valid);
    //    with 'landing' or 'later' the statement gets a seventh column `choice_page` after `banner_version`, the value quoted;
    //  - countByActionAndPage() runs ONE statement and reads rows with the keys `action`, `choice_page` (NULL = unknown page)
    //    and `total` (the COUNT(*) alias), and returns every contracted action in ACTIONS order, each with landing, later and
    //    unknown as integers;
    //  - ROW_COLUMNS (lookup, export) does not include choice_page.

    public function testInsertWithALandingChoicePageAddsTheSeventhColumn()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->insert(2, self::CONSENT_ID, 'reject_optional', [], self::VERSION, 'landing');

        $expected = 'INSERT INTO `' . self::TABLE . '` (`id_shop`, `consent_id`, `recorded_at`, `action`, `granted`, `banner_version`, `choice_page`)'
            . " VALUES (2, '" . self::CONSENT_ID . "', '" . date('Y-m-d H:i:s', self::NOW) . "', 'reject_optional', '', '" . self::VERSION . "', 'landing')";
        $this->assertSame([$expected], self::allLines($sql));
    }

    public function testInsertWithALaterChoicePageQuotesItThroughTheExecutor()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->insert(1, self::CONSENT_ID, 'accept_all', [3], self::VERSION, 'later');

        $this->assertContains('later', $sql->quoted);
        $this->assertStringEndsWith("'later')", self::oneLine($sql->statements[0]));
    }

    public function testInsertWithoutAChoicePageLeavesTheColumnOutAndStoresAnUnknownPage()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->insert(1, self::CONSENT_ID, 'accept_all', [3], self::VERSION);

        $this->assertStringNotContainsString('choice_page', $sql->statements[0]);
    }

    public function testInsertWithAnExplicitNullChoicePageEqualsOmittingIt()
    {
        $omitted = new FakeRowsSqlExecutor();
        $this->store($omitted)->insert(1, self::CONSENT_ID, 'accept_all', [3], self::VERSION);
        $explicit = new FakeRowsSqlExecutor();
        $this->store($explicit)->insert(1, self::CONSENT_ID, 'accept_all', [3], self::VERSION, null);

        $this->assertSame($omitted->statements, $explicit->statements);
    }

    /** @dataProvider badChoicePageInsertProvider */
    public function testInsertRejectsAChoicePageOutsideTheWhitelistBeforeAnySql($choicePage)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->insert(1, self::CONSENT_ID, 'accept_all', [3], self::VERSION, $choicePage);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
            $this->assertSame([], $sql->quoted);
        }
    }

    public function badChoicePageInsertProvider()
    {
        return [
            'other' => ['other'],
            'an empty string' => [''],
            'upper case' => ['LANDING'],
            'a trailing line feed' => ["landing\n"],
            'a quote for SQL' => ["landing' OR '1'='1"],
            'a number' => [1],
            'true' => [true],
            'a list' => [['landing']],
        ];
    }

    public function testTheChoicePageIsNotPartOfTheLookupOrExportColumns()
    {
        $sql = new FakeRowsSqlExecutor();
        $store = $this->store($sql);
        $store->findByConsentId(self::CONSENT_ID, 1);
        $store->listBetween(1, '2026-11-01', '2026-11-30');

        foreach (self::allLines($sql) as $statement) {
            $this->assertStringNotContainsString('choice_page', $statement);
        }
    }

    // ---- counts per action and page ----

    public function testCountByActionAndPageRunsOneGroupedStatementForTheShopAndTheInclusiveDayBounds()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->countByActionAndPage(3, '2026-11-01', '2026-11-30');

        $this->assertCount(1, $sql->statements);
        $statement = self::oneLine($sql->statements[0]);
        $this->assertStringStartsWith('SELECT ', $statement);
        $this->assertStringContainsString('COUNT(*)', $statement);
        $this->assertStringContainsString('FROM `' . self::TABLE . '`', $statement);
        $this->assertStringContainsString('`id_shop` = 3', $statement);
        $this->assertStringContainsString("`recorded_at` >= '2026-11-01 00:00:00' AND `recorded_at` <= '2026-11-30 23:59:59'", $statement);
        $this->assertMatchesRegularExpression('/GROUP BY `action`, `choice_page`\s*$/', $statement);
    }

    public function testCountByActionAndPageReturnsEveryActionWithZerosWhenThereAreNoRows()
    {
        $counts = $this->store(new FakeRowsSqlExecutor())->countByActionAndPage(1, '2026-11-01', '2026-11-30');

        $zeros = ['landing' => 0, 'later' => 0, 'unknown' => 0];
        $this->assertSame(['accept_all' => $zeros, 'reject_optional' => $zeros, 'save_selection' => $zeros], $counts);
    }

    public function testCountByActionAndPageMapsTheRowsOfTheSpecScenario()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [[
            ['action' => 'reject_optional', 'choice_page' => 'landing', 'total' => '3'],
            ['action' => 'reject_optional', 'choice_page' => 'later', 'total' => '1'],
            ['action' => 'accept_all', 'choice_page' => null, 'total' => '2'],
        ]];

        $counts = $this->store($sql)->countByActionAndPage(1, '2026-11-01', '2026-11-30');

        $this->assertSame(['landing' => 3, 'later' => 1, 'unknown' => 0], $counts['reject_optional']);
        $this->assertSame(['landing' => 0, 'later' => 0, 'unknown' => 2], $counts['accept_all']);
        $this->assertSame(['landing' => 0, 'later' => 0, 'unknown' => 0], $counts['save_selection']);
    }

    public function testCountByActionAndPageKeepsTheContractedActionOrderAndIntegerCounts()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [[
            ['action' => 'save_selection', 'choice_page' => 'later', 'total' => '12'],
            ['action' => 'accept_all', 'choice_page' => 'landing', 'total' => '7'],
        ]];

        $counts = $this->store($sql)->countByActionAndPage(1, '2026-11-01', '2026-11-30');

        $this->assertSame(['accept_all', 'reject_optional', 'save_selection'], array_keys($counts));
        $this->assertSame(7, $counts['accept_all']['landing']);
        $this->assertSame(12, $counts['save_selection']['later']);
        $this->assertSame(['landing', 'later', 'unknown'], array_keys($counts['accept_all']));
    }

    public function testCountByActionAndPageAddsRowsOfOneCell()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [[
            ['action' => 'accept_all', 'choice_page' => null, 'total' => '2'],
            ['action' => 'accept_all', 'choice_page' => null, 'total' => '5'],
        ]];

        $this->assertSame(7, $this->store($sql)->countByActionAndPage(1, '2026-11-01', '2026-11-30')['accept_all']['unknown']);
    }

    /** @dataProvider badRangeProvider */
    public function testCountByActionAndPageRejectsTheRangesTheExportRejects($from, $to)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->countByActionAndPage(1, $from, $to);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function testCountByActionAndPageAllows366DaysInclusive()
    {
        $sql = new FakeRowsSqlExecutor();
        $this->store($sql)->countByActionAndPage(1, '2025-11-21', '2026-11-21');

        $this->assertCount(1, $sql->statements);
    }

    // ---- delete ----

    public function testDeleteByConsentIdReturnsTheAffectedRowCount()
    {
        $sql = new FakeRowsSqlExecutor([3]);

        $this->assertSame(3, $this->store($sql)->deleteByConsentId(self::CONSENT_ID, 1));
    }

    public function testDeleteByConsentIdReturnsZeroWhenNothingMatches()
    {
        $sql = new FakeRowsSqlExecutor([0]);

        $this->assertSame(0, $this->store($sql)->deleteByConsentId(self::CONSENT_ID, 1));
    }

    public function testDeleteByConsentIdRejectsAMalformedIdBeforeAnySql()
    {
        $sql = new FakeRowsSqlExecutor([5]);

        try {
            $this->store($sql)->deleteByConsentId("abc' OR '1'='1", 1);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
            $this->assertSame([], $sql->quoted);
        }
    }

    public function testDeleteOnlyTouchesTheGivenShopAndId()
    {
        $sql = new FakeRowsSqlExecutor([1]);
        $this->store($sql)->deleteByConsentId(self::CONSENT_ID, 5);

        $this->assertCount(1, $sql->statements);
        $statement = self::oneLine($sql->statements[0]);
        $this->assertStringStartsWith('DELETE FROM `' . self::TABLE . '` WHERE ', $statement);
        $this->assertStringContainsString('`id_shop` = 5', $statement);
        $this->assertStringContainsString("`consent_id` = '" . self::CONSENT_ID . "'", $statement);
    }

    // ---- purge ----

    private function purgeStatement($shop, $cutoff)
    {
        return 'DELETE FROM `' . self::TABLE . '` WHERE `id_shop` = ' . $shop
            . " AND `recorded_at` < '" . $cutoff . "' LIMIT 1000";
    }

    public function testPurgeExpiredDeletesInBatchesOf1000UntilAShortBatch()
    {
        $sql = new FakeRowsSqlExecutor([1000, 400]);
        $total = $this->store($sql)->purgeExpired(1, 24);

        $this->assertSame(1400, $total);
        $cutoff = date('Y-m-d H:i:s', strtotime('-24 months', self::NOW));
        $this->assertSame(array_fill(0, 2, $this->purgeStatement(1, $cutoff)), self::allLines($sql));
    }

    public function testPurgeExpiredStopsAtOnceWhenTheFirstBatchIsShort()
    {
        $sql = new FakeRowsSqlExecutor([999]);

        $this->assertSame(999, $this->store($sql)->purgeExpired(1, 24));
        $this->assertCount(1, $sql->statements);
    }

    public function testPurgeExpiredRunsOneMoreBatchAfterAFullBatchAndStopsOnZero()
    {
        $sql = new FakeRowsSqlExecutor([1000, 0]);

        $this->assertSame(1000, $this->store($sql)->purgeExpired(1, 24));
        $this->assertCount(2, $sql->statements);
    }

    public function testPurgeExpiredStopsAfter2Batches()
    {
        $sql = new FakeRowsSqlExecutor(array_fill(0, 25, 1000));

        $this->assertSame(2000, $this->store($sql)->purgeExpired(1, 24));
        $this->assertCount(2, $sql->statements);
    }

    public function testPurgeExpiredUsesTheCutoffOfNMonthsBeforeTheClock()
    {
        $sql = new FakeRowsSqlExecutor([0]);
        $this->store($sql)->purgeExpired(4, 36);

        $cutoff = date('Y-m-d H:i:s', strtotime('-36 months', self::NOW));
        $this->assertSame([$this->purgeStatement(4, $cutoff)], self::allLines($sql));
    }

    /** @dataProvider badRetentionProvider */
    public function testPurgeExpiredRejectsRetentionOutsideThe13To72Range($months)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->purgeExpired(1, $months);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function badRetentionProvider()
    {
        return [[12], [73], [0], [-24], ['6'], ['24.5'], [''], [null]];
    }

    public function testPurgeExpiredThrowsWhenAStatementFails()
    {
        $sql = new FakeRowsSqlExecutor([], [false]);

        $this->expectException(RuntimeException::class);
        $this->store($sql)->purgeExpired(1, 24);
    }

    public function testPurgeIsDueOnlyAfterAnHour()
    {
        $now = self::NOW;
        $this->assertTrue(ScmConsentRecordStore::purgeIsDue('', $now));
        $this->assertTrue(ScmConsentRecordStore::purgeIsDue('not a date', $now));
        $this->assertTrue(ScmConsentRecordStore::purgeIsDue('2026-11-21', $now));
        $this->assertFalse(ScmConsentRecordStore::purgeIsDue(date('Y-m-d H:i:s', $now - 3599), $now));
        $this->assertTrue(ScmConsentRecordStore::purgeIsDue(date('Y-m-d H:i:s', $now - 3600), $now));
        $this->assertTrue(ScmConsentRecordStore::purgeIsDue(date('Y-m-d H:i:s', $now - 86400), $now));
        $this->assertFalse(ScmConsentRecordStore::purgeIsDue(date('Y-m-d H:i:s', $now + 60), $now));
    }

    /** @dataProvider retentionProvider */
    public function testIsValidRetentionTable($value, $expected)
    {
        $this->assertSame($expected, ScmConsentRecordStore::isValidRetention($value));
    }

    public function retentionProvider()
    {
        return [
            'int 13' => [13, true],
            'int 24' => [24, true],
            'int 72' => [72, true],
            'string 13' => ['13', true],
            'string 24' => ['24', true],
            'string 72' => ['72', true],
            'int 12' => [12, false],
            'int 73' => [73, false],
            'string 6' => ['6', false],
            'string 73' => ['73', false],
            'decimal string' => ['24.5', false],
            'leading space' => [' 24', false],
            'negative string' => ['-24', false],
            'empty string' => ['', false],
            'null' => [null, false],
            'float 24.0' => [24.0, false],
            'text' => ['abc', false],
        ];
    }

    public function testNewConsentIdIs32HexAndDiffersEachTime()
    {
        $first = ScmConsentRecordStore::newConsentId();
        $second = ScmConsentRecordStore::newConsentId();

        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\z/', $first);
        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\z/', $second);
        $this->assertNotSame($first, $second);
    }

    public function testContractedConstants()
    {
        $this->assertSame(['accept_all', 'reject_optional', 'save_selection'], ScmConsentRecordStore::ACTIONS);
        $this->assertSame(1000, ScmConsentRecordStore::PURGE_BATCH_SIZE);
        $this->assertSame(2, ScmConsentRecordStore::MAX_PURGE_BATCHES_PER_RUN);
        $this->assertSame(3600, ScmConsentRecordStore::PURGE_INTERVAL_SECONDS);
        $this->assertSame(13, ScmConsentRecordStore::MIN_RETENTION_MONTHS);
        $this->assertSame(72, ScmConsentRecordStore::MAX_RETENTION_MONTHS);
        $this->assertSame(24, ScmConsentRecordStore::DEFAULT_RETENTION_MONTHS);
        $this->assertSame(366, ScmConsentRecordStore::MAX_EXPORT_DAYS);
        $this->assertSame(100000, ScmConsentRecordStore::MAX_EXPORT_ROWS);
    }

    // ---- harden-privacy-and-consent-register ----
    //
    // Signatures assumed (the design names the behaviours, not the parameter lists):
    //  - hasRecordsFor($consentId, $idShop): bool, one SELECT ... LIMIT 1 through fetchRow(); malformed id -> InvalidArgumentException;
    //  - existsIdentical($idShop, $consentId, $action, array $grantedKeys, $bannerVersion): bool, one SELECT ... LIMIT 1 through
    //    fetchRow() for a row of this id, action, granted list (sorted, comma joined) and banner version recorded at or after
    //    now - DUPLICATE_WINDOW_SECONDS (600);
    //  - listBetween() reads keyset batches of EXPORT_BATCH_SIZE (5000): `id_record` > <last id of the batch before>; more rows than
    //    MAX_EXPORT_ROWS throws an Exception whose message names the first date that did not fit (Y-m-d).

    public function testHasRecordsForIsTrueWhenARowComes()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['1' => '1']];

        $this->assertTrue($this->store($sql)->hasRecordsFor(self::CONSENT_ID, 2));
    }

    public function testHasRecordsForIsFalseWhenNoRowComes()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null];

        $this->assertFalse($this->store($sql)->hasRecordsFor(self::CONSENT_ID, 2));
    }

    public function testHasRecordsForAsksForOneRowOfThisIdAndShop()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null];
        $this->store($sql)->hasRecordsFor(self::CONSENT_ID, 2);

        $this->assertCount(1, $sql->statements);
        $statement = self::oneLine($sql->statements[0]);
        $this->assertStringStartsWith('SELECT ', $statement);
        $this->assertStringContainsString('FROM `' . self::TABLE . '`', $statement);
        $this->assertStringContainsString('`id_shop` = 2', $statement);
        $this->assertStringContainsString("`consent_id` = '" . self::CONSENT_ID . "'", $statement);
        $this->assertDoesNotMatchRegularExpression('/\bLIMIT\s+[0-9]+\s*\z/i', $statement, 'fetchRow() adds LIMIT 1 itself');
    }

    /** @dataProvider malformedIdProvider */
    public function testHasRecordsForRejectsAMalformedIdBeforeAnySql($consentId)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->hasRecordsFor($consentId, 1);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function malformedIdProvider()
    {
        return [
            'empty' => [''],
            'upper case' => [strtoupper(self::CONSENT_ID)],
            'the signed wire form, never stored' => [self::CONSENT_ID . '.' . self::CONSENT_ID],
            'sql' => ["' OR '1'='1"],
            'null' => [null],
        ];
    }

    // harden-privacy-and-consent-register D29 (S2 M1): hasRecordsFor($consentId, $idShop, $recordedBefore = null) with a cutoff
    // ('Y-m-d H:i:s', the SCM_COOKIE_CONSENT_ID_SIGNED_SINCE value) only counts rows recorded strictly before it.

    public function testHasRecordsForWithACutoffOnlyLooksAtRowsRecordedBeforeIt()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null];
        $this->store($sql)->hasRecordsFor(self::CONSENT_ID, 2, '2026-06-01 00:00:00');

        $statement = self::oneLine($sql->statements[0]);
        $this->assertStringContainsString("`recorded_at` < '2026-06-01 00:00:00'", $statement);
        $this->assertStringContainsString("`consent_id` = '" . self::CONSENT_ID . "'", $statement);
        $this->assertStringContainsString('`id_shop` = 2', $statement);
        $this->assertDoesNotMatchRegularExpression('/\bLIMIT\s+[0-9]+\s*\z/i', $statement, 'fetchRow() adds LIMIT 1 itself');
    }

    public function testHasRecordsForWithoutACutoffHasNoTimeCondition()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null];
        $this->store($sql)->hasRecordsFor(self::CONSENT_ID, 2);

        $this->assertStringNotContainsString('recorded_at', $sql->statements[0]);
    }

    /** @dataProvider badCutoffProvider */
    public function testHasRecordsForRejectsAMalformedCutoffBeforeAnySql($cutoff)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->hasRecordsFor(self::CONSENT_ID, 1, $cutoff);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function badCutoffProvider()
    {
        return [
            'empty' => [''],
            'a date only' => ['2026-06-01'],
            'sql' => ["2026-06-01 00:00:00' OR '1'='1"],
            'trailing line feed' => ["2026-06-01 00:00:00
"],
            'text' => ['yesterday'],
        ];
    }

    public function testTheDuplicateWindowIsTenMinutes()
    {
        $this->assertSame(600, ScmConsentRecordStore::DUPLICATE_WINDOW_SECONDS);
    }

    public function testExistsIdenticalLooksBackExactlySixHundredSeconds()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null];
        $this->store($sql)->existsIdentical(2, self::CONSENT_ID, 'save_selection', [4, 3], self::VERSION);

        $statement = self::oneLine($sql->statements[0]);
        // A record 599 s old is at or after the cut-off (duplicate), one 601 s old is before it (stored).
        $cutoff = date('Y-m-d H:i:s', self::NOW - 600);
        $this->assertMatchesRegularExpression("/`recorded_at` >=? '" . preg_quote($cutoff, '/') . "'/", $statement);
        $this->assertStringContainsString('`id_shop` = 2', $statement);
        $this->assertStringContainsString("`consent_id` = '" . self::CONSENT_ID . "'", $statement);
        $this->assertStringContainsString("`action` = 'save_selection'", $statement);
        $this->assertStringContainsString("`granted` = '3,4'", $statement);
        $this->assertStringContainsString("`banner_version` = '" . self::VERSION . "'", $statement);
        $this->assertDoesNotMatchRegularExpression('/\bLIMIT\s+[0-9]+\s*\z/i', $statement, 'fetchRow() adds LIMIT 1 itself');
    }

    public function testExistsIdenticalAnswersFromTheRow()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['1' => '1'], null];
        $store = $this->store($sql);

        $this->assertTrue($store->existsIdentical(1, self::CONSENT_ID, 'reject_optional', [], self::VERSION));
        $this->assertFalse($store->existsIdentical(1, self::CONSENT_ID, 'reject_optional', [], self::VERSION));
    }

    public function testExistsIdenticalMovesWithTheClock()
    {
        $this->now = self::NOW + 3600;
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null];
        $this->store($sql)->existsIdentical(1, self::CONSENT_ID, 'reject_optional', [], self::VERSION);

        $this->assertStringContainsString(date('Y-m-d H:i:s', self::NOW + 3000), $sql->statements[0]);
    }

    /** @dataProvider badExistsIdenticalProvider */
    public function testExistsIdenticalRejectsBadInputBeforeAnySql($consentId, $action, array $granted, $version)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->existsIdentical(1, $consentId, $action, $granted, $version);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function badExistsIdenticalProvider()
    {
        return [
            'bad id' => ['xyz', 'accept_all', [2], self::VERSION],
            'bad action' => [self::CONSENT_ID, 'accept_some', [2], self::VERSION],
            'bad version' => [self::CONSENT_ID, 'accept_all', [2], 'zz'],
            'bad granted key' => [self::CONSENT_ID, 'accept_all', ['2'], self::VERSION],
        ];
    }

    private static function exportRows($firstId, $count, $recordedAt)
    {
        $rows = [];
        for ($id = $firstId; $id < $firstId + $count; $id++) {
            $rows[] = ['id_record' => (string) $id, 'consent_id' => self::CONSENT_ID, 'recorded_at' => $recordedAt,
                'action' => 'reject_optional', 'granted' => '', 'banner_version' => self::VERSION];
        }

        return $rows;
    }

    public function testTheExportReadsInKeysetBatchesOf5000AndJoinsThem()
    {
        $this->assertSame(5000, ScmConsentRecordStore::EXPORT_BATCH_SIZE);

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [
            self::exportRows(1, 5000, '2026-11-02 10:00:00'),
            self::exportRows(5001, 3, '2026-11-03 10:00:00'),
        ];
        $rows = $this->store($sql)->listBetween(1, '2026-11-01', '2026-11-30');

        $this->assertCount(5003, $rows);
        $this->assertSame('1', $rows[0]['id_record']);
        $this->assertSame('5003', $rows[5002]['id_record']);

        $lines = self::allLines($sql);
        $this->assertCount(2, $lines, 'a short second batch ends the loop');
        $this->assertStringEndsWith('LIMIT 5000', $lines[0]);
        $this->assertStringNotContainsString('`id_record` >', $lines[0]);
        $this->assertStringContainsString('`id_record` > 5000', $lines[1]);
        $this->assertStringEndsWith('LIMIT 5000', $lines[1]);
        $this->assertStringContainsString('ORDER BY `id_record` ASC', $lines[1]);
    }

    public function testTheExportOfExactlyTheGuardSizeIsComplete()
    {
        $sql = new FakeRowsSqlExecutor();
        for ($batch = 0; $batch < 20; $batch++) {
            $sql->fetchAllScript[] = self::exportRows($batch * 5000 + 1, 5000, '2026-11-02 10:00:00');
        }
        $sql->fetchAllScript[] = [];

        $this->assertCount(ScmConsentRecordStore::MAX_EXPORT_ROWS, $this->store($sql)->listBetween(1, '2026-11-01', '2026-11-30'));
    }

    public function testMoreRowsThanTheGuardIsAnErrorNamingTheFirstDateThatDidNotFit()
    {
        $sql = new FakeRowsSqlExecutor();
        for ($batch = 0; $batch < 20; $batch++) {
            $sql->fetchAllScript[] = self::exportRows($batch * 5000 + 1, 5000, '2026-11-05 10:00:00');
        }
        $sql->fetchAllScript[] = self::exportRows(100001, 5000, '2026-11-07 08:30:00');

        try {
            $this->store($sql)->listBetween(1, '2026-11-01', '2026-11-30');
            $this->fail('an Exception naming the date was expected, never a partial list');
        } catch (InvalidArgumentException $e) {
            $this->fail('the over-guard error is not a bad-argument error');
        } catch (Exception $e) {
            $this->assertStringContainsString('2026-11-07', $e->getMessage());
        }
    }

    public function testThePurgeJobTakesAnAtomicLockAndReleasesItInFinally()
    {
        $source = file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');
        $start  = strpos($source, 'function purgeConsentRecordsWhenDue');
        $this->assertNotFalse($start);
        $method = substr($source, $start, 3000);

        $this->assertStringContainsString("GET_LOCK('scm_cookie_purge', 0)", $method);
        $this->assertMatchesRegularExpression('/finally\s*\{[^}]*RELEASE_LOCK/s', $method);
    }

    // ---- D37 (red team abuse F4): the export streams each keyset batch instead of building every row in memory ----
    //
    // Contract assumed: streamBetween($idShop, $fromDate, $toDate, callable $writer): int. It reads keyset batches exactly like
    // listBetween() and calls $writer(array $batch) once per non-empty batch as soon as it is read, keeping no row list of its own;
    // it returns the number of rows written. The 100000-row guard and ScmConsentRecordExportTooLarge (naming the first date that
    // did not fit) stay.

    public function testStreamBetweenCallsTheWriterOncePerBatchAndKeepsNoRowList()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [
            self::exportRows(1, 5000, '2026-11-02 10:00:00'),
            self::exportRows(5001, 3, '2026-11-03 10:00:00'),
        ];
        $written = [];

        $total = $this->store($sql)->streamBetween(1, '2026-11-01', '2026-11-30', function (array $batch) use (&$written, $sql) {
            $written[] = [count($batch), count($sql->statements)];
        });

        $this->assertSame(5003, $total, 'a row count, not the rows');
        $this->assertSame([[5000, 1], [3, 2]], $written, 'the first batch is written before the second is read');
    }

    public function testStreamBetweenUsesTheSameKeysetStatementsAsListBetween()
    {
        $streamed = new FakeRowsSqlExecutor();
        $streamed->fetchAllScript = [self::exportRows(1, 5000, '2026-11-02 10:00:00'), self::exportRows(5001, 1, '2026-11-02 11:00:00')];
        $this->store($streamed)->streamBetween(1, '2026-11-01', '2026-11-30', function (array $batch) {
        });
        $listed = new FakeRowsSqlExecutor();
        $listed->fetchAllScript = [self::exportRows(1, 5000, '2026-11-02 10:00:00'), self::exportRows(5001, 1, '2026-11-02 11:00:00')];
        $this->store($listed)->listBetween(1, '2026-11-01', '2026-11-30');

        $this->assertSame(self::allLines($listed), self::allLines($streamed));
    }

    public function testStreamBetweenCallsNoWriterForAnEmptyRange()
    {
        $sql = new FakeRowsSqlExecutor();
        $calls = 0;

        $total = $this->store($sql)->streamBetween(1, '2026-11-01', '2026-11-30', function (array $batch) use (&$calls) {
            $calls++;
        });

        $this->assertSame(0, $total);
        $this->assertSame(0, $calls);
    }

    public function testStreamBetweenKeepsTheGuardAndNamesTheFirstDateThatDidNotFit()
    {
        $sql = new FakeRowsSqlExecutor();
        for ($batch = 0; $batch < 20; $batch++) {
            $sql->fetchAllScript[] = self::exportRows($batch * 5000 + 1, 5000, '2026-11-05 10:00:00');
        }
        $sql->fetchAllScript[] = self::exportRows(100001, 5000, '2026-11-07 08:30:00');

        try {
            $this->store($sql)->streamBetween(1, '2026-11-01', '2026-11-30', function (array $batch) {
            });
            $this->fail('ScmConsentRecordExportTooLarge expected');
        } catch (ScmConsentRecordExportTooLarge $e) {
            $this->assertStringContainsString('2026-11-07', $e->getMessage() . $e->firstDateNotFitting());
        }
    }

    public function testStreamBetweenRejectsABadRangeBeforeAnySql()
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->store($sql)->streamBetween(1, '2026-11-30', '2026-11-01', function (array $batch) {
            });
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function testTheExportHandlerStreamsInsteadOfRenderingAWholeList()
    {
        $source = file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');
        $start  = strpos($source, 'function exportConsentRecords');
        $method = substr($source, $start, 4000);

        $this->assertStringContainsString('streamBetween(', $method);
        $this->assertStringNotContainsString('listBetween(', $method, 'the export no longer builds the whole row array');
        $this->assertStringNotContainsString('ScmConsentCsv::render(', $method);
    }
}
