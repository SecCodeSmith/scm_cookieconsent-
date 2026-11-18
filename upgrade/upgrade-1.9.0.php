<?php
/**
 * scm_cookieconsent — upgrade to 1.9.0
 *
 * GA4 friction and engagement events plus optional Microsoft Clarity: adds the
 * empty Clarity project ID setting (only when it is missing) and registers the
 * newsletter hook that feeds the generate_lead event. No consent category,
 * banner text or Consent Mode setting is read or written.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_1_9_0($module)
{
    $clarityKey = 'SCM_COOKIE_CLARITY_ID';

    if (!Configuration::hasKey($clarityKey)) {
        Configuration::updateValue($clarityKey, '', true);
    }

    return $module->registerHook('actionNewsletterRegistrationAfter');
}
