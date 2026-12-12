<?php
/**
 * scm_cookieconsent — append-only store of the consent choices visitors made (no address, agent or URL is kept)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentRecordStore
{
    const ACTION_ACCEPT_ALL      = 'accept_all';
    const ACTION_REJECT_OPTIONAL = 'reject_optional';
    const ACTION_SAVE_SELECTION  = 'save_selection';
    const ACTIONS                = [self::ACTION_ACCEPT_ALL, self::ACTION_REJECT_OPTIONAL, self::ACTION_SAVE_SELECTION];

    const CHOICE_PAGE_LANDING = 'landing';
    const CHOICE_PAGE_LATER   = 'later';
    const CHOICE_PAGE_UNKNOWN = 'unknown';
    const CHOICE_PAGES        = [self::CHOICE_PAGE_LANDING, self::CHOICE_PAGE_LATER];

    const CONSENT_ID_PATTERN    = '/^[0-9a-f]{32}\z/';
    const DUPLICATE_WINDOW_SECONDS = 600;
    const BANNER_VERSION_PATTERN = '/^[0-9a-f]{16}\z/';
    const DATE_PATTERN          = '/^([0-9]{4})-([0-9]{2})-([0-9]{2})\z/';
    const DATE_TIME_PATTERN     = '/^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}\z/';
    const DIGITS_PATTERN        = '/^[0-9]+\z/';

    const PURGE_BATCH_SIZE          = 1000;
    const MAX_PURGE_BATCHES_PER_RUN = 2;
    const PURGE_CONTINUE_INTERVAL_SECONDS = 60;
    const PURGE_INTERVAL_SECONDS    = 3600;

    const MIN_RETENTION_MONTHS     = 13;
    const MAX_RETENTION_MONTHS     = 72;
    const DEFAULT_RETENTION_MONTHS = 24;

    const MAX_EXPORT_DAYS = 366;
    const MAX_EXPORT_ROWS = 100000;
    const EXPORT_BATCH_SIZE = 5000;

    const MAX_CATEGORY_ID   = 2147483647;
    const SECONDS_PER_DAY   = 86400;
    const DATE_TIME_FORMAT  = 'Y-m-d H:i:s';
    const ROW_COLUMNS       = '`id_record`, `consent_id`, `recorded_at`, `action`, `granted`, `banner_version`';

    /** @var ScmSqlRowsExecutor */
    private $sql;
    /** @var string */
    private $table;
    /** @var callable */
    private $clock;

    public function __construct(ScmSqlRowsExecutor $sql, $table, callable $clock)
    {
        $this->sql   = $sql;
        $this->table = $table;
        $this->clock = $clock;
    }

    /** @return string 32 lowercase hex characters */
    public static function newConsentId()
    {
        return bin2hex(random_bytes(16));
    }

    /** @return bool true for an int, or a string of digits only, from 13 to 72 */
    public static function isValidRetention($months)
    {
        if (!is_int($months) && !(is_string($months) && preg_match(self::DIGITS_PATTERN, $months))) {
            return false;
        }

        $months = (int) $months;

        return $months >= self::MIN_RETENTION_MONTHS && $months <= self::MAX_RETENTION_MONTHS;
    }

    /** @return bool true when there was no purge yet, the stored time is unreadable, or an hour has passed */
    public static function purgeIsDue($lastPurge, $now)
    {
        if (!is_string($lastPurge) || !preg_match(self::DATE_TIME_PATTERN, $lastPurge)) {
            return true;
        }

        $lastPurgeTime = strtotime($lastPurge);

        return $lastPurgeTime === false || $now - $lastPurgeTime >= self::PURGE_INTERVAL_SECONDS;
    }

    /**
     * @param int[]       $grantedKeys id_category of the optional categories the visitor switched on
     * @param string|null $choicePage  'landing' or 'later'; null leaves the column out, so the row keeps its NULL default (page unknown)
     *
     * @throws InvalidArgumentException on any malformed value, before any SQL
     * @throws RuntimeException when the statement fails
     */
    public function insert($idShop, $consentId, $action, array $grantedKeys, $bannerVersion, $choicePage = null)
    {
        $this->assertConsentId($consentId);
        $this->assertAction($action);
        $this->assertBannerVersion($bannerVersion);
        $this->assertChoicePage($choicePage);
        $granted = $this->grantedColumn($grantedKeys);

        $columns = '`id_shop`, `consent_id`, `recorded_at`, `action`, `granted`, `banner_version`';
        $values  = (int) $idShop
            . ', ' . $this->sql->quote($consentId)
            . ', ' . $this->sql->quote($this->formatTime($this->now()))
            . ', ' . $this->sql->quote($action)
            . ', ' . $this->sql->quote($granted)
            . ', ' . $this->sql->quote($bannerVersion);
        if ($choicePage !== null) {
            $columns .= ', `choice_page`';
            $values  .= ', ' . $this->sql->quote($choicePage);
        }

        $this->run('INSERT INTO `' . $this->table . '` (' . $columns . ') VALUES (' . $values . ')');
    }

    /**
     * Statistics for the register tab: how many choices of each action were made on the landing page or on a later page.
     *
     * @param string $fromDate Y-m-d
     * @param string $toDate   Y-m-d, inclusive
     *
     * @return array<string, array{landing: int, later: int, unknown: int}> every action, in ACTIONS order
     *
     * @throws InvalidArgumentException on a range the export refuses
     */
    public function countByActionAndPage($idShop, $fromDate, $toDate)
    {
        $this->assertExportRange($fromDate, $toDate);

        $rows = $this->sql->fetchAll(
            'SELECT `action`, `choice_page`, COUNT(*) AS `total` FROM `' . $this->table . '`'
            . ' WHERE `id_shop` = ' . (int) $idShop
            . ' AND `recorded_at` >= ' . $this->sql->quote($fromDate . ' 00:00:00')
            . ' AND `recorded_at` <= ' . $this->sql->quote($toDate . ' 23:59:59')
            . ' GROUP BY `action`, `choice_page`'
        );

        $counts = [];
        foreach (self::ACTIONS as $action) {
            $counts[$action] = [self::CHOICE_PAGE_LANDING => 0, self::CHOICE_PAGE_LATER => 0, self::CHOICE_PAGE_UNKNOWN => 0];
        }
        foreach ($rows as $row) {
            $page = in_array($row['choice_page'], self::CHOICE_PAGES, true) ? $row['choice_page'] : self::CHOICE_PAGE_UNKNOWN;
            if (isset($counts[$row['action']])) {
                $counts[$row['action']][$page] += (int) $row['total'];
            }
        }

        return $counts;
    }

    /** @return array[] records of one consent ID, oldest first */
    public function findByConsentId($consentId, $idShop)
    {
        $this->assertConsentId($consentId);

        return $this->sql->fetchAll(
            'SELECT ' . self::ROW_COLUMNS . ' FROM `' . $this->table . '`'
            . ' WHERE `id_shop` = ' . (int) $idShop
            . ' AND `consent_id` = ' . $this->sql->quote($consentId)
            . ' ORDER BY `recorded_at` ASC, `id_record` ASC'
        );
    }

    /**
     * Keyset batches of EXPORT_BATCH_SIZE; MAX_EXPORT_ROWS only guards the memory of a caller that keeps every row.
     *
     * @param string $fromDate Y-m-d
     * @param string $toDate   Y-m-d, inclusive
     *
     * @return array[] every record of the range, oldest first
     *
     * @throws ScmConsentRecordExportTooLarge when the range holds more than MAX_EXPORT_ROWS records, naming the first date that did not fit
     */
    public function listBetween($idShop, $fromDate, $toDate)
    {
        $records = [];
        $this->streamBetween($idShop, $fromDate, $toDate, function (array $batch) use (&$records) {
            $records = array_merge($records, $batch);
        });

        return $records;
    }

    /**
     * Reads the range in keyset batches and hands each non-empty batch to $writer as soon as it is read, keeping no row list.
     * The MAX_EXPORT_ROWS guard stays: the batch that would pass it is not written.
     *
     * @param string   $fromDate Y-m-d
     * @param string   $toDate   Y-m-d, inclusive
     * @param callable $writer   called with each batch (array of records)
     *
     * @return int the number of records written
     *
     * @throws InvalidArgumentException on a range the export refuses, before any SQL
     * @throws ScmConsentRecordExportTooLarge when the range holds more than MAX_EXPORT_ROWS records, naming the first date that did not fit
     */
    public function streamBetween($idShop, $fromDate, $toDate, callable $writer)
    {
        $this->assertExportRange($fromDate, $toDate);

        $written = 0;
        $lastId  = null;
        do {
            $batch = $this->sql->fetchAll($this->exportBatchStatement($idShop, $fromDate, $toDate, $lastId));
            $room  = self::MAX_EXPORT_ROWS - $written;
            if (count($batch) > $room) {
                throw new ScmConsentRecordExportTooLarge(substr($batch[$room]['recorded_at'], 0, 10));
            }
            if ($batch !== []) {
                call_user_func($writer, $batch);
                $written += count($batch);
                $lastId   = (int) $batch[count($batch) - 1]['id_record'];
            }
        } while (count($batch) === self::EXPORT_BATCH_SIZE);

        return $written;
    }

    private function exportBatchStatement($idShop, $fromDate, $toDate, $afterId)
    {
        return 'SELECT ' . self::ROW_COLUMNS . ' FROM `' . $this->table . '`'
            . ' WHERE `id_shop` = ' . (int) $idShop
            . ' AND `recorded_at` >= ' . $this->sql->quote($fromDate . ' 00:00:00')
            . ' AND `recorded_at` <= ' . $this->sql->quote($toDate . ' 23:59:59')
            . ($afterId === null ? '' : ' AND `id_record` > ' . $afterId)
            . ' ORDER BY `id_record` ASC'
            . ' LIMIT ' . self::EXPORT_BATCH_SIZE;
    }

    /**
     * @param string|null $recordedBefore Y-m-d H:i:s; only rows recorded strictly before it count (the signed-id cutoff, D29)
     *
     * @return bool true when the register already holds a record of this id in this shop
     */
    public function hasRecordsFor($consentId, $idShop, $recordedBefore = null)
    {
        $this->assertConsentId($consentId);
        if ($recordedBefore !== null) {
            $this->assertDateTime($recordedBefore);
        }

        return $this->sql->fetchRow(
            'SELECT 1 FROM `' . $this->table . '` WHERE `id_shop` = ' . (int) $idShop
            . ' AND `consent_id` = ' . $this->sql->quote($consentId)
            . ($recordedBefore === null ? '' : ' AND `recorded_at` < ' . $this->sql->quote($recordedBefore))
        ) !== null;
    }

    /**
     * @param int[] $grantedKeys
     *
     * @return bool true when an identical choice of this id was recorded within DUPLICATE_WINDOW_SECONDS
     *
     * @throws InvalidArgumentException on any malformed value, before any SQL
     */
    public function existsIdentical($idShop, $consentId, $action, array $grantedKeys, $bannerVersion)
    {
        $this->assertConsentId($consentId);
        $this->assertAction($action);
        $this->assertBannerVersion($bannerVersion);
        $granted = $this->grantedColumn($grantedKeys);

        return $this->sql->fetchRow(
            'SELECT 1 FROM `' . $this->table . '` WHERE `id_shop` = ' . (int) $idShop
            . ' AND `consent_id` = ' . $this->sql->quote($consentId)
            . ' AND `action` = ' . $this->sql->quote($action)
            . ' AND `granted` = ' . $this->sql->quote($granted)
            . ' AND `banner_version` = ' . $this->sql->quote($bannerVersion)
            . ' AND `recorded_at` >= ' . $this->sql->quote($this->formatTime($this->now() - self::DUPLICATE_WINDOW_SECONDS))
        ) !== null;
    }

    /** @return bool true when a purge run deleted every batch it was allowed, so more expired records probably remain */
    public static function purgeBacklogRemains($deleted)
    {
        return $deleted >= self::MAX_PURGE_BATCHES_PER_RUN * self::PURGE_BATCH_SIZE;
    }

    /** @return int number of records deleted */
    public function deleteByConsentId($consentId, $idShop)
    {
        $this->assertConsentId($consentId);

        $this->run(
            'DELETE FROM `' . $this->table . '` WHERE `id_shop` = ' . (int) $idShop
            . ' AND `consent_id` = ' . $this->sql->quote($consentId)
        );

        return $this->sql->affectedRows();
    }

    /** @return int number of records deleted over all batches of this run */
    public function purgeExpired($idShop, $retentionMonths)
    {
        if (!self::isValidRetention($retentionMonths)) {
            throw new InvalidArgumentException('The retention must be a whole number of months from 13 to 72.');
        }

        $cutoff = $this->formatTime(strtotime('-' . (int) $retentionMonths . ' months', $this->now()));
        $statement = 'DELETE FROM `' . $this->table . '` WHERE `id_shop` = ' . (int) $idShop
            . ' AND `recorded_at` < ' . $this->sql->quote($cutoff)
            . ' LIMIT ' . self::PURGE_BATCH_SIZE;

        $total = 0;
        for ($batch = 0; $batch < self::MAX_PURGE_BATCHES_PER_RUN; $batch++) {
            $this->run($statement);
            $deleted = $this->sql->affectedRows();
            $total += $deleted;
            if ($deleted < self::PURGE_BATCH_SIZE) {
                break;
            }
        }

        return $total;
    }

    private function now()
    {
        return (int) call_user_func($this->clock);
    }

    private function formatTime($timestamp)
    {
        return date(self::DATE_TIME_FORMAT, $timestamp);
    }

    private function run($statement)
    {
        if (!$this->sql->execute($statement)) {
            throw new RuntimeException('The consent record statement failed.');
        }
    }

    private function assertConsentId($consentId)
    {
        if (!is_string($consentId) || !preg_match(self::CONSENT_ID_PATTERN, $consentId)) {
            throw new InvalidArgumentException('The consent ID must be 32 lowercase hex characters.');
        }
    }

    private function assertDateTime($dateTime)
    {
        if (!is_string($dateTime) || !preg_match(self::DATE_TIME_PATTERN, $dateTime)) {
            throw new InvalidArgumentException('The cutoff must be written Y-m-d H:i:s.');
        }
    }

    private function assertAction($action)
    {
        if (!in_array($action, self::ACTIONS, true)) {
            throw new InvalidArgumentException('Unknown consent action.');
        }
    }

    private function assertChoicePage($choicePage)
    {
        if ($choicePage !== null && !in_array($choicePage, self::CHOICE_PAGES, true)) {
            throw new InvalidArgumentException('The choice page must be landing or later.');
        }
    }

    private function assertBannerVersion($bannerVersion)
    {
        if (!is_string($bannerVersion) || !preg_match(self::BANNER_VERSION_PATTERN, $bannerVersion)) {
            throw new InvalidArgumentException('The banner version must be 16 lowercase hex characters.');
        }
    }

    /** @return string ascending ids joined by commas */
    private function grantedColumn(array $grantedKeys)
    {
        foreach ($grantedKeys as $key) {
            if (!is_int($key) || $key < 1 || $key > self::MAX_CATEGORY_ID) {
                throw new InvalidArgumentException('Every granted category key must be a positive integer.');
            }
        }
        if (count(array_unique($grantedKeys)) !== count($grantedKeys)) {
            throw new InvalidArgumentException('A granted category key appears twice.');
        }

        sort($grantedKeys, SORT_NUMERIC);

        return implode(',', $grantedKeys);
    }

    private function assertExportRange($fromDate, $toDate)
    {
        $from = $this->dayNumber($fromDate);
        $to   = $this->dayNumber($toDate);

        if ($from > $to || $to - $from + 1 > self::MAX_EXPORT_DAYS) {
            throw new InvalidArgumentException('The export range must run forward and cover at most 366 days.');
        }
    }

    /** @return int days since the Unix epoch of a valid Y-m-d date */
    private function dayNumber($date)
    {
        if (!is_string($date) || !preg_match(self::DATE_PATTERN, $date, $parts) || !checkdate((int) $parts[2], (int) $parts[3], (int) $parts[1])) {
            throw new InvalidArgumentException('An export date must be a real date written Y-m-d.');
        }

        return intdiv(gmmktime(0, 0, 0, (int) $parts[2], (int) $parts[3], (int) $parts[1]), self::SECONDS_PER_DAY);
    }
}
