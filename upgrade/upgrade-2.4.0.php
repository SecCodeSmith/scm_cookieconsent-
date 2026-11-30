<?php
/**
 * scm_cookieconsent — upgrade to 2.4.0
 *
 * Removes the regional scoping setting (the bootstrap now sends one default for every visitor), keeps the
 * gross purchase value an upgraded shop reported before (a new install starts on the net products value),
 * switches cookieless measurement off and adds the choice_page column and the counts index to the consent register. The step is
 * idempotent: a second run changes nothing.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_2_4_0($module)
{
    Configuration::deleteByName(Scm_Cookieconsent::CONFIG_PREFIX . 'GCM_REGION');

    // The literal is frozen on purpose: an upgrade step must keep meaning what 2.3.0 reported.
    // Not hasKey(): the deleteByName() above empties the configuration cache in this same request,
    // so hasKey() reports an existing key as missing and it would be overwritten.
    if (!Configuration::getIdByName(Scm_Cookieconsent::VALUE_BASIS_KEY)) {
        Configuration::updateValue(Scm_Cookieconsent::VALUE_BASIS_KEY, 'gross_total');
    }
    if (!Configuration::getIdByName(Scm_Cookieconsent::GCM_COOKIELESS_KEY)) {
        Configuration::updateValue(Scm_Cookieconsent::GCM_COOKIELESS_KEY, 0);
    }

    $table = _DB_PREFIX_ . Scm_Cookieconsent::TABLE_CONSENT_RECORD;
    scm_upgrade_2_4_0_add_choice_page_column($table);
    scm_upgrade_2_4_0_add_counts_index($table);

    return scm_upgrade_2_4_0_schema_is_complete($table);
}

/**
 * A failed ALTER is not the end: a concurrent run may have added the column or the index first, so the
 * outcome is decided only by looking at the table again (scm_upgrade_2_4_0_schema_is_complete).
 */
function scm_upgrade_2_4_0_add_choice_page_column($table)
{
    if (!scm_upgrade_2_4_0_has_choice_page_column($table)) {
        Db::getInstance()->execute(
            'ALTER TABLE `' . $table . "` ADD COLUMN `choice_page` ENUM('landing','later') NULL DEFAULT NULL AFTER `banner_version`"
        );
    }
}

function scm_upgrade_2_4_0_add_counts_index($table)
{
    if (!scm_upgrade_2_4_0_has_counts_index($table)) {
        Db::getInstance()->execute(
            'ALTER TABLE `' . $table . '` ADD INDEX `idx_counts` (`id_shop`, `recorded_at`, `action`, `choice_page`)'
        );
    }
}

function scm_upgrade_2_4_0_schema_is_complete($table)
{
    return scm_upgrade_2_4_0_has_choice_page_column($table) && scm_upgrade_2_4_0_has_counts_index($table);
}

function scm_upgrade_2_4_0_has_choice_page_column($table)
{
    return (bool) Db::getInstance()->executeS('SHOW COLUMNS FROM `' . $table . "` LIKE 'choice_page'", true, false);
}

function scm_upgrade_2_4_0_has_counts_index($table)
{
    return (bool) Db::getInstance()->executeS('SHOW INDEX FROM `' . $table . "` WHERE Key_name = 'idx_counts'", true, false);
}
