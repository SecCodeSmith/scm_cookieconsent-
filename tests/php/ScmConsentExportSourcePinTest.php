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
        $post  = strpos($method, 'requestIsPost');
        $token = strpos($method, 'recordsTokenIsValid');
        $this->assertNotFalse($post, 'the method check is present');
        $this->assertNotFalse($token, 'the token check is present');
        $this->assertLessThan($token, $post, 'the method check comes first');
    }

    public function testTheExportStillChecksTheRecordsToken()
    {
        $this->assertStringContainsString('recordsTokenIsValid()', self::exportMethod());
    }

    /** D45: fopen() returns false when the spool cannot be opened; that must end in the generic export error, not in fwrite(false). */
    public function testASpoolThatCannotBeOpenedEndsInTheGenericExportError()
    {
        $method = self::exportMethod();
        $open   = strpos($method, "fopen('php://temp'");
        $this->assertNotFalse($open);
        $firstUse = strpos($method, 'fwrite($csv', $open);
        $this->assertNotFalse($firstUse);
        $guard = substr($method, $open, $firstUse - $open);

        $this->assertMatchesRegularExpression('/\$csv\s*===\s*false|!\s*is_resource\(\$csv\)|false\s*===\s*\$csv/', $guard, 'the open result is checked before the first write');
        $this->assertStringContainsString('return $this->displayError(', $guard, 'a failed open returns an error');
        $this->assertStringNotContainsString('header(', $guard, 'no output starts before the error');
    }

    /** Audit EX6: the spool is filled at its end, so without rewind() before fpassthru() the file sent is empty. */
    public function testTheSpoolIsRewoundAfterTheLastWriteAndBeforeItIsSent()
    {
        $source = file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');
        $start  = strpos($source, 'function exportConsentRecords');
        $this->assertNotFalse($start);
        $method = substr($source, $start, strpos($source, 'function canConfigure', $start) - $start);

        $lastWrite = strrpos(substr($method, 0, (int) strpos($method, 'rewind(')), 'streamBetween(');
        $rewind    = strpos($method, 'rewind($csv)');
        $send      = strpos($method, 'fpassthru($csv)');
        $this->assertNotFalse($lastWrite, 'the rows are streamed into the spool');
        $this->assertNotFalse($rewind, 'the spool is rewound');
        $this->assertNotFalse($send, 'the spool is sent');
        $this->assertLessThan($rewind, $lastWrite, 'rewind comes after the rows are written');
        $this->assertLessThan($send, $rewind, 'rewind comes before the spool is sent');
    }
}
