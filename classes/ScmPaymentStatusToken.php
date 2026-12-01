<?php
/**
 * scm_cookieconsent — signed, expiring token that lets the confirmation page ask about one order
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPaymentStatusToken
{
    const LIFETIME_SECONDS = 900;
    const NOT_VALID        = 0;

    const TOKEN_PATTERN = '/^([1-9][0-9]{0,9})\.([1-9][0-9]{0,11})\.([0-9a-f]{64})\z/';

    /** @var string */
    private $secret;
    /** @var callable */
    private $clock;

    public function __construct($secret, callable $clock)
    {
        if (!is_string($secret) || $secret === '') {
            throw new InvalidArgumentException('The payment status token secret must be a non-empty string.');
        }

        $this->secret = $secret;
        $this->clock  = $clock;
    }

    /** @return string "<id_order>.<expires>.<hex signature>" */
    public function issue($idOrder)
    {
        $idOrder = (int) $idOrder;
        $expires = $this->now() + self::LIFETIME_SECONDS;

        return $idOrder . '.' . $expires . '.' . $this->signature($idOrder, $expires);
    }

    /** @return int the order id, or 0 when the token is malformed, forged or expired */
    public function verify($token)
    {
        if (!is_string($token) || !preg_match(self::TOKEN_PATTERN, $token, $parts)) {
            return self::NOT_VALID;
        }

        $idOrder = (int) $parts[1];
        $expires = (int) $parts[2];

        if (!hash_equals($this->signature($idOrder, $expires), $parts[3])) {
            return self::NOT_VALID;
        }

        return $this->now() > $expires ? self::NOT_VALID : $idOrder;
    }

    private function signature($idOrder, $expires)
    {
        return hash_hmac('sha256', 'scm_paid|' . $idOrder . '|' . $expires, $this->secret);
    }

    private function now()
    {
        $clock = $this->clock;

        return (int) $clock();
    }
}
