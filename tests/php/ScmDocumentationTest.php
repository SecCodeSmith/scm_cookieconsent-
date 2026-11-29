<?php
/**
 * OpenSpec change fix-consent-gaps-and-cookieless-measurement, D11 row "Docs", tasks 2.8 and the spec requirement
 * "The cookieless setting is explained to the merchant".
 *
 * The README names every new setting and the new record field, describes what the cookie-free pings send, names the legal
 * basis and states that the application of art. 399 PKE is unsettled; docs/cookie-policy-cookieless-pl.md holds the Polish
 * paragraph for the merchant (docs/ stays out of the zip, as build.ps1 already guarantees).
 */
use PHPUnit\Framework\TestCase;

final class ScmDocumentationTest extends TestCase
{
    const ROOT = __DIR__ . '/../..';
    const COOKIE_POLICY_PARAGRAPH_START = 'Jeśli odmówisz zgody na pliki cookie reklamowe lub analityczne, nasza strona nadal wysyła do Google anonimowy pomiar bez zapisywania plików cookie na Twoim urządzeniu';
    const COOKIE_POLICY_PARAGRAPH_END = 'Możesz sprzeciwić się takiemu przetwarzaniu, pisząc na adres podany w polityce prywatności.';

    private static function readme()
    {
        return (string) file_get_contents(self::ROOT . '/README.md');
    }

    /** @dataProvider documentedTermProvider */
    public function testTheReadmeMentions($term)
    {
        $this->assertStringContainsString($term, self::readme());
    }

    public function documentedTermProvider()
    {
        return [
            'the cookieless setting' => ['GCM_COOKIELESS'],
            'the value basis setting' => ['VALUE_BASIS'],
            'the net basis' => ['net_products'],
            'the gross basis' => ['gross_total'],
            'the record field' => ['choice_page'],
            'the legal basis' => ['art. 6 ust. 1 lit. f RODO'],
            'the unsettled provision' => ['art. 399'],
            'the click identifier sent in the pings' => ['gclid'],
            'the counts of the consent register' => ['Rejestr zgód'],
            'the removed region setting' => ['SCM_COOKIE_GCM_REGION'],
        ];
    }

    public function testTheReadmeSaysTheRegionSettingWasRemovedAsABreakingChange()
    {
        $this->assertMatchesRegularExpression('/BREAKING[^\n]*(region|GCM_REGION)|(region|GCM_REGION)[^\n]*BREAKING/i', self::readme());
    }

    public function testTheReadmeNoLongerListsRegionalScopingAsASetting()
    {
        $this->assertStringNotContainsString('regional scoping', self::readme());
    }

    public function testTheCookiePolicyParagraphIsShippedInTheDocsFolder()
    {
        $path = self::ROOT . '/docs/cookie-policy-cookieless-pl.md';
        $this->assertFileExists($path);

        $text = (string) file_get_contents($path);
        $this->assertStringContainsString(self::COOKIE_POLICY_PARAGRAPH_START, $text);
        $this->assertStringContainsString(self::COOKIE_POLICY_PARAGRAPH_END, $text);
        $this->assertStringContainsString('art. 6 ust. 1 lit. f RODO', $text);
    }
}
