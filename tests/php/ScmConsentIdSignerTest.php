<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D5 (signed consent ids) and contract-tests.md S2.
 *
 * Contract assumed here (the design fixes the wire form and the three methods, not the constructor):
 *  - new ScmConsentIdSigner($secret): $secret is a non-empty string (64 hex in production);
 *  - issue($idShop): a fresh id and its tag, "<id32>.<tag32>";
 *  - sign($id32, $idShop): the wire form of a given 32-hex id; tag32 = first 32 hex of hash_hmac('sha256', 'scm_consent_id|' . idShop . '|' . id32, secret) (design D31);
 *  - verify($wire, $idShop): the 32 hex id when the tag matches this shop (hash_equals), null for anything else, never an exception.
 */
use PHPUnit\Framework\TestCase;

final class ScmConsentIdSignerTest extends TestCase
{
    const SECRET = 'test-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
    const OTHER_SECRET = 'other-secret-fedcba9876543210fedcba9876543210fedcba9876543210fedcba98';
    const SHOP = 1;
    const OTHER_SHOP = 2;
    const ID = '0123456789abcdef0123456789abcdef';
    const WIRE_PATTERN = '/^[0-9a-f]{32}\.[0-9a-f]{32}\z/';

    private function signer($secret = self::SECRET)
    {
        return new ScmConsentIdSigner($secret);
    }

    public function testIssueGivesTheSignedWireForm()
    {
        $this->assertMatchesRegularExpression(self::WIRE_PATTERN, $this->signer()->issue(self::SHOP));
    }

    public function testIssueGivesADifferentIdEachTime()
    {
        $signer = $this->signer();

        $this->assertNotSame($signer->issue(self::SHOP), $signer->issue(self::SHOP));
    }

    public function testVerifyOfAnIssuedIdReturnsTheThirtyTwoHex()
    {
        $signer = $this->signer();
        $wire   = $signer->issue(self::SHOP);

        $verified = $signer->verify($wire, self::SHOP);

        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\z/', (string) $verified);
        $this->assertSame(substr($wire, 0, 32), $verified);
    }

    public function testTheTagIsTheDocumentedHmac()
    {
        $expectedTag = substr(hash_hmac('sha256', 'scm_consent_id|' . self::SHOP . '|' . self::ID, self::SECRET), 0, 32);

        $this->assertSame(self::ID . '.' . $expectedTag, $this->signer()->sign(self::ID, self::SHOP));
    }

    public function testSigningIsDeterministicAndVerifyAcceptsIt()
    {
        $signer = $this->signer();

        $this->assertSame($signer->sign(self::ID, self::SHOP), $signer->sign(self::ID, self::SHOP));
        $this->assertSame(self::ID, $signer->verify($signer->sign(self::ID, self::SHOP), self::SHOP));
    }

    public function testWrongTagIsRejected()
    {
        $wire     = $this->signer()->sign(self::ID, self::SHOP);
        $badTag   = substr($wire, 33, 31) . (substr($wire, -1) === '0' ? '1' : '0');
        $tampered = self::ID . '.' . $badTag;

        $this->assertNotSame($wire, $tampered);
        $this->assertNull($this->signer()->verify($tampered, self::SHOP));
    }

    public function testATagFromAnotherSecretIsRejected()
    {
        $foreign = $this->signer(self::OTHER_SECRET)->sign(self::ID, self::SHOP);

        $this->assertNull($this->signer()->verify($foreign, self::SHOP));
    }

    public function testATagIssuedForOneShopFailsVerificationForAnother()
    {
        $signer = $this->signer();
        $wire   = $signer->sign(self::ID, self::SHOP);

        $this->assertSame(self::ID, $signer->verify($wire, self::SHOP));
        $this->assertNull($signer->verify($wire, self::OTHER_SHOP));
    }

    public function testTheSameIdGetsADifferentTagInEachShop()
    {
        $signer = $this->signer();

        $this->assertNotSame($signer->sign(self::ID, self::SHOP), $signer->sign(self::ID, self::OTHER_SHOP));
    }

    public function testAnIdSignedForAnotherIdDoesNotCarryOver()
    {
        $signer  = $this->signer();
        $tagOfA  = substr($signer->sign(self::ID, self::SHOP), 33);
        $otherId = str_repeat('a', 32);

        $this->assertNull($signer->verify($otherId . '.' . $tagOfA, self::SHOP));
    }

    /** @dataProvider malformedWireProvider */
    public function testMalformedWireFormsAreRejectedWithoutAnException($wire)
    {
        $this->assertNull($this->signer()->verify($wire, self::SHOP));
    }

    public function malformedWireProvider()
    {
        $good = self::ID . '.' . substr(hash_hmac('sha256', 'scm_consent_id|' . self::SHOP . '|' . self::ID, self::SECRET), 0, 32);

        return [
            'truncated tag' => [substr($good, 0, -1)],
            'tag cut to half' => [substr($good, 0, 48)],
            'empty tag' => [self::ID . '.'],
            'no tag at all, the bare legacy id' => [self::ID],
            'upper-case id' => [strtoupper(self::ID) . substr($good, 32)],
            'upper-case tag' => [self::ID . '.' . strtoupper(substr($good, 33))],
            'extra segment' => [$good . '.' . substr($good, 33)],
            'wrong separator dash' => [self::ID . '-' . substr($good, 33)],
            'wrong separator colon' => [self::ID . ':' . substr($good, 33)],
            'tag with a trailing line feed' => [$good . "\n"],
            'leading space' => [' ' . $good],
            'empty' => [''],
            'null' => [null],
            'integer' => [12345],
            'array' => [[$good]],
            'tag not hex' => [self::ID . '.' . str_repeat('g', 32)],
            'id too short' => [substr(self::ID, 0, 31) . '.' . substr($good, 33)],
        ];
    }

