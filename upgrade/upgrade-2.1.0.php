<?php
/**
 * scm_cookieconsent — upgrade to 2.1.0
 *
 * Adds the optional Google Ads checkout-start conversion label. Seeded empty only
 * when missing, so the new conversion stays off until the merchant sets a label.
 * Idempotent.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_2_1_0($module)
{
    // Not hasKey(): the 2.0.1 step's deleteByName() empties the configuration cache in this
    // same request, so hasKey() reports an existing label as missing and it would be wiped.
    if (!Configuration::getIdByName('SCM_COOKIE_ADS_CHECKOUT_LABEL')) {
        Configuration::updateValue('SCM_COOKIE_ADS_CHECKOUT_LABEL', '');
    }

    return true;
}
