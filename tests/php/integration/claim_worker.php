<?php
/**
 * Child process of the claim race test: own PDO connection, waits for a shared start instant, then claims.
 * Usage: php claim_worker.php <id_order> <start_at_unix_microtime>
 * Prints 1 when the claim was won, 0 when it was lost.
 */
require_once __DIR__ . '/../../../classes/ScmSqlExecutor.php';
require_once __DIR__ . '/../../../classes/ScmPurchaseLedger.php';
require_once __DIR__ . '/PdoSqlExecutor.php';

$idOrder = (int) $argv[1];
$startAt = (float) $argv[2];

$ledger = new ScmPurchaseLedger(new PdoSqlExecutor(PdoSqlExecutor::connectFromEnvironment()), 'ps_scm_cookie_purchase');

while (microtime(true) < $startAt) {
    // busy wait: both workers leave this loop within microseconds of each other
}

echo $ledger->claim($idOrder, 2, 'gross_total', 49.99, date('Y-m-d H:i:s')) ? '1' : '0';
