<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D6, D8, D19 (guards M18, M19 of the audit).
 *
 * ScmConsentRecordDecision is a pure class: the controller gathers the facts (the limiter and the budget are asked in stages, so
 * a fact may be absent when its question was never asked) and the class answers with the refusal status or null.
 * Contract assumed here (the design names the class and the inputs, not the signature):
 *
 *   ScmConsentRecordDecision::refusalStatus(array $facts): int|null
 *
 * facts: clientAllowed bool, knownVisitor bool (valid signed id, or a legacy id that already has rows), globalAllowed bool
 * (asked for a new visitor only), grantedKeysWhitelisted bool, bannerVersionKnown bool, action string, grantedKeys int[],
 * dailyBudgetAllowed bool (asked for a brand-new id only). Constants: STATUS_BAD_REQUEST = 400, STATUS_TOO_MANY_REQUESTS = 429.
 * Order (D6): client limit, global limit (new visitors only), whitelist / banner version / action-granted agreement (400),
 * then the daily budget (new visitors only). A known visitor is never refused by the global bucket or the daily budget.
 */
use PHPUnit\Framework\TestCase;

if (!class_exists('ScmConsentRecordDecision', false) && is_file(__DIR__ . '/../../classes/ScmConsentRecordDecision.php')) {
    require_once __DIR__ . '/../../classes/ScmConsentRecordDecision.php';
}

final class ScmConsentRecordDecisionTest extends TestCase
{
    private static function facts(array $overrides = [])
    {
        return array_merge([
            'clientAllowed' => true,
            'knownVisitor' => false,
            'globalAllowed' => true,
            'grantedKeysWhitelisted' => true,
            'bannerVersionKnown' => true,
            'action' => 'save_selection',
            'grantedKeys' => [3],
            'dailyBudgetAllowed' => true,
        ], $overrides);
    }

    public function testTheStatusConstants()
    {
        $this->assertSame(400, ScmConsentRecordDecision::STATUS_BAD_REQUEST);
        $this->assertSame(429, ScmConsentRecordDecision::STATUS_TOO_MANY_REQUESTS);
    }

    /** @dataProvider decisionTable */
    public function testRefusalStatus($expected, array $overrides)
    {
        $this->assertSame($expected, ScmConsentRecordDecision::refusalStatus(self::facts($overrides)));
    }

    public function decisionTable()
    {
        return [
            // the happy paths
            'new visitor, everything fine' => [null, []],
            'known visitor, everything fine' => [null, ['knownVisitor' => true]],

            // client limit (M18), for new and known visitors alike
            'new visitor over the client limit' => [429, ['clientAllowed' => false]],
            'known visitor over the client limit' => [429, ['clientAllowed' => false, 'knownVisitor' => true]],

            // global bucket: new visitors only
            'new visitor, global bucket full' => [429, ['globalAllowed' => false]],
            'known visitor, global bucket full is ignored' => [null, ['knownVisitor' => true, 'globalAllowed' => false]],

            // daily budget: new visitors only
            'new visitor, daily budget used up' => [429, ['dailyBudgetAllowed' => false]],
            'known visitor, daily budget used up is ignored' => [null, ['knownVisitor' => true, 'dailyBudgetAllowed' => false]],
            'known visitor, global and daily both refuse' => [null, ['knownVisitor' => true, 'globalAllowed' => false, 'dailyBudgetAllowed' => false]],

            // whitelist (M19) and banner version
            'granted key outside the whitelist, new' => [400, ['grantedKeysWhitelisted' => false]],
            'granted key outside the whitelist, known' => [400, ['grantedKeysWhitelisted' => false, 'knownVisitor' => true]],
            'unknown banner version, new' => [400, ['bannerVersionKnown' => false]],
            'unknown banner version, known' => [400, ['bannerVersionKnown' => false, 'knownVisitor' => true]],

            // action / granted agreement (D8, F-L4)
            'reject_optional with an empty list' => [null, ['action' => 'reject_optional', 'grantedKeys' => []]],
            'reject_optional with granted keys' => [400, ['action' => 'reject_optional', 'grantedKeys' => [3]]],
            'accept_all with granted keys' => [null, ['action' => 'accept_all', 'grantedKeys' => [2, 3, 4]]],
            'accept_all with an empty list' => [400, ['action' => 'accept_all', 'grantedKeys' => []]],
            'save_selection with an empty list' => [null, ['action' => 'save_selection', 'grantedKeys' => []]],
            'save_selection with a subset' => [null, ['action' => 'save_selection', 'grantedKeys' => [2, 4]]],
            'known visitor, reject_optional with granted keys' => [400, ['knownVisitor' => true, 'action' => 'reject_optional', 'grantedKeys' => [2]]],
            'unknown action' => [400, ['action' => 'accept_some']],

            // order: rate first, then 400, then the daily budget
            'client refusal wins over a bad version' => [429, ['clientAllowed' => false, 'bannerVersionKnown' => false]],
            'global refusal wins over a bad whitelist' => [429, ['globalAllowed' => false, 'grantedKeysWhitelisted' => false]],
            'a bad request wins over an empty daily budget' => [400, ['dailyBudgetAllowed' => false, 'bannerVersionKnown' => false]],
            'a disagreement wins over an empty daily budget' => [400, ['dailyBudgetAllowed' => false, 'action' => 'accept_all', 'grantedKeys' => []]],
        ];
    }

    /** Each guard removed must flip a row: every refusal row above is the only thing that stops this request. */
    public function testEachGuardIsTheOnlyReasonOfItsRefusal()
    {
        $this->assertNull(ScmConsentRecordDecision::refusalStatus(self::facts()));

        foreach ([
            'clientAllowed' => false,
            'globalAllowed' => false,
            'dailyBudgetAllowed' => false,
            'grantedKeysWhitelisted' => false,
            'bannerVersionKnown' => false,
        ] as $fact => $value) {
            $this->assertNotNull(ScmConsentRecordDecision::refusalStatus(self::facts([$fact => $value])), $fact . ' must refuse');
        }
        $this->assertSame(400, ScmConsentRecordDecision::refusalStatus(self::facts(['action' => 'reject_optional', 'grantedKeys' => [4]])));
    }
}
