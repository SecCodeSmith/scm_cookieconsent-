<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, S3 source pins (design D12, D14 to D17, D19, D20; audit F-M1).
 * The module and the front controllers need PrestaShop to load, so the files are read as text, like
 * ScmRedTeamFixesSourcePinsTest. The pins of the guards that stay in the module (mutants M13 to M15) are structural:
 * the check is called, and called before the action it protects. Each fails when the guard call is removed or moved.
 *
 *  - GDPR hooks: registered in install() and in upgrade-2.4.2.php, handlers exist and delete by order;
 *  - upgrade-2.4.2.php: idempotent secret creation by query (not hasKey), both hooks, false when a hook fails;
 *  - cookie_banner.tpl prints no json_encode with nofilter; the three values come from jsonForScript in PHP;
 *  - the fail-closed sites catch Throwable; one INVALID_TOKEN_MESSAGE constant, the literal exists once;
 *  - coupon: only the cart rule code, redacted and cut to 64 characters (D16);
 *  - the daily purge job also runs one ledger batch.
 */
use PHPUnit\Framework\TestCase;

final class ScmHardeningSourcePinsTest extends TestCase
{
    const ROOT = __DIR__ . '/../..';
    const INVALID_TOKEN_TEXT = 'Nieprawidłowy token. Odśwież stronę i spróbuj ponownie.';
    const GDPR_HOOKS = ['actionDeleteGDPRCustomer', 'actionObjectCustomerDeleteAfter'];

    private static function source($relativePath)
    {
        $path = self::ROOT . '/' . $relativePath;
        self::assertFileExists($path);

        return (string) file_get_contents($path);
    }

    /** An order pin compares two positions: a missing needle must fail the test, not pass as position false (audit F1). */
    private static function positionOf($haystack, $needle)
    {
        $position = strpos($haystack, $needle);
        self::assertNotFalse($position, 'the code contains ' . $needle);

        return $position;
    }

    private static function lastPositionOf($haystack, $needle)
    {
        $position = strrpos($haystack, $needle);
        self::assertNotFalse($position, 'the code contains ' . $needle);

        return $position;
    }

    private static function functionBody($source, $name)
    {
        $start = strpos($source, 'function ' . $name . '(');
        self::assertNotFalse($start, 'precondition: function ' . $name . ' exists');
        $next = preg_match('/\n    (?:public |private |protected )?(?:static )?function /', $source, $match, PREG_OFFSET_CAPTURE, $start + 10) ? $match[0][1] : strlen($source);

        return substr($source, $start, $next - $start);
    }

    private static function module()
    {
        return self::source('scm_cookieconsent.php');
    }

    /* GDPR hooks (D12, D17) */

    /** @dataProvider gdprHookProvider */
    public function testInstallRegistersTheGdprHook($hook)
    {
        $this->assertMatchesRegularExpression('/registerHook\(\'' . $hook . '\'\)/', self::functionBody(self::module(), 'install'));
    }

    public function gdprHookProvider()
    {
        return [
            'official GDPR module' => ['actionDeleteGDPRCustomer'],
            'core customer delete' => ['actionObjectCustomerDeleteAfter'],
        ];
    }

    /** @dataProvider gdprHookProvider */
    public function testTheModuleHasAHandlerForTheGdprHook($hook)
    {
        $handler = 'hook' . ucfirst($hook);
        $body = self::functionBody(self::module(), $handler);

        $this->assertStringContainsString('deleteForOrders(', $body, 'the handler deletes the ledger rows of the customer\'s orders');
    }

    public function testTheGdprHandlerReadsOrdersWithAnIntegerCast()
    {
        $source = self::module();
        $handlerBodies = self::functionBody($source, 'hookActionDeleteGDPRCustomer') . self::functionBody($source, 'hookActionObjectCustomerDeleteAfter');

        $this->assertStringContainsString('(int)', $handlerBodies);
        $this->assertStringNotContainsString('Tools::getValue', $handlerBodies, 'a hook must not read request input');
    }

    public function testTheGdprHookAnswersJsonAsTheOfficialModuleExpects()
    {
        $body = self::functionBody(self::module(), 'hookActionDeleteGDPRCustomer');

        $this->assertMatchesRegularExpression('/json_encode\(true\)/', $body);
        $this->assertMatchesRegularExpression('/json_encode\(/', substr($body, self::positionOf($body, 'json_encode(true)') + 10), 'a failure answers a JSON error string');
    }

