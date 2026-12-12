<?php
/**
 * Contract: openspec/changes/fix-purchase-conversions-and-mobile-product-page/contract-purchase-ledger.md sections 1, 3 and 6.
 * ScmPurchaseLedger is pure PHP (PHP 7.1 syntax in production): it only talks to a ScmSqlExecutor,
 * here a fake that records the SQL and returns scripted affected rows.
 *
 * find() reads through ScmSqlExecutor::fetchRow() (contract section 7): the fake returns scripted rows.
 *
 * Assumptions where the contract is silent (kept loose on purpose):
 * - the table name may or may not be wrapped in backticks;
 * - recordView() returns false when one of its two statements fails;
 * - claim() writes the value as an unquoted number (10 may be written as 10 or 10.000000).
 */
use PHPUnit\Framework\TestCase;

final class FakeSqlExecutor implements ScmSqlExecutor
{
    /** @var string[] */
    public $statements = [];
    /** @var string[] */
    public $quoted = [];
    /** @var int[] */
    public $affectedRowsScript;
    public $affectedRowsCalls = 0;
    /** @var bool[] */
    public $executeResults;
    /** @var array[]|null[] */
    public $fetchRowScript = [];

    public function __construct(array $affectedRowsScript = [], array $executeResults = [])
    {
        $this->affectedRowsScript = $affectedRowsScript;
        $this->executeResults = $executeResults;
    }

    public function execute($sql)
    {
        $this->statements[] = $sql;

        return $this->executeResults ? array_shift($this->executeResults) : true;
    }

    public function affectedRows()
    {
        ++$this->affectedRowsCalls;

        return $this->affectedRowsScript ? array_shift($this->affectedRowsScript) : 0;
    }

    public function fetchRow($sql)
    {
        $this->statements[] = $sql;

        return $this->fetchRowScript ? array_shift($this->fetchRowScript) : null;
    }

    public function quote($value)
    {
        $this->quoted[] = $value;

        return "'" . str_replace(["\\", "'"], ["\\\\", "''"], (string) $value) . "'";
    }
}

final class ScmPurchaseLedgerTest extends TestCase
{
    const TABLE = 'ps_scm_cookie_purchase';
    const NOW = '2026-11-19 10:15:00';
    const REARM_CUTOFF = '2026-11-19 10:00:00';

    private function ledger(FakeSqlExecutor $sql)
    {
        return new ScmPurchaseLedger($sql, self::TABLE);
    }

    private static function positionOf($haystack, $needle, $last = false)
    {
        $position = $last ? strrpos($haystack, $needle) : strpos($haystack, $needle);
        self::assertNotFalse($position, 'the SQL contains ' . $needle);

        return $position;
    }

    private static function oneLine($sql)
    {
        return trim(preg_replace('/\s+/', ' ', $sql));
    }

    public function testFakeExecutorImplementsTheContractInterface()
    {
        $this->assertInstanceOf(ScmSqlExecutor::class, new FakeSqlExecutor());
    }

    public function testRecordViewInsertsIgnoringDuplicatesThenMovesLastView()
    {
        $sql = new FakeSqlExecutor();

        $result = $this->ledger($sql)->recordView(12, 'ABCDEFGHI', 7, self::NOW);

        $this->assertTrue($result);
        $this->assertCount(2, $sql->statements);
        $insert = self::oneLine($sql->statements[0]);
        $this->assertMatchesRegularExpression('/^INSERT IGNORE INTO `?' . self::TABLE . '`? /i', $insert);
        foreach (['id_order', 'order_reference', 'first_view_at', 'first_view_state', 'last_view_at'] as $column) {
            $this->assertStringContainsString($column, $insert);
        }
        $this->assertStringContainsString("'" . self::NOW . "'", $insert);
        $this->assertStringContainsString("'ABCDEFGHI'", $insert);
        $this->assertMatchesRegularExpression('/\b12\b/', $insert);
        $this->assertMatchesRegularExpression('/\b7\b/', $insert);

        $update = self::oneLine($sql->statements[1]);
        // D13: the same single UPDATE re-arms paid_checks when the previous view is older than 900 s (cutoff = NOW - 900 s),
        // and paid_checks is assigned BEFORE last_view_at because MySQL evaluates SET left to right.
        $this->assertMatchesRegularExpression(
            '/^UPDATE `?' . self::TABLE . '`? SET `?paid_checks`? ?= ?IF\( ?`?last_view_at`? ?< ?\'' . preg_quote(self::REARM_CUTOFF, '/') . '\', ?0, ?`?paid_checks`? ?\), ?`?last_view_at`? ?= ?\'' . preg_quote(self::NOW, '/') . '\' WHERE `?id_order`? ?= ?12$/i',
            $update
        );
        $this->assertStringNotContainsString('first_view_at', $update, 'the update must keep the first view');
    }

