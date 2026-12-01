<?php
/**
 * ScmSqlExecutor over a PDO connection, for the integration suite only.
 * affectedRows() is the number of rows the last statement changed (MySQL default, not "found" rows),
 * which is what Db::getInstance()->Affected_Rows() reports in PrestaShop.
 */
final class PdoSqlExecutor implements ScmSqlExecutor
{
    /** @var PDO */
    private $pdo;
    /** @var int */
    private $lastAffectedRows = 0;

    public function __construct(PDO $pdo)
    {
        $this->pdo = $pdo;
    }

    public static function connectFromEnvironment()
    {
        $pdo = new PDO(
            sprintf('mysql:host=%s;dbname=%s;charset=utf8mb4', self::requiredEnv('SCM_LEDGER_DB_HOST'), self::requiredEnv('SCM_LEDGER_DB_NAME')),
            self::requiredEnv('SCM_LEDGER_DB_USER'),
            self::requiredEnv('SCM_LEDGER_DB_PASSWORD'),
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_STRINGIFY_FETCHES => true]
        );

        return $pdo;
    }

    public function execute($sql)
    {
        $this->lastAffectedRows = (int) $this->pdo->exec($sql);

        return true;
    }

    public function affectedRows()
    {
        return $this->lastAffectedRows;
    }

    public function fetchRow($sql)
    {
        $row = $this->pdo->query($sql)->fetch(PDO::FETCH_ASSOC);

        return $row === false ? null : $row;
    }

    public function quote($value)
    {
        return $this->pdo->quote((string) $value);
    }

    private static function requiredEnv($name)
    {
        $value = getenv($name);
        if ($value === false || $value === '') {
            throw new RuntimeException($name . ' is not set: run the integration suite with tests/php/integration/run.sh');
        }

        return $value;
    }
}
