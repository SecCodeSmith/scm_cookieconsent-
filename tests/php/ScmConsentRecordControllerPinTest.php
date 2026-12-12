<?php
/**
 * Audit B9: the client key of the consent endpoint must rotate daily, so a client address is never a stable identifier across days.
 * The key is derived from ScmDailyRateKey::current(); a constant or non-rotating secret there would survive every unit test.
 */
use PHPUnit\Framework\TestCase;

final class ScmConsentRecordControllerPinTest extends TestCase
{
    public function testTheClientKeyIsDerivedFromTheRotatingDailyKey()
    {
        $source = file_get_contents(__DIR__ . '/../../controllers/front/consentrecord.php');

        $this->assertNotFalse(strpos($source, 'new ScmClientKey('), 'the controller builds a ScmClientKey');
        $this->assertMatchesRegularExpression(
            '/new ScmClientKey\(\s*\$module->dailyRateKey\(\)->current\(\)\s*\)/',
            $source,
            'the client key comes from dailyRateKey()->current()'
        );
    }

    public function testNoOtherClientKeyIsBuiltInTheController()
    {
        $source = file_get_contents(__DIR__ . '/../../controllers/front/consentrecord.php');

        $this->assertSame(1, substr_count($source, 'new ScmClientKey('));
    }

    private static function storeRecordMethod()
    {
        $source = file_get_contents(__DIR__ . '/../../controllers/front/consentrecord.php');
        $start  = strpos($source, 'function storeRecord');
        self::assertNotFalse($start, 'storeRecord exists');
        $end = strpos($source, 'function clientId', $start);
        self::assertNotFalse($end);

        return substr($source, $start, $end - $start);
    }

    /** Audit CW2: the limiter and the budget are different classes; swapped they would not even share an interface. */
    public function testTheFlowIsWiredWithTheLimiterAndTheBudgetInTheirOwnSlots()
    {
        $this->assertMatchesRegularExpression(
            '/new ScmConsentRecordFlow\(\s*\$module->consentIdSigner\(\),\s*new ScmPrestaShopSettings\(\),\s*\$module->consentRateLimiter\(\),\s*\$module->newIdBudget\(\),\s*\$module->consentRecordStore\(\),\s*\$module->bannerVersionStore\(\),/',
            self::storeRecordMethod()
        );
    }

    /** Audit CW3: the shop of the request, never a fixed one. */
    public function testTheFlowRunsForTheShopOfTheRequest()
    {
        $this->assertMatchesRegularExpression(
            '/->process\(\$this->record, \$this->clientId\(\), \(int\) \$this->context->shop->id\)/',
            self::storeRecordMethod()
        );
    }

    /** Audit CW4: the categories a visitor may grant come from the module, not from an empty list. */
    public function testTheFlowAsksTheModuleForTheOptionalCategoryIds()
    {
        $this->assertMatchesRegularExpression(
            '/function \(\) use \(\$module\) \{\s*return \$module->optionalCategoryIds\(\);\s*\}/',
            self::storeRecordMethod()
        );
    }
}
