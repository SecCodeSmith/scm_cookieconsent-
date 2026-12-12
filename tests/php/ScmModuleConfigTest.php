<?php
/**
 * OpenSpec change fix-consent-gaps-and-cookieless-measurement, design.md D4, D5, D6, D8, D10 and the D11 rows "Region",
 * "Config key names" and "Upgrade". Source-level pins of what the PHP module declares; the behaviour is proved by the
 * e2e specs 01, 14 and 15. The module needs PrestaShop to load, so the files are read as text.
 *
 *  - 2.4.0: version string, upgrade script (CRLF like 2.3.0, idempotent seeds through getIdByName and not hasKey, which the
 *    configuration cache makes unreliable after a deleteByName in the same request);
 *  - key names exactly SCM_COOKIE_GCM_COOKIELESS (default 0) and SCM_COOKIE_VALUE_BASIS (install seeds net_products),
 *    form fields named like the keys;
 *  - the region setting is gone from the PHP, the admin template and the bootstrap source;
 *  - the consent table gets a nullable enum column choice_page.
 */
use PHPUnit\Framework\TestCase;

final class ScmModuleConfigTest extends TestCase
{
    const ROOT = __DIR__ . '/../..';

    private static function source($relativePath)
    {
        $path = self::ROOT . '/' . $relativePath;
        self::assertFileExists($path);

        return (string) file_get_contents($path);
    }

    /** @dataProvider consentModeFlagKeyProvider */
    public function testTheConsentModeSavePassesEachFlagThroughTheBinaryFlagWhitelist($key)
    {
        $source = self::source('scm_cookieconsent.php');

        $this->assertMatchesRegularExpression('/function saveGcm\(\).*?ScmBinaryFlag::fromPosted\([^;]*' . $key . '/s', $source);
    }

    public function consentModeFlagKeyProvider()
    {
        return [
            'enabled' => ['GCM_ENABLED'],
            'url passthrough' => ['GCM_URL_PASSTHROUGH'],
            'ads redaction' => ['GCM_ADS_REDACTION'],
            'security storage granted' => ['GCM_SECURITY_GRANTED'],
            'cookieless' => ['GCM_COOKIELESS'],
        ];
    }

    public function testTheModuleVersionIsSemverAndNotBehindTheNewestUpgradeScript()
    {
        $this->assertSame(1, preg_match('/\$this->version\s*=\s*\'(\d+\.\d+\.\d+)\'/', self::source('scm_cookieconsent.php'), $declared), 'the module declares a semver version');

        $newestUpgrade = '0.0.0';
        foreach (glob(self::ROOT . '/upgrade/upgrade-*.php') as $script) {
            if (preg_match('/upgrade-(\d+\.\d+\.\d+)\.php$/', $script, $match) && version_compare($match[1], $newestUpgrade, '>')) {
                $newestUpgrade = $match[1];
            }
        }

        $this->assertNotSame('0.0.0', $newestUpgrade, 'precondition: upgrade scripts found');
        $this->assertGreaterThanOrEqual(0, version_compare($declared[1], $newestUpgrade), 'the version must not be older than the newest upgrade script');
    }

    /** @dataProvider regionFreeFilesProvider */
    public function testNoRegionSettingRemainsIn($relativePath)
    {
        $this->assertStringNotContainsString('GCM_REGION', self::source($relativePath));
    }

    public function regionFreeFilesProvider()
    {
        return [
            'the module class' => ['scm_cookieconsent.php'],
            'the admin template' => ['views/templates/admin/configure.tpl'],
            'the bootstrap source' => ['views/js/src/gcm_bootstrap.src.js'],
            'the bootstrap template' => ['views/templates/hook/gcm_bootstrap.tpl'],
        ];
    }

    public function testTheKeyListAndTheInstallDefaultsCarryTheTwoNewSettings()
    {
        $source = self::source('scm_cookieconsent.php');

        $this->assertMatchesRegularExpression('/function configKeys\(\).*?\'GCM_COOKIELESS\'.*?\]\s*;/s', $source);
        $this->assertMatchesRegularExpression('/function configKeys\(\).*?\'VALUE_BASIS\'.*?\]\s*;/s', $source);
        $this->assertMatchesRegularExpression('/\'GCM_COOKIELESS\'\s*=>\s*0\b/', $source, 'cookieless measurement is off on a new install');
        $this->assertMatchesRegularExpression('/\'VALUE_BASIS\'\s*=>\s*\'net_products\'/', $source, 'a new install seeds the net basis');
    }

    /** @dataProvider formFieldProvider */
    public function testTheAdminFormHasAFieldNamedLikeTheKey($fieldName)
    {
        $this->assertStringContainsString('name="' . $fieldName . '"', self::source('views/templates/admin/configure.tpl'));
    }

    public function formFieldProvider()
    {
        return [
            'cookieless measurement' => ['SCM_COOKIE_GCM_COOKIELESS'],
            'value basis' => ['SCM_COOKIE_VALUE_BASIS'],
        ];
    }

    public function testTheFrontConfigCarriesCookielessAndTheLifetimeAndNoRegion()
    {
        $source = self::source('scm_cookieconsent.php');

        $this->assertMatchesRegularExpression('/\'cookieless\'\s*=>/', $source);
        $this->assertMatchesRegularExpression('/\'expiryDays\'\s*=>/', $source);
        $this->assertDoesNotMatchRegularExpression('/\'region\'\s*=>/', $source);
    }

    public function testTheConsentTableHasANullableChoicePageEnumColumn()
    {
        $this->assertMatchesRegularExpression(
            '/`choice_page`\s+ENUM\(\'landing\',\s*\'later\'\)\s+NULL\s+DEFAULT\s+NULL/i',
            self::source('scm_cookieconsent.php')
        );
    }

    // ---- upgrade/upgrade-2.4.0.php ----

    public function testTheUpgradeScriptExistsAndDefinesItsFunction()
    {
        $this->assertMatchesRegularExpression('/function upgrade_module_2_4_0\(\$module\)/', self::source('upgrade/upgrade-2.4.0.php'));
    }

    public function testTheUpgradeScriptUsesCrlfLikeThe230Script()
    {
        $source = self::source('upgrade/upgrade-2.4.0.php');

        $this->assertStringContainsString("\r\n", $source);
        $this->assertSame(0, preg_match('/(?<!\r)\n/', $source), 'every line ends with CRLF');
    }

    public function testTheUpgradeDeletesTheRegionKeySeedsTheTwoSettingsAndAddsTheColumn()
    {
        $source = self::source('upgrade/upgrade-2.4.0.php');

        $this->assertMatchesRegularExpression('/deleteByName\(\s*[^)]*GCM_REGION/', $source);
        $this->assertStringContainsString('getIdByName', $source);
        $this->assertStringNotContainsString('hasKey', preg_replace('~//[^\r\n]*~', '', $source), 'hasKey() is unreliable after deleteByName in the same request');
        $this->assertStringContainsString('VALUE_BASIS', $source);
        $this->assertStringContainsString('gross_total', $source, 'an upgraded shop keeps reporting the 2.3.0 value');
        $this->assertStringContainsString('GCM_COOKIELESS', $source);
        $this->assertStringContainsString('choice_page', $source);
        $this->assertMatchesRegularExpression('/SHOW COLUMNS[^\r\n]*choice_page/i', $source, 'the column is added only when it is missing');
    }
}
