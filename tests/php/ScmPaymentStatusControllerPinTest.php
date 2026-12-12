<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D49 (audit re-check, mutants M20b, M21, M21b, M22, M22b, M22d, M22g).
 * ScmPaymentStatusDecision is tested with facts as input; what the controller feeds into it cannot be loaded without PrestaShop, so
 * each fact line of answerForOrder() and the token and cap sources are pinned on their own: a constant in place of the real
 * expression fails exactly one pin.
 */
use PHPUnit\Framework\TestCase;

final class ScmPaymentStatusControllerPinTest extends TestCase
{
    private static function source()
    {
        $path = __DIR__ . '/../../controllers/front/paymentstatus.php';
        self::assertFileExists($path);

        return (string) file_get_contents($path);
    }

    private static function functionBody($name)
    {
        $source = self::source();
        $start = strpos($source, 'function ' . $name . '(');
        self::assertNotFalse($start, 'the controller has ' . $name);
        $next = preg_match('/\n    (?:public |private |protected )?(?:static )?function /', $source, $match, PREG_OFFSET_CAPTURE, $start + 10) ? $match[0][1] : strlen($source);

        return substr($source, $start, $next - $start);
    }

    /** @dataProvider factLineProvider */
    public function testTheDecisionFactComesFromTheRealExpression($fact, $expressionPattern)
    {
        $body = self::functionBody('answerForOrder');

        $this->assertMatchesRegularExpression('/\'' . $fact . '\'\s*=>\s*' . $expressionPattern . '\s*,\s*\n/', $body, $fact . ' is computed, not a constant');
        $this->assertDoesNotMatchRegularExpression('/\'' . $fact . '\'\s*=>\s*(?:true|false)\s*,/', $body);
    }

    public function factLineProvider()
    {
        return [
            'M22 has_been_paid' => ['has_been_paid', '\(bool\) \$order->hasBeenPaid\(\)'],
            'M22b state_allowed' => ['state_allowed', '\$this->module->purchaseStateGate\(\)->allows\(\(int\) \$order->current_state\)'],
            'M22d paid_already_emitted' => ['paid_already_emitted', '\$row !== null && !empty\(\$row\[\'paid_emitted_at\'\]\)'],
            'M22g sending' => ['sending', '\$this->module->sendsPaymentCompleteConversion\(\)'],
            'M22c window' => ['window', 'ScmPurchaseEmission::window\(\(string\) \$order->date_add, \$this->module->emissionStart\(\), date\(Scm_Cookieconsent::DATE_TIME_FORMAT\)\)'],
            'token_valid' => ['token_valid', '\$this->idOrder > 0 && \$this->idOrder === \(int\) \$idOrder'],
            'ledger_row_exists' => ['ledger_row_exists', '\$row !== null'],
        ];
    }

    /** M21, M21b: the cap callback counts one check against MAX_PAID_CHECKS and returns that result. */
    public function testTheCapCallbackCountsAgainstTheRealLimit()
    {
        $body = self::functionBody('answerForOrder');

        $this->assertMatchesRegularExpression('/function \(\) use \(\$ledger, \$idOrder\) \{\s*return \$ledger->countPaidCheck\(\$idOrder, ScmPurchaseLedger::MAX_PAID_CHECKS\);\s*\}/', $body);
    }

    /** M20b: the order id comes from the verified token, never a fixed value. */
    public function testTheOrderIdIsTheTokenVerificationResult()
    {
        $body = self::functionBody('verifiedOrderId');

        $this->assertMatchesRegularExpression('/return \$this->module->paymentStatusToken\(\)->verify\(is_string\(\$tokenValue\) \? \$tokenValue : null\);/', $body);
        $this->assertMatchesRegularExpression('/\$this->idOrder\s*=\s*\$this->verifiedOrderId\(\);/', self::functionBody('init'));
        $this->assertMatchesRegularExpression('/\$this->answerForOrder\(\$this->idOrder\);/', self::functionBody('postProcess'));
    }
}
