<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmClientKey" and C11.
 * of($addr) = bin2hex(substr(hash_hmac('sha256', (string) $addr, $dailyKeyHex, true), 0, 16)); the key is used as the
 * stored string, not decoded.
 */
use PHPUnit\Framework\TestCase;

final class ScmClientKeyTest extends TestCase
{
    const DAILY = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const OTHER_DAILY = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

    public function testKeyIs32HexAndDependsOnAddressAndDailyKey()
    {
        $key = new ScmClientKey(self::DAILY);
        $value = $key->of('192.0.2.1');

        $this->assertRegExp('/^[0-9a-f]{32}\z/', $value);
        $this->assertSame(bin2hex(substr(hash_hmac('sha256', '192.0.2.1', self::DAILY, true), 0, 16)), $value);
        $this->assertSame($value, (new ScmClientKey(self::DAILY))->of('192.0.2.1'));
        $this->assertNotSame($value, $key->of('192.0.2.2'));
        $this->assertNotSame($value, (new ScmClientKey(self::OTHER_DAILY))->of('192.0.2.1'));
    }

    public function testTheAddressIsNeverPartOfTheKeyAsText()
    {
        $this->assertStringNotContainsString('192', (new ScmClientKey(self::DAILY))->of('192.0.2.1'));
    }

    public function testAnIpv6AddressGivesAKeyOfTheSameShape()
    {
        $this->assertRegExp('/^[0-9a-f]{32}\z/', (new ScmClientKey(self::DAILY))->of('2001:db8::1'));
    }

    public function testANullAddressIsCastToAString()
    {
        $key = new ScmClientKey(self::DAILY);

        $this->assertSame($key->of(''), $key->of(null));
        $this->assertRegExp('/^[0-9a-f]{32}\z/', $key->of(null));
    }

    public function testEmptyDailyKeyThrows()
    {
        $this->expectException(InvalidArgumentException::class);
        new ScmClientKey('');
    }
}
