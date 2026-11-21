<?php
/**
 * scm_cookieconsent — SQL access seam that can also read many rows (a separate interface so ScmSqlExecutor stays as it is)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

interface ScmSqlRowsExecutor extends ScmSqlExecutor
{
    /** @return array[] associative rows, an empty list when there are none */
    public function fetchAll($sql);
}
