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
    /** A flood of unique sources stops creating client rows once the shop-wide bucket holds this many times its limit (D44). */
    const NEW_VISITOR_FLOOD_FACTOR = 10;
    const KNOWN_GLOBAL_KEY = 'known';
    const KNOWN_GLOBAL_LIMIT_PER_MINUTE = 3000;

    const MINUTE_BUCKET_RETENTION_SECONDS = 3600;
    const DAY_BUCKET_RETENTION_SECONDS    = 172800;
    const PURGE_STALE_BATCH_SIZE          = 2000;
    const MAX_RATE_PURGE_BATCHES_PER_RUN  = 10;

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
     * A visitor holding a valid signed id: only the per-client bucket counts, so a full new-visitor bucket never refuses it.
     * Every attempt counts, so a client over the limit stays refused for the rest of the window.
     *
     * @param string $clientKey 32 lowercase hex characters from ScmClientKey
     *
     * @return bool true when the request may go on
     *
     * @throws InvalidArgumentException on a malformed client key
     * @throws RuntimeException when a statement fails
     */
    public function allowKnownVisitor($clientKey)
    {
        return $this->clientWithinLimit($clientKey, $this->windowStart());
    }

    /**
     * The ceiling of known visitors, one unit per record that will really be stored (asked right before the insert, so junk
     * and duplicate bodies never fill it). A bucket of its own, apart from the new-visitor one.
     *
     * @return bool true when the record may be stored
     *
     * @throws RuntimeException when a statement fails
     */
    public function allowKnownRecord()
    {
        return $this->hitsIn(self::KNOWN_GLOBAL_KEY, $this->windowStart()) <= self::KNOWN_GLOBAL_LIMIT_PER_MINUTE;
    }

    /**
     * A visitor without a valid signed id: the per-client bucket, then the global one.
     * A refused client does not touch the global bucket.
     *
     * @param string $clientKey 32 lowercase hex characters from ScmClientKey
     *
     * @return bool true when the request may go on
     *
     * @throws InvalidArgumentException on a malformed client key
     * @throws RuntimeException when a statement fails
     */
    public function allowNewVisitor($clientKey)
    {
        $this->assertClientKey($clientKey);
        $windowStart = $this->windowStart();

        if ($this->hitsNow(self::GLOBAL_KEY, $windowStart) >= self::NEW_VISITOR_FLOOD_FACTOR * self::GLOBAL_LIMIT) {
            return false;
        }

        return $this->clientWithinLimit($clientKey, $windowStart)
            && $this->hitsIn(self::GLOBAL_KEY, $windowStart) <= self::GLOBAL_LIMIT;
    }

    /**
     * Cleanup for the bounded purge job, never run on the request path: stale rows cannot affect a limit,
     * because every read is keyed by the current window. Each statement repeats while it removes a full batch,
     * at most MAX_RATE_PURGE_BATCHES_PER_RUN times, so the cleanup keeps up with the rows a flood can create.
     *
     * @return bool true when a batch was full, so a backlog may remain and the job should run again soon
     *
     * @throws RuntimeException when a statement fails
     */
    public function purgeStale()
    {
        $now = $this->now();

        $minuteBacklog = $this->deleteInBatches(
            'DELETE FROM `' . $this->table . '` WHERE `window_start` > 0 AND `window_start` < ' . ($now - self::MINUTE_BUCKET_RETENTION_SECONDS)
            . ' AND ' . $this->keyIsNotADayCounter()
            . ' LIMIT ' . self::PURGE_STALE_BATCH_SIZE
        );
        $dayBacklog = $this->deleteInBatches(
            'DELETE FROM `' . $this->table . '` WHERE ' . $this->dayCounterOlderThan($now - self::DAY_BUCKET_RETENTION_SECONDS)
            . ' LIMIT ' . self::PURGE_STALE_BATCH_SIZE
        );

        return $minuteBacklog || $dayBacklog;
    }

    /** @return bool true when any run removed a full batch */
    private function deleteInBatches($statement)
    {
        $fullBatchSeen = false;
        for ($batch = 0; $batch < self::MAX_RATE_PURGE_BATCHES_PER_RUN; $batch++) {
            $this->run($statement);
            if ($this->sql->affectedRows() < self::PURGE_STALE_BATCH_SIZE) {
                break;
            }
            $fullBatchSeen = true;
        }

        return $fullBatchSeen;
    }

    /** The counters that carry their date in the key (window_start 0): shop budget, per id, per client. */
    private function keyIsNotADayCounter()
    {
        $conditions = [];
        foreach ([ScmNewIdBudget::KEY_PREFIX, ScmNewIdBudget::CONSENT_ID_KEY_PREFIX, ScmNewIdBudget::CLIENT_KEY_PREFIX] as $prefix) {
            $conditions[] = '`bucket_key` NOT LIKE ' . $this->sql->quote($prefix . '%');
        }

        return implode(' AND ', $conditions);
    }

    private function dayCounterOlderThan($cutoffTime)
    {
        $cutoffs = [
            ScmNewIdBudget::KEY_PREFIX . date(ScmNewIdBudget::DAY_FORMAT, $cutoffTime),
            ScmNewIdBudget::CONSENT_ID_KEY_PREFIX . date(ScmNewIdBudget::SHORT_DAY_FORMAT, $cutoffTime),
            ScmNewIdBudget::CLIENT_KEY_PREFIX . date(ScmNewIdBudget::SHORT_DAY_FORMAT, $cutoffTime),
        ];
        $conditions = [];
        foreach ($cutoffs as $cutoffKey) {
            $prefix       = substr($cutoffKey, 0, 4);
            $conditions[] = '(`bucket_key` LIKE ' . $this->sql->quote($prefix . '%') . ' AND `bucket_key` < ' . $this->sql->quote($cutoffKey) . ')';
        }

        return '(' . implode(' OR ', $conditions) . ')';
    }

    private function assertClientKey($clientKey)
    {
        if (!is_string($clientKey) || !preg_match(self::CLIENT_KEY_PATTERN, $clientKey)) {
            throw new InvalidArgumentException('The client key must be 32 lowercase hex characters.');
        }
    }

    private function clientWithinLimit($clientKey, $windowStart)
    {
        $this->assertClientKey($clientKey);

        return $this->hitsIn($clientKey, $windowStart) <= self::PER_CLIENT_LIMIT;
    }

    private function now()
    {
        return (int) call_user_func($this->clock);
    }

    private function windowStart()
    {
        $now = $this->now();

        return $now - ($now % self::WINDOW_SECONDS);
    }

    /** @return int the hit count of the bucket after counting this attempt */
    private function hitsIn($bucketKey, $windowStart)
    {
        $this->run(
            'INSERT INTO `' . $this->table . '` (`bucket_key`, `window_start`, `hits`)'
            . ' VALUES (' . $this->sql->quote($bucketKey) . ', ' . $windowStart . ', 1)'
            . ' ON DUPLICATE KEY UPDATE `hits` = `hits` + 1'
        );

        $row = $this->rowOf($bucketKey, $windowStart);
        if ($row === null) {
            throw new RuntimeException('The rate limit row could not be read.');
        }

        return (int) $row['hits'];
    }

    /** A read only: no row yet counts as zero hits. */
    private function hitsNow($bucketKey, $windowStart)
    {
        $row = $this->rowOf($bucketKey, $windowStart);

        return $row === null ? 0 : (int) $row['hits'];
    }

    private function rowOf($bucketKey, $windowStart)
    {
        return $this->sql->fetchRow(
            'SELECT `hits` FROM `' . $this->table . '`'
            . ' WHERE `bucket_key` = ' . $this->sql->quote($bucketKey)
            . ' AND `window_start` = ' . $windowStart
        );
    }

    private function run($statement)
    {
        if (!$this->sql->execute($statement)) {
            throw new RuntimeException('The rate limit statement failed.');
        }
    }
}
