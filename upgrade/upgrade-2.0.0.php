<?php
/**
 * scm_cookieconsent — upgrade to 2.0.0
 *
 * Payment guard: the purchase event (and the module's Google Ads conversion) is
 * sent only for orders whose current state is in the configured list. Adds the
 * two settings only when they are missing: the list is seeded with the paid
 * states (minus refund, cancelled and payment error) and flagged as not yet
 * reviewed. Also creates the purchase ledger table and sets the emission start
 * time to now when no non-empty value exists.
 *
 * Friction, engagement and Clarity events: registers actionNewsletterRegistrationAfter
 * and adds the empty SCM_COOKIE_CLARITY_ID key. That work was first numbered 1.9.0
 * on its own branch, but the live shop already runs the consent-mode-basic 1.9.0,
 * so PrestaShop would never run a second 1.9.0 script there. Both steps are
 * idempotent. No consent or banner setting is read or written.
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
    if (!Configuration::hasKey('SCM_COOKIE_CLARITY_ID')) {
        Configuration::updateValue('SCM_COOKIE_CLARITY_ID', '', true);
    }
    if (!$module->registerHook('actionNewsletterRegistrationAfter')) {
        return false;
    }

    if (!Configuration::hasKey('SCM_COOKIE_PURCHASE_STATES')) {
        Configuration::updateValue('SCM_COOKIE_PURCHASE_STATES', $module->defaultPurchaseStates(), true);
    }
    if (!Configuration::hasKey('SCM_COOKIE_PURCHASE_STATES_SAVED')) {
        Configuration::updateValue('SCM_COOKIE_PURCHASE_STATES_SAVED', '0', true);
    }

    if (!Db::getInstance()->execute(Scm_Cookieconsent::purchaseTableSql())) {
        return false;
    }
    if (!scm_upgrade_2_0_0_emit_from_is_set()) {
        Configuration::updateValue('SCM_COOKIE_EMIT_FROM', date('Y-m-d H:i:s'), true);
    }

    return true;
}

/** A query, not hasKey(): PrestaShop saves an empty value as NULL, so a row may exist without a value. */
function scm_upgrade_2_0_0_emit_from_is_set()
{
    $value = Db::getInstance()->getValue(
        'SELECT `value` FROM `' . _DB_PREFIX_ . 'configuration` WHERE `name` = \'SCM_COOKIE_EMIT_FROM\' AND `value` IS NOT NULL AND `value` <> \'\''
    );

    return $value !== false && $value !== null && $value !== '';
}
