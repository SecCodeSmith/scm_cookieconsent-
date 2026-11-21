<?php
/**
 * scm_cookieconsent — pseudonymous client key for the rate limiter: an HMAC of the address under a key that changes daily
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmClientKey
{
    const KEY_BYTES = 16;
    const IPV6_PREFIX_BYTES = 8;
    const IPV4_MAPPED_PREFIX = "\0\0\0\0\0\0\0\0\0\0\xff\xff";

    /** @var string */
    private $dailyKey;

    public function __construct($dailyKey)
    {
        if (!is_string($dailyKey) || $dailyKey === '') {
            throw new InvalidArgumentException('The daily rate key must be a non-empty string.');
        }

        $this->dailyKey = $dailyKey;
    }

    /** @return string 32 lowercase hex characters */
    public function of($remoteAddr)
    {
        return bin2hex(substr(hash_hmac('sha256', $this->network((string) $remoteAddr), $this->dailyKey, true), 0, self::KEY_BYTES));
    }

    /** An IPv6 host owns a whole /64, so the address is cut to that prefix: changing the low bits must not give a new key. */
    private function network($remoteAddr)
    {
        if (!filter_var($remoteAddr, FILTER_VALIDATE_IP, FILTER_FLAG_IPV6)) {
            return $remoteAddr;
        }

        $packed = inet_pton($remoteAddr);

        if (strncmp($packed, self::IPV4_MAPPED_PREFIX, strlen(self::IPV4_MAPPED_PREFIX)) === 0) {
            return inet_ntop(substr($packed, strlen(self::IPV4_MAPPED_PREFIX)));
        }

        return bin2hex(substr($packed, 0, self::IPV6_PREFIX_BYTES));
    }
}
