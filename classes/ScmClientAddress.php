<?php
/**
 * scm_cookieconsent — the visitor address behind Cloudflare: CF-Connecting-IP is believed only from a Cloudflare edge address
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmClientAddress
{
    /** https://www.cloudflare.com/ips-v4 and /ips-v6, fetched 2026-11-22 */
    const CLOUDFLARE_RANGES = [
        '173.245.48.0/20',
        '103.21.244.0/22',
        '103.22.200.0/22',
        '103.31.4.0/22',
        '141.101.64.0/18',
        '108.162.192.0/18',
        '190.93.240.0/20',
        '188.114.96.0/20',
        '197.234.240.0/22',
        '198.41.128.0/17',
        '162.158.0.0/15',
        '104.16.0.0/13',
        '104.24.0.0/14',
        '172.64.0.0/13',
        '131.0.72.0/22',
        '2400:cb00::/32',
        '2606:4700::/32',
        '2803:f800::/32',
        '2405:b500::/32',
        '2405:8100::/32',
        '2a06:98c0::/29',
        '2c0f:f248::/32',
    ];

    const IPV4_BYTES = 4;
    const BITS_PER_BYTE = 8;
    const IPV4_MAPPED_PREFIX = "\0\0\0\0\0\0\0\0\0\0\xff\xff";

    /** @var array[] each item: ['network' => packed address, 'bits' => prefix length] */
    private $trustedRanges = [];

    public function __construct(array $trustedRanges)
    {
        foreach ($trustedRanges as $range) {
            $this->trustedRanges[] = self::parseRange($range);
        }
    }

    public static function cloudflare()
    {
        return new self(self::CLOUDFLARE_RANGES);
    }

    /** @return bool */
    public function isTrusted($remoteAddr)
    {
        $packed = self::pack($remoteAddr);
        if ($packed === null) {
            return false;
        }

        foreach ($this->trustedRanges as $range) {
            if (strlen($range['network']) === strlen($packed) && self::sharesPrefix($packed, $range['network'], $range['bits'])) {
                return true;
            }
        }

        return false;
    }

    /** @return string */
    public function resolve($remoteAddr, $connectingIp)
    {
        if ($this->isTrusted($remoteAddr) && self::isValidAddress($connectingIp)) {
            return $connectingIp;
        }

        return (string) $remoteAddr;
    }

    private static function isValidAddress($value)
    {
        return is_string($value) && filter_var($value, FILTER_VALIDATE_IP) === $value;
    }

    /** @return string|null the packed address, with ::ffff:a.b.c.d reduced to its 4 IPv4 bytes */
    private static function pack($address)
    {
        if (!self::isValidAddress($address)) {
            return null;
        }

        $packed = inet_pton($address);
        if ($packed !== false && strncmp($packed, self::IPV4_MAPPED_PREFIX, strlen(self::IPV4_MAPPED_PREFIX)) === 0) {
            return substr($packed, strlen(self::IPV4_MAPPED_PREFIX));
        }

        return $packed === false ? null : $packed;
    }

    private static function parseRange($range)
    {
        $parts = is_string($range) ? explode('/', $range) : [];
        $network = count($parts) === 2 ? self::pack($parts[0]) : null;

        $bits = $network !== null && ctype_digit($parts[1]) ? self::prefixBitsOnPackedAddress($parts[0], (int) $parts[1]) : -1;

        if ($network === null || $bits < 0 || $bits > strlen($network) * self::BITS_PER_BYTE) {
            throw new InvalidArgumentException(
                'A trusted range must be a string "address/prefix" with an IPv4 prefix of 0-32 or an IPv6 prefix of 0-128 '
                . '(an IPv4-mapped IPv6 range needs a prefix of at least 96), got ' . var_export($range, true) . '.'
            );
        }

        return ['network' => $network, 'bits' => $bits];
    }

    /** An IPv4-mapped IPv6 range is stored as IPv4, so its prefix loses the 96 mapped bits. */
    private static function prefixBitsOnPackedAddress($address, $bits)
    {
        $isMappedIpv6 = strpos($address, ':') !== false
            && strncmp(inet_pton($address), self::IPV4_MAPPED_PREFIX, strlen(self::IPV4_MAPPED_PREFIX)) === 0;

        return $isMappedIpv6 ? $bits - strlen(self::IPV4_MAPPED_PREFIX) * self::BITS_PER_BYTE : $bits;
    }

    private static function sharesPrefix($packed, $network, $bits)
    {
        $wholeBytes = intdiv($bits, self::BITS_PER_BYTE);
        if (strncmp($packed, $network, $wholeBytes) !== 0) {
            return false;
        }

        $remainingBits = $bits % self::BITS_PER_BYTE;
        if ($remainingBits === 0) {
            return true;
        }

        $mask = (0xff << (self::BITS_PER_BYTE - $remainingBits)) & 0xff;

        return (ord($packed[$wholeBytes]) & $mask) === (ord($network[$wholeBytes]) & $mask);
    }
}