    public function testRecordViewQuotesAHostileReference()
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->recordView(3, "a'b", 1, self::NOW);

        $this->assertContains("a'b", $sql->quoted);
        $insert = $sql->statements[0];
        $this->assertStringContainsString("'a''b'", $insert);
        $this->assertStringNotContainsString("'a'b'", $insert);
    }

    public function idAndStateCastProvider()
    {
        return [
            'string id with trailing injection' => ['5; DROP TABLE x', '71', 5, 71],
            'string state with trailing injection' => ['5', '83 OR 1=1', 5, 83],
            'numeric strings' => ['21', '33', 21, 33],
            'garbage id becomes zero' => ['abc', '44', 0, 44],
        ];
    }

    /** @dataProvider idAndStateCastProvider */
    public function testRecordViewCastsIdsToInt($idOrder, $stateId, $expectedId, $expectedState)
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->recordView($idOrder, 'REF', $stateId, self::NOW);

        $all = implode("\n", $sql->statements);
        $this->assertStringNotContainsString('DROP', $all);
        $this->assertStringNotContainsString('OR 1=1', $all);
        $this->assertMatchesRegularExpression('/VALUES ?\( ?' . $expectedId . ' ?,/i', self::oneLine($sql->statements[0]));
        $this->assertMatchesRegularExpression('/WHERE `?id_order`? ?= ?' . $expectedId . '$/i', self::oneLine($sql->statements[1]));
        $this->assertMatchesRegularExpression('/\b' . $expectedState . '\b/', $sql->statements[0]);
    }

    public function failingStatementProvider()
    {
        return [
            'insert fails' => [[false, true]],
            'update fails' => [[true, false]],
            'both fail' => [[false, false]],
        ];
    }

    /** @dataProvider failingStatementProvider */
    public function testRecordViewReturnsFalseWhenAStatementFails(array $results)
    {
        $sql = new FakeSqlExecutor([], $results);

        $this->assertFalse($this->ledger($sql)->recordView(1, 'REF', 1, self::NOW));
    }

    public function testClaimIsOneConditionalUpdate()
    {
        $sql = new FakeSqlExecutor([1]);

        $this->ledger($sql)->claim(12, 2, 'gross_total', 49.99, self::NOW);

        $this->assertCount(1, $sql->statements);
        $update = self::oneLine($sql->statements[0]);
        $this->assertMatchesRegularExpression('/^UPDATE `?' . self::TABLE . '`? SET /i', $update);
        foreach (['emitted_at', 'emitted_state', 'value_basis', '`?value`? ?='] as $assignment) {
            $this->assertMatchesRegularExpression('/SET .*' . $assignment . '/i', $update);
        }
        $this->assertStringContainsString("'gross_total'", $update);
        $this->assertStringContainsString("'" . self::NOW . "'", $update);
        $this->assertMatchesRegularExpression('/WHERE `?id_order`? ?= ?12 AND `?emitted_at`? IS NULL$/i', $update);
        $this->assertSame(1, $sql->affectedRowsCalls);
    }

    public function affectedRowsProvider()
    {
        return [
            'one row changed: claim won' => [1, true],
            'no row changed: already emitted or unknown order' => [0, false],
            'two rows is impossible and not a win' => [2, false],
            'negative (driver error)' => [-1, false],
        ];
    }

    /** @dataProvider affectedRowsProvider */
    public function testClaimIsWonOnlyWhenExactlyOneRowChanged($affected, $expected)
    {
        $sql = new FakeSqlExecutor([$affected]);

        $this->assertSame($expected, $this->ledger($sql)->claim(5, 2, 'gross_total', 10, self::NOW));
    }

    public function valueProvider()
    {
        return [
            'float rounded to 6 decimals' => [12.3456789, '12\.345679'],
            'float with few decimals' => [49.99, '49\.99(0000)?'],
            'integer' => [10, '10(\.0{1,6})?'],
            'numeric string' => ['8.5', '8\.5(00000)?'],
            'zero' => [0, '0(\.0{1,6})?'],
            'hostile string is cast to a number' => ['5 OR 1=1', '5(\.0{1,6})?'],
        ];
    }

    /** @dataProvider valueProvider */
    public function testClaimWritesTheValueAsARoundedNumber($value, $numberPattern)
    {
        $sql = new FakeSqlExecutor([1]);

        $this->ledger($sql)->claim(5, 2, 'net_products', $value, self::NOW);

        $update = self::oneLine($sql->statements[0]);
        $this->assertMatchesRegularExpression('/`?value`? ?= ?' . $numberPattern . '(,| WHERE)/i', $update);
        $this->assertStringNotContainsString('OR 1=1', $update);
        $this->assertStringContainsString("'net_products'", $update);
    }

    public function testClaimCastsOrderAndStateToInt()
    {
        $sql = new FakeSqlExecutor([0]);

        $this->ledger($sql)->claim('9; DROP TABLE x', '4 OR 1=1', 'gross_total', 1, self::NOW);

        $update = self::oneLine($sql->statements[0]);
        $this->assertStringNotContainsString('DROP', $update);
        $this->assertStringNotContainsString('OR 1=1', $update);
        $this->assertMatchesRegularExpression('/WHERE `?id_order`? ?= ?9 AND/i', $update);
        $this->assertMatchesRegularExpression('/`?emitted_state`? ?= ?4,/i', $update);
    }

    public function invalidBasisProvider()
    {
        return [
            'unknown word' => ['foo'],
            'empty' => [''],
            'null' => [null],
            'wrong case' => ['GROSS_TOTAL'],
            'padded' => [' gross_total'],
            'injection' => ["net_products'; DROP TABLE x; --"],
            'integer' => [1],
        ];
    }

    /** @dataProvider invalidBasisProvider */
    public function testClaimRejectsAnInvalidValueBasisWithoutTouchingTheDatabase($basis)
    {
        $sql = new FakeSqlExecutor([1]);

        try {
            $this->ledger($sql)->claim(5, 2, $basis, 10, self::NOW);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function testBothContractedBasesAreAccepted()
    {
        foreach (['net_products', 'gross_total'] as $basis) {
            $sql = new FakeSqlExecutor([1]);
            $this->assertTrue($this->ledger($sql)->claim(5, 2, $basis, 10, self::NOW));
        }
    }

    public function testFindReturnsTheRowFromTheExecutor()
    {
        $row = ['id_order' => '12', 'order_reference' => 'ABCDEFGHI', 'emitted_at' => null];
        $sql = new FakeSqlExecutor();
        $sql->fetchRowScript = [$row];

        $this->assertSame($row, $this->ledger($sql)->find(12));

        $this->assertCount(1, $sql->statements);
        $select = self::oneLine($sql->statements[0]);
        $this->assertMatchesRegularExpression('/^SELECT .* FROM `?' . self::TABLE . '`? WHERE `?id_order`? ?= ?12$/i', $select);
    }

    public function testFindReturnsNullWhenThereIsNoRow()
    {
        $this->assertNull($this->ledger(new FakeSqlExecutor())->find(99));
    }

    public function testFindCastsTheIdToInt()
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->find('5 OR 1=1');

        $this->assertStringNotContainsString('OR 1=1', $sql->statements[0]);
        $this->assertMatchesRegularExpression('/WHERE `?id_order`? ?= ?5$/i', self::oneLine($sql->statements[0]));
    }

    /* Payment-complete conversion (openspec add-ads-payment-complete-conversion, design D4). */

    public function testMaxPaidChecksIsSixty()
    {
        $this->assertSame(60, ScmPurchaseLedger::MAX_PAID_CHECKS);
    }

    public function testCountPaidCheckIsOneConditionalIncrement()
    {
        $sql = new FakeSqlExecutor([1]);

        $this->ledger($sql)->countPaidCheck(12, ScmPurchaseLedger::MAX_PAID_CHECKS);

        $this->assertCount(1, $sql->statements);
        $update = self::oneLine($sql->statements[0]);
        $this->assertMatchesRegularExpression('/^UPDATE `?' . self::TABLE . '`? SET `?paid_checks`? ?= ?`?paid_checks`? ?\+ ?1 WHERE `?id_order`? ?= ?12 AND `?paid_checks`? ?< ?60$/i', $update);
        $this->assertSame(1, $sql->affectedRowsCalls);
    }

    public function paidCheckAffectedRowsProvider()
    {
        return [
            'one row changed: the check is counted' => [1, true],
            'no row changed: cap reached or unknown order' => [0, false],
            'two rows is impossible and not a win' => [2, false],
            'negative (driver error)' => [-1, false],
        ];
    }

    /** @dataProvider paidCheckAffectedRowsProvider */
    public function testCountPaidCheckIsTrueOnlyWhenExactlyOneRowChanged($affected, $expected)
    {
        $sql = new FakeSqlExecutor([$affected]);

        $this->assertSame($expected, $this->ledger($sql)->countPaidCheck(5, 60));
    }

    public function testCountPaidCheckReturnsFalseWhenTheStatementFails()
    {
        $sql = new FakeSqlExecutor([1], [false]);

        $this->assertFalse($this->ledger($sql)->countPaidCheck(5, 60));
    }

    public function testCountPaidCheckUsesTheGivenMaximumAsAnInteger()
    {
        $sql = new FakeSqlExecutor([1]);

        $this->ledger($sql)->countPaidCheck('9; DROP TABLE x', '3 OR 1=1');

        $update = self::oneLine($sql->statements[0]);
        $this->assertStringNotContainsString('DROP', $update);
        $this->assertStringNotContainsString('OR 1=1', $update);
        $this->assertMatchesRegularExpression('/WHERE `?id_order`? ?= ?9 AND `?paid_checks`? ?< ?3$/i', $update);
    }

    public function testClaimPaidIsOneConditionalUpdateOnPaidEmittedAt()
    {
        $sql = new FakeSqlExecutor([1]);

        $this->ledger($sql)->claimPaid(12, self::NOW);

        $this->assertCount(1, $sql->statements);
        $update = self::oneLine($sql->statements[0]);
        $this->assertMatchesRegularExpression('/^UPDATE `?' . self::TABLE . '`? SET `?paid_emitted_at`? ?= ?\'' . preg_quote(self::NOW, '/') . '\' WHERE `?id_order`? ?= ?12 AND `?paid_emitted_at`? IS NULL$/i', $update);
        $this->assertSame(1, $sql->affectedRowsCalls);
    }

    /** M22e (audit F4): a second paid claim changes no row, so the caller gets false and sends nothing. */
    public function testASecondPaidClaimOfTheSameOrderIsLost()
    {
        $sql = new FakeSqlExecutor([1, 0]);
        $ledger = $this->ledger($sql);

        $this->assertTrue($ledger->claimPaid(12, self::NOW), 'the first claim wins');
        $this->assertFalse($ledger->claimPaid(12, self::NOW), 'the second changes no row (paid_emitted_at is no longer NULL)');
        $this->assertCount(2, $sql->statements);
        $this->assertStringContainsString('paid_emitted_at` IS NULL', $sql->statements[1]);
    }

    public function testClaimPaidLeavesThePurchaseClaimColumnsAlone()
    {
        $sql = new FakeSqlExecutor([1]);

        $this->ledger($sql)->claimPaid(12, self::NOW);

        $this->assertDoesNotMatchRegularExpression('/`?emitted_at`? ?=|emitted_state|value_basis|`?value`? ?=/i', str_replace('paid_emitted_at', '', $sql->statements[0]));
    }

    /** @dataProvider affectedRowsProvider */
    public function testClaimPaidIsWonOnlyWhenExactlyOneRowChanged($affected, $expected)
    {
        $sql = new FakeSqlExecutor([$affected]);

        $this->assertSame($expected, $this->ledger($sql)->claimPaid(5, self::NOW));
    }

    public function testClaimPaidQuotesTheTimestampAndCastsTheId()
    {
        $sql = new FakeSqlExecutor([0]);

        $this->ledger($sql)->claimPaid('9; DROP TABLE x', "2026-11-19' OR '1'='1");

        $update = self::oneLine($sql->statements[0]);
        $this->assertStringNotContainsString('DROP', $update);
        $this->assertStringContainsString("'2026-11-19'' OR ''1''=''1'", $update);
        $this->assertMatchesRegularExpression('/WHERE `?id_order`? ?= ?9 AND/i', $update);
    }

    public function testPurchaseTableSqlDeclaresThePaidColumns()
    {
        $source = file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');
        $this->assertSame(1, preg_match('/function purchaseTableSql\(\).*?DEFAULT CHARSET/s', $source, $match));

        $this->assertMatchesRegularExpression('/`paid_emitted_at`\s+DATETIME NULL DEFAULT NULL/', $match[0]);
        $this->assertMatchesRegularExpression('/`paid_checks`\s+INT UNSIGNED NOT NULL DEFAULT 0/', $match[0]);
    }

    /* harden-privacy-and-consent-register: D12 (retention, deletion by orders) and D13 (re-armed payment-check cap). */

    public function testTheRetentionBatchIsOneThousandRowsAndTheRearmWindowIsTheTokenLifetime()
    {
        $this->assertSame(1000, ScmPurchaseLedger::PURGE_BATCH_SIZE);
        $this->assertSame(900, ScmPurchaseLedger::PAID_CHECK_REARM_SECONDS);
    }

    public function rearmCutoffProvider()
    {
        return [
            'same day' => ['2026-11-19 10:15:00', '2026-11-19 10:00:00'],
            'across midnight' => ['2026-11-19 00:05:00', '2026-11-18 23:50:00'],
            'across a year end' => ['2027-01-01 00:00:00', '2026-12-31 23:45:00'],
        ];
    }

    /** @dataProvider rearmCutoffProvider */
    public function testRecordViewRearmsOnlyWhenThePreviousViewIsOlderThanNineHundredSeconds($now, $cutoff)
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->recordView(12, 'REF', 7, $now);

        $update = self::oneLine($sql->statements[1]);
        $this->assertMatchesRegularExpression('/`?last_view_at`? ?< ?\'' . preg_quote($cutoff, '/') . '\'/', $update);
        $this->assertContains($cutoff, $sql->quoted);
    }

    public function testRecordViewAssignsPaidChecksBeforeLastViewAt()
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->recordView(12, 'REF', 7, self::NOW);

        $update = $sql->statements[1];
        $assignments = substr($update, strpos($update, ' SET '));
        $this->assertStringContainsString('paid_checks', $assignments, 'the single UPDATE re-arms the cap');
        $this->assertLessThan(
            self::positionOf($assignments, 'last_view_at', true),
            self::positionOf($assignments, 'paid_checks'),
            'MySQL evaluates SET left to right: assigning last_view_at first would compare the new value and never re-arm'
        );
    }

    public function testRecordViewDoesNotResetThePaidClaimOrTheFirstView()
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->recordView(12, 'REF', 7, self::NOW);

        $this->assertDoesNotMatchRegularExpression('/paid_emitted_at|emitted_at|first_view/i', $sql->statements[1]);
    }

    public function testRecordViewRunsExactlyTwoStatements()
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->recordView(12, 'REF', 7, self::NOW);

        $this->assertCount(2, $sql->statements);
    }

    public function testPurgeOlderThanIsOneBoundedDelete()
    {
        $sql = new FakeSqlExecutor([1000]);

        $deleted = $this->ledger($sql)->purgeOlderThan('2026-08-21 10:15:00');

        $this->assertSame(1000, $deleted);
        $this->assertCount(1, $sql->statements);
        $this->assertMatchesRegularExpression(
            '/^DELETE FROM `?' . self::TABLE . '`? WHERE `?first_view_at`? ?< ?\'2026-08-21 10:15:00\' LIMIT 1000$/i',
            self::oneLine($sql->statements[0])
        );
    }

    public function purgeAffectedRowsProvider()
    {
        return [
            'nothing old' => [0, 0],
            'some' => [37, 37],
            'a full batch' => [1000, 1000],
        ];
    }

    /** @dataProvider purgeAffectedRowsProvider */
    public function testPurgeOlderThanReturnsTheNumberOfDeletedRows($affected, $expected)
    {
        $this->assertSame($expected, $this->ledger(new FakeSqlExecutor([$affected]))->purgeOlderThan(self::NOW));
    }

    public function testPurgeOlderThanReturnsFalseWhenTheStatementFails()
    {
        $this->assertFalse($this->ledger(new FakeSqlExecutor([5], [false]))->purgeOlderThan(self::NOW));
    }

    public function testPurgeOlderThanQuotesTheCutoff()
    {
        $sql = new FakeSqlExecutor([0]);

        $this->ledger($sql)->purgeOlderThan("2026-01-01' OR '1'='1");

        $this->assertStringContainsString("'2026-01-01'' OR ''1''=''1'", $sql->statements[0]);
        $this->assertStringContainsString('LIMIT 1000', $sql->statements[0]);
    }

    public function testPurgeOlderThanAgesByTheFirstViewNotTheLastView()
    {
        $sql = new FakeSqlExecutor([0]);

        $this->ledger($sql)->purgeOlderThan(self::NOW);

        $this->assertStringContainsString('first_view_at', $sql->statements[0]);
        $this->assertStringNotContainsString('last_view_at', $sql->statements[0]);
    }

    public function testDeleteForOrdersWithNoIdsRunsNoSql()
    {
        $sql = new FakeSqlExecutor();

        $this->assertTrue($this->ledger($sql)->deleteForOrders([]));
        $this->assertSame([], $sql->statements);
    }

    public function testDeleteForOrdersWithOnlyInvalidIdsRunsNoSql()
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->deleteForOrders(['abc', 0, -4, null, '']);

        $this->assertSame([], $sql->statements, 'a DELETE with an empty IN () list would be a syntax error, one with 0 deletes nothing');
    }

    public function testDeleteForOrdersDeletesExactlyTheGivenOrders()
    {
        $sql = new FakeSqlExecutor();

        $result = $this->ledger($sql)->deleteForOrders([12, '15', 12]);

        $this->assertTrue($result);
        $this->assertCount(1, $sql->statements);
        $this->assertMatchesRegularExpression('/^DELETE FROM `?' . self::TABLE . '`? WHERE `?id_order`? IN ?\( ?12, ?15 ?\)$/i', self::oneLine($sql->statements[0]));
    }

    public function testDeleteForOrdersCastsEveryIdToInt()
    {
        $sql = new FakeSqlExecutor();

        $this->ledger($sql)->deleteForOrders(['5; DROP TABLE x', '7 OR 1=1', 9]);

        $statement = self::oneLine($sql->statements[0]);
        $this->assertStringNotContainsString('DROP', $statement);
        $this->assertStringNotContainsString('OR 1=1', $statement);
        $this->assertMatchesRegularExpression('/IN ?\( ?5, ?7, ?9 ?\)$/', $statement);
    }

    public function testDeleteForOrdersReturnsFalseWhenTheStatementFails()
    {
        $this->assertFalse($this->ledger(new FakeSqlExecutor([], [false]))->deleteForOrders([3]));
    }

    public function testLedgerIsFinal()
    {
        $this->assertTrue((new ReflectionClass(ScmPurchaseLedger::class))->isFinal());
    }
}
