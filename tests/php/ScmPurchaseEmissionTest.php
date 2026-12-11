<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D12 and D19 (audit F-M1, mutants M16 and M17).
 *
 * Contract fixed by this test (the planner left the signatures open; the implementer follows them):
 *   ScmPurchaseEmission::MAX_ORDER_AGE_DAYS = 90
 *   ScmPurchaseEmission::OK, PREDATES_EMISSION_START, TOO_OLD, STATE_BLOCKED  (string constants, all different)
 *   ScmPurchaseEmission::window($orderDateAdd, $emitFrom, $now): OK | PREDATES_EMISSION_START | TOO_OLD
 *       dates are 'Y-m-d H:i:s' strings in one timezone; an emission start that is missing or not a valid date time
 *       fails closed (PREDATES_EMISSION_START); the start is checked before the age; an order older than 90 days
 *       is TOO_OLD (the purged ledger row would otherwise let a revisit claim the purchase again).
 *   ScmPurchaseEmission::check($orderDateAdd, $emitFrom, $now, ScmPurchaseStateGate $gate, $stateId):
 *       window() first, then the state gate (STATE_BLOCKED); OK only when all pass.
 *   ScmPurchaseEmission::allows(...same arguments as check): bool.
 * Pure PHP (PHP 7.1 syntax in production). The module's claimPurchase/renderPaymentWait/paymentstatus call it
 * (source pins at the end), so removing a guard from the class fails a row here and removing the call fails a pin.
 */
use PHPUnit\Framework\TestCase;

$scmEmissionFile = __DIR__ . '/../../classes/ScmPurchaseEmission.php';
if (is_file($scmEmissionFile)) {
    require_once $scmEmissionFile;
}

final class ScmPurchaseEmissionTest extends TestCase
{
    const NOW = '2026-12-11 12:00:00';
    const EMIT_FROM = '2026-01-01 00:00:00';

    private static function daysBeforeNow($days)
    {
        return date('Y-m-d H:i:s', strtotime(self::NOW . ' -' . $days . ' days'));
    }

    private static function gateBlocking(array $blocked)
    {
        return new ScmPurchaseStateGate($blocked);
    }

    public function testTheRetentionIsNinetyDays()
    {
        $this->assertSame(90, ScmPurchaseEmission::MAX_ORDER_AGE_DAYS);
    }

    public function testTheVerdictsAreDistinct()
    {
        $verdicts = [
            ScmPurchaseEmission::OK,
            ScmPurchaseEmission::PREDATES_EMISSION_START,
            ScmPurchaseEmission::TOO_OLD,
            ScmPurchaseEmission::STATE_BLOCKED,
        ];

        $this->assertCount(4, array_unique($verdicts));
    }

    public function windowProvider()
    {
        return [
            'an order of 89 days emits' => [self::daysBeforeNow(89), self::EMIT_FROM, ScmPurchaseEmission::OK],
            'an order of today emits' => [self::NOW, self::EMIT_FROM, ScmPurchaseEmission::OK],
            'an order of 91 days does not' => [self::daysBeforeNow(91), self::EMIT_FROM, ScmPurchaseEmission::TOO_OLD],
            'an order of a year does not' => [self::daysBeforeNow(365), '2020-01-01 00:00:00', ScmPurchaseEmission::TOO_OLD],
            'before the emission start' => ['2026-11-30 23:59:59', '2026-12-01 00:00:00', ScmPurchaseEmission::PREDATES_EMISSION_START],
            'exactly at the emission start emits' => ['2026-12-01 00:00:00', '2026-12-01 00:00:00', ScmPurchaseEmission::OK],
            'after the emission start emits' => ['2026-12-01 00:00:01', '2026-12-01 00:00:00', ScmPurchaseEmission::OK],
            'start missing fails closed' => [self::NOW, '', ScmPurchaseEmission::PREDATES_EMISSION_START],
            'start null fails closed' => [self::NOW, null, ScmPurchaseEmission::PREDATES_EMISSION_START],
            'start malformed fails closed' => [self::NOW, 'yesterday', ScmPurchaseEmission::PREDATES_EMISSION_START],
            'start impossible date fails closed' => [self::NOW, '2026-13-45 99:00:00', ScmPurchaseEmission::PREDATES_EMISSION_START],
            'start before age: both fail, the start is named first' => [self::daysBeforeNow(200), '2026-12-01 00:00:00', ScmPurchaseEmission::PREDATES_EMISSION_START],
        ];
    }