    public function testTheComparisonIsConstantTime()
    {
        $source = file_get_contents(__DIR__ . '/../../classes/ScmConsentIdSigner.php');

        $this->assertStringContainsString('hash_equals', $source);
        $this->assertStringContainsString('hash_hmac', $source);
        $this->assertStringContainsString('random_bytes', $source);
    }

    // ---- D40: concurrent first requests converge on one secret ----

    public function testALazilyCreatedSecretIsReadBackAndTheStoredValueSigns()
    {
        $winner = str_repeat('ab', 32);
        $settings = new class($winner) implements ScmSettings {
            public $writes = [];
            private $stored = '';
            private $winner;

            public function __construct($winner)
            {
                $this->winner = $winner;
            }

            public function get($name)
            {
                return $this->stored;
            }

            public function set($name, $value)
            {
                // Another request wrote its own secret between this write and the read-back: the stored value is the winner's.
                $this->writes[] = $value;
                $this->stored   = $this->winner;
            }
        };

        $signer = ScmConsentIdSigner::fromSettings($settings);

        $expectedTag = substr(hash_hmac('sha256', 'scm_consent_id|' . self::SHOP . '|' . self::ID, $winner), 0, 32);
        $this->assertSame(self::ID . '.' . $expectedTag, $signer->sign(self::ID, self::SHOP), 'signs with the stored secret, not the one it generated');
        $this->assertNotEmpty($settings->writes, 'the missing secret was written');
        $this->assertNotSame($winner, $settings->writes[0]);
    }

    public function testAnExistingSecretIsUsedAndNothingIsWritten()
    {
        $settings = new FakeSettings([ScmConsentIdSigner::SECRET_SETTING => str_repeat('cd', 32)]);

        $signer = ScmConsentIdSigner::fromSettings($settings);

        $this->assertSame([], $settings->writes);
        $expectedTag = substr(hash_hmac('sha256', 'scm_consent_id|' . self::SHOP . '|' . self::ID, str_repeat('cd', 32)), 0, 32);
        $this->assertSame(self::ID . '.' . $expectedTag, $signer->sign(self::ID, self::SHOP));
    }

    // ---- audit F5 (design D47): S9 signed-since marker, S11 sign() validation, D40b malformed winner ----

    public function testTheFirstUseWritesTheSignedSinceCutoffOnceAndTheSecondUseDoesNot()
    {
        $settings = new FakeSettings();

        ScmConsentIdSigner::fromSettings($settings);

        $cutoffWrites = array_values(array_filter($settings->writes, function ($write) {
            return $write[0] === ScmConsentIdSigner::SIGNED_SINCE_SETTING;
        }));
        $this->assertCount(1, $cutoffWrites, 'S9: the cutoff is written when the secret is created');
        $this->assertMatchesRegularExpression('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\z/', $cutoffWrites[0][1]);

        $writesAfterFirstUse = count($settings->writes);
        ScmConsentIdSigner::fromSettings($settings);
        $this->assertCount($writesAfterFirstUse, $settings->writes, 'a second use writes nothing');
    }

    public function testAnExistingSignedSinceCutoffIsNotOverwrittenWhenTheSecretIsCreated()
    {
        $settings = new FakeSettings([ScmConsentIdSigner::SIGNED_SINCE_SETTING => '2026-01-02 03:04:05']);

        ScmConsentIdSigner::fromSettings($settings);

        $this->assertSame('2026-01-02 03:04:05', $settings->get(ScmConsentIdSigner::SIGNED_SINCE_SETTING));
    }

    /** @dataProvider notAThirtyTwoHexIdProvider */
    public function testSignRejectsAnythingButThirtyTwoLowerCaseHex($id)
    {
        $this->expectException(InvalidArgumentException::class);
        $this->signer()->sign($id, self::SHOP);
    }

    public function notAThirtyTwoHexIdProvider()
    {
        return [
            'empty' => [''],
            '31 hex' => [substr(self::ID, 0, 31)],
            '33 hex' => [self::ID . '0'],
            'upper case' => [strtoupper(self::ID)],
            'not hex' => [str_repeat('g', 32)],
            'a wire form' => [self::ID . '.' . self::ID],
            'a trailing line feed' => [substr(self::ID, 0, 31) . "\n"],
            'an integer' => [123],
            'null' => [null],
        ];
    }

    /** @dataProvider malformedWinnerProvider */
    public function testAMalformedValueReadBackAfterTheWriteIsNotUsedAsTheSecret($malformedWinner)
    {
        $settings = new class($malformedWinner) implements ScmSettings {
            public $writes = [];
            private $stored = '';
            private $winner;

            public function __construct($winner)
            {
                $this->winner = $winner;
            }

            public function get($name)
            {
                return $name === ScmConsentIdSigner::SECRET_SETTING ? $this->stored : '';
            }

            public function set($name, $value)
            {
                if ($name === ScmConsentIdSigner::SECRET_SETTING) {
                    $this->writes[] = $value;
                    $this->stored   = $this->winner;
                }
            }
        };

        $signer = ScmConsentIdSigner::fromSettings($settings);

        $fresh       = $settings->writes[0];
        $expectedTag = substr(hash_hmac('sha256', 'scm_consent_id|' . self::SHOP . '|' . self::ID, $fresh), 0, 32);
        $this->assertSame(self::ID . '.' . $expectedTag, $signer->sign(self::ID, self::SHOP), 'D40b: the fresh secret signs');
    }

    public function malformedWinnerProvider()
    {
        return [
            'empty' => [''],
            'garbage' => ['garbage'],
            '63 hex' => [str_repeat('ab', 31) . 'a'],
            'upper case hex' => [str_repeat('AB', 32)],
        ];
    }
}
