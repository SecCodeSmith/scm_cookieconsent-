<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D14 (injection L1): ScmPrivacyUrl::isAcceptable($url) is a
 * pure, static check. Accepted: empty (not configured), an absolute http/https URL with a host, a site path starting with
 * a single slash. Refused: any other scheme (javascript:, data:, vbscript:, ftp:), scheme-relative //host, /\host,
 * user-info, whitespace, control characters, backslashes. The test file loads the class when present (red phase).
 */
use PHPUnit\Framework\TestCase;

$scmPrivacyUrlFile = __DIR__ . '/../../classes/ScmPrivacyUrl.php';
if (is_file($scmPrivacyUrlFile)) {
    require_once $scmPrivacyUrlFile;
}

final class ScmPrivacyUrlTest extends TestCase
{
    public function acceptedProvider()
    {
        return [
            'https absolute' => ['https://shop.test/p'],
            'http without path' => ['http://shop.test'],
            'upper-case scheme' => ['HTTPS://shop.test/privacy'],
            'with port and query' => ['https://shop.test:8443/p?lang=pl'],
            'site path' => ['/content/2-privacy'],
            'site path with query and fragment' => ['/content/2-privacy?a=1#top'],
            'root' => ['/'],
            'empty means not configured' => [''],
        ];
    }

    /** @dataProvider acceptedProvider */
    public function testAcceptsAHarmlessAddress($url)
    {
        $this->assertTrue(ScmPrivacyUrl::isAcceptable($url));
    }

    public function refusedProvider()
    {
        return [
            'javascript scheme' => ['javascript:alert(1)'],
            'javascript mixed case' => ['JaVaScRiPt:1'],
            'javascript with leading space' => [' javascript:alert(1)'],
            'javascript with tab inside' => ["java\tscript:alert(1)"],
            'data scheme' => ['data:text/html,x'],
            'vbscript scheme' => ['vbscript:x'],
            'ftp scheme' => ['ftp://host/x'],
            'scheme-relative host' => ['//evil.example'],
            'slash backslash host' => ['/\\evil.example'],
            'user info' => ['https://u:p@host/'],
            'space in host' => ['https://ho st/'],
            'newline in path' => ["/p\nx"],
            'null byte in path' => ["/p\x00"],
            'carriage return in url' => ["https://shop.test/p\r\nSet-Cookie: x=1"],
            'delete control character' => ["/p\x7fx"],
            'backslash inside path' => ['/a\\b'],
            'relative word without slash' => ['privacy'],
            'host without scheme' => ['shop.test/p'],
            'scheme without host' => ['https:///p'],
            'only a scheme' => ['https://'],
        ];
    }

    /** @dataProvider refusedProvider */
    public function testRefusesAnAddressThatCouldRunScriptOrLeaveTheShop($url)
    {
        $this->assertFalse(ScmPrivacyUrl::isAcceptable($url));
    }

    public function testRefusesNonStringInput()
    {
        $this->assertFalse(ScmPrivacyUrl::isAcceptable(null));
        $this->assertFalse(ScmPrivacyUrl::isAcceptable(['https://shop.test/p']));
    }

    public function testTheModuleNoLongerRelaysOnValidateIsUrlForThePrivacyAddress()
    {
        $source = (string) file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');

        $this->assertStringContainsString('ScmPrivacyUrl::isAcceptable(', $source, 'the save and the render use the class');
        $this->assertDoesNotMatchRegularExpression('/Validate::isUrl\(\$url\)/', $source);
    }

    public function testTheBannerRenderChecksTheStoredAddressAgain()
    {
        $source = (string) file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');

        $this->assertGreaterThanOrEqual(2, substr_count($source, 'ScmPrivacyUrl::isAcceptable('), 'once at save, once at render (D14: an old javascript: value renders no link)');
    }
}
