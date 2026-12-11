<?php
/**
 * scm_cookieconsent — which refusal a consent record request earns, from the facts the controller gathered
 *
 * Order: client limit, global limit (the ceiling of known visitors, or the new-visitor bucket), whitelist / banner version / action-granted agreement,
 * then the daily caps (per id for a known visitor; per client, then shop-wide, for a new one). A known visitor is never
 * refused by the new-visitor global bucket or the shop-wide budget.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentRecordDecision
{
    const STATUS_BAD_REQUEST      = 400;
    const STATUS_TOO_MANY_REQUESTS = 429;

    /** A fact whose question was never asked (the stages run in order and stop at the first refusal) does not refuse. */
    const UNASKED_FACTS = [
        'clientAllowed'          => true,
        'knownVisitor'           => false,
        'globalAllowed'          => true,
        'grantedKeysWhitelisted' => true,
        'bannerVersionKnown'     => true,
        'action'                 => ScmConsentRecordStore::ACTION_SAVE_SELECTION,
        'grantedKeys'            => [],
        'dailyBudgetAllowed'     => true,
        'knownGlobalAllowed'     => true,
        'perIdAllowed'           => true,
        'clientNewIdAllowed'     => true,
    ];

    private function __construct()
    {
    }

    /**
     * @param array $facts any of the keys of UNASKED_FACTS
     *
     * @return int|null the HTTP status of the refusal, null when the record may be stored
     */
    public static function refusalStatus(array $facts)
    {
        $facts        = $facts + self::UNASKED_FACTS;
        $knownVisitor = $facts['knownVisitor'] === true;

        $globalFact = $knownVisitor ? 'knownGlobalAllowed' : 'globalAllowed';
        if ($facts['clientAllowed'] !== true || $facts[$globalFact] !== true) {
            return self::STATUS_TOO_MANY_REQUESTS;
        }
        if ($facts['grantedKeysWhitelisted'] !== true
            || $facts['bannerVersionKnown'] !== true
            || !self::actionAgreesWithGranted($facts['action'], $facts['grantedKeys'])
        ) {
            return self::STATUS_BAD_REQUEST;
        }

        return self::volumeCapRefusal($facts, $knownVisitor);
    }

    /** The daily caps: a known visitor meets the per-id cap, a new one the per-client cap and then the shop-wide budget. */
    private static function volumeCapRefusal(array $facts, $knownVisitor)
    {
        $capFacts = $knownVisitor ? ['perIdAllowed'] : ['clientNewIdAllowed', 'dailyBudgetAllowed'];
        foreach ($capFacts as $capFact) {
            if ($facts[$capFact] !== true) {
                return self::STATUS_TOO_MANY_REQUESTS;
            }
        }

        return null;
    }

    private static function actionAgreesWithGranted($action, array $grantedKeys)
    {
        switch ($action) {
            case ScmConsentRecordStore::ACTION_REJECT_OPTIONAL:
                return $grantedKeys === [];
            case ScmConsentRecordStore::ACTION_ACCEPT_ALL:
                return $grantedKeys !== [];
            case ScmConsentRecordStore::ACTION_SAVE_SELECTION:
                return true;
            default:
                return false;
        }
    }
}
