<?php
/**
 * scm_cookieconsent — fixed-window rate limiter backed by one table, one upsert and one read per bucket
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmRateLimiter
{
    const PER_CLIENT_LIMIT = 10;
    const GLOBAL_LIMIT     = 600;
    const WINDOW_SECONDS   = 60;
    const GLOBAL_KEY       = '*';

    const CLIENT_KEY_PATTERN = '/^[0-9a-f]{32}\z/';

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
     * Every attempt counts, so a client over the limit stays refused for the rest of the window.
     * A refused client does not touch the global bucket.
     *
     * @param string $clientKey 32 lowercase hex characters from ScmClientKey
     *
     * @return bool true when the request may go on
     *
     * @throws InvalidArgumentException on a malformed client key
     * @throws RuntimeException when a statement fails
     */
    public function allow($clientKey)
    {
        if (!is_string($clientKey) || !preg_match(self::CLIENT_KEY_PATTERN, $clientKey)) {
            throw new InvalidArgumentException('The client key must be 32 lowercase hex characters.');
        }

        $now         = (int) call_user_func($this->clock);
        $windowStart = $now - ($now % self::WINDOW_SECONDS);

        $this->run('DELETE FROM `' . $this->table . '` WHERE `window_start` < ' . $windowStart);

        return $this->hitsIn($clientKey, $windowStart) <= self::PER_CLIENT_LIMIT
            && $this->hitsIn(self::GLOBAL_KEY, $windowStart) <= self::GLOBAL_LIMIT;
    }

    /** @return int the hit count of the bucket after counting this attempt */
    private function hitsIn($bucketKey, $windowStart)
    {
        $this->run(
            'INSERT INTO `' . $this->table . '` (`bucket_key`, `window_start`, `hits`)'
            . ' VALUES (' . $this->sql->quote($bucketKey) . ', ' . $windowStart . ', 1)'
            . ' ON DUPLICATE KEY UPDATE `hits` = `hits` + 1'
        );

        $row = $this->sql->fetchRow(
            'SELECT `hits` FROM `' . $this->table . '`'
            . ' WHERE `bucket_key` = ' . $this->sql->quote($bucketKey)
            . ' AND `window_start` = ' . $windowStart
        );
        if ($row === null) {
            throw new RuntimeException('The rate limit row could not be read.');
        }

        return (int) $row['hits'];
    }

    private function run($statement)
    {
        if (!$this->sql->execute($statement)) {
            throw new RuntimeException('The rate limit statement failed.');
        }
    }
}
