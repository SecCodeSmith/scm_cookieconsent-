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

    /** The signed form "<id32>.<tag32>" or the legacy 32 hex id; the tag is checked later, by ScmConsentIdSigner. */
    const CONSENT_ID_WIRE_PATTERN = '/^[0-9a-f]{32}(?:\.[0-9a-f]{32})?\z/';

    const JSON_CONTENT_TYPE_PATTERN = '/^application\/json(?:\s*;\s*charset=utf-8)?\z/i';

    const FIELD_CONSENT_ID     = 'consent_id';
    const FIELD_ACTION         = 'action';
    const FIELD_GRANTED        = 'granted';
    const FIELD_BANNER_VERSION = 'banner_version';
    const FIELD_CHOICE_PAGE    = 'choice_page';

    const CHOICE_PAGES = ScmConsentRecordStore::CHOICE_PAGES;

    /** @var string|null */
    private $consentId;
    /** @var string */
    private $action;
    /** @var int[] */
    private $grantedKeys;
    /** @var string */
    private $bannerVersion;
    /** @var string|null */
    private $choicePage;

    private function __construct($consentId, $action, array $grantedKeys, $bannerVersion, $choicePage)
    {
        $this->consentId     = $consentId;
        $this->action        = $action;
        $this->grantedKeys   = $grantedKeys;
        $this->bannerVersion = $bannerVersion;
        $this->choicePage    = $choicePage;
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
        if (array_key_exists(self::FIELD_CONSENT_ID, $data) && !self::matches(self::CONSENT_ID_WIRE_PATTERN, $consentId)) {
            throw new InvalidArgumentException('The consent ID must be 32 lowercase hex characters, optionally followed by a dot and a 32 hex tag.');
        }
        if (!in_array($data[self::FIELD_ACTION], ScmConsentRecordStore::ACTIONS, true)) {
            throw new InvalidArgumentException('Unknown consent action.');
        }
        if (!self::matches(ScmConsentRecordStore::BANNER_VERSION_PATTERN, $data[self::FIELD_BANNER_VERSION])) {
            throw new InvalidArgumentException('The banner version must be 16 lowercase hex characters.');
        }

        $choicePage = array_key_exists(self::FIELD_CHOICE_PAGE, $data) ? $data[self::FIELD_CHOICE_PAGE] : null;
        if (array_key_exists(self::FIELD_CHOICE_PAGE, $data) && !in_array($choicePage, self::CHOICE_PAGES, true)) {
            throw new InvalidArgumentException('The choice page must be landing or later.');
        }

        return new self(
            $consentId,
            $data[self::FIELD_ACTION],
            self::grantedKeysFrom($data[self::FIELD_GRANTED]),
            $data[self::FIELD_BANNER_VERSION],
            $choicePage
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

    /** @return string|null */
    public function choicePage()
    {
        return $this->choicePage;
    }

    /** The three required keys plus either, both or none of the two optional ones (consent_id, choice_page), and no other. */
    private static function hasExpectedKeys(array $data)
    {
        $keys = array_map('strval', array_keys($data));

        $required = [self::FIELD_ACTION, self::FIELD_BANNER_VERSION, self::FIELD_GRANTED];
        $allowed  = array_merge($required, [self::FIELD_CONSENT_ID, self::FIELD_CHOICE_PAGE]);

        return array_diff($required, $keys) === [] && array_diff($keys, $allowed) === [];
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
