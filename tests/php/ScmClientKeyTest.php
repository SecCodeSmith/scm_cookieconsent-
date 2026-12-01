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

        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\z/', $value);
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
        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\z/', (new ScmClientKey(self::DAILY))->of('2001:db8::1'));
    }

    public function testANullAddressIsCastToAString()
    {
        $key = new ScmClientKey(self::DAILY);

        $this->assertSame($key->of(''), $key->of(null));
        $this->assertMatchesRegularExpression('/^[0-9a-f]{32}\z/', $key->of(null));
    }

    public function testEmptyDailyKeyThrows()
    {
        $this->expectException(InvalidArgumentException::class);
        new ScmClientKey('');
    }

    public function testTwoIpv6AddressesInOneSlash64GiveTheSameKey()
    {
        $key = new ScmClientKey(self::DAILY);

        $this->assertSame($key->of('2001:db8:1:2::1'), $key->of('2001:db8:1:2:ffff:ffff:ffff:ffff'));
        $this->assertSame($key->of('2001:db8:1:2::1'), $key->of('2001:0db8:0001:0002:0:0:0:5'));
    }

    public function testTwoIpv6AddressesInDifferentSlash64GiveDifferentKeys()
    {
        $key = new ScmClientKey(self::DAILY);

        $this->assertNotSame($key->of('2001:db8:1:2::1'), $key->of('2001:db8:1:3::1'));
        $this->assertNotSame($key->of('2001:db8:1:2::1'), $key->of('2001:db8:2:2::1'));
    }

    public function testAnIpv4AddressIsUsedWhole()
    {
        $key = new ScmClientKey(self::DAILY);

        $this->assertNotSame($key->of('192.0.2.1'), $key->of('192.0.2.2'));
        $this->assertNotSame($key->of('192.0.2.1'), $key->of('192.0.3.1'));
    }

    /**
     * Red-team 2026-11-21 (secrets F1): a dual-stack server reports IPv4 clients as ::ffff:a.b.c.d. Cut to /64 they
     * all share the all-zero prefix, so one client would exhaust the rate limit of every IPv4 visitor.
     */
    public function testIpv4MappedIpv6AddressesAreKeyedAsTheirIpv4Address()
    {
        $key = new ScmClientKey(self::DAILY);

        $this->assertNotSame($key->of('::ffff:192.0.2.1'), $key->of('::ffff:192.0.2.2'));
        $this->assertSame($key->of('192.0.2.1'), $key->of('::ffff:192.0.2.1'));
    }
}
