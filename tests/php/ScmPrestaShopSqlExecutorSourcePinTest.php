<?php
/**
 * Db::getRow() of PrestaShop 8 and 9 appends " LIMIT 1" to every statement, so a store statement that ends in LIMIT 1 (the
 * consent register's hasRecordsFor and existsIdentical) was a syntax error on the real database while the fake executor
 * of the unit tests accepted it (found by e2e 13 and 20). The executor strips one trailing LIMIT 1 before it hands the statement over.
 */
use PHPUnit\Framework\TestCase;

final class ScmPrestaShopSqlExecutorSourcePinTest extends TestCase
{
    public function testFetchRowStripsATrailingLimitOneBeforeGetRowAddsItsOwn()
    {
        $source = file_get_contents(__DIR__ . '/../../classes/ScmPrestaShopSqlExecutor.php');
        $start  = strpos($source, 'function fetchRow');
        $body   = substr($source, $start, strpos($source, 'function fetchAll') - $start);

        $strip  = strpos($body, 'preg_replace(');
        $getRow = strpos($body, '->getRow(');
        $this->assertNotFalse($strip, 'the strip is present');
        $this->assertNotFalse($getRow, 'getRow is called');
        $this->assertLessThan($getRow, $strip, 'the strip comes before getRow');
        $this->assertStringContainsString('LIMIT', substr($body, $strip));
    }

    public function testTheStripPatternRemovesOnlyAFinalLimitOne()
    {
        $pattern = '/\s+LIMIT\s+1\s*;?\s*\z/i';

        $this->assertSame('SELECT 1 FROM t WHERE a = 1', preg_replace($pattern, '', 'SELECT 1 FROM t WHERE a = 1 LIMIT 1'));
        $this->assertSame('SELECT 1 FROM t LIMIT 10', preg_replace($pattern, '', 'SELECT 1 FROM t LIMIT 10'));
        $this->assertSame('SELECT 1 FROM t LIMIT 1, 5', preg_replace($pattern, '', 'SELECT 1 FROM t LIMIT 1, 5'));
    }
}
