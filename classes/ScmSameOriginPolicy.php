<?php
/**
 * scm_cookieconsent — accepts a request only when its Origin (or, without one, its Referer) is one of the shop's own hosts
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmSameOriginPolicy
{
    const ALLOWED_SCHEMES      = ['http', 'https'];
    const UNSAFE_CHARACTERS    = '/[\x00-\x20\x7f\\\\]/';

    /** @var string[] lower-case host[:port] */
    private $allowedHosts;

    /** @param string[] $allowedHosts host[:port] strings; empty entries are ignored */
    public function __construct(array $allowedHosts)
    {
        $this->allowedHosts = array_values(array_filter(array_map('strtolower', array_map('strval', $allowedHosts)), 'strlen'));
    }

    /**
     * A non-empty Origin alone decides: a foreign Origin is never rescued by a good Referer.
     * The scheme is not compared, so http and https behind a proxy both pass.
     *
     * @param string|null $originHeader
     * @param string|null $refererHeader
     *
     * @return bool
     */
    public function isAllowed($originHeader, $refererHeader)
    {
        if (is_string($originHeader) && $originHeader !== '') {
            return $this->hostIsOwn($originHeader, true);
        }
        if (is_string($refererHeader) && $refererHeader !== '') {
            return $this->hostIsOwn($refererHeader, false);
        }

        return false;
    }

    private function hostIsOwn($url, $mustBeBareOrigin)
    {
        if (preg_match(self::UNSAFE_CHARACTERS, $url)) {
            return false;
        }

        $parts = parse_url($url);
        if (!is_array($parts) || !$this->isPlainWebUrl($parts)) {
            return false;
        }
        if ($mustBeBareOrigin && array_intersect_key($parts, array_flip(['path', 'query', 'fragment']))) {
            return false;
        }

        $host = strtolower($parts['host']) . (isset($parts['port']) ? ':' . $parts['port'] : '');

        return in_array($host, $this->allowedHosts, true);
    }

    private function isPlainWebUrl(array $parts)
    {
        return isset($parts['scheme'], $parts['host'])
            && in_array(strtolower($parts['scheme']), self::ALLOWED_SCHEMES, true)
            && !isset($parts['user'])
            && !isset($parts['pass']);
    }
}
