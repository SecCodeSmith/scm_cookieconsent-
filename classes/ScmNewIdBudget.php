<?php
/**
 * scm_cookieconsent — the daily budget of new consent ids, one counter row per day in the rate table
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmNewIdBudget
{
    const DAILY_LIMIT = 20000;
    const KEY_PREFIX  = 'day:';
    const DAY_FORMAT  = 'Y-m-d';
    /** The date is in the key, so the row has no minute window; the minute purge leaves "day:" keys alone. */
    const WINDOW_START = 0;

    /** @var ScmSqlExecutor */
    private $sql;
    /** @var string */
    private $table;
    /** @var callable */
    private $clock;

    public function __construct(ScmSqlExecutor $sql, $table, callable $clock)
    {
        $this->sql   = $sql;
        $this->table = $table;
        $this->clock = $clock;
    }

    /**
     * Takes one unit of today's budget. A refused attempt gives its unit back, so the stored count
     * never stays above the limit by more than the requests in flight.
     *
     * @return bool true when the unit was available
     *
     * @throws RuntimeException when a statement fails or the row cannot be read
     */
    public function take()
    {
        $bucketKey = $this->sql->quote(self::KEY_PREFIX . date(self::DAY_FORMAT, (int) call_user_func($this->clock)));

        $this->run(
            'INSERT INTO `' . $this->table . '` (`bucket_key`, `window_start`, `hits`)'
            . ' VALUES (' . $bucketKey . ', ' . self::WINDOW_START . ', 1)'
            . ' ON DUPLICATE KEY UPDATE `hits` = `hits` + 1'
        );

        $row = $this->sql->fetchRow(
            'SELECT `hits` FROM `' . $this->table . '`'
            . ' WHERE `bucket_key` = ' . $bucketKey . ' AND `window_start` = ' . self::WINDOW_START
        );
        if ($row === null) {
            throw new RuntimeException('The daily budget row could not be read.');
        }
        if ((int) $row['hits'] <= self::DAILY_LIMIT) {
            return true;
        }

        $this->run(
            'UPDATE `' . $this->table . '` SET `hits` = GREATEST(`hits` - 1, 0)'
            . ' WHERE `bucket_key` = ' . $bucketKey . ' AND `window_start` = ' . self::WINDOW_START
        );

        return false;
    }

    private function run($statement)
    {
        if (!$this->sql->execute($statement)) {
            throw new RuntimeException('The daily budget statement failed.');
        }
    }
}