    public function testTheGdprHandlerReadsThePsgdprArgumentShapes()
    {
        $handler = self::functionBody(self::module(), 'hookActionDeleteGDPRCustomer');
        $resolver = self::functionBody(self::module(), 'customerIdsOfGdprRequest');

        $this->assertStringContainsString('$params[0]', $handler, 'psgdpr passes [$data] (D33): the data is the first element');
        $this->assertMatchesRegularExpression('/\[\'email\'\]/', $resolver, "the data ['email' => ...] resolves customers by e-mail");
        $this->assertMatchesRegularExpression('/ctype_digit\(/', $resolver, 'a customer id string is accepted');
        $this->assertDoesNotMatchRegularExpression('/\[\'(?:phone|id|id_customer)\'\]/', $handler . $resolver, 'a phone lookup, a bare e-mail string and an id array are ignored');
    }

    public function testTheGdprHooksAreNotRegisteredForDataTheModuleDoesNotHold()
    {
        $install = self::functionBody(self::module(), 'install');

        $this->assertStringNotContainsString('actionExportGDPRData', $install);
        $this->assertStringNotContainsString('registerGDPRConsent', $install);
    }

    public function testThePurgeJobRunsOneLedgerBatch()
    {
        $this->assertStringContainsString('purgeOlderThan(', self::functionBody(self::module(), 'purgeConsentRecordsWhenDue'));
    }

    /** P2 (audit F8): the ledger cutoff is now minus the 90-day retention, never now or a later time. */
    public function testThePurgeJobCutsTheLedgerAtNinetyDaysAgo()
    {
        $body = self::functionBody(self::module(), 'purgeConsentRecordsWhenDue');

        $this->assertMatchesRegularExpression('/purgeOlderThan\(\s*date\(self::DATE_TIME_FORMAT,\s*time\(\)\s*-\s*ScmPurchaseEmission::MAX_ORDER_AGE_DAYS\s*\*\s*86400\)\s*\)/', $body);
    }

    /** P3 (audit F8): a full ledger batch schedules the early continuation, like a full consent batch. */
    public function testThePurgeJobContinuesAfterAFullLedgerBatch()
    {
        $body = self::functionBody(self::module(), 'purgeConsentRecordsWhenDue');

        $this->assertMatchesRegularExpression('/if \([^{]*\$ledgerDeleted\s*===\s*ScmPurchaseLedger::PURGE_BATCH_SIZE\)\s*\{\s*\$this->scheduleEarlyPurgeContinuation\(\);/', $body);
    }

    /** P7 (audit F8): a failed ledger purge leaves a log line. */
    public function testThePurgeJobLogsAFailedLedgerPurge()
    {
        $body = self::functionBody(self::module(), 'purgeConsentRecordsWhenDue');

        $this->assertMatchesRegularExpression('/if \(\$ledgerDeleted\s*===\s*false\)\s*\{\s*PrestaShopLogger::addLog\(\'scm_cookieconsent: purchase ledger purge failed\'/', $body);
    }

    /* upgrade-2.4.2.php (D17, D20) */

    private static function upgrade()
    {
        return self::source('upgrade/upgrade-2.4.2.php');
    }

    public function testTheUpgradeScriptDefinesTheStepFunction()
    {
        $this->assertMatchesRegularExpression('/function upgrade_module_2_4_2\(\$module\)/', self::upgrade());
        $this->assertStringContainsString("defined('_PS_VERSION_')", self::upgrade());
    }

    /** @dataProvider gdprHookProvider */
    public function testTheUpgradeRegistersTheGdprHook($hook)
    {
        $this->assertMatchesRegularExpression('/registerHook\(\'' . $hook . '\'\)/', self::upgrade());
    }

    public function testTheUpgradeFailsWhenAHookCannotBeRegistered()
    {
        $upgrade = self::upgrade();

        $this->assertDoesNotMatchRegularExpression('/return true;\s*\}\s*$/', $upgrade, 'the final result is the hook outcome, not a literal');
        $this->assertDoesNotMatchRegularExpression('/^\s*\$module->registerHook\(/m', $upgrade, 'a registerHook result is never dropped as a bare statement');
        $this->assertMatchesRegularExpression('/return false;|return\s+[^;]*registerHook\(|return\s+\$\w+;/', $upgrade);
    }

    public function testTheUpgradeCreatesTheSecretWithoutHasKey()
    {
        $upgrade = self::upgrade();

        $this->assertDoesNotMatchRegularExpression('/hasKey\(/', $upgrade, 'the configuration cache makes hasKey unreliable inside an upgrade');
        $this->assertMatchesRegularExpression('/getIdByName\(|SELECT [^;]*configuration/i', $upgrade);
        $this->assertMatchesRegularExpression('/CONSENT_ID_SECRET/', $upgrade, 'the consent-id secret of design D5 is created for upgraded shops');
        $this->assertMatchesRegularExpression('/random_bytes\(|Scm_Cookieconsent::\w*[Ss]ecret\w*\(/', $upgrade, 'a random secret, never a constant');
    }

