<?php
/**
 * scm_cookieconsent — SQL access seam (lets the purchase ledger run without PrestaShop)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

interface ScmSqlExecutor
{
    /** @return bool */
    public function execute($sql);

    /** @return int rows changed by the last statement */
    public function affectedRows();

    /** @return array|null first row as an associative array, or null when there is none */
    public function fetchRow($sql);

    /** @return string quoted SQL string literal */
    public function quote($value);
}
