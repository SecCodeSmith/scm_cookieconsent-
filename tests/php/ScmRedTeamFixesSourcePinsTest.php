<?php
/**
 * OpenSpec change fix-consent-gaps-and-cookieless-measurement, design.md L27 to L31 (red team fixes). Source-level pins:
 * the module needs PrestaShop to load, so the files are read as text. Behaviour of L28 is in ScmCookielessNoticeTest,
 * of L26 in tests/unit/cookieless-page-location.test.js.
 *
 *  - L27: the banner sentence says "pomiar bez plików cookie", not "anonimowy pomiar";
 *  - L28: the sentence is placed by ScmCookielessNotice::applyTo;
 *  - L29: covering index idx_counts (id_shop, recorded_at, action, choice_page) in install and in the 2.4.0 upgrade;
 *  - L30: the upgrade never gives up on a failed ALTER without looking again. Pinned as the absence of the shape
 *    "if (!$result) { return false; }", which is what an early exit after the ALTER looks like, whatever the helper
 *    or variable names are; plus a final return that is the result of a helper check, not a literal true;
 *  - L31: the counts table carries a .scm-records-counts-note element saying the counts are "orientacyjne";
 *  - L35: the first screen intro gets the cookieless sentence while the setting is on. The template variable
 *    scm_txt_intro and the fingerprint texts both read the same $cfg array (rememberBannerVersion($cfg, ...)), so the
 *    pin is placement: between the last "$cfg = $this->getAllConfig();" and the 'scm_txt_intro' assignment, $cfg is
 *    changed for TXT_INTRO, either by "$cfg['TXT_INTRO'] = ..." or by "$cfg = $this->...Cookieless...($cfg", whatever
 *    the helper is called, and that stretch still tests the GCM_COOKIELESS setting. Changing $cfg before both
 *    consumers is what keeps the fingerprint and the rendered text equal; the behaviour is covered by an e2e test;
 *  - L38: both schema re-checks in the 2.4.0 upgrade call executeS($sql, true, false): the third argument false
 *    bypasses the PrestaShop query cache, which could still answer "absent" after a successful ALTER. Each helper body
 *    is pinned on its own ([^}]* stays inside the function, the SQL strings hold no braces).
 */
use PHPUnit\Framework\TestCase;

final class ScmRedTeamFixesSourcePinsTest extends TestCase
{
    const ROOT = __DIR__ . '/../..';
    const INDEX_DEFINITION = '`idx_counts`\s*\(\s*`id_shop`,\s*`recorded_at`,\s*`action`,\s*`choice_page`\s*\)';

    private static function source($relativePath)
    {
        $path = self::ROOT . '/' . $relativePath;
        self::assertFileExists($path);

        return (string) file_get_contents($path);
    }

    private static function installTableSql()
    {
        $source = self::source('scm_cookieconsent.php');
        preg_match('/function consentTablesSql\(\).*?\n    }\r?\n/s', $source, $match);

        return isset($match[0]) ? $match[0] : '';
    }

    public function testTheBannerSentenceSaysMeasurementWithoutCookies()
    {
        $this->assertStringContainsString('Odmowa nadal wysyła do Google pomiar bez plików cookie.', self::source('scm_cookieconsent.php'));
    }

    public function testTheBannerSentenceNoLongerCallsTheMeasurementAnonymous()
    {
        $this->assertStringNotContainsString('anonimowy pomiar', self::source('scm_cookieconsent.php'));
    }

    public function testTheSentenceIsPlacedThroughTheCookielessNoticeClass()
    {
        $this->assertStringContainsString('ScmCookielessNotice::applyTo(', self::source('scm_cookieconsent.php'));
    }

    public function testTheInstallTableDefinesTheCoveringCountsIndex()
    {
        $install = self::installTableSql();

        $this->assertNotSame('', $install, 'precondition: consentTablesSql() found');
        $this->assertMatchesRegularExpression('/KEY ' . self::INDEX_DEFINITION . '/', $install);
    }

    public function testTheUpgradeAddsTheCoveringCountsIndex()
    {
        $this->assertMatchesRegularExpression('/ADD (?:INDEX|KEY) ' . self::INDEX_DEFINITION . '/', self::source('upgrade/upgrade-2.4.0.php'));
    }

    public function testTheUpgradeDoesNotExitEarlyOnAFailedAlter()
    {
        $this->assertDoesNotMatchRegularExpression('/if \(!\$\w+\) \{\s*return false;\s*\}/', self::source('upgrade/upgrade-2.4.0.php'));
    }

    public function testTheUpgradeResultIsTheOutcomeOfARecheckNotALiteral()
    {
        $upgrade = self::source('upgrade/upgrade-2.4.0.php');

        $this->assertMatchesRegularExpression('/return scm_upgrade_2_4_0_\w+\(/', $upgrade);
        $this->assertDoesNotMatchRegularExpression('/return true;/', $upgrade);
    }

    public function testTheUpgradeChecksTheIndexThroughTheCatalogue()
    {
        $this->assertMatchesRegularExpression('/SHOW (?:INDEX|KEYS) FROM[^;]*idx_counts/', self::source('upgrade/upgrade-2.4.0.php'));
    }

    public function testTheCountsTableHasANoteSayingTheCountsAreIndicative()
    {
        $template = self::source('views/templates/admin/configure.tpl');

        $this->assertMatchesRegularExpression('/scm-records-counts-note[^>]*>(?:(?!<\/(?:p|div|span|small)>).)*orientacyjne/su', $template);
    }

    /** @dataProvider schemaCheckHelperProvider */
    public function testTheSchemaRecheckBypassesTheQueryCache($helper)
    {
        $pattern = '/function ' . $helper . '\([^)]*\)\s*\{[^}]*executeS\([^;]*,\s*true\s*,\s*false\s*\)/';

        $this->assertMatchesRegularExpression($pattern, self::source('upgrade/upgrade-2.4.0.php'));
    }

    public function schemaCheckHelperProvider()
    {
        return [
            'column' => ['scm_upgrade_2_4_0_has_choice_page_column'],
            'index' => ['scm_upgrade_2_4_0_has_counts_index'],
        ];
    }

    public function testTheFirstScreenIntroGetsTheCookielessSentenceBeforeTextsAreRead()
    {
        $source = self::source('scm_cookieconsent.php');
        $assignment = strpos($source, "'scm_txt_intro'");
        $this->assertNotFalse($assignment, 'precondition: scm_txt_intro is assigned');
        $configRead = strrpos(substr($source, 0, $assignment), '$cfg = $this->getAllConfig();');
        $this->assertNotFalse($configRead, 'precondition: the config is read before it');
        $stretch = substr($source, $configRead, $assignment - $configRead);

        $this->assertMatchesRegularExpression('/GCM_COOKIELESS/', $stretch);
        $this->assertMatchesRegularExpression('/\$cfg\[\'TXT_INTRO\'\]\s*=[^=]|\$cfg\s*=\s*\$this->\w*[Cc]ookieless\w*\(\$cfg/', $stretch);
    }
}
