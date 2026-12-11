<?php
/**
 * scm_cookieconsent — may an order's purchase be emitted
 *
 * Pure PHP: answers from the order date, the emission start and the state gate. An order older than the ledger
 * retention is refused, because its purged ledger row would let a revisit claim the purchase a second time.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPurchaseEmission
{
    const MAX_ORDER_AGE_DAYS = 90;

    const OK                      = 'ok';
    const PREDATES_EMISSION_START = 'predates_emission_start';
    const TOO_OLD                 = 'too_old';
    const STATE_BLOCKED           = 'state_blocked';

    const DATE_TIME_FORMAT = 'Y-m-d H:i:s';

    /** @return string OK, PREDATES_EMISSION_START or TOO_OLD; a missing or malformed start fails closed. */
    public static function window($orderDateAdd, $emitFrom, $now)
    {
        $orderTime = self::timestampOf($orderDateAdd);
        $startTime = self::timestampOf($emitFrom);
        $nowTime   = self::timestampOf($now);
        if ($startTime === null || $orderTime === null || $nowTime === null || $orderTime < $startTime) {
            return self::PREDATES_EMISSION_START;
        }

        return $orderTime < $nowTime - self::MAX_ORDER_AGE_DAYS * 86400 ? self::TOO_OLD : self::OK;
    }

    /** @return string one of the verdict constants; the window answers before the state gate. */
    public static function check($orderDateAdd, $emitFrom, $now, ScmPurchaseStateGate $gate, $stateId)
    {
        $window = self::window($orderDateAdd, $emitFrom, $now);
        if ($window !== self::OK) {
            return $window;
        }

        return $gate->allows((int) $stateId) ? self::OK : self::STATE_BLOCKED;
    }

    public static function allows($orderDateAdd, $emitFrom, $now, ScmPurchaseStateGate $gate, $stateId)
    {
        return self::check($orderDateAdd, $emitFrom, $now, $gate, $stateId) === self::OK;
    }

    /** @return int|null null for anything that is not a real 'Y-m-d H:i:s' date time */
    private static function timestampOf($dateTime)
    {
        if (!is_string($dateTime)) {
            return null;
        }
        $parsed = DateTime::createFromFormat(self::DATE_TIME_FORMAT, $dateTime);
        $errors = DateTime::getLastErrors();
        $exact  = $parsed !== false && ($errors === false || ($errors['warning_count'] === 0 && $errors['error_count'] === 0));

        return $exact ? $parsed->getTimestamp() : null;
    }
}
