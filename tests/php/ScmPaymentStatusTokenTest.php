<?php
/**
 * Spec: openspec/changes/add-ads-payment-complete-conversion (design D3, Test contract).
 * ScmPaymentStatusToken is pure PHP with an injected clock (closure returning Unix seconds).
 *
 * Contract: issue($id) = "<id>.<expires>.<hex HMAC-SHA256(secret, 'scm_paid|<id>|<expires>')>", expires = clock() + 900;
 * verify($token) = int id_order or 0 (malformed, non-string, tampered, other secret, expired when clock() > expires);
 * an empty secret throws InvalidArgumentException.
 *
 * The class file does not exist in the red phase: it is loaded here when present (not in bootstrap.php, which the
 * implementer owns), so a missing class fails these tests only and does not stop the whole suite.
 */
use PHPUnit\Framework\TestCase;

$scmTokenClassFile = __DIR__ . '/../../classes/ScmPaymentStatusToken.php';
if (is_file($scmTokenClassFile)) {
    require_once $scmTokenClassFile;
}

final class ScmPaymentStatusTokenTest extends TestCase
{
    const NOW = 1790000000;

    /** @var int */
    private $now;

    protected function setUp(): void
    {
        $this->now = self::NOW;
    }

    private function secret($char = 'a')
    {
        return str_repeat($char, 64);
    }

    private function token($secret = null)
    {
        $clock = function () {
            return $this->now;
        };

        return new ScmPaymentStatusToken($secret === null ? $this->secret() : $secret, $clock);
    }

    private static function signature($secret, $idOrder, $expires)
    {
        return hash_hmac('sha256', 'scm_paid|' . $idOrder . '|' . $expires, $secret);
    }

    public function testLifetimeIsFifteenMinutes()
    {
        $this->assertSame(900, ScmPaymentStatusToken::LIFETIME_SECONDS);
    }

    public function testTokenClassIsFinal()
    {
        $this->assertTrue((new ReflectionClass(ScmPaymentStatusToken::class))->isFinal());
    }

    public function testIssueHasTheContractedFormat()
    {
        $issued = $this->token()->issue(42);

        $this->assertMatchesRegularExpression('/^[1-9][0-9]*\.[0-9]+\.[0-9a-f]{64}$/', $issued);
    }

    public function testIssueSignsIdAndExpiryWithHmacSha256()
    {
        $expires = self::NOW + 900;

        $this->assertSame(
            '42.' . $expires . '.' . self::signature($this->secret(), 42, $expires),
            $this->token()->issue(42)
        );
    }

    public function testIssueRoundTripsThroughVerify()
    {
        $token = $this->token();

        $this->assertSame(42, $token->verify($token->issue(42)));
    }

    public function testVerifyAcceptsATokenIssuedByAnotherInstanceWithTheSameSecret()
    {
        $this->assertSame(7, $this->token()->verify($this->token()->issue(7)));
    }

    public function testExactlyAtExpiryTheTokenIsStillValid()
    {
        $token = $this->token();
        $issued = $token->issue(42);

        $this->now = self::NOW + ScmPaymentStatusToken::LIFETIME_SECONDS;

        $this->assertSame(42, $token->verify($issued));
    }

    public function testOneSecondAfterExpiryTheTokenIsRejected()
    {
        $token = $this->token();
        $issued = $token->issue(42);

        $this->now = self::NOW + ScmPaymentStatusToken::LIFETIME_SECONDS + 1;

        $this->assertSame(0, $token->verify($issued));
    }

    public function testChangedOrderIdIsRejected()
    {
        $token = $this->token();
        list(, $expires, $signature) = explode('.', $token->issue(42));

        $this->assertSame(0, $token->verify('43.' . $expires . '.' . $signature));
    }

    public function testChangedExpiryIsRejected()
    {
        $token = $this->token();
        list($id, $expires, $signature) = explode('.', $token->issue(42));

        $this->assertSame(0, $token->verify($id . '.' . ($expires + 3600) . '.' . $signature));
    }

