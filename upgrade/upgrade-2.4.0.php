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

    return scm_upgrade_2_4_0_add_choice_page_column() && scm_upgrade_2_4_0_add_counts_index();
}

function scm_upgrade_2_4_0_add_choice_page_column()
{
    $table = _DB_PREFIX_ . Scm_Cookieconsent::TABLE_CONSENT_RECORD;

    if (!scm_upgrade_2_4_0_has_choice_page_column($table)) {
        $added = Db::getInstance()->execute(
            'ALTER TABLE `' . $table . "` ADD COLUMN `choice_page` ENUM('landing','later') NULL DEFAULT NULL AFTER `banner_version`"
        );
        if (!$added) {
            return false;
        }
    }

    return scm_upgrade_2_4_0_has_choice_page_column($table);
}

function scm_upgrade_2_4_0_has_choice_page_column($table)
{
    return (bool) Db::getInstance()->executeS('SHOW COLUMNS FROM `' . $table . "` LIKE 'choice_page'");
}

function scm_upgrade_2_4_0_add_counts_index()
{
    $table = _DB_PREFIX_ . Scm_Cookieconsent::TABLE_CONSENT_RECORD;

    if (!scm_upgrade_2_4_0_has_counts_index($table)) {
        $added = Db::getInstance()->execute(
            'ALTER TABLE `' . $table . '` ADD INDEX `idx_counts` (`id_shop`, `recorded_at`, `action`, `choice_page`)'
        );
        if (!$added) {
            return false;
        }
    }

    return scm_upgrade_2_4_0_has_counts_index($table);
}

function scm_upgrade_2_4_0_has_counts_index($table)
{
    return (bool) Db::getInstance()->executeS('SHOW INDEX FROM `' . $table . "` WHERE Key_name = 'idx_counts'");
}
