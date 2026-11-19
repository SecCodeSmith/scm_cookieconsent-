<?php
/**
 * PHPUnit bootstrap: the gate and the purchase ledger are pure PHP, so no PrestaShop is loaded.
 * The class files do not exist until the payment guard and the purchase ledger are implemented (red phase).
 */
require_once __DIR__ . '/../../classes/ScmPurchaseStateGate.php';
require_once __DIR__ . '/../../classes/ScmSqlExecutor.php';
require_once __DIR__ . '/../../classes/ScmPurchaseLedger.php';
