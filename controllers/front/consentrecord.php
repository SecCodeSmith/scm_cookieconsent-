<?php
/**
 * scm_cookieconsent — consent record endpoint
 *
 * Stores one record per saved banner choice and issues the consent ID. POST only, same origin only,
 * JSON of at most 2 KB, rate limited per client and globally before any lookup. Every refusal is the
 * same generic body; nothing is stored on a refusal and nothing is logged per request.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

class Scm_CookieconsentConsentrecordModuleFrontController extends ModuleFrontController
{
    const STATUS_OK    = 'ok';
    const STATUS_ERROR = 'error';

    const HTTP_OK                 = 200;
    const HTTP_BAD_REQUEST        = 400;
    const HTTP_FORBIDDEN          = 403;
    const HTTP_METHOD_NOT_ALLOWED = 405;
    const HTTP_PAYLOAD_TOO_LARGE  = 413;
    const HTTP_UNSUPPORTED_MEDIA  = 415;
    const HTTP_TOO_MANY_REQUESTS  = 429;
    const HTTP_UNAVAILABLE        = 503;

    const RETRY_AFTER_SECONDS = 60;

    const JSON_FLAGS = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;

    public $ajax = true;

    /** @var ScmConsentRecordRequest shape-checked body */
    private $record;

    /** Checks 1-5 run before the storefront initialisation, so a bad request costs no query. */
    public function init()
    {
        if (!$this->isPostRequest()) {
            $this->refuse(self::HTTP_METHOD_NOT_ALLOWED, ['Allow: POST']);
        }
        if (!$this->sameOriginPolicy()->isAllowed($this->serverValue('HTTP_ORIGIN'), $this->serverValue('HTTP_REFERER'))) {
            $this->refuse(self::HTTP_FORBIDDEN);
        }
        if (!ScmConsentRecordRequest::isJsonContentType($this->serverValue('CONTENT_TYPE'))) {
            $this->refuse(self::HTTP_UNSUPPORTED_MEDIA);
        }

        $body = $this->readBody();
        try {
            $this->record = ScmConsentRecordRequest::parse($body);
        } catch (InvalidArgumentException $e) {
            $this->refuse(self::HTTP_BAD_REQUEST);
        }

        parent::init();
    }

    /** Checks 6-8; a database failure answers 503 without a log line, so the endpoint cannot fill ps_log. */
    public function postProcess()
    {
        try {
            $this->storeRecord();
        } catch (Exception $e) {
            $this->refuse(self::HTTP_UNAVAILABLE);
        }
    }

    private function storeRecord()
    {
        $module = $this->module;

        $clientKey = new ScmClientKey($module->dailyRateKey()->current());
        if (!$module->consentRateLimiter()->allow($clientKey->of($module->clientAddress()->resolve($this->serverValue('REMOTE_ADDR'), $this->serverValue('HTTP_CF_CONNECTING_IP'))))) {
            $this->refuse(self::HTTP_TOO_MANY_REQUESTS, ['Retry-After: ' . self::RETRY_AFTER_SECONDS]);
        }

        $idShop = (int) $this->context->shop->id;
        if (array_diff($this->record->grantedKeys(), $module->optionalCategoryIds()) !== []
            || !$module->bannerVersionStore()->exists($this->record->bannerVersion(), $idShop)
        ) {
            $this->refuse(self::HTTP_BAD_REQUEST);
        }

        $consentId = $this->record->consentId();
        if ($consentId === null) {
            $consentId = ScmConsentRecordStore::newConsentId();
        }
        $module->consentRecordStore()->insert(
            $idShop,
            $consentId,
            $this->record->action(),
            $this->record->grantedKeys(),
            $this->record->bannerVersion(),
            $this->record->choicePage()
        );

        $this->sendJson(self::HTTP_OK, ['status' => self::STATUS_OK, 'consent_id' => $consentId]);
    }

    private function sameOriginPolicy()
    {
        $shop = $this->context->shop;

        return new ScmSameOriginPolicy([(string) $shop->domain, (string) $shop->domain_ssl]);
    }

    /** A declared length above the limit is refused unread; otherwise at most one byte more than the limit is read. */
    private function readBody()
    {
        $declared = $this->serverValue('CONTENT_LENGTH');
        if ($declared !== null && ctype_digit($declared) && (int) $declared > ScmConsentRecordRequest::MAX_BODY_BYTES) {
            $this->refuse(self::HTTP_PAYLOAD_TOO_LARGE);
        }

        $body = file_get_contents('php://input', false, null, 0, ScmConsentRecordRequest::MAX_BODY_BYTES + 1);
        if ($body === false || strlen($body) > ScmConsentRecordRequest::MAX_BODY_BYTES) {
            $this->refuse(self::HTTP_PAYLOAD_TOO_LARGE);
        }

        return $body;
    }

    private function isPostRequest()
    {
        return $this->serverValue('REQUEST_METHOD') === 'POST';
    }

    private function serverValue($name)
    {
        return isset($_SERVER[$name]) && is_string($_SERVER[$name]) ? $_SERVER[$name] : null;
    }

    private function refuse($httpCode, array $extraHeaders = [])
    {
        $this->sendJson($httpCode, ['status' => self::STATUS_ERROR], $extraHeaders);
    }

    private function sendJson($httpCode, array $body, array $extraHeaders = [])
    {
        http_response_code($httpCode);
        header('Content-Type: application/json');
        header('Cache-Control: no-store');
        header('X-Robots-Tag: noindex');
        foreach ($extraHeaders as $header) {
            header($header);
        }

        die(json_encode($body, self::JSON_FLAGS));
    }
}
