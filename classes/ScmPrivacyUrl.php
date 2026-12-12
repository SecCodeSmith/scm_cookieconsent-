<?php
/**
 * scm_cookieconsent — privacy policy address check
 *
 * Pure PHP: the address is printed as a link in the banner, so only an http(s) URL with a host or a site path passes.
 * Any other scheme (javascript:, data:, vbscript:), a scheme-relative //host and anything with whitespace, control
 * characters, backslashes or user-info is refused.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPrivacyUrl
{
    const FORBIDDEN_CHARACTERS = '/[\x00-\x20\x7f\x5c]/';
    const SITE_PATH            = '#^/(?!/)#';
    const USER_INFO            = '#^https?://[^/?\#]*@#i';
    const WEB_SCHEMES          = ['http', 'https'];

    /** An empty value means "not configured" and is acceptable. */
    public static function isAcceptable($url)
    {
        if (!is_string($url)) {
            return false;
        }
        if ($url === '') {
            return true;
        }
        if (preg_match(self::FORBIDDEN_CHARACTERS, $url) === 1) {
            return false;
        }

        return preg_match(self::SITE_PATH, $url) === 1 || self::isAbsoluteWebAddress($url);
    }

    private static function isAbsoluteWebAddress($url)
    {
        if (preg_match(self::USER_INFO, $url) === 1) {
            return false;
        }
        $parts = parse_url($url);

        return is_array($parts)
            && isset($parts['scheme'], $parts['host'])
            && $parts['host'] !== ''
            && in_array(strtolower($parts['scheme']), self::WEB_SCHEMES, true)
            && !isset($parts['user']) && !isset($parts['pass']);
    }
}
