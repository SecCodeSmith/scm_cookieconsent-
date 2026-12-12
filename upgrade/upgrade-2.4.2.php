<?php
/**
 * scm_cookieconsent — upgrade to 2.4.2
 *
 * Creates the consent-id secret and the install time of the signed-id switch when they are missing, and registers the
 * two customer-deletion hooks that remove purchase ledger rows. No table changes. The step is idempotent: a second run
 * changes nothing and answers true again.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_2_4_2($module)
{
    $secretReady      = scm_upgrade_2_4_2_ensure_global_value(Scm_Cookieconsent::CONSENT_ID_SECRET_KEY, Scm_Cookieconsent::newConsentIdSecret());
    $signedSinceReady = scm_upgrade_2_4_2_ensure_global_value(Scm_Cookieconsent::CONSENT_ID_SIGNED_SINCE_KEY, date(Scm_Cookieconsent::DATE_TIME_FORMAT));
    $hooksRegistered  = $module->registerHook('actionDeleteGDPRCustomer')
        && $module->registerHook('actionObjectCustomerDeleteAfter');

    if (!$secretReady || !$signedSinceReady || !$hooksRegistered) {
        return false;
    }

    return $hooksRegistered;
}

/**
 * Writes the global value only when its row does not exist yet. The configuration cache can be stale
 * inside an upgrade request, and an existing secret must never be replaced (the ids signed with it would stop verifying).
 * The explicit 0, 0 asks for the global row whatever the shop context of the upgrade is.
 */
function scm_upgrade_2_4_2_ensure_global_value($key, $value)
{
    if (Configuration::getIdByName($key, 0, 0)) {
        return true;
    }

    return (bool) Configuration::updateGlobalValue($key, $value);
}
