<?php
/**
 * OpenSpec change fix-ps9-admin-token, design D1, spec "Module admin actions accept the running version's back-office token"
 * and "Wrong tokens are still rejected".
 *
 * ScmAdminToken decides whether a posted back-office token is the one PrestaShop printed into the module page:
 *  - new ScmAdminToken(callable $legacyToken, ?callable $backOfficeCheck): $legacyToken() returns the 1.7/8.x token string;
 *    $backOfficeCheck($posted) answers for PrestaShop 9.x (UserTokenManager) and is null on older versions;
 *  - accepts($posted): false unless $posted is a non-empty string; with a back-office check it returns that check's answer
 *    (called once, with the exact posted value); without one it compares with hash_equals() against $legacyToken();
 *  - the 1.7/8.x callable is not consulted on the 9.x path, and neither callable is consulted for a non-string or empty input.
 * ScmAdminToken::forBackOffice() needs PrestaShop and is covered by tests/e2e/specs/16-admin-token.spec.js.
 */
use PHPUnit\Framework\TestCase;

final class ScmAdminTokenTest extends TestCase
{
    const PAGE_TOKEN = '0123456789abcdef0123456789abcdef';

    /** @var int */
    private $legacyCalls;

    /** @var array posted values the back-office check was called with */
    private $checkedValues;

    protected function setUp(): void
    {
        $this->legacyCalls = 0;
        $this->checkedValues = [];
    }

    private function legacyToken()
    {
        return function () {
            $this->legacyCalls++;

            return self::PAGE_TOKEN;
        };
    }

    private function backOfficeCheckAnswering($answer)
    {
        return function ($posted) use ($answer) {
            $this->checkedValues[] = $posted;

            return $answer;
        };
    }

    public function testTheLegacyTokenIsAccepted()
    {
        $token = new ScmAdminToken($this->legacyToken(), null);

        $this->assertTrue($token->accepts(self::PAGE_TOKEN));
    }

    /** @dataProvider rejectedLegacyInputProvider */
    public function testAnythingButTheLegacyTokenIsRejected($posted)
    {
        $token = new ScmAdminToken($this->legacyToken(), null);

        $this->assertFalse($token->accepts($posted));
    }

    public function rejectedLegacyInputProvider()
    {
        return [
            'another token' => ['fedcba9876543210fedcba9876543210'],
            'one character changed' => ['0123456789abcdef0123456789abcdeg'],
            'the first character changed' => ['x123456789abcdef0123456789abcdef'],
            'one character short' => [substr(self::PAGE_TOKEN, 0, -1)],
            'one character longer' => [self::PAGE_TOKEN . '0'],
            'upper case' => [strtoupper(self::PAGE_TOKEN)],
            'padded' => [' ' . self::PAGE_TOKEN],
            'empty string' => [''],
            'null' => [null],
            'array' => [[self::PAGE_TOKEN]],
            'int' => [0],
            'bool true' => [true],
            'float' => [1.5],
        ];
    }

    /** @dataProvider nonStringOrEmptyProvider */
    public function testTheLegacyCallableIsNotConsultedForNonStringsAndEmptyInput($posted)
    {
        $token = new ScmAdminToken($this->legacyToken(), null);

        $token->accepts($posted);

        $this->assertSame(0, $this->legacyCalls);
    }

    public function nonStringOrEmptyProvider()
    {
        return [
            'empty string' => [''],
            'null' => [null],
            'array' => [['a-token']],
            'int' => [7],
            'bool' => [false],
            'object' => [new stdClass()],
        ];
    }

    /** @dataProvider backOfficeAnswerProvider */
    public function testTheBackOfficeCheckAnswersOnPrestaShopNine($answer)
    {
        $token = new ScmAdminToken($this->legacyToken(), $this->backOfficeCheckAnswering($answer));

        $this->assertSame($answer, $token->accepts('a-symfony-csrf-token'));
    }

    public function backOfficeAnswerProvider()
    {
        return [
            'accepted' => [true],
            'rejected' => [false],
        ];
    }

    public function testTheBackOfficeCheckIsCalledOnceWithTheExactPostedValue()
    {
        $token = new ScmAdminToken($this->legacyToken(), $this->backOfficeCheckAnswering(true));

        $token->accepts('Ab-_9.token+/=');

        $this->assertSame(['Ab-_9.token+/='], $this->checkedValues);
    }

    public function testTheLegacyCallableIsNotCalledOnTheBackOfficeCheckPath()
    {
        $token = new ScmAdminToken($this->legacyToken(), $this->backOfficeCheckAnswering(false));

        $token->accepts(self::PAGE_TOKEN);

        $this->assertSame(0, $this->legacyCalls);
    }

    public function testTheLegacyTokenIsNotAcceptedWhenTheBackOfficeCheckRejectsIt()
    {
        $token = new ScmAdminToken($this->legacyToken(), $this->backOfficeCheckAnswering(false));

        $this->assertFalse($token->accepts(self::PAGE_TOKEN));
    }

    /** @dataProvider nonStringOrEmptyProvider */
    public function testNonStringsAndEmptyInputAreRejectedWithoutCallingTheBackOfficeCheck($posted)
    {
        $token = new ScmAdminToken($this->legacyToken(), $this->backOfficeCheckAnswering(true));

        $this->assertFalse($token->accepts($posted));
        $this->assertSame([], $this->checkedValues);
        $this->assertSame(0, $this->legacyCalls);
    }
}
