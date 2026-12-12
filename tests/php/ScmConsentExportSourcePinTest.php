<?php
/**
 * OpenSpec change harden-privacy-and-consent-register D41 (authz I4): the consent CSV export is a state-free read of personal-data
 * pseudonyms, so like the other records actions it needs POST AND the records token; a GET with a valid token is refused.
 */
use PHPUnit\Framework\TestCase;

final class ScmConsentExportSourcePinTest extends TestCase
{
    private static function exportMethod()
    {
        $source = file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');
        $start  = strpos($source, 'function exportConsentRecords');
        self::assertNotFalse($start);
        $end = strpos($source, 'ob_end_clean', $start);

        return substr($source, $start, $end === false ? 3000 : $end - $start);
    }

    public function testTheExportRequiresPostBeforeItLooksAtAnythingElse()
    {
        $method = self::exportMethod();

        $this->assertMatchesRegularExpression('/requestIsPost\(\)/', $method, 'a GET with a valid token must be refused');
        $this->assertLessThan(strpos($method, 'recordsTokenIsValid'), strpos($method, 'requestIsPost'), 'the method check comes first');
    }

    public function testTheExportStillChecksTheRecordsToken()
    {
        $this->assertStringContainsString('recordsTokenIsValid()', self::exportMethod());
    }
}
