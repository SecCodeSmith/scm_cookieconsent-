<?php
/**
 * scm_cookieconsent — upgrade to 2.3.0
 *
 * Creates the consent register, the stored banner texts and the rate buckets (all IF NOT EXISTS, so
 * existing rows stay) and seeds the retention period. Categories, their texts and the banner texts are
 * not touched. The step is idempotent.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_2_3_0($module)
{
    foreach (Scm_Cookieconsent::consentTablesSql() as $statement) {
        if (!Db::getInstance()->execute($statement)) {
            return false;
        }
    }

    // Not hasKey(): an earlier step's deleteByName() empties the configuration cache in this
    // same request, so hasKey() reports an existing key as missing and it would be overwritten.
    if (!Configuration::getIdByName(Scm_Cookieconsent::CONSENT_RETENTION_MONTHS_KEY)) {
        Configuration::updateValue(Scm_Cookieconsent::CONSENT_RETENTION_MONTHS_KEY, ScmConsentRecordStore::DEFAULT_RETENTION_MONTHS);
    }

    return scm_upgrade_2_3_0_tables_exist();
}

function scm_upgrade_2_3_0_tables_exist()
{
    foreach ([Scm_Cookieconsent::TABLE_CONSENT_RECORD, Scm_Cookieconsent::TABLE_BANNER_VERSION, Scm_Cookieconsent::TABLE_RATE] as $table) {
        if (!Db::getInstance()->executeS('SHOW TABLES LIKE \'' . pSQL(_DB_PREFIX_ . $table) . '\'')) {
            return false;
        }
    }

    return true;
}
