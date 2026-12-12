<?php
/**
 * PHPUnit bootstrap: the gate, the purchase ledger and the consent-record classes are pure PHP, so no PrestaShop is loaded.
 *
 * Red phase of add-consent-records: the new class files do not exist yet. Each one is loaded when present, so a missing
 * class fails its own tests ("class not found") and does not stop the whole suite. The fakes implement the new interfaces,
 * so they are loaded only once those interfaces exist.
 */
require_once __DIR__ . '/../../classes/ScmPurchaseStateGate.php';
require_once __DIR__ . '/../../classes/ScmSqlExecutor.php';
require_once __DIR__ . '/../../classes/ScmPurchaseLedger.php';

foreach ([
    'ScmSqlRowsExecutor',
    'ScmSettings',
    'ScmConsentRecordStore',
    'ScmBannerFingerprint',
    'ScmBannerVersionStore',
    'ScmClientKey',
    'ScmClientAddress',
    'ScmDailyRateKey',
    'ScmRateLimiter',
    'ScmConsentIdSigner',
    'ScmNewIdBudget',
    'ScmConsentRecordDecision',
    'ScmConsentRecordExportTooLarge',
    'ScmConsentRecordOutcome',
    'ScmConsentRecordFlow',
    'ScmConsentCsv',
    'ScmSameOriginPolicy',
    'ScmConsentRecordRequest',
    'ScmPurchaseValue',
    'ScmBinaryFlag',
    'ScmCookielessNotice',
    'ScmAdminToken',
    'ScmPrestaShop9TokenCheck',
    'ScmPrivacyUrl',
    'ScmPurchaseEmission',
    'ScmPaymentStatusDecision',
] as $scmConsentClass) {
    $scmConsentFile = __DIR__ . '/../../classes/' . $scmConsentClass . '.php';
    if (is_file($scmConsentFile)) {
        require_once $scmConsentFile;
    }
}

if (interface_exists('ScmSqlRowsExecutor', false)) {
    require_once __DIR__ . '/support/FakeRowsSqlExecutor.php';
}
if (interface_exists('ScmSettings', false)) {
    require_once __DIR__ . '/support/FakeSettings.php';
}