    public function testChangedSignatureIsRejected()
    {
        $token = $this->token();
        list($id, $expires, $signature) = explode('.', $token->issue(42));
        $flipped = ($signature[0] === '0' ? '1' : '0') . substr($signature, 1);

        $this->assertSame(0, $token->verify($id . '.' . $expires . '.' . $flipped));
    }

    public function testTokenSignedWithAnotherSecretIsRejected()
    {
        $foreign = $this->token($this->secret('b'))->issue(42);

        $this->assertSame(0, $this->token()->verify($foreign));
    }

    public function testExpiredTokenIsRejectedEvenWhenTheSignatureIsValid()
    {
        $expires = self::NOW - 1;
        $expired = '42.' . $expires . '.' . self::signature($this->secret(), 42, $expires);

        $this->assertSame(0, $this->token()->verify($expired));
    }

    public function malformedTokenProvider()
    {
        $signature = str_repeat('a', 64);
        $expires = (string) (self::NOW + 100);

        return [
            'empty string' => [''],
            'three letters' => ['a.b.c'],
            'one part' => ['42'],
            'two parts' => ['42.' . $expires],
            'extra part' => ['42.' . $expires . '.' . $signature . '.x'],
            'empty id' => ['.' . $expires . '.' . $signature],
            'empty expiry' => ['42..' . $signature],
            'empty signature' => ['42.' . $expires . '.'],
            'non-digit id' => ['4x.' . $expires . '.' . $signature],
            'negative id' => ['-42.' . $expires . '.' . $signature],
            'zero id' => ['0.' . $expires . '.' . $signature],
            'leading zero id' => ['042.' . $expires . '.' . $signature],
            'decimal id' => ['4.2.' . $signature],
            'non-digit expiry' => ['42.' . $expires . 'x.' . $signature],
            'uppercase hex signature' => ['42.' . $expires . '.' . strtoupper($signature)],
            'short signature' => ['42.' . $expires . '.' . substr($signature, 1)],
            'long signature' => ['42.' . $expires . '.' . $signature . 'a'],
            'non-hex signature' => ['42.' . $expires . '.' . str_repeat('g', 64)],
            'surrounding space' => [' 42.' . $expires . '.' . $signature],
            'trailing newline' => ['42.' . $expires . '.' . $signature . "\n"],
            'sql injection in id' => ["42' OR 1=1." . $expires . '.' . $signature],
        ];
    }

    /** @dataProvider malformedTokenProvider */
    public function testMalformedTokenIsRejected($malformed)
    {
        $this->assertSame(0, $this->token()->verify($malformed));
    }

    public function nonStringProvider()
    {
        return [
            'null' => [null],
            'int' => [42],
            'float' => [42.5],
            'true' => [true],
            'false' => [false],
            'empty array' => [[]],
            'array of parts' => [['42', '1790000100', str_repeat('a', 64)]],
            'object' => [new stdClass()],
        ];
    }

    /** @dataProvider nonStringProvider */
    public function testNonStringTokenIsRejected($value)
    {
        $this->assertSame(0, $this->token()->verify($value));
    }

    public function emptySecretProvider()
    {
        return [
            'empty string' => [''],
            'null' => [null],
        ];
    }

    /** @dataProvider emptySecretProvider */
    public function testEmptySecretIsRefused($secret)
    {
        $this->expectException(InvalidArgumentException::class);

        new ScmPaymentStatusToken($secret, function () {
            return self::NOW;
        });
    }

    public function testVerifyUsesAConstantTimeComparison()
    {
        $source = file_get_contents(__DIR__ . '/../../classes/ScmPaymentStatusToken.php');

        $this->assertStringContainsString('hash_equals', $source);
    }

    public function testIssuedTokenDiffersPerOrder()
    {
        $token = $this->token();

        $this->assertNotSame($token->issue(1), $token->issue(2));
    }
}
