<?php
/**
 * scm_cookieconsent — purchase ledger: one row per order, claimed once for emission
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPurchaseLedger
{
    const BASIS_NET_PRODUCTS = 'net_products';
    const BASIS_GROSS_TOTAL  = 'gross_total';

    public static function isBasis($basis)
    {
        return $basis === self::BASIS_NET_PRODUCTS || $basis === self::BASIS_GROSS_TOTAL;
    }

    /** One full 3-minute wait is 36 checks; the rest covers a reload. */
    const MAX_PAID_CHECKS = 60;

    /** Rows deleted per purge run, so one request never runs a long DELETE. */
    const PURGE_BATCH_SIZE = 1000;

    /** The payment-status token lifetime: a view after this much quiet starts a fresh cap. */
    const PAID_CHECK_REARM_SECONDS = 900;

    /** @var ScmSqlExecutor */
    private $sql;
    /** @var string */
    private $table;

    public function __construct(ScmSqlExecutor $sql, $table)
    {
        $this->sql   = $sql;
        $this->table = $table;
    }

    /** Records that the confirmation page was viewed; the first view and its state are never overwritten. */
    public function recordView($idOrder, $reference, $stateId, $now)
    {
        $idOrder = (int) $idOrder;
        $quotedNow = $this->sql->quote($now);

        $inserted = $this->sql->execute(sprintf(
            'INSERT IGNORE INTO `%s` (`id_order`, `order_reference`, `first_view_at`, `first_view_state`, `last_view_at`) VALUES (%d, %s, %s, %d, %s)',
            $this->table,
            $idOrder,
            $this->sql->quote($reference),
            $quotedNow,
            (int) $stateId,
            $quotedNow
        ));
        // `paid_checks` is assigned before `last_view_at`: MySQL evaluates SET left to right, so the old last view is compared.
        $updated = $this->sql->execute(sprintf(
            'UPDATE `%s` SET `paid_checks` = IF(`last_view_at` < %s, 0, `paid_checks`), `last_view_at` = %s WHERE `id_order` = %d',
            $this->table,
            $this->sql->quote(self::secondsBefore($now, self::PAID_CHECK_REARM_SECONDS)),
            $quotedNow,
            $idOrder
        ));

        return $inserted && $updated;
    }

    /** @return int|false rows deleted (at most PURGE_BATCH_SIZE), false when the statement failed */
    public function purgeOlderThan($cutoff)
    {
        $deleted = $this->sql->execute(sprintf(
            'DELETE FROM `%s` WHERE `first_view_at` < %s LIMIT %d',
            $this->table,
            $this->sql->quote($cutoff),
            self::PURGE_BATCH_SIZE
        ));

        return $deleted ? $this->sql->affectedRows() : false;
    }

    /** @param array $orderIds ids of the orders whose rows go; anything that is not a positive integer is ignored */
    public function deleteForOrders(array $orderIds)
    {
        $ids = array_values(array_unique(array_filter(array_map('intval', $orderIds), function ($id) {
            return $id > 0;
        })));
        if ($ids === []) {
            return true;
        }

        return (bool) $this->sql->execute(sprintf(
            'DELETE FROM `%s` WHERE `id_order` IN (%s)',
            $this->table,
            implode(', ', $ids)
        ));
    }

    private static function secondsBefore($dateTime, $seconds)
    {
        return date('Y-m-d H:i:s', strtotime($dateTime) - $seconds);
    }

    /** Atomic: of any number of concurrent callers exactly one gets true. */
    public function claim($idOrder, $stateId, $valueBasis, $value, $now)
    {
        if (!self::isBasis($valueBasis)) {
            throw new InvalidArgumentException('Unknown purchase value basis, expected net_products or gross_total.');
        }

        $updated = $this->sql->execute(sprintf(
            'UPDATE `%s` SET `emitted_at` = %s, `emitted_state` = %d, `value_basis` = %s, `value` = %s WHERE `id_order` = %d AND `emitted_at` IS NULL',
            $this->table,
            $this->sql->quote($now),
            (int) $stateId,
            $this->sql->quote($valueBasis),
            number_format(round((float) $value, 6), 6, '.', ''),
            (int) $idOrder
        ));

        return $updated && $this->sql->affectedRows() === 1;
    }

    /** Atomic: counts one payment-status check while the order is under the cap. */
    public function countPaidCheck($idOrder, $max)
    {
        $updated = $this->sql->execute(sprintf(
            'UPDATE `%s` SET `paid_checks` = `paid_checks` + 1 WHERE `id_order` = %d AND `paid_checks` < %d',
            $this->table,
            (int) $idOrder,
            (int) $max
        ));

        return $updated && $this->sql->affectedRows() === 1;
    }

    /** Atomic: of any number of concurrent callers exactly one gets true. */
    public function claimPaid($idOrder, $now)
    {
        $updated = $this->sql->execute(sprintf(
            'UPDATE `%s` SET `paid_emitted_at` = %s WHERE `id_order` = %d AND `paid_emitted_at` IS NULL',
            $this->table,
            $this->sql->quote($now),
            (int) $idOrder
        ));

        return $updated && $this->sql->affectedRows() === 1;
    }

    /** @return array|null */
    public function find($idOrder)
    {
        return $this->sql->fetchRow(sprintf('SELECT * FROM `%s` WHERE `id_order` = %d', $this->table, (int) $idOrder));
    }
}