    public function testTheUpgradeChecksTheSecretWrite()
    {
        $this->assertMatchesRegularExpression('/Configuration::update(?:Global)?Value\(/', self::upgrade());
        $this->assertDoesNotMatchRegularExpression('/^\s*Configuration::update(?:Global)?Value\(/m', self::upgrade(), 'the result of the write is used, not dropped (D20)');
    }

    public function testTheUpgradeDoesNotTouchTheTables()
    {
        $this->assertDoesNotMatchRegularExpression('/ALTER TABLE|CREATE TABLE|DROP TABLE/i', self::upgrade());
    }

    public function testTheUpgradeKeepsTheLineEndingOfItsSiblings()
    {
        $this->assertSame(
            strpos(self::source('upgrade/upgrade-2.4.0.php'), "\r\n") !== false,
            strpos(self::upgrade(), "\r\n") !== false,
            'same line ending as upgrade-2.4.0.php'
        );
    }

    public function testUninstallRemovesTheConsentIdSecret()
    {
        $uninstall = self::functionBody(self::module(), 'uninstallConfig');

        $this->assertMatchesRegularExpression('/SECRET/i', $uninstall);
    }

    public function testUninstallRunsEveryStepBeforeItAnswers()
    {
        $body = self::functionBody(self::module(), 'uninstall');

        $this->assertDoesNotMatchRegularExpression('/parent::uninstall\(\)\s*&&\s*\$this->dropTable\(\)\s*&&/', $body, 'a failed drop must not skip the config removal (D20)');
    }

    /* cookie_banner.tpl (D15) */

    public function testTheBannerTemplateUsesNoJsonEncodeNofilter()
    {
        $this->assertDoesNotMatchRegularExpression('/json_encode\s+nofilter/', self::source('views/templates/hook/cookie_banner.tpl'));
    }

    /** @dataProvider scriptValueProvider */
    public function testTheBannerTemplatePrintsTheValueFromJsonForScript($variable)
    {
        $template = self::source('views/templates/hook/cookie_banner.tpl');

        $this->assertMatchesRegularExpression('/\{\$' . $variable . '\s+nofilter\}/', $template);
        $this->assertMatchesRegularExpression('/\'' . $variable . '\'\s*=>\s*\$this->jsonForScript\(/', self::module());
    }

    public function scriptValueProvider()
    {
        return [
            'position' => ['scm_position_json'],
            'enabled label' => ['scm_txt_enabled_json'],
            'disabled label' => ['scm_txt_disabled_json'],
        ];
    }

    /* Error handling (D20) */

    public function testNoFailClosedSiteCatchesOnlyException()
    {
        $this->assertDoesNotMatchRegularExpression('/catch \(Exception \$/', self::module());
        $this->assertDoesNotMatchRegularExpression('/catch \(Exception \$/', self::source('controllers/front/paymentstatus.php'));
    }

    public function testTheClaimAndTheRenderOfThePaymentWaitCatchThrowable()
    {
        $source = self::module();

        $this->assertMatchesRegularExpression('/catch \(Throwable \$/', self::functionBody($source, 'claimPurchase'));
        $this->assertMatchesRegularExpression('/catch \(Throwable \$/', self::functionBody($source, 'renderPaymentWait'));
    }

    public function testTheInvalidTokenMessageIsOneConstant()
    {
        $source = self::module();

        $this->assertMatchesRegularExpression('/const INVALID_TOKEN_MESSAGE\s*=/', $source);
        $this->assertSame(1, substr_count($source, self::INVALID_TOKEN_TEXT), 'the literal text appears once, in the constant');
        $this->assertGreaterThanOrEqual(9, substr_count($source, 'INVALID_TOKEN_MESSAGE') - 1, 'every former copy uses the constant');
    }

    public function testSaveConversionsValidatesBeforeItWrites()
    {
        $body = self::functionBody(self::module(), 'saveConversions');

        $firstWrite = strpos($body, 'updateValue(');

        $this->assertNotFalse($firstWrite);
        $this->assertGreaterThan(self::lastPositionOf($body, 'isValidDateTime('), $firstWrite, 'the date is validated before the first write');
        $this->assertGreaterThan(self::lastPositionOf($body, 'isBasis('), $firstWrite, 'the value basis is validated before the first write');
    }

    public function testRecordViewFailureIsLoggedNotIgnored()
    {
        $body = self::functionBody(self::module(), 'claimPurchase');

        $this->assertMatchesRegularExpression('/if \(!\$ledger->recordView\(|\$\w+\s*=\s*\$ledger->recordView\(/', $body);
    }

    /* Coupon (D16) */

