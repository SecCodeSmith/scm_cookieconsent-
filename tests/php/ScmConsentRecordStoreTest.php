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
        $this->assertStringContainsString('ORDER BY `recorded_at` ASC, `id_record` ASC', $statement);
        $this->assertStringEndsWith('LIMIT 100000', $statement);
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
        $sql = new FakeRowsSqlExecutor([1000, 1000, 400]);
        $total = $this->store($sql)->purgeExpired(1, 24);

        $this->assertSame(2400, $total);
        $cutoff = date('Y-m-d H:i:s', strtotime('-24 months', self::NOW));
        $this->assertSame(array_fill(0, 3, $this->purgeStatement(1, $cutoff)), self::allLines($sql));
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

    public function testPurgeExpiredStopsAfter20Batches()
    {
        $sql = new FakeRowsSqlExecutor(array_fill(0, 25, 1000));

        $this->assertSame(20000, $this->store($sql)->purgeExpired(1, 24));
        $this->assertCount(20, $sql->statements);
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
        $this->assertSame(20, ScmConsentRecordStore::MAX_PURGE_BATCHES_PER_RUN);
        $this->assertSame(3600, ScmConsentRecordStore::PURGE_INTERVAL_SECONDS);
        $this->assertSame(13, ScmConsentRecordStore::MIN_RETENTION_MONTHS);
        $this->assertSame(72, ScmConsentRecordStore::MAX_RETENTION_MONTHS);
        $this->assertSame(24, ScmConsentRecordStore::DEFAULT_RETENTION_MONTHS);
        $this->assertSame(366, ScmConsentRecordStore::MAX_EXPORT_DAYS);
        $this->assertSame(100000, ScmConsentRecordStore::MAX_EXPORT_ROWS);
    }
}
