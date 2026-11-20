<?php
/**
 * scm_cookieconsent — upgrade to 2.2.0
 *
 * Adds the optional Google Ads payment-complete conversion label (seeded empty, so the
 * conversion stays off until the merchant sets a label), the secret that signs the
 * payment-status tokens, and the two purchase-ledger columns the status endpoint uses.
 * Each piece is added only when missing, so the step is idempotent.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_2_2_0($module)
{
    // Not hasKey(): an earlier step's deleteByName() empties the configuration cache in this
    // same request, so hasKey() reports an existing key as missing and it would be overwritten.
    if (!Configuration::getIdByName('SCM_COOKIE_ADS_PAID_LABEL')) {
        Configuration::updateValue('SCM_COOKIE_ADS_PAID_LABEL', '');
    }
    if (!Configuration::getIdByName(Scm_Cookieconsent::PAYMENT_STATUS_SECRET_KEY, 0, 0)) {
        Configuration::updateGlobalValue(Scm_Cookieconsent::PAYMENT_STATUS_SECRET_KEY, Scm_Cookieconsent::newPaymentStatusSecret());
    }

    return scm_upgrade_2_2_0_add_ledger_column('paid_emitted_at', 'DATETIME NULL DEFAULT NULL')
        && scm_upgrade_2_2_0_add_ledger_column('paid_checks', 'INT UNSIGNED NOT NULL DEFAULT 0');
}

function scm_upgrade_2_2_0_add_ledger_column($column, $definition)
{
    $table = _DB_PREFIX_ . Scm_Cookieconsent::TABLE_PURCHASE;
    $exists = Db::getInstance()->executeS('SHOW COLUMNS FROM `' . $table . '` LIKE \'' . pSQL($column) . '\'');
    if (!empty($exists)) {
        return true;
    }

    return (bool) Db::getInstance()->execute('ALTER TABLE `' . $table . '` ADD COLUMN `' . $column . '` ' . $definition);
}
