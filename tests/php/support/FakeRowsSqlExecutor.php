<?php
/**
 * Test double for ScmSqlRowsExecutor (the interface that adds fetchAll() to ScmSqlExecutor).
 * Not named FakeSqlExecutor: that class is declared inside ScmPurchaseLedgerTest.php.
 *
 * Every statement, whichever method carried it, is appended to $statements in call order.
 */
final class FakeRowsSqlExecutor implements ScmSqlRowsExecutor
{
    /** @var string[] */
    public $statements = [];
    /** @var string[] */
    public $quoted = [];
    /** @var int[] */
    public $affectedRowsScript = [];
    /** @var bool[] */
    public $executeResults = [];
    /** @var array[]|null[] */
    public $fetchRowScript = [];
    /** @var array[][] */
    public $fetchAllScript = [];

    public function __construct(array $affectedRowsScript = [], array $executeResults = [])
    {
        $this->affectedRowsScript = $affectedRowsScript;
        $this->executeResults = $executeResults;
    }

    public function execute($sql)
    {
        $this->statements[] = $sql;

        return $this->executeResults ? array_shift($this->executeResults) : true;
    }

    public function affectedRows()
    {
        return $this->affectedRowsScript ? array_shift($this->affectedRowsScript) : 0;
    }

    public function fetchRow($sql)
    {
        $this->statements[] = $sql;
        // PrestaShop's Db::getRow() appends " LIMIT 1" itself, so a statement that already ends in LIMIT <n> is a syntax error there.
        if (preg_match('/\bLIMIT\s+[0-9]+\s*\z/i', $sql) === 1) {
            throw new RuntimeException('fetchRow() must not receive a statement that ends in its own LIMIT: Db::getRow() adds LIMIT 1.');
        }

        return $this->fetchRowScript ? array_shift($this->fetchRowScript) : null;
    }

    public function fetchAll($sql)
    {
        $this->statements[] = $sql;

        return $this->fetchAllScript ? array_shift($this->fetchAllScript) : [];
    }

    public function quote($value)
    {
        $this->quoted[] = $value;

        return "'" . str_replace(["\\", "'"], ["\\\\", "''"], (string) $value) . "'";
    }
}
