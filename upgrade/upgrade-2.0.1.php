<?php
/**
 * scm_cookieconsent — upgrade to 2.0.1
 *
 * The purchase gate becomes a block list: the purchase event (and the module's
 * Google Ads conversion) is sent for every order except those whose current
 * state is a failed one (payment error, cancelled, refunded by default). Seeds
 * the new block list only when missing and flags it as not yet reviewed, then
 * removes the 2.0.0 allow-list keys. Ledger rows and the emission start time are
 * not touched. Idempotent.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_2_0_1($module)
{
    if (!Configuration::hasKey('SCM_COOKIE_PURCHASE_BLOCKED_STATES')) {
        Configuration::updateValue('SCM_COOKIE_PURCHASE_BLOCKED_STATES', $module->defaultBlockedPurchaseStates(), true);
    }
    if (!Configuration::hasKey('SCM_COOKIE_PURCHASE_BLOCKED_SAVED')) {
        Configuration::updateValue('SCM_COOKIE_PURCHASE_BLOCKED_SAVED', '0', true);
    }

    Configuration::deleteByName('SCM_COOKIE_PURCHASE_STATES');
    Configuration::deleteByName('SCM_COOKIE_PURCHASE_STATES_SAVED');

    return true;
}
