<?php
/**
 * Child process of the claim race tests: own PDO connection, waits for a shared start instant, then claims.
 * Usage: php claim_worker.php <id_order> <start_at_unix_microtime> [claim|claimPaid]
 * Prints 1 when the claim was won, 0 when it was lost. The action defaults to the purchase claim.
 */
require_once __DIR__ . '/../../../classes/ScmSqlExecutor.php';
require_once __DIR__ . '/../../../classes/ScmPurchaseLedger.php';
require_once __DIR__ . '/PdoSqlExecutor.php';

$idOrder = (int) $argv[1];
$startAt = (float) $argv[2];
$action = isset($argv[3]) ? $argv[3] : 'claim';

$ledger = new ScmPurchaseLedger(new PdoSqlExecutor(PdoSqlExecutor::connectFromEnvironment()), 'ps_scm_cookie_purchase');

while (microtime(true) < $startAt) {
    // busy wait: both workers leave this loop within microseconds of each other
}

$now = date('Y-m-d H:i:s');
$won = $action === 'claimPaid' ? $ledger->claimPaid($idOrder, $now) : $ledger->claim($idOrder, 2, 'gross_total', 49.99, $now);

echo $won ? '1' : '0';
