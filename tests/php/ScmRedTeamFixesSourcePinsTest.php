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
 *  - L31: the counts table carries a .scm-records-counts-note element saying the counts are "orientacyjne".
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
}
