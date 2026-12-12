<?php
/**
 * OpenSpec change harden-privacy-and-consent-register D37: the CSV can be written batch by batch.
 * Contract assumed: ScmConsentCsv::header() is the first line of render() and ScmConsentCsv::rows(array $rows) the data lines of a batch,
 * so header() . rows($a) . rows($b) equals render(array_merge($a, $b)) byte for byte (same formula guard and quoting).
 */
use PHPUnit\Framework\TestCase;

final class ScmConsentCsvStreamTest extends TestCase
{
    private static function row($id, $granted = '2,3')
    {
        return ['consent_id' => str_repeat($id, 32), 'recorded_at' => '2026-11-02 10:00:00', 'action' => 'save_selection', 'granted' => $granted, 'banner_version' => 'fedcba9876543210'];
    }

    public function testBatchesJoinedEqualTheOneShotRender()
    {
        $first  = [self::row('a'), self::row('b', '')];
        $second = [self::row('c', '=cmd|x')];

        $this->assertSame(
            ScmConsentCsv::render(array_merge($first, $second)),
            ScmConsentCsv::header() . ScmConsentCsv::rows($first) . ScmConsentCsv::rows($second)
        );
    }

    public function testTheHeaderIsTheFirstLineAndAnEmptyBatchAddsNothing()
    {
        $this->assertSame(ScmConsentCsv::render([]), ScmConsentCsv::header());
        $this->assertSame('', ScmConsentCsv::rows([]));
    }

    public function testRowsKeepTheFormulaGuardAndQuoting()
    {
        $line = ScmConsentCsv::rows([self::row('a', '=1+1,"x"')]);

        $this->assertStringContainsString("'=1+1", $line);
        $this->assertStringEndsWith("\r\n", $line);
    }
}
