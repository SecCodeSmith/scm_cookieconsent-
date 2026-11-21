<?php
/**
 * scm_cookieconsent — ScmSettings over the global PrestaShop configuration
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

final class ScmPrestaShopSettings implements ScmSettings
{
    public function get($name)
    {
        return (string) Configuration::getGlobalValue($name);
    }

    public function set($name, $value)
    {
        if (!Configuration::updateGlobalValue($name, $value)) {
            throw new RuntimeException('The setting ' . $name . ' could not be saved.');
        }
    }
}
