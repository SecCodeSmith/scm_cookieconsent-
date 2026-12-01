<?php
/**
 * scm_cookieconsent — the secret behind the client keys; replaced once a day so an address cannot be followed across days
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmDailyRateKey
{
    const KEY_SETTING = 'SCM_COOKIE_RATE_KEY';
    const DAY_SETTING = 'SCM_COOKIE_RATE_KEY_DAY';
    const KEY_PATTERN = '/^[0-9a-f]{64}\z/';
    const KEY_BYTES   = 32;
    const DAY_FORMAT  = 'Y-m-d';

    /** @var ScmSettings */
    private $settings;
    /** @var callable */
    private $clock;

    public function __construct(ScmSettings $settings, callable $clock)
    {
        $this->settings = $settings;
        $this->clock    = $clock;
    }

    /** @return string 64 lowercase hex characters, created when missing, malformed or from an earlier day */
    public function current()
    {
        $today  = date(self::DAY_FORMAT, (int) call_user_func($this->clock));
        $stored = $this->settings->get(self::KEY_SETTING);

        if ($this->settings->get(self::DAY_SETTING) === $today && preg_match(self::KEY_PATTERN, $stored)) {
            return $stored;
        }

        $fresh = bin2hex(random_bytes(self::KEY_BYTES));
        // The key goes first: a failure between the two writes then leaves an old day, so the next request rotates again.
        $this->settings->set(self::KEY_SETTING, $fresh);
        $this->settings->set(self::DAY_SETTING, $today);

        return $fresh;
    }
}
