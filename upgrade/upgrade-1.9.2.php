<?php
/**
 * scm_cookieconsent — upgrade to 1.9.2
 *
 * The four texts of the two-screen banner (settings button, back button, settings title and intro)
 * were added under version 1.9.0 after an earlier 1.9.0 build was already installed, so such a shop
 * kept them empty and PrestaShop does not run the 1.9.0 script again. This upgrade writes the default
 * of every shop language for each banner text that is missing or empty. A text that has a value is
 * never changed, so running it twice changes nothing. No table or hook is touched.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

function upgrade_module_1_9_2($module)
{
    Scm_Cookieconsent::seedMissingTexts();

    return true;
}
