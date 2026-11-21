<?php
/**
 * scm_cookieconsent — a parsed, shape-checked consent record request (which category ids exist is decided later, against the database)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentRecordRequest
{
    const MAX_BODY_BYTES = 2048;
    const MAX_GRANTED    = 20;
    const MAX_JSON_DEPTH = 8;

    const JSON_CONTENT_TYPE_PATTERN = '/^application\/json(?:\s*;\s*charset=utf-8)?\z/i';

    const FIELD_CONSENT_ID     = 'consent_id';
    const FIELD_ACTION         = 'action';
    const FIELD_GRANTED        = 'granted';
    const FIELD_BANNER_VERSION = 'banner_version';

    /** @var string|null */
    private $consentId;
    /** @var string */
    private $action;
    /** @var int[] */
    private $grantedKeys;
    /** @var string */
    private $bannerVersion;

    private function __construct($consentId, $action, array $grantedKeys, $bannerVersion)
    {
        $this->consentId     = $consentId;
        $this->action        = $action;
        $this->grantedKeys   = $grantedKeys;
        $this->bannerVersion = $bannerVersion;
    }

    /** @return bool true for application/json, with or without charset=utf-8 */
    public static function isJsonContentType($header)
    {
        return is_string($header) && preg_match(self::JSON_CONTENT_TYPE_PATTERN, $header) === 1;
    }

    /**
     * @param string $rawBody
     *
     * @return self
     *
     * @throws InvalidArgumentException when the body is too long or not exactly the contracted shape
     */
    public static function parse($rawBody)
    {
        if (!is_string($rawBody) || strlen($rawBody) > self::MAX_BODY_BYTES) {
            throw new InvalidArgumentException('The body must be a string of at most 2048 bytes.');
        }

        $data = json_decode($rawBody, true, self::MAX_JSON_DEPTH);
        if (!is_array($data) || !self::hasExpectedKeys($data)) {
            throw new InvalidArgumentException('The body must be a JSON object with the contracted keys only.');
        }

        $consentId = array_key_exists(self::FIELD_CONSENT_ID, $data) ? $data[self::FIELD_CONSENT_ID] : null;
        if (array_key_exists(self::FIELD_CONSENT_ID, $data) && !self::matches(ScmConsentRecordStore::CONSENT_ID_PATTERN, $consentId)) {
            throw new InvalidArgumentException('The consent ID must be 32 lowercase hex characters.');
        }
        if (!in_array($data[self::FIELD_ACTION], ScmConsentRecordStore::ACTIONS, true)) {
            throw new InvalidArgumentException('Unknown consent action.');
        }
        if (!self::matches(ScmConsentRecordStore::BANNER_VERSION_PATTERN, $data[self::FIELD_BANNER_VERSION])) {
            throw new InvalidArgumentException('The banner version must be 16 lowercase hex characters.');
        }

        return new self(
            $consentId,
            $data[self::FIELD_ACTION],
            self::grantedKeysFrom($data[self::FIELD_GRANTED]),
            $data[self::FIELD_BANNER_VERSION]
        );
    }

    /** @return string|null */
    public function consentId()
    {
        return $this->consentId;
    }

    /** @return string */
    public function action()
    {
        return $this->action;
    }

    /** @return int[] ascending */
    public function grantedKeys()
    {
        return $this->grantedKeys;
    }

    /** @return string */
    public function bannerVersion()
    {
        return $this->bannerVersion;
    }

    private static function hasExpectedKeys(array $data)
    {
        $keys = array_map('strval', array_keys($data));
        sort($keys);

        $required = [self::FIELD_ACTION, self::FIELD_BANNER_VERSION, self::FIELD_GRANTED];
        $withId   = [self::FIELD_ACTION, self::FIELD_BANNER_VERSION, self::FIELD_CONSENT_ID, self::FIELD_GRANTED];

        return $keys === $required || $keys === $withId;
    }

    private static function matches($pattern, $value)
    {
        return is_string($value) && preg_match($pattern, $value) === 1;
    }

    /** @return int[] */
    private static function grantedKeysFrom($granted)
    {
        if (!is_array($granted) || count($granted) > self::MAX_GRANTED || array_keys($granted) !== array_keys(array_values($granted))) {
            throw new InvalidArgumentException('Granted must be a list of at most 20 category ids.');
        }

        foreach ($granted as $key) {
            if (!is_int($key) || $key < 1 || $key > ScmConsentRecordStore::MAX_CATEGORY_ID) {
                throw new InvalidArgumentException('Every granted category id must be an integer from 1 to 2147483647.');
            }
        }
        if (count(array_unique($granted)) !== count($granted)) {
            throw new InvalidArgumentException('A granted category id appears twice.');
        }

        sort($granted, SORT_NUMERIC);

        return $granted;
    }
}
