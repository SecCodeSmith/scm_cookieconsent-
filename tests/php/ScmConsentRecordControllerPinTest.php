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
}
