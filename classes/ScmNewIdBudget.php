<?php
/**
 * scm_cookieconsent — the daily counters of the consent register (new ids shop-wide and per client, records per id), one row per day in the rate table
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmNewIdBudget
{
    const DAILY_LIMIT                 = 20000;
    const PER_ID_DAILY_LIMIT          = 10;
    const NEW_IDS_PER_CLIENT_PER_DAY  = 50;
    const KEY_PREFIX                  = 'day:';
    const CONSENT_ID_KEY_PREFIX       = 'cid:';
    const CLIENT_KEY_PREFIX           = 'nid:';
    const DAY_FORMAT                  = 'Y-m-d';
    const SHORT_DAY_FORMAT            = 'ymd';
    const HEX_PART_LENGTH             = 22;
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
     * Takes one unit of today's shop-wide budget of new ids.
     *
     * @return bool true when the unit was available
     *
     * @throws RuntimeException when a statement fails or the row cannot be read
     */
    public function take()
    {
        return $this->takeUnit(self::KEY_PREFIX . $this->today(), self::DAILY_LIMIT);
    }

    /**
     * Takes one unit of the day's cap of stored records of one consent id (D28).
     *
     * @param string $consentId 32 lowercase hex characters
     *
     * @throws InvalidArgumentException on a malformed id, before any SQL
     */
    public function takeForConsentId($consentId)
    {
        $this->assertHex($consentId, ScmConsentIdSigner::ID_PATTERN, 'The consent ID must be 32 lowercase hex characters.');

        return $this->takeUnit(self::keyFor(self::CONSENT_ID_KEY_PREFIX, $this->shortDate(), $consentId), self::PER_ID_DAILY_LIMIT);
    }

    /**
     * Takes one unit of the day's cap of new ids one client address may mint (D30); writes nothing once the shop-wide budget is spent (D35).
     *
     * @param string $clientKey 32 lowercase hex characters from ScmClientKey
     *
     * @throws InvalidArgumentException on a malformed client key, before any SQL
     */
    public function takeForClient($clientKey)
    {
        $this->assertHex($clientKey, ScmRateLimiter::CLIENT_KEY_PATTERN, 'The client key must be 32 lowercase hex characters.');

        if ($this->shopBudgetIsSpent()) {
            return false;
        }

        return $this->takeUnit(self::keyFor(self::CLIENT_KEY_PREFIX, $this->shortDate(), $clientKey), self::NEW_IDS_PER_CLIENT_PER_DAY);
    }

    /** "<prefix><yymmdd><first 22 hex>" is exactly 32 characters, the width of `bucket_key` (D32). */
    private static function keyFor($prefix, $shortDate, $hex)
    {
        return $prefix . $shortDate . substr($hex, 0, self::HEX_PART_LENGTH);
    }

    /**
     * A refused attempt gives its unit back, so the stored count never stays above the limit by more than the requests in flight.
     */
    private function takeUnit($key, $limit)
    {
        $bucketKey = $this->sql->quote($key);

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
        if ((int) $row['hits'] <= $limit) {
            return true;
        }

        $this->run(
            'UPDATE `' . $this->table . '` SET `hits` = GREATEST(`hits` - 1, 0)'
            . ' WHERE `bucket_key` = ' . $bucketKey . ' AND `window_start` = ' . self::WINDOW_START
        );

        return false;
    }

    /** A read only: once the shop-wide budget is spent a new id is refused anyway, so no per-client row may be created (D35). */
    private function shopBudgetIsSpent()
    {
        $row = $this->sql->fetchRow(
            'SELECT `hits` FROM `' . $this->table . '`'
            . ' WHERE `bucket_key` = ' . $this->sql->quote(self::KEY_PREFIX . $this->today())
            . ' AND `window_start` = ' . self::WINDOW_START
        );

        return $row !== null && (int) $row['hits'] >= self::DAILY_LIMIT;
    }

    private function today()
    {
        return date(self::DAY_FORMAT, (int) call_user_func($this->clock));
    }

    private function shortDate()
    {
        return date(self::SHORT_DAY_FORMAT, (int) call_user_func($this->clock));
    }

    private function assertHex($value, $pattern, $message)
    {
        if (!is_string($value) || preg_match($pattern, $value) !== 1) {
            throw new InvalidArgumentException($message);
        }
    }

    private function run($statement)
    {
        if (!$this->sql->execute($statement)) {
            throw new RuntimeException('The daily budget statement failed.');
        }
    }
}
