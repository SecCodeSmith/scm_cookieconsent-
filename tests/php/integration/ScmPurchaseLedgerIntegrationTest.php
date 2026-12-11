<?php
/**
 * Contract: contract-purchase-ledger.md section 6 "PHPUnit (integration)".
 * Runs against a real MariaDB (tests/php/integration/run.sh starts mariadb:11 as container scmcc-guard-ledger-db).
 * The table is created from the contract's section 1 definition, so the suite does not depend on the module installer.
 *
 * Race approach: PHP has no threads and pcntl is not in the stock image, so every round starts two
 * independent PHP processes (claim_worker.php), each with its own PDO connection. Both connect first, then
 * spin until the same wall-clock instant, so their UPDATE statements reach the server together.
 * The invariant (exactly one winner, one row) must hold for every round, whatever the interleaving.
 *
 * Assertions read the table through PDO; find() is checked against that read.
 */
use PHPUnit\Framework\TestCase;

require_once __DIR__ . '/PdoSqlExecutor.php';

final class ScmPurchaseLedgerIntegrationTest extends TestCase
{
    const TABLE = 'ps_scm_cookie_purchase';
    const RACE_ROUNDS = 8;
    const WORKER_START_DELAY_SECONDS = 1.5;

    /** @var PDO */
    private $pdo;
    /** @var ScmPurchaseLedger */
    private $ledger;

