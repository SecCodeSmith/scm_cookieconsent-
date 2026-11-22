<?php
/**
 * OpenSpec change add-consent-records, design.md C14 "Cloudflare client address".
 * isTrusted($remoteAddr): true only for a valid IP inside a trusted range of the same family; ::ffff:a.b.c.d is matched
 * as a.b.c.d. resolve($remoteAddr, $connectingIp): the header exactly as given when REMOTE_ADDR is trusted and the
 * header passes filter_var(FILTER_VALIDATE_IP) unchanged (no trimming); otherwise (string) $remoteAddr.
 * The constructor throws InvalidArgumentException for anything but a string 'addr/prefix'.
 */
use PHPUnit\Framework\TestCase;

final class ScmClientAddressTest extends TestCase
{
    const CLOUDFLARE_RANGE_COUNT = 22;

    public function testAnIpv4CloudflareEdgeWithAValidHeaderGivesTheHeader()
    {
        $this->assertSame('198.51.100.7', ScmClientAddress::cloudflare()->resolve('162.158.0.1', '198.51.100.7'));
    }

    public function testAnIpv6CloudflareEdgeWithAValidHeaderGivesTheHeader()
    {
        $this->assertSame('2001:db8::7', ScmClientAddress::cloudflare()->resolve('2606:4700::1', '2001:db8::7'));
        $this->assertSame('198.51.100.7', ScmClientAddress::cloudflare()->resolve('2606:4700::1', '198.51.100.7'));
    }

    /**
     * @dataProvider rangeBoundaries
     */
    public function testTheEdgesOfARangeAreTrustedAndTheNeighbourIsNot($address, $trusted)
    {
        $this->assertSame($trusted, ScmClientAddress::cloudflare()->isTrusted($address));
    }

    public function rangeBoundaries()
    {
        return [
            'first of 104.16.0.0/13' => ['104.16.0.0', true],
            'last of 104.16.0.0/13' => ['104.23.255.255', true],
            'just below' => ['104.15.255.255', false],
            'just above the next range 104.24.0.0/14' => ['104.28.0.0', false],
            'last of 198.41.128.0/17' => ['198.41.255.255', true],
            'just above 198.41.128.0/17' => ['198.42.0.0', false],
            'last of 162.158.0.0/15' => ['162.159.255.255', true],
            'just above 162.158.0.0/15' => ['162.160.0.0', false],
            'last of 2a06:98c0::/29' => ['2a06:98c7:ffff:ffff:ffff:ffff:ffff:ffff', true],
            'just above 2a06:98c0::/29' => ['2a06:98c8::', false],
            'last of 2606:4700::/32' => ['2606:4700:ffff:ffff:ffff:ffff:ffff:ffff', true],
            'just above 2606:4700::/32' => ['2606:4701::', false],
        ];
    }

    public function testANonCloudflareRemoteAddressWithAHeaderGivesTheRemoteAddress()
    {
        $this->assertSame('203.0.113.9', ScmClientAddress::cloudflare()->resolve('203.0.113.9', '198.51.100.7'));
        $this->assertSame('2001:db8::7', ScmClientAddress::cloudflare()->resolve('2001:db8::7', '198.51.100.7'));
    }

    /**
     * @dataProvider unusableHeaders
     */
    public function testACloudflareEdgeWithAnUnusableHeaderGivesTheRemoteAddress($header)
    {
        $this->assertSame('162.158.0.1', ScmClientAddress::cloudflare()->resolve('162.158.0.1', $header));
    }

    public function unusableHeaders()
    {
        return [
            'null' => [null],
            'empty' => [''],
            'garbage' => ['not-an-ip'],
            'a list' => ['1.2.3.4, 5.6.7.8'],
            'leading space' => [' 1.2.3.4'],
            'trailing space' => ['1.2.3.4 '],
            'with a port' => ['198.51.100.7:443'],
            'an array' => [['198.51.100.7']],
        ];
    }

    public function testAnIpv4MappedIpv6CloudflareEdgeIsTrusted()
    {
        $this->assertTrue(ScmClientAddress::cloudflare()->isTrusted('::ffff:162.158.0.1'));
        $this->assertFalse(ScmClientAddress::cloudflare()->isTrusted('::ffff:203.0.113.9'));
    }

    /**
     * @dataProvider untrustedInputs
     */
    public function testAnythingThatIsNotAValidAddressIsNotTrusted($remoteAddr)
    {
        $this->assertFalse(ScmClientAddress::cloudflare()->isTrusted($remoteAddr));
    }

    public function untrustedInputs()
    {
        return [
            'null' => [null],
            'empty' => [''],
            'garbage' => ['garbage'],
            'with a port' => ['162.158.0.1:443'],
            'a range' => ['162.158.0.0/15'],
            'an integer' => [42],
        ];
    }

    public function testANullRemoteAddressGivesAnEmptyString()
    {
        $this->assertSame('', ScmClientAddress::cloudflare()->resolve(null, '198.51.100.7'));
        $this->assertSame('', ScmClientAddress::cloudflare()->resolve(null, null));
    }

    public function testAnIpv4AddressIsNeverMatchedAgainstAnIpv6Range()
    {
        $this->assertFalse((new ScmClientAddress(['2606:4700::/32']))->isTrusted('162.158.0.1'));
        $this->assertFalse((new ScmClientAddress(['162.158.0.0/15']))->isTrusted('2606:4700::1'));
    }

    /**
     * @dataProvider badRanges
     */
    public function testABadRangeThrows($range)
    {
        $this->expectException(InvalidArgumentException::class);

        new ScmClientAddress([$range]);
    }

    public function badRanges()
    {
        return [
            'prefix too long' => ['10.0.0.0/33'],
            'not an address' => ['nope/8'],
            'no prefix' => ['10.0.0.0'],
            'ipv6 prefix too long' => ['2606:4700::/129'],
            'a non-string' => [12345],
            'null' => [null],
            'ipv4-mapped range with an ipv4 prefix' => ['::ffff:10.0.0.0/8'],
            'ipv4-mapped range with a prefix under 96' => ['::ffff:10.0.0.0/95'],
        ];
    }

    public function testAnIpv4MappedRangeUsesTheIpv6PrefixLength()
    {
        $mapped = new ScmClientAddress(['::ffff:192.0.2.0/120']);

        $this->assertTrue($mapped->isTrusted('192.0.2.255'));
        $this->assertTrue($mapped->isTrusted('::ffff:192.0.2.1'));
        $this->assertFalse($mapped->isTrusted('192.0.3.0'));
    }

    public function testOneBadRangeAmongGoodOnesStillThrows()
    {
        $this->expectException(InvalidArgumentException::class);

        new ScmClientAddress(['10.0.0.0/8', 'nope/8']);
    }

    public function testCloudflareBuildsAndHoldsTwentyTwoRanges()
    {
        $this->assertInstanceOf(ScmClientAddress::class, ScmClientAddress::cloudflare());
        $this->assertCount(self::CLOUDFLARE_RANGE_COUNT, ScmClientAddress::CLOUDFLARE_RANGES);
        $this->assertContains('104.16.0.0/13', ScmClientAddress::CLOUDFLARE_RANGES);
    }
}
