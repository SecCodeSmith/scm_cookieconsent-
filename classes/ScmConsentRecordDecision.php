<?php
/**
 * scm_cookieconsent — which refusal a consent record request earns, from the facts the controller gathered
 *
 * Order: client limit, global limit (new visitors only), whitelist / banner version / action-granted agreement,
 * then the daily budget (new visitors only). A known visitor is never refused by the global bucket or the daily budget.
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

        if ($facts['clientAllowed'] !== true || (!$knownVisitor && $facts['globalAllowed'] !== true)) {
            return self::STATUS_TOO_MANY_REQUESTS;
        }
        if ($facts['grantedKeysWhitelisted'] !== true
            || $facts['bannerVersionKnown'] !== true
            || !self::actionAgreesWithGranted($facts['action'], $facts['grantedKeys'])
        ) {
            return self::STATUS_BAD_REQUEST;
        }
        if (!$knownVisitor && $facts['dailyBudgetAllowed'] !== true) {
            return self::STATUS_TOO_MANY_REQUESTS;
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
