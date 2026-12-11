<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D5 (signed consent ids) and contract-tests.md S2.
 *
 * Contract assumed here (the design fixes the wire form and the three methods, not the constructor):
 *  - new ScmConsentIdSigner($secret): $secret is a non-empty string (64 hex in production);
 *  - issue(): a fresh id and its tag, "<id32>.<tag32>";
 *  - sign($id32): the wire form of a given 32-hex id; tag32 = first 32 hex of hash_hmac('sha256', 'scm_consent_id|' . id32, secret);
 *  - verify($wire): the 32 hex id when the tag matches (hash_equals), null for anything else, never an exception.
 */
use PHPUnit\Framework\TestCase;

if (!class_exists('ScmConsentIdSigner', false) && is_file(__DIR__ . '/../../classes/ScmConsentIdSigner.php')) {
    require_once __DIR__ . '/../../classes/ScmConsentIdSigner.php';
}

final class ScmConsentIdSignerTest extends TestCase
{
    const SECRET = 'test-secret-0123456789abcdef0123456789abcdef0123456789abcdef0123456789';
    const OTHER_SECRET = 'other-secret-fedcba9876543210fedcba9876543210fedcba9876543210fedcba98';
    const ID = '0123456789abcdef0123456789abcdef';
    const WIRE_PATTERN = '/^[0-9a-f]{32}\.[0-9a-f]{32}\z/';

    private function signer($secret = self::SECRET)
    {
        return new ScmConsentIdSigner($secret);
    }

    public function testIssueGivesTheSignedWireForm()
    {
        $this->assertMatchesRegularExpression(self::WIRE_PATTERN, $this->signer()->issue());
    }

    public function testIssueGivesADifferentIdEachTime()
    {
        $signer = $this->signer();

        $this->assertNotSame($signer->issue(), $signer->issue());
    }

    public function testVerifyOfAnIssuedIdReturnsTheThirtyTwoHex()
    {
        $signer = $this->signer();
        $wire   = $signer->issue();

        $verified = $signer->verify($wire);

        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\z/', (string) $verified);
        $this->assertSame(substr($wire, 0, 32), $verified);
    }

    public function testTheTagIsTheDocumentedHmac()
    {
        $expectedTag = substr(hash_hmac('sha256', 'scm_consent_id|' . self::ID, self::SECRET), 0, 32);

        $this->assertSame(self::ID . '.' . $expectedTag, $this->signer()->sign(self::ID));
    }

    public function testSigningIsDeterministicAndVerifyAcceptsIt()
    {
        $signer = $this->signer();

        $this->assertSame($signer->sign(self::ID), $signer->sign(self::ID));
        $this->assertSame(self::ID, $signer->verify($signer->sign(self::ID)));
    }

    public function testWrongTagIsRejected()
    {
        $wire     = $this->signer()->sign(self::ID);
        $badTag   = substr($wire, 33, 31) . (substr($wire, -1) === '0' ? '1' : '0');
        $tampered = self::ID . '.' . $badTag;

        $this->assertNotSame($wire, $tampered);
        $this->assertNull($this->signer()->verify($tampered));
    }

    public function testATagFromAnotherSecretIsRejected()
    {
        $foreign = $this->signer(self::OTHER_SECRET)->sign(self::ID);

        $this->assertNull($this->signer()->verify($foreign));
    }

    public function testAnIdSignedForAnotherIdDoesNotCarryOver()
    {
        $signer  = $this->signer();
        $tagOfA  = substr($signer->sign(self::ID), 33);
        $otherId = str_repeat('a', 32);

        $this->assertNull($signer->verify($otherId . '.' . $tagOfA));
    }

    /** @dataProvider malformedWireProvider */
    public function testMalformedWireFormsAreRejectedWithoutAnException($wire)
    {
        $this->assertNull($this->signer()->verify($wire));
    }

    public function malformedWireProvider()
    {
        $good = self::ID . '.' . substr(hash_hmac('sha256', 'scm_consent_id|' . self::ID, self::SECRET), 0, 32);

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
}
