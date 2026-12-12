<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D13 and D19 (audit F-M1, mutants M20, M21, M22).
 *
 * Contract fixed by this test (the planner left the signatures open; the implementer follows them):
 *   ScmPaymentStatusDecision::FORBIDDEN, STOP, DONE, PENDING, PAID  (string constants: 'forbidden', 'stop', 'done', 'pending', 'paid')
 *   ScmPaymentStatusDecision::decide(array $facts, callable $countPaidCheck): string
 *     $facts (bool unless noted; a missing key counts as false / not ok, so the answer fails closed):
 *       token_valid          the signed token named an order
 *       ledger_row_exists    the order has a ledger row
 *       sending              the payment-complete conversion is switched on
 *       window               ScmPurchaseEmission verdict string (OK, PREDATES_EMISSION_START, TOO_OLD)
 *       paid_already_emitted the ledger row has paid_emitted_at
 *       state_allowed        the order state is not on the block list
 *       has_been_paid        the order was paid
 *     $countPaidCheck: called with no argument and returns true while the order is under the cap. It is called
 *     exactly when every earlier check passed (so a forged or stopped request never burns the cap) and before the
 *     paid_already_emitted check.
 *   Order of the answer: token -> forbidden; no row -> forbidden; not sending / window not OK -> stop;
 *   cap reached -> stop; paid_already_emitted -> done; blocked state -> stop; not paid -> pending; paid -> paid.
 *   The caller still claims the paid conversion; the decision only says "paid".
 */
use PHPUnit\Framework\TestCase;

final class ScmPaymentStatusDecisionTest extends TestCase
{
    /** @var int */
    private $capCalls;

    protected function setUp(): void
    {
        $this->capCalls = 0;
    }

    private static function facts(array $overrides = [])
    {
        return array_merge([
            'token_valid' => true,
            'ledger_row_exists' => true,
            'sending' => true,
            'window' => ScmPurchaseEmission::OK,
            'paid_already_emitted' => false,
            'state_allowed' => true,
            'has_been_paid' => true,
        ], $overrides);
    }

    private function decide(array $facts, $capAllows = true)
    {
        $self = $this;

        return ScmPaymentStatusDecision::decide($facts, function () use ($self, $capAllows) {
            $self->capCalls++;

            return $capAllows;
        });
    }

    public function answerProvider()
    {
        return [
            'paid order' => [[], true, ScmPaymentStatusDecision::PAID, 1],
            'tokenless or forged' => [['token_valid' => false], true, ScmPaymentStatusDecision::FORBIDDEN, 0],
            'no ledger row' => [['ledger_row_exists' => false], true, ScmPaymentStatusDecision::FORBIDDEN, 0],
            'conversion not sending' => [['sending' => false], true, ScmPaymentStatusDecision::STOP, 0],
            'order predates the emission start' => [['window' => ScmPurchaseEmission::PREDATES_EMISSION_START], true, ScmPaymentStatusDecision::STOP, 0],
            'order too old' => [['window' => ScmPurchaseEmission::TOO_OLD], true, ScmPaymentStatusDecision::STOP, 0],
            'cap reached' => [[], false, ScmPaymentStatusDecision::STOP, 1],
            'cap reached beats done' => [['paid_already_emitted' => true], false, ScmPaymentStatusDecision::STOP, 1],
            'paid conversion already sent' => [['paid_already_emitted' => true], true, ScmPaymentStatusDecision::DONE, 1],
            'blocked state' => [['state_allowed' => false], true, ScmPaymentStatusDecision::STOP, 1],
            'blocked state and not paid: stop wins' => [['state_allowed' => false, 'has_been_paid' => false], true, ScmPaymentStatusDecision::STOP, 1],
            'not paid yet' => [['has_been_paid' => false], true, ScmPaymentStatusDecision::PENDING, 1],
            'done beats a blocked state' => [['paid_already_emitted' => true, 'state_allowed' => false], true, ScmPaymentStatusDecision::DONE, 1],
            'forbidden beats everything' => [['token_valid' => false, 'sending' => false, 'window' => ScmPurchaseEmission::TOO_OLD], true, ScmPaymentStatusDecision::FORBIDDEN, 0],
            'no row beats stop' => [['ledger_row_exists' => false, 'sending' => false], true, ScmPaymentStatusDecision::FORBIDDEN, 0],
        ];
    }

    /** @dataProvider answerProvider */
    public function testAnswer(array $overrides, $capAllows, $expected, $expectedCapCalls)
    {
        $this->assertSame($expected, $this->decide(self::facts($overrides), $capAllows));
        $this->assertSame($expectedCapCalls, $this->capCalls, 'the cap is counted only after the earlier checks, and once');
    }

