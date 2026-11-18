<?php
/**
 * scm_cookieconsent — upgrade to 2.0.0
 *
 * Payment guard: the purchase event (and the module's Google Ads conversion) is
 * sent only for orders whose current state is in the configured list. Adds the
 * two settings only when they are missing: the list is seeded with the paid
 * states (minus refund, cancelled and payment error) and flagged as not yet
 * reviewed. No hook, table, consent or banner setting is read or written.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_2_0_0($module)
{
    if (!Configuration::hasKey('SCM_COOKIE_PURCHASE_STATES')) {
        Configuration::updateValue('SCM_COOKIE_PURCHASE_STATES', $module->defaultPurchaseStates(), true);
    }
    if (!Configuration::hasKey('SCM_COOKIE_PURCHASE_STATES_SAVED')) {
        Configuration::updateValue('SCM_COOKIE_PURCHASE_STATES_SAVED', '0', true);
    }

    return true;
}