    /** @dataProvider couponFunctionProvider */
    public function testTheCouponStringUsesOnlyTheRedactedCode($function)
    {
        $body = self::functionBody(self::module(), $function);

        $this->assertStringContainsString('redactPersonalData(', $body);
        $this->assertMatchesRegularExpression('/mb_substr\([^;]*64\)|substr\([^;]*64\)/', $body, 'cut to 64 characters');
        $this->assertDoesNotMatchRegularExpression('/\[\'name\'\]|->name\b/', $body, 'a rule or order name is free text: never sent');
    }

    public function couponFunctionProvider()
    {
        return [
            'cart' => ['getCartCouponString'],
            'order' => ['getOrderCouponString'],
        ];
    }

    /* Guards that stay in the module (audit F-M1: M13, M14, M15) */

    public function testTheStateChangingActionsRunOnlyAfterThePostAndTokenChecks()
    {
        $body = self::functionBody(self::module(), 'handleRequestActions');

        $post = strpos($body, 'requestIsPost()');
        $token = strpos($body, 'adminPageTokenIsValid()');
        $run = strpos($body, 'runStateChangingActions()');

        $this->assertNotFalse($post, 'M15: the POST check is called');
        $this->assertNotFalse($token, 'M13: the page token check is called');
        $this->assertNotFalse($run);
        $this->assertLessThan($run, $post);
        $this->assertLessThan($run, $token);
        $this->assertMatchesRegularExpression('/!\$this->requestIsPost\(\)\s*\|\|\s*!\$this->adminPageTokenIsValid\(\)/', $body, 'either failure refuses');
    }

    public function testTheRequestMethodIsReadFromTheServerRequestMethodOnly()
    {
        $body = self::functionBody(self::module(), 'requestIsPost');

        $this->assertMatchesRegularExpression('/\$_SERVER\[\'REQUEST_METHOD\'\]\s*===\s*\'POST\'/', $body);
    }

    /** @dataProvider pageTokenSaveProvider */
    public function testTheSettingsSaveChecksThePageTokenFirst($function)
    {
        $body = self::functionBody(self::module(), $function);
        $firstCall = strpos($body, 'adminPageTokenIsValid()');

        $this->assertNotFalse($firstCall, 'M13: ' . $function . ' calls the page token check');
        $this->assertLessThan(60, $firstCall, 'it is the first statement');
        $this->assertDoesNotMatchRegularExpression('/Tools::getValue|postedString\(|updateValue\(/', substr($body, 0, $firstCall));
    }

    public function pageTokenSaveProvider()
    {
        return [
            'gcm' => ['saveGcm'],
            'conversions' => ['saveConversions'],
        ];
    }

    /** @dataProvider recordsTokenHandlerProvider */
    public function testTheRecordsHandlerChecksTheRecordsTokenBeforeItReadsInput($function)
    {
        $body = self::functionBody(self::module(), $function);
        $check = strpos($body, 'recordsTokenIsValid()');

        $this->assertNotFalse($check, 'M14: ' . $function . ' calls the records token check');
        $this->assertDoesNotMatchRegularExpression('/postedString\(|consentRecordStore\(\)/', substr($body, 0, $check), 'nothing is read or queried before the token is checked');
        $this->assertMatchesRegularExpression('/recordsTokenIsValid\(\)\)\s*\{\s*return \$this->displayError\(/', $body, 'a wrong token returns an error');
    }

    public function recordsTokenHandlerProvider()
    {
        return [
            'retention' => ['saveRetention'],
            'delete by id' => ['deleteConsentRecords'],
            'lookup' => ['lookupConsentRecords'],
            'banner version' => ['showBannerVersion'],
            'csv export' => ['exportConsentRecords'],
        ];
    }

    /** @dataProvider postOnlyHandlerProvider */
    public function testTheStateChangingRecordsHandlerRequiresPost($function)
    {
        $body = self::functionBody(self::module(), $function);

        $this->assertLessThan(self::positionOf($body, 'recordsTokenIsValid()'), self::positionOf($body, 'requestIsPost()'), 'M15: the POST check comes first');
    }

    public function postOnlyHandlerProvider()
    {
        return [
            'retention' => ['saveRetention'],
            'delete by id' => ['deleteConsentRecords'],
        ];
    }

    public function testTheTokenIsValidatedThroughTheAdminTokenObjectNotCompared()
    {
        $source = self::module();

        $this->assertMatchesRegularExpression('/function adminPageTokenIsValid\(\)\s*\{\s*return \$this->adminToken\(\)->accepts\(Tools::getValue\(\'token\'\)\);/', $source);
        $this->assertMatchesRegularExpression('/function recordsTokenIsValid\(\)\s*\{\s*return \$this->adminToken\(\)->accepts\(Tools::getValue\(self::RECORDS_TOKEN_FIELD\)\);/', $source);
    }
}