    public function testAnEmptyFactListFailsClosed()
    {
        $this->assertSame(ScmPaymentStatusDecision::FORBIDDEN, $this->decide([]));
        $this->assertSame(0, $this->capCalls);
    }

    /** @dataProvider missingFactProvider */
    public function testAMissingFactNeverLeadsToPaid($missing)
    {
        $facts = self::facts();
        unset($facts[$missing]);

        $this->assertNotSame(ScmPaymentStatusDecision::PAID, $this->decide($facts));
    }

    public function missingFactProvider()
    {
        return [
            'token_valid' => ['token_valid'],
            'ledger_row_exists' => ['ledger_row_exists'],
            'sending' => ['sending'],
            'window' => ['window'],
            'state_allowed' => ['state_allowed'],
            'has_been_paid' => ['has_been_paid'],
        ];
    }

    public function testTheAnswersAreTheWireWordsOfTheEndpoint()
    {
        $this->assertSame('forbidden', ScmPaymentStatusDecision::FORBIDDEN);
        $this->assertSame('stop', ScmPaymentStatusDecision::STOP);
        $this->assertSame('done', ScmPaymentStatusDecision::DONE);
        $this->assertSame('pending', ScmPaymentStatusDecision::PENDING);
        $this->assertSame('paid', ScmPaymentStatusDecision::PAID);
    }

    /* Source pins on the controller: the guards live there and the PHPUnit suite cannot load it (audit F-M1). */

    private static function controller()
    {
        $path = __DIR__ . '/../../controllers/front/paymentstatus.php';
        self::assertFileExists($path);

        return (string) file_get_contents($path);
    }

    public function testTheControllerAnswersThroughTheDecision()
    {
        $this->assertStringContainsString('ScmPaymentStatusDecision::decide(', self::controller());
    }

    public function testTheControllerChecksMethodAndTokenBeforeTheStorefrontInitialisation()
    {
        $source = self::controller();
        $init = substr($source, strpos($source, 'function init()'), 900);

        $method = strpos($init, 'isPostRequest()');
        $token = strpos($init, 'verifiedOrderId()');
        $parent = strpos($init, 'parent::init()');

        $this->assertNotFalse($method, 'M15: the POST check is called');
        $this->assertNotFalse($token, 'M20: the token check is called');
        $this->assertNotFalse($parent);
        $this->assertLessThan($token, $method);
        $this->assertLessThan($parent, $token);
        $this->assertMatchesRegularExpression('/verifiedOrderId\(\);\s*if \(\$this->idOrder === 0\) \{\s*\$this->forbidden\(\);/', $init, 'a token that names no order ends in 403');
    }

    /** M22e (audit F4): a lost paid claim answers done and sends no conversion. */
    public function testALostPaidClaimAnswersDoneAndSendsNoConversion()
    {
        $source = self::controller();

        $this->assertMatchesRegularExpression('/if \(!\$this->module->purchaseLedger\(\)->claimPaid\([^{]*\)\s*\{\s*\$this->answer\(ScmPaymentStatusDecision::DONE\);\s*\}/', $source);
        $this->assertLessThan(
            strrpos($source, "ScmPaymentStatusDecision::PAID, ['conversion'"),
            strpos($source, '->claimPaid('),
            'the conversion is sent only after the claim was won'
        );
        $this->assertNotFalse(strpos($source, '->claimPaid('));
    }

    /** F4: the facts passed to decide() come from the verified token and the ledger lookup, not constants. */
    public function testTheControllerPassesTheRealTokenAndLedgerFactsToTheDecision()
    {
        $source = self::controller();

        $this->assertMatchesRegularExpression('/\'token_valid\'\s*=>\s*(?!true\b)[^,]*\$this->idOrder/', $source, 'token_valid is the result of the token check');
        $this->assertMatchesRegularExpression('/\'ledger_row_exists\'\s*=>\s*(?!true\b)[^,]*\$row/', $source, 'ledger_row_exists is the ledger lookup result');
    }

    public function testTheControllerReadsThePostedTokenOnly()
    {
        $this->assertStringContainsString("\$_POST['token']", self::controller());
        $this->assertDoesNotMatchRegularExpression('/\$_(?:GET|REQUEST)\[/', self::controller());
        $this->assertDoesNotMatchRegularExpression('/Tools::getValue\(/', self::controller());
    }

    public function testTheFailClosedSitesCatchThrowable()
    {
        $source = self::controller();

        $this->assertDoesNotMatchRegularExpression('/catch \(Exception \$/', $source);
        $this->assertMatchesRegularExpression('/catch \(Throwable \$/', $source);
    }

    public function testTheDecisionIsFinal()
    {
        $this->assertTrue((new ReflectionClass(ScmPaymentStatusDecision::class))->isFinal());
    }
}
