<?php
/**
 * scm_cookieconsent — what became of one consent record request: stored (with the signed id to answer) or refused (status, wait)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentRecordOutcome
{
    /** @var string|null */
    private $signedConsentId;
    /** @var int|null */
    private $refusalStatus;
    /** @var int|null */
    private $retryAfterSeconds;

    private function __construct($signedConsentId, $refusalStatus, $retryAfterSeconds)
    {
        $this->signedConsentId   = $signedConsentId;
        $this->refusalStatus     = $refusalStatus;
        $this->retryAfterSeconds = $retryAfterSeconds;
    }

    /** @param string $signedConsentId "<id32>.<tag32>" */
    public static function stored($signedConsentId)
    {
        return new self($signedConsentId, null, null);
    }

    /**
     * @param int      $status            the HTTP status of the refusal
     * @param int|null $retryAfterSeconds only for a 429
     */
    public static function refused($status, $retryAfterSeconds = null)
    {
        return new self(null, $status, $retryAfterSeconds);
    }

    /** @return bool true when the record was stored, or was an identical repeat that is answered the same way */
    public function isAnswered()
    {
        return $this->signedConsentId !== null;
    }

    /** @return string|null "<id32>.<tag32>" when answered */
    public function signedConsentId()
    {
        return $this->signedConsentId;
    }

    /** @return int|null the HTTP status when refused */
    public function refusalStatus()
    {
        return $this->refusalStatus;
    }

    /** @return int|null the Retry-After seconds of a 429 */
    public function retryAfterSeconds()
    {
        return $this->retryAfterSeconds;
    }
}
