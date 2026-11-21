<?php
/**
 * scm_cookieconsent — settings seam (lets the daily rate key run without PrestaShop)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

interface ScmSettings
{
    /** @return string the stored value, or an empty string when the setting is missing */
    public function get($name);

    /** @return void */
    public function set($name, $value);
}
