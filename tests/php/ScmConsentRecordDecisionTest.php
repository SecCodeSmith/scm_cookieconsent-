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

    /**
     * harden-privacy-and-consent-register D28 (S2 H1) and D30 (S2 M3). New facts, all "true" when never asked:
     *  - knownGlobalAllowed: the global per-minute ceiling of known visitors (asked for known visitors only, with the client limit);
     *  - perIdAllowed: the daily cap of stored records of one id (asked for known visitors only, after the 400 checks);
     *  - clientNewIdAllowed: the per-client daily cap of new ids (asked for new visitors only, before the shop-wide budget).
     * A refusal of any of them is 429.
     *
     * @dataProvider volumeCapTable
     */
    public function testVolumeCaps($expected, array $overrides)
    {
        $this->assertSame($expected, ScmConsentRecordDecision::refusalStatus(self::facts($overrides)));
    }

    public function volumeCapTable()
    {
        $known = ['knownVisitor' => true];

        return [
            'known, the 11th record of one id in a day' => [429, $known + ['perIdAllowed' => false]],
            'known, a different id still has room' => [null, $known + ['perIdAllowed' => true]],
            'known, the global ceiling of known visitors is full' => [429, $known + ['knownGlobalAllowed' => false]],
            'known, ceiling full AND per-id fine' => [429, $known + ['knownGlobalAllowed' => false, 'perIdAllowed' => true]],
            'known, both caps fine' => [null, $known + ['knownGlobalAllowed' => true, 'perIdAllowed' => true]],
            'a bad request beats the per-id cap' => [400, $known + ['perIdAllowed' => false, 'bannerVersionKnown' => false]],
            'the client limit beats everything for a known visitor' => [429, $known + ['clientAllowed' => false, 'knownGlobalAllowed' => true]],
            'new, the known ceiling is irrelevant' => [null, ['knownGlobalAllowed' => false]],
            'new, the per-id cap is irrelevant' => [null, ['perIdAllowed' => false]],
            // harden-privacy-and-consent-register D34 (S2 H1 re-check): the known ceiling counts STORED records only, so it is asked
            // after validation, the action/granted agreement, the duplicate check and the per-id cap. New fact duplicateRecord (default
            // false): an identical record is answered normally and stores nothing, so no cap can refuse it.
            'known, a bad banner version beats the full ceiling (junk takes no unit)' => [400, $known + ['knownGlobalAllowed' => false, 'bannerVersionKnown' => false]],
            'known, a bad whitelist beats the full ceiling' => [400, $known + ['knownGlobalAllowed' => false, 'grantedKeysWhitelisted' => false]],
            'known, action/granted disagreement beats the full ceiling' => [400, $known + ['knownGlobalAllowed' => false, 'action' => 'reject_optional', 'grantedKeys' => [3]]],
            'known, a duplicate is answered even when the ceiling is full' => [null, $known + ['knownGlobalAllowed' => false, 'duplicateRecord' => true]],
            'known, a duplicate is answered even when the per-id cap is spent' => [null, $known + ['perIdAllowed' => false, 'duplicateRecord' => true]],
            'known, a duplicate with a bad version is still a 400' => [400, $known + ['duplicateRecord' => true, 'bannerVersionKnown' => false]],
            'known, a duplicate does not escape the client limit' => [429, $known + ['duplicateRecord' => true, 'clientAllowed' => false]],
            'known, a stored record at the full ceiling is refused' => [429, $known + ['knownGlobalAllowed' => false, 'duplicateRecord' => false]],
            'known, the per-id cap and the full ceiling together' => [429, $known + ['perIdAllowed' => false, 'knownGlobalAllowed' => false]],
            'new, a duplicate flag changes nothing' => [null, ['duplicateRecord' => true]],
            'new, a duplicate flag does not bypass the per-client new-id cap' => [429, ['duplicateRecord' => true, 'clientNewIdAllowed' => false]],
            'new, a duplicate flag does not bypass the daily budget' => [429, ['duplicateRecord' => true, 'dailyBudgetAllowed' => false]],
            'new, the per-client new-id cap is spent' => [429, ['clientNewIdAllowed' => false]],
            'known, the per-client new-id cap is irrelevant' => [null, $known + ['clientNewIdAllowed' => false]],
            'new, the per-client cap is spent and the shop budget too' => [429, ['clientNewIdAllowed' => false, 'dailyBudgetAllowed' => false]],
            'a bad request beats the per-client new-id cap' => [400, ['clientNewIdAllowed' => false, 'bannerVersionKnown' => false]],
        ];
    }

    /** Each guard removed must flip a row: every refusal row above is the only thing that stops this request. */
    public function testEachGuardIsTheOnlyReasonOfItsRefusal()
    {
        $this->assertNull(ScmConsentRecordDecision::refusalStatus(self::facts()));

        foreach ([
            'clientAllowed' => 429,
            'globalAllowed' => 429,
            'dailyBudgetAllowed' => 429,
            'grantedKeysWhitelisted' => 400,
            'bannerVersionKnown' => 400,
        ] as $fact => $status) {
            $this->assertSame($status, ScmConsentRecordDecision::refusalStatus(self::facts([$fact => false])), $fact . ' must refuse with its own status');
        }
        $this->assertSame(400, ScmConsentRecordDecision::refusalStatus(self::facts(['action' => 'reject_optional', 'grantedKeys' => [4]])));
    }
}
