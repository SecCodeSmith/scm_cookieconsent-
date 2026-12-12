<?php
/**
 * scm_cookieconsent — signed consent ids: the wire form is "<id32>.<tag32>", so only the server can make an id
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentIdSigner
{
    const SECRET_SETTING = 'SCM_COOKIE_CONSENT_ID_SECRET';
    /** Install time (Y-m-d H:i:s): a bare legacy id is trusted only when its rows are older than this (D29). */
    const SIGNED_SINCE_SETTING = 'SCM_COOKIE_CONSENT_ID_SIGNED_SINCE';
    const SIGNED_SINCE_FORMAT = 'Y-m-d H:i:s';
    const SECRET_PATTERN = '/^[0-9a-f]{64}\z/';
    const SECRET_BYTES   = 32;
    const ID_BYTES       = 16;
    const ID_LENGTH      = 32;
    const TAG_LENGTH     = 32;
    const SIGNED_CONTEXT = 'scm_consent_id|';
    const WIRE_PATTERN   = '/^([0-9a-f]{32})\.([0-9a-f]{32})\z/';
    const ID_PATTERN     = '/^[0-9a-f]{32}\z/';

    /** @var string */
    private $secret;

    /** @throws InvalidArgumentException on an empty secret */
    public function __construct($secret)
    {
        if (!is_string($secret) || $secret === '') {
            throw new InvalidArgumentException('The consent id secret must not be empty.');
        }
        $this->secret = $secret;
    }

    /**
     * The secret is created on first use when it is missing or malformed, so a shop that was upgraded without
     * running the installer never fails (the same pattern as ScmDailyRateKey).
     */
    public static function fromSettings(ScmSettings $settings)
    {
        $stored = $settings->get(self::SECRET_SETTING);
        if (preg_match(self::SECRET_PATTERN, $stored) === 1) {
            return new self($stored);
        }

        $fresh = self::newSecret();
        self::markSignedIdsStartedWhenUnset($settings);
        $settings->set(self::SECRET_SETTING, $fresh);

        // Two first requests may both write: read the stored value back so both sign with the one that stayed (D40).
        $winner = $settings->get(self::SECRET_SETTING);

        return new self(preg_match(self::SECRET_PATTERN, $winner) === 1 ? $winner : $fresh);
    }

    /**
     * The cutoff of the bare-id upgrade (D29) is the moment the secret is created on first use, so ids issued before the
     * upgrade script ran are never writable with their 32 hex alone. The installer and the upgrade script write both too,
     * only when missing; a cutoff deleted next to an existing secret stays missing and then no bare id is trusted.
     */
    private static function markSignedIdsStartedWhenUnset(ScmSettings $settings)
    {
        if ($settings->get(self::SIGNED_SINCE_SETTING) === '') {
            $settings->set(self::SIGNED_SINCE_SETTING, date(self::SIGNED_SINCE_FORMAT));
        }
    }

    /** @return string 64 lowercase hex characters */
    public static function newSecret()
    {
        return bin2hex(random_bytes(self::SECRET_BYTES));
    }

    /** @return string a fresh id with its tag */
    public function issue($idShop)
    {
        return $this->sign(bin2hex(random_bytes(self::ID_BYTES)), $idShop);
    }

    /**
     * @param string $consentId 32 lowercase hex characters
     *
     * @param int    $idShop    the tag covers the shop, so an id of one shop is unknown to another of the same install
     *
     * @return string "<id32>.<tag32>"
     *
     * @throws InvalidArgumentException on a malformed id
     */
    public function sign($consentId, $idShop)
    {
        if (!is_string($consentId) || preg_match(self::ID_PATTERN, $consentId) !== 1) {
            throw new InvalidArgumentException('The consent ID must be 32 lowercase hex characters.');
        }

        return $consentId . '.' . $this->tagOf($consentId, $idShop);
    }

    /** @return string|null the 32 hex id when the tag is ours, null for anything else */
    public function verify($wire, $idShop)
    {
        if (!is_string($wire) || preg_match(self::WIRE_PATTERN, $wire, $parts) !== 1) {
            return null;
        }

        return hash_equals($this->tagOf($parts[1], $idShop), $parts[2]) ? $parts[1] : null;
    }

    private function tagOf($consentId, $idShop)
    {
        return substr(hash_hmac('sha256', self::SIGNED_CONTEXT . (int) $idShop . '|' . $consentId, $this->secret), 0, self::TAG_LENGTH);
    }
}
