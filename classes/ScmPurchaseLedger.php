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
        $updated = $this->sql->execute(sprintf(
            'UPDATE `%s` SET `last_view_at` = %s WHERE `id_order` = %d',
            $this->table,
            $quotedNow,
            $idOrder
        ));

        return $inserted && $updated;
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
