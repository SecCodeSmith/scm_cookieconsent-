<?php
/**
 * scm_cookieconsent — ScmSqlExecutor over the PrestaShop database
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

final class ScmPrestaShopSqlExecutor implements ScmSqlExecutor
{
    public function execute($sql)
    {
        return (bool) Db::getInstance()->execute($sql);
    }

    public function affectedRows()
    {
        return (int) Db::getInstance()->Affected_Rows();
    }

    public function fetchRow($sql)
    {
        $row = Db::getInstance()->getRow($sql);

        return $row === false ? null : $row;
    }

    public function quote($value)
    {
        return "'" . pSQL((string) $value) . "'";
    }
}
