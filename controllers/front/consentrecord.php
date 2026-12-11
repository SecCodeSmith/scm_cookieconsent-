<?php
/**
 * scm_cookieconsent — consent record endpoint
 *
 * Stores one record per saved banner choice and issues the signed consent ID. POST only, same origin only,
 * JSON of at most 2 KB, rate limited per client (and globally for new visitors) before any lookup, with a daily budget of new ids. Every refusal is the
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

    const RETRY_AFTER_SECONDS       = 60;
    const DAILY_RETRY_AFTER_SECONDS = 3600;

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

    /** Checks 6-9; a database failure answers 503 without a log line, so the endpoint cannot fill ps_log. */
    public function postProcess()
    {
        try {
            $this->storeRecord();
        } catch (Throwable $e) {
            $this->refuse(self::HTTP_UNAVAILABLE);
        }
    }

    /**
     * The client never chooses the id of a new row: a valid signed id or a legacy id that already has rows is kept,
     * anything else gets a fresh server-issued id. Refusals come from ScmConsentRecordDecision, stage by stage, so
     * no query runs before the rate limit and the daily budget is only spent on a brand-new id.
     */
    private function storeRecord()
    {
        $module = $this->module;
        $idShop = (int) $this->context->shop->id;
        $signer = $module->consentIdSigner();

        $suppliedId = $this->record->consentId();
        $signedId   = $suppliedId === null ? null : $signer->verify($suppliedId);

        $facts = $this->rateFacts($signedId !== null);
        $this->refuseWhenDecided($facts);

        $facts += [
            'grantedKeysWhitelisted' => array_diff($this->record->grantedKeys(), $module->optionalCategoryIds()) === [],
            'bannerVersionKnown'     => $module->bannerVersionStore()->exists($this->record->bannerVersion(), $idShop),
            'action'                 => $this->record->action(),
            'grantedKeys'            => $this->record->grantedKeys(),
        ];
        $this->refuseWhenDecided($facts);

        $store   = $module->consentRecordStore();
        $knownId = $signedId !== null ? $signedId : $this->legacyIdWithRecords($suppliedId, $idShop);
        $facts['knownVisitor'] = $knownId !== null;
        if ($knownId === null) {
            $facts['dailyBudgetAllowed'] = $module->newIdBudget()->take();
        }
        $this->refuseWhenDecided($facts);

        $wireId    = $knownId !== null ? $signer->sign($knownId) : $signer->issue();
        $consentId = substr($wireId, 0, ScmConsentIdSigner::ID_LENGTH);

        if ($knownId === null || !$store->existsIdentical($idShop, $consentId, $this->record->action(), $this->record->grantedKeys(), $this->record->bannerVersion())) {
            $store->insert(
                $idShop,
                $consentId,
                $this->record->action(),
                $this->record->grantedKeys(),
                $this->record->bannerVersion(),
                $this->record->choicePage()
            );
        }

        $this->sendJson(self::HTTP_OK, ['status' => self::STATUS_OK, 'consent_id' => $wireId]);
    }

    /** @return array the answers of the limiter: a signed id only meets the client bucket, everyone else the global one too */
    private function rateFacts($signedIdIsValid)
    {
        $module    = $this->module;
        $clientKey = new ScmClientKey($module->dailyRateKey()->current());
        $clientId  = $clientKey->of($module->clientAddress()->resolve($this->serverValue('REMOTE_ADDR'), $this->serverValue('HTTP_CF_CONNECTING_IP')));
        $limiter   = $module->consentRateLimiter();

        if ($signedIdIsValid) {
            return ['knownVisitor' => true, 'clientAllowed' => $limiter->allowKnownVisitor($clientId)];
        }
        $allowed = $limiter->allowNewVisitor($clientId);

        return ['knownVisitor' => false, 'clientAllowed' => $allowed, 'globalAllowed' => $allowed];
    }

    /** @return string|null the legacy 32 hex id when the register already holds a row for it, so an old cookie is upgraded once */
    private function legacyIdWithRecords($suppliedId, $idShop)
    {
        if ($suppliedId === null || preg_match(ScmConsentRecordStore::CONSENT_ID_PATTERN, $suppliedId) !== 1) {
            return null;
        }

        return $this->module->consentRecordStore()->hasRecordsFor($suppliedId, $idShop) ? $suppliedId : null;
    }

    private function refuseWhenDecided(array $facts)
    {
        $status = ScmConsentRecordDecision::refusalStatus($facts);
        if ($status === null) {
            return;
        }
        if ($status === ScmConsentRecordDecision::STATUS_TOO_MANY_REQUESTS) {
            $retryAfter = ($facts['dailyBudgetAllowed'] ?? true) === false ? self::DAILY_RETRY_AFTER_SECONDS : self::RETRY_AFTER_SECONDS;
            $this->refuse($status, ['Retry-After: ' . $retryAfter]);
        }
        $this->refuse($status);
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
