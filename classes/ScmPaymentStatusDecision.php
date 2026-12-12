<?php
/**
 * scm_cookieconsent — answer of the payment-status endpoint
 *
 * Pure PHP: turns the facts the controller read into forbidden / stop / done / pending / paid. A missing fact counts
 * as "not ok", so the answer fails closed. The check cap is counted only once every earlier check passed, so a forged
 * or stopped request never burns the per-order cap.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPaymentStatusDecision
{
    const FORBIDDEN = 'forbidden';
    const STOP      = 'stop';
    const DONE      = 'done';
    const PENDING   = 'pending';
    const PAID      = 'paid';

    /**
     * @param array    $facts          token_valid, ledger_row_exists, sending, window, paid_already_emitted, state_allowed, has_been_paid
     * @param callable $countPaidCheck returns true while the order is under the cap
     */
    public static function decide(array $facts, callable $countPaidCheck)
    {
        if (!self::fact($facts, 'token_valid') || !self::fact($facts, 'ledger_row_exists')) {
            return self::FORBIDDEN;
        }
        if (!self::fact($facts, 'sending') || !self::windowIsOpen($facts)) {
            return self::STOP;
        }
        if (!$countPaidCheck()) {
            return self::STOP;
        }
        if (self::fact($facts, 'paid_already_emitted')) {
            return self::DONE;
        }
        if (!self::fact($facts, 'state_allowed')) {
            return self::STOP;
        }

        return self::fact($facts, 'has_been_paid') ? self::PAID : self::PENDING;
    }

    private static function fact(array $facts, $name)
    {
        return isset($facts[$name]) && $facts[$name] === true;
    }

    private static function windowIsOpen(array $facts)
    {
        return isset($facts['window']) && $facts['window'] === ScmPurchaseEmission::OK;
    }
}
