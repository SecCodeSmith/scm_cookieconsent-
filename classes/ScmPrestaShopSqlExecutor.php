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

final class ScmPrestaShopSqlExecutor implements ScmSqlRowsExecutor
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
        // Db::getRow() appends " LIMIT 1" itself (PrestaShop 8 and 9), so a statement that already ends so would end in a syntax error.
        $sql = preg_replace('/\s+LIMIT\s+1\s*;?\s*\z/i', '', $sql);
        // Without the query cache: it stores "no row" as an empty array, which must not read as a row.
        $row = Db::getInstance()->getRow($sql, false);

        return is_array($row) && $row !== [] ? $row : null;
    }

    public function fetchAll($sql)
    {
        $rows = Db::getInstance()->executeS($sql, true, false);
        if ($rows === false) {
            throw new RuntimeException('The database could not read the rows.');
        }

        return $rows;
    }

    public function quote($value)
    {
        return "'" . pSQL((string) $value, true) . "'";
    }
}