    protected function setUp(): void
    {
        $this->pdo = PdoSqlExecutor::connectFromEnvironment();
        $this->pdo->exec('DROP TABLE IF EXISTS ' . self::TABLE);
        $this->pdo->exec('CREATE TABLE ' . self::TABLE . ' (
            `id_order` INT UNSIGNED NOT NULL,
            `order_reference` VARCHAR(32) NOT NULL,
            `first_view_at` DATETIME NOT NULL,
            `first_view_state` INT UNSIGNED NOT NULL,
            `last_view_at` DATETIME NOT NULL,
            `emitted_at` DATETIME NULL DEFAULT NULL,
            `emitted_state` INT UNSIGNED NULL DEFAULT NULL,
            `value_basis` VARCHAR(16) NULL DEFAULT NULL,
            `value` DECIMAL(20,6) NULL DEFAULT NULL,
            `diagnostic_at` DATETIME NULL DEFAULT NULL,
            `paid_emitted_at` DATETIME NULL DEFAULT NULL,
            `paid_checks` INT UNSIGNED NOT NULL DEFAULT 0,
            PRIMARY KEY (`id_order`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4');
        $this->ledger = new ScmPurchaseLedger(new PdoSqlExecutor($this->pdo), self::TABLE);
    }

    protected function tearDown(): void
    {
        $this->pdo->exec('DROP TABLE IF EXISTS ' . self::TABLE);
    }

    private function row($idOrder)
    {
        $statement = $this->pdo->prepare('SELECT * FROM ' . self::TABLE . ' WHERE id_order = ?');
        $statement->execute([$idOrder]);

        return $statement->fetch(PDO::FETCH_ASSOC);
    }

    private function rowCount()
    {
        return (int) $this->pdo->query('SELECT COUNT(*) FROM ' . self::TABLE)->fetchColumn();
    }

    /** Starts both workers, returns their outputs once both have finished. */
    private function raceTwoWorkers($idOrder, $action = 'claim')
    {
        $startAt = microtime(true) + self::WORKER_START_DELAY_SECONDS;
        $command = [PHP_BINARY, __DIR__ . '/claim_worker.php', (string) $idOrder, sprintf('%.6F', $startAt), $action];
        $workers = [];
        for ($i = 0; $i < 2; ++$i) {
            $process = proc_open($command, [1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
            $this->assertIsResource($process, 'worker ' . $i . ' started');
            $workers[] = [$process, $pipes];
        }

        $results = [];
        foreach ($workers as list($process, $pipes)) {
            $output = stream_get_contents($pipes[1]);
            $errors = stream_get_contents($pipes[2]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            $exitCode = proc_close($process);
            $this->assertSame(0, $exitCode, 'worker failed: ' . $errors);
            $results[] = $output;
        }

        return $results;
    }

    public function testConcurrentClaimsFromTwoConnectionsHaveExactlyOneWinner()
    {
        for ($round = 1; $round <= self::RACE_ROUNDS; ++$round) {
            $idOrder = 1000 + $round;
            $this->assertTrue($this->ledger->recordView($idOrder, 'RACE' . $round, 2, '2026-11-19 10:00:00'));

            $results = $this->raceTwoWorkers($idOrder);

            sort($results);
            $this->assertSame(['0', '1'], $results, 'round ' . $round . ': exactly one claim wins');
            $row = $this->row($idOrder);
            $this->assertNotNull($row['emitted_at'], 'round ' . $round);
            $this->assertSame('gross_total', $row['value_basis']);
        }
        $this->assertSame(self::RACE_ROUNDS, $this->rowCount(), 'one row per order');
    }

    /* Payment-complete conversion (openspec add-ads-payment-complete-conversion, design D4). */

    public function testConcurrentPaidClaimsFromTwoConnectionsHaveExactlyOneWinner()
    {
        for ($round = 1; $round <= self::RACE_ROUNDS; ++$round) {
            $idOrder = 2000 + $round;
            $this->assertTrue($this->ledger->recordView($idOrder, 'PAID' . $round, 2, '2026-11-19 10:00:00'));

            $results = $this->raceTwoWorkers($idOrder, 'claimPaid');

            sort($results);
            $this->assertSame(['0', '1'], $results, 'round ' . $round . ': exactly one paid claim wins');
            $this->assertNotNull($this->row($idOrder)['paid_emitted_at'], 'round ' . $round);
        }
        $this->assertSame(self::RACE_ROUNDS, $this->rowCount(), 'one row per order');
    }

    public function testPaidClaimSucceedsOnceAndKeepsTheFirstTimestamp()
    {
        $this->ledger->recordView(30, 'PAIDREF', 2, '2026-11-19 10:00:00');

        $this->assertTrue($this->ledger->claimPaid(30, '2026-11-19 10:05:00'));
        $this->assertFalse($this->ledger->claimPaid(30, '2026-11-19 10:06:00'));

        $this->assertSame('2026-11-19 10:05:00', $this->row(30)['paid_emitted_at']);
    }

    public function testPaidClaimWithoutARowIsLost()
    {
        $this->assertFalse($this->ledger->claimPaid(404, '2026-11-19 10:00:00'));
        $this->assertSame(0, $this->rowCount());
    }

    public function testPaidClaimAndPurchaseClaimAreIndependent()
    {
        $this->ledger->recordView(31, 'BOTHREF', 2, '2026-11-19 10:00:00');
        $this->assertTrue($this->ledger->claim(31, 2, 'gross_total', 20, '2026-11-19 10:01:00'));
        $before = $this->row(31);

        $this->assertTrue($this->ledger->claimPaid(31, '2026-11-19 10:02:00'));

        $after = $this->row(31);
        foreach (['emitted_at', 'emitted_state', 'value_basis', 'value', 'first_view_at', 'first_view_state'] as $column) {
            $this->assertSame($before[$column], $after[$column], $column . ' is untouched by the paid claim');
        }
        $this->assertSame('2026-11-19 10:02:00', $after['paid_emitted_at']);
    }

    public function testPurchaseClaimLeavesThePaidColumnsUntouched()
    {
        $this->ledger->recordView(32, 'ONLYBUY', 2, '2026-11-19 10:00:00');

        $this->assertTrue($this->ledger->claim(32, 2, 'gross_total', 20, '2026-11-19 10:01:00'));

        $row = $this->row(32);
        $this->assertNull($row['paid_emitted_at']);
        $this->assertSame('0', $row['paid_checks']);
    }

    public function testPaidCheckCounterStopsAtTheMaximum()
    {
        $this->ledger->recordView(33, 'CAPREF', 2, '2026-11-19 10:00:00');

        for ($check = 1; $check <= ScmPurchaseLedger::MAX_PAID_CHECKS; ++$check) {
            $this->assertTrue($this->ledger->countPaidCheck(33, ScmPurchaseLedger::MAX_PAID_CHECKS), 'check ' . $check);
        }
        $this->assertFalse($this->ledger->countPaidCheck(33, ScmPurchaseLedger::MAX_PAID_CHECKS), 'the 61st check is refused');
        $this->assertFalse($this->ledger->countPaidCheck(33, ScmPurchaseLedger::MAX_PAID_CHECKS), 'and stays refused');
        $this->assertSame('60', $this->row(33)['paid_checks']);
    }

    public function testPaidCheckCounterHonoursASmallerMaximum()
    {
        $this->ledger->recordView(34, 'SMALLREF', 2, '2026-11-19 10:00:00');

        $this->assertTrue($this->ledger->countPaidCheck(34, 2));
        $this->assertTrue($this->ledger->countPaidCheck(34, 2));
        $this->assertFalse($this->ledger->countPaidCheck(34, 2));
        $this->assertSame('2', $this->row(34)['paid_checks']);
    }

    public function testPaidCheckWithoutARowIsRefused()
    {
        $this->assertFalse($this->ledger->countPaidCheck(404, ScmPurchaseLedger::MAX_PAID_CHECKS));
        $this->assertSame(0, $this->rowCount());
    }

    public function testPaidChecksOfOneOrderDoNotCountForAnother()
    {
        $this->ledger->recordView(35, 'ONE', 2, '2026-11-19 10:00:00');
        $this->ledger->recordView(36, 'TWO', 2, '2026-11-19 10:00:00');

        $this->ledger->countPaidCheck(35, 1);

        $this->assertFalse($this->ledger->countPaidCheck(35, 1));
        $this->assertTrue($this->ledger->countPaidCheck(36, 1));
    }

    public function testRecordViewTwiceKeepsTheFirstViewAndMovesTheLastView()
    {
        $this->assertTrue($this->ledger->recordView(7, 'FIRSTREF', 3, '2026-11-19 10:00:00'));
        $this->assertTrue($this->ledger->recordView(7, 'OTHERREF', 9, '2026-11-19 11:30:00'));

        $row = $this->row(7);
        $this->assertSame(1, $this->rowCount());
        $this->assertSame('2026-11-19 10:00:00', $row['first_view_at']);
        $this->assertSame('3', $row['first_view_state']);
        $this->assertSame('FIRSTREF', $row['order_reference']);
        $this->assertSame('2026-11-19 11:30:00', $row['last_view_at']);
        $this->assertNull($row['emitted_at']);
    }

    public function testRecordViewStoresAHostileReferenceVerbatim()
    {
        $this->assertTrue($this->ledger->recordView(8, "a'b\\", 1, '2026-11-19 10:00:00'));

        $this->assertSame("a'b\\", $this->row(8)['order_reference']);
        $this->assertSame(1, $this->rowCount());
    }

    public function testHeldOrderIsClaimedOnceAfterItBecomesPaid()
    {
        $this->ledger->recordView(9, 'HELDREF', 5, '2026-11-19 10:00:00');
        $held = $this->row(9);
        $this->assertNull($held['emitted_at']);
        $this->assertSame('5', $held['first_view_state']);

        $this->ledger->recordView(9, 'HELDREF', 2, '2026-11-19 10:05:00');
        $this->assertTrue($this->ledger->claim(9, 2, 'gross_total', 49.99, '2026-11-19 10:05:00'));
        $this->assertFalse($this->ledger->claim(9, 2, 'gross_total', 49.99, '2026-11-19 10:06:00'), 'second claim loses');

        $row = $this->row(9);
        $this->assertSame('2026-11-19 10:05:00', $row['emitted_at']);
        $this->assertSame('2', $row['emitted_state']);
        $this->assertSame('5', $row['first_view_state'], 'the first view state is kept');
        $this->assertSame('gross_total', $row['value_basis']);
        $this->assertSame('49.990000', $row['value']);
        $this->assertSame(1, $this->rowCount());
        $this->assertSame($row, $this->ledger->find(9), 'find() returns the claimed row');
        $this->assertNull($this->ledger->find(10));
    }

    public function testClaimWithoutARowIsLost()
    {
        $this->assertFalse($this->ledger->claim(404, 2, 'gross_total', 1, '2026-11-19 10:00:00'));
        $this->assertSame(0, $this->rowCount());
    }

    public function testRecordViewAfterEmissionDoesNotReopenTheClaim()
    {
        $this->ledger->recordView(10, 'DONEREF', 2, '2026-11-19 10:00:00');
        $this->assertTrue($this->ledger->claim(10, 2, 'gross_total', 5, '2026-11-19 10:00:00'));

        $this->ledger->recordView(10, 'DONEREF', 2, '2026-11-19 12:00:00');

        $this->assertFalse($this->ledger->claim(10, 2, 'gross_total', 5, '2026-11-19 12:00:00'));
        $row = $this->row(10);
        $this->assertSame('2026-11-19 10:00:00', $row['emitted_at']);
        $this->assertSame('2026-11-19 12:00:00', $row['last_view_at']);
    }

    /* harden-privacy-and-consent-register D12, D13: needs a real MariaDB (the SET is evaluated left to right). */

    private function insertRow($idOrder, $firstViewAt, $lastViewAt, $paidChecks = 0)
    {
        $statement = $this->pdo->prepare(
            'INSERT INTO ' . self::TABLE . ' (id_order, order_reference, first_view_at, first_view_state, last_view_at, paid_checks) VALUES (?, ?, ?, 2, ?, ?)'
        );
        $statement->execute([$idOrder, 'REF' . $idOrder, $firstViewAt, $lastViewAt, $paidChecks]);
    }

    public function viewGapProvider()
    {
        return [
            'view 899 s after the last one keeps the count' => ['2026-11-19 10:00:01', 60, 60],
            'view exactly 900 s after the last one keeps the count' => ['2026-11-19 10:00:00', 60, 60],
            'view 901 s after the last one re-arms the cap' => ['2026-11-19 09:59:59', 60, 0],
            'view a day later re-arms the cap' => ['2026-11-18 10:15:00', 17, 0],
            'a first view with nothing counted stays zero' => ['2026-11-18 10:15:00', 0, 0],
        ];
    }

    /** @dataProvider viewGapProvider */
    public function testRecordViewRearmsThePaidCheckCapOnlyAfterNineHundredSeconds($previousView, $paidChecks, $expectedPaidChecks)
    {
        $this->insertRow(21, '2026-11-18 09:00:00', $previousView, $paidChecks);

        $this->assertTrue($this->ledger->recordView(21, 'REF21', 2, '2026-11-19 10:15:00'));

        $row = $this->row(21);
        $this->assertSame($expectedPaidChecks, (int) $row['paid_checks']);
        $this->assertSame('2026-11-19 10:15:00', $row['last_view_at'], 'the last view moves in every case');
        $this->assertSame('2026-11-18 09:00:00', $row['first_view_at']);
    }

    public function testReloadsInsideTheWindowNeverResetTheCap()
    {
        $this->insertRow(22, '2026-11-19 10:00:00', '2026-11-19 10:00:00', 60);

        foreach (['10:05:00', '10:10:00', '10:14:59', '10:29:59'] as $time) {
            $this->ledger->recordView(22, 'REF22', 2, '2026-11-19 ' . $time);
        }

        $this->assertSame(60, (int) $this->row(22)['paid_checks'], 'every reload came less than 900 s after the one before');
    }

    public function testARearmedCapAllowsAFreshSixtyChecks()
    {
        $this->insertRow(23, '2026-11-19 09:00:00', '2026-11-19 09:05:00', 60);
        $this->assertFalse($this->ledger->countPaidCheck(23, ScmPurchaseLedger::MAX_PAID_CHECKS), 'cap reached');

        $this->ledger->recordView(23, 'REF23', 2, '2026-11-19 11:00:00');

        $this->assertTrue($this->ledger->countPaidCheck(23, ScmPurchaseLedger::MAX_PAID_CHECKS));
        $this->assertSame(1, (int) $this->row(23)['paid_checks']);
    }

    public function testPurgeDeletesOnlyRowsFirstViewedBeforeTheCutoff()
    {
        $this->insertRow(31, '2026-08-01 10:00:00', '2026-11-19 10:00:00');
        $this->insertRow(32, '2026-08-21 10:14:59', '2026-08-21 10:14:59');
        $this->insertRow(33, '2026-08-21 10:15:00', '2026-08-21 10:15:00');
        $this->insertRow(34, '2026-11-19 10:00:00', '2026-11-19 10:00:00');

        $deleted = $this->ledger->purgeOlderThan('2026-08-21 10:15:00');

        $this->assertSame(2, $deleted);
        $this->assertNull($this->ledger->find(31), 'aged by the first view, even though it was viewed again later');
        $this->assertNull($this->ledger->find(32));
        $this->assertNotNull($this->ledger->find(33), 'the cutoff itself is kept');
        $this->assertNotNull($this->ledger->find(34));
    }

    public function testPurgeStopsAfterOneThousandRows()
    {
        $this->pdo->exec('INSERT INTO ' . self::TABLE . ' (id_order, order_reference, first_view_at, first_view_state, last_view_at) SELECT seq, CONCAT("R", seq), "2026-01-01 00:00:00", 2, "2026-01-01 00:00:00" FROM seq_1_to_1200');

        $this->assertSame(1000, $this->ledger->purgeOlderThan('2026-06-01 00:00:00'));
        $this->assertSame(200, $this->rowCount());
        $this->assertSame(200, $this->ledger->purgeOlderThan('2026-06-01 00:00:00'), 'the next run drains the rest');
        $this->assertSame(0, $this->rowCount());
    }

    public function testDeleteForOrdersDeletesOnlyTheGivenOrders()
    {
        $this->insertRow(41, '2026-11-19 10:00:00', '2026-11-19 10:00:00');
        $this->insertRow(42, '2026-11-19 10:00:00', '2026-11-19 10:00:00');
        $this->insertRow(43, '2026-11-19 10:00:00', '2026-11-19 10:00:00');

        $this->assertTrue($this->ledger->deleteForOrders([41, '43']));

        $this->assertNull($this->ledger->find(41));
        $this->assertNotNull($this->ledger->find(42), 'another customer\'s order stays');
        $this->assertNull($this->ledger->find(43));
    }

    public function testDeleteForOrdersWithNoOrdersDeletesNothing()
    {
        $this->insertRow(44, '2026-11-19 10:00:00', '2026-11-19 10:00:00');

        $this->assertTrue($this->ledger->deleteForOrders([]));
        $this->assertSame(1, $this->rowCount());
    }
}
