<?php
/**
 * scm_cookieconsent — the sequence of one consent record request, after the HTTP checks of the controller
 *
 * The client never chooses the id of a new row: a valid signed id, or a bare id with a row from before the signed-id
 * cutoff, is kept; anything else gets a fresh server-issued id. Refusals come from ScmConsentRecordDecision, stage by
 * stage, so no query runs before the rate limit and each daily counter is only spent by a record that would be stored.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentRecordFlow
{
    const RETRY_AFTER_SECONDS       = 60;
    const DAILY_RETRY_AFTER_SECONDS = 3600;

    const DAILY_CAP_FACTS = ['dailyBudgetAllowed', 'clientNewIdAllowed', 'perIdAllowed'];

    /** @var ScmConsentIdSigner */
    private $signer;
    /** @var ScmSettings */
    private $settings;
    /** @var ScmRateLimiter */
    private $limiter;
    /** @var ScmNewIdBudget */
    private $budget;
    /** @var ScmConsentRecordStore */
    private $store;
    /** @var ScmBannerVersionStore */
    private $bannerVersions;
    /** @var callable returns the int[] ids of the categories a visitor may grant; asked only after the rate stage */
    private $optionalCategoryIds;

    public function __construct(
        ScmConsentIdSigner $signer,
        ScmSettings $settings,
        ScmRateLimiter $limiter,
        ScmNewIdBudget $budget,
        ScmConsentRecordStore $store,
        ScmBannerVersionStore $bannerVersions,
        callable $optionalCategoryIds
    ) {
        $this->signer              = $signer;
        $this->settings            = $settings;
        $this->limiter             = $limiter;
        $this->budget              = $budget;
        $this->store               = $store;
        $this->bannerVersions      = $bannerVersions;
        $this->optionalCategoryIds = $optionalCategoryIds;
    }

    /**
     * @param string $clientId the client key of the (resolved) address, 32 lowercase hex characters
     * @param int    $idShop
     *
     * @return ScmConsentRecordOutcome stored (answer with the signed id) or refused (status, Retry-After)
     *
     * @throws RuntimeException when a statement fails
     */
    public function process(ScmConsentRecordRequest $record, $clientId, $idShop)
    {
        $idShop     = (int) $idShop;
        $suppliedId = $record->consentId();
        $signedId   = $suppliedId === null ? null : $this->signer->verify($suppliedId, $idShop);

        $facts = $this->rateFacts($clientId, $signedId !== null);
        if (($refusal = $this->refusalFor($facts)) !== null) {
            return $refusal;
        }

        $facts += [
            'grantedKeysWhitelisted' => array_diff($record->grantedKeys(), call_user_func($this->optionalCategoryIds)) === [],
            'bannerVersionKnown'     => $this->bannerVersions->exists($record->bannerVersion(), $idShop),
            'action'                 => $record->action(),
            'grantedKeys'            => $record->grantedKeys(),
        ];
        if (($refusal = $this->refusalFor($facts)) !== null) {
            return $refusal;
        }

        $knownId               = $signedId !== null ? $signedId : $this->legacyIdFromBeforeTheCutoff($suppliedId, $idShop);
        $facts['knownVisitor'] = $knownId !== null;

        if ($knownId === null) {
            return $this->storeForNewVisitor($record, $clientId, $idShop, $facts);
        }

        return $this->storeForKnownVisitor($record, $knownId, $idShop, $facts);
    }

    private function storeForNewVisitor(ScmConsentRecordRequest $record, $clientId, $idShop, array $facts)
    {
        $consentId = substr($this->signer->issue($idShop), 0, ScmConsentIdSigner::ID_LENGTH);

        $facts['clientNewIdAllowed'] = $this->budget->takeForClient($clientId);
        if (($refusal = $this->refusalFor($facts)) !== null) {
            return $refusal;
        }
        $facts['dailyBudgetAllowed'] = $this->budget->take();
        if (($refusal = $this->refusalFor($facts)) !== null) {
            return $refusal;
        }
        // The record that issues an id is the first stored record of that id.
        $this->budget->takeForConsentId($consentId);

        return $this->insert($record, $consentId, $idShop);
    }

    private function storeForKnownVisitor(ScmConsentRecordRequest $record, $consentId, $idShop, array $facts)
    {
        $facts['duplicateRecord'] = $this->store->existsIdentical($idShop, $consentId, $record->action(), $record->grantedKeys(), $record->bannerVersion());
        if ($facts['duplicateRecord']) {
            return ScmConsentRecordOutcome::stored($this->signer->sign($consentId, $idShop));
        }

        $facts['perIdAllowed'] = $this->budget->takeForConsentId($consentId);
        if (($refusal = $this->refusalFor($facts)) !== null) {
            return $refusal;
        }
        $facts['knownGlobalAllowed'] = $this->limiter->allowKnownRecord();
        if (($refusal = $this->refusalFor($facts)) !== null) {
            return $refusal;
        }

        return $this->insert($record, $consentId, $idShop);
    }

    private function insert(ScmConsentRecordRequest $record, $consentId, $idShop)
    {
        $this->store->insert(
            $idShop,
            $consentId,
            $record->action(),
            $record->grantedKeys(),
            $record->bannerVersion(),
            $record->choicePage()
        );

        return ScmConsentRecordOutcome::stored($this->signer->sign($consentId, $idShop));
    }

    /** @return array the answers of the limiter: a signed id meets the client bucket only, everyone else the new-visitor global too */
    private function rateFacts($clientId, $signedIdIsValid)
    {
        if ($signedIdIsValid) {
            return ['knownVisitor' => true, 'clientAllowed' => $this->limiter->allowKnownVisitor($clientId)];
        }
        $allowed = $this->limiter->allowNewVisitor($clientId);

        return ['knownVisitor' => false, 'clientAllowed' => $allowed, 'globalAllowed' => $allowed];
    }

    /**
     * @return string|null the bare 32 hex id when the register holds a row for it recorded before the signed-id cutoff, so an
     *                     old cookie is upgraded once; without a valid cutoff setting no bare id is trusted
     */
    private function legacyIdFromBeforeTheCutoff($suppliedId, $idShop)
    {
        if ($suppliedId === null || preg_match(ScmConsentRecordStore::CONSENT_ID_PATTERN, $suppliedId) !== 1) {
            return null;
        }
        $cutoff = $this->settings->get(ScmConsentIdSigner::SIGNED_SINCE_SETTING);
        if (preg_match(ScmConsentRecordStore::DATE_TIME_PATTERN, $cutoff) !== 1) {
            return null;
        }

        return $this->store->hasRecordsFor($suppliedId, $idShop, $cutoff) ? $suppliedId : null;
    }

    /** @return ScmConsentRecordOutcome|null the refusal the facts so far earn, null while the record may go on */
    private function refusalFor(array $facts)
    {
        $status = ScmConsentRecordDecision::refusalStatus($facts);
        if ($status === null) {
            return null;
        }
        if ($status !== ScmConsentRecordDecision::STATUS_TOO_MANY_REQUESTS) {
            return ScmConsentRecordOutcome::refused($status);
        }

        return ScmConsentRecordOutcome::refused($status, $this->aDailyCapRefused($facts) ? self::DAILY_RETRY_AFTER_SECONDS : self::RETRY_AFTER_SECONDS);
    }

    private function aDailyCapRefused(array $facts)
    {
        foreach (self::DAILY_CAP_FACTS as $capFact) {
            if (($facts[$capFact] ?? true) === false) {
                return true;
            }
        }

        return false;
    }
}