    /** @dataProvider windowProvider */
    public function testWindow($dateAdd, $emitFrom, $expected)
    {
        $this->assertSame($expected, ScmPurchaseEmission::window($dateAdd, $emitFrom, self::NOW));
    }

    public function checkProvider()
    {
        return [
            'all pass' => [self::daysBeforeNow(1), self::EMIT_FROM, [3], 2, ScmPurchaseEmission::OK],
            'blocked state' => [self::daysBeforeNow(1), self::EMIT_FROM, [2, 3], 2, ScmPurchaseEmission::STATE_BLOCKED],
            'state zero is never allowed' => [self::daysBeforeNow(1), self::EMIT_FROM, [], 0, ScmPurchaseEmission::STATE_BLOCKED],
            'predates the start, state fine' => ['2025-12-31 23:59:59', self::EMIT_FROM, [], 2, ScmPurchaseEmission::PREDATES_EMISSION_START],
            'too old, state fine' => [self::daysBeforeNow(91), self::EMIT_FROM, [], 2, ScmPurchaseEmission::TOO_OLD],
            'too old and blocked: the window answers first' => [self::daysBeforeNow(91), self::EMIT_FROM, [2], 2, ScmPurchaseEmission::TOO_OLD],
        ];
    }

    /** @dataProvider checkProvider */
    public function testCheckCombinesTheWindowAndTheStateGate($dateAdd, $emitFrom, array $blocked, $stateId, $expected)
    {
        $verdict = ScmPurchaseEmission::check($dateAdd, $emitFrom, self::NOW, self::gateBlocking($blocked), $stateId);

        $this->assertSame($expected, $verdict);
        $this->assertSame($expected === ScmPurchaseEmission::OK, ScmPurchaseEmission::allows($dateAdd, $emitFrom, self::NOW, self::gateBlocking($blocked), $stateId));
    }

    public function testClassIsFinal()
    {
        $this->assertTrue((new ReflectionClass(ScmPurchaseEmission::class))->isFinal());
    }

    /* The module and the controller must keep calling the decision; the pure class alone does not stop a mutant that drops the call. */

    private static function source($relativePath)
    {
        $path = __DIR__ . '/../../' . $relativePath;
        self::assertFileExists($path);

        return (string) file_get_contents($path);
    }

    private static function functionBody($source, $name)
    {
        $start = strpos($source, 'function ' . $name . '(');
        self::assertNotFalse($start, 'precondition: function ' . $name . ' exists');
        $next = preg_match('/\n    (?:public |private |protected )?(?:static )?function /', $source, $match, PREG_OFFSET_CAPTURE, $start + 10) ? $match[0][1] : strlen($source);

        return substr($source, $start, $next - $start);
    }

    /** @dataProvider callSiteProvider */
    public function testTheCallSiteUsesTheEmissionDecision($file, $function)
    {
        $body = self::functionBody(self::source($file), $function);

        $this->assertMatchesRegularExpression('/ScmPurchaseEmission::(?:check|allows|window)\(/', $body);
    }

    public function callSiteProvider()
    {
        return [
            'claimPurchase (M16, M17)' => ['scm_cookieconsent.php', 'claimPurchase'],
            'renderPaymentWait' => ['scm_cookieconsent.php', 'renderPaymentWait'],
            'payment status answer' => ['controllers/front/paymentstatus.php', 'answerForOrder'],
        ];
    }

    public function testClaimPurchaseStillRecordsTheViewBeforeItClaims()
    {
        $body = self::functionBody(self::source('scm_cookieconsent.php'), 'claimPurchase');

        $decision = strpos($body, 'ScmPurchaseEmission::');

        $this->assertNotFalse($decision, 'the claim runs the emission decision');
        $this->assertLessThan(strpos($body, '->claim('), strpos($body, '->recordView('));
        $this->assertLessThan(strpos($body, '->claim('), $decision, 'the decision comes before the claim');
    }
}
