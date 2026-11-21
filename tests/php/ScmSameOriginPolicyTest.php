<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmSameOriginPolicy" and C11.
 *
 * isAllowed($origin, $referer): a non-empty Origin alone decides (a foreign Origin is never rescued by a good Referer);
 * otherwise a non-empty Referer; otherwise false. The value must parse to http(s), a host, no user or password; an Origin
 * may carry no path other than ''. host[:port] (port only when the header has one) must be in the allowed list; the scheme
 * is not compared.
 */
use PHPUnit\Framework\TestCase;

final class ScmSameOriginPolicyTest extends TestCase
{
    private function policy()
    {
        return new ScmSameOriginPolicy(['shop.example', 'localhost:8097']);
    }

    /** @dataProvider requestProvider */
    public function testAllowsOwnOriginAndOwnRefererOnly($origin, $referer, $expected)
    {
        $this->assertSame($expected, $this->policy()->isAllowed($origin, $referer));
    }

    public function requestProvider()
    {
        return [
            'own origin over https' => ['https://shop.example', null, true],
            'own origin over http (scheme is not compared)' => ['http://shop.example', null, true],
            'own origin in upper case' => ['https://SHOP.example', null, true],
            'own origin on the e2e host and port' => ['http://localhost:8097', null, true],
            'own referer with a path and a query' => [null, 'https://shop.example/page?x=1', true],
            'empty origin and own referer' => ['', 'https://shop.example/page', true],
            'own origin and an own referer' => ['https://shop.example', 'https://shop.example/a', true],
            'other host' => ['https://evil.example', null, false],
            'a sub-domain look-alike' => ['https://shop.example.evil.example', null, false],
            'the allowed host as a path of another' => ['https://evil.example/shop.example', null, false],
            'other port on the e2e host' => ['http://localhost:9999', null, false],
            'the e2e host without its port' => ['http://localhost', null, false],
            'a port on a host allowed without one' => ['https://shop.example:8443', null, false],
            'other host as referer' => [null, 'https://evil.example/page', false],
            'foreign origin with an own referer' => ['https://evil.example', 'https://shop.example/page', false],
            'no header at all' => [null, null, false],
            'both empty' => ['', '', false],
            'the literal null origin' => ['null', null, false],
            'the literal null origin with an own referer' => ['null', 'https://shop.example/page', false],
            'javascript scheme' => ['javascript:alert(1)', null, false],
            'ftp scheme' => ['ftp://shop.example', null, false],
            'user info in the origin' => ['https://user:pw@shop.example', null, false],
            'user name only in the referer' => [null, 'https://user@shop.example/page', false],
            'a path on an origin' => ['https://shop.example/x', null, false],
            'a slash path on an origin' => ['https://shop.example/', null, false],
            'no host' => ['https://', null, false],
            'only a scheme-less host' => ['shop.example', null, false],
            'a protocol-relative value' => ['//shop.example', null, false],
            'an own referer that is not a URL' => [null, 'shop.example/page', false],
        ];
    }

    public function testTheAllowedListIsComparedInLowerCaseAndEmptyEntriesAreIgnored()
    {
        $policy = new ScmSameOriginPolicy(['', 'Shop.Example', '']);

        $this->assertTrue($policy->isAllowed('https://shop.example', null));
        $this->assertFalse($policy->isAllowed('https://', null));
        $this->assertFalse($policy->isAllowed('https://evil.example', null));
    }

    public function testAnEmptyAllowedListAllowsNothing()
    {
        $policy = new ScmSameOriginPolicy([]);

        $this->assertFalse($policy->isAllowed('https://shop.example', 'https://shop.example/a'));
    }
}
