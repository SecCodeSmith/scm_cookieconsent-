<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmConsentCsv" and C11 (CSV formula-injection guard).
 * cell(): cast to string, strip every TAB and CR first, then prefix one apostrophe when the first character is = + - @.
 * render(): header line, one line per row in COLUMNS order, cells with , " or LF are quoted ("" doubles), lines end with CRLF.
 */
use PHPUnit\Framework\TestCase;

final class ScmConsentCsvTest extends TestCase
{
    const HEADER = "consent_id,recorded_at,action,granted,banner_version\r\n";

    public function testColumnsAndLineBreak()
    {
        $this->assertSame(['consent_id', 'recorded_at', 'action', 'granted', 'banner_version'], ScmConsentCsv::COLUMNS);
        $this->assertSame("\r\n", ScmConsentCsv::LINE_BREAK);
    }

    /** @dataProvider formulaProvider */
    public function testCellPrefixesAnApostropheForEqualsPlusMinusAt($value, $expected)
    {
        $this->assertSame($expected, ScmConsentCsv::cell($value));
    }

    public function formulaProvider()
    {
        return [
            'equals' => ['=1+1', "'=1+1"],
            'plus' => ['+1', "'+1"],
            'minus' => ['-1', "'-1"],
            'at' => ['@SUM(A1)', "'@SUM(A1)"],
            'a formula with a command' => ["=cmd|' /C calc'!A0", "'=cmd|' /C calc'!A0"],
            'a lone equals' => ['=', "'="],
        ];
    }

    /** @dataProvider tabAndCarriageReturnProvider */
    public function testStripsTabAndCarriageReturnBeforeTheCheck($value, $expected)
    {
        $this->assertSame($expected, ScmConsentCsv::cell($value));
    }

    public function tabAndCarriageReturnProvider()
    {
        return [
            'a tab before a formula' => ["\t=1", "'=1"],
            'a carriage return before a formula' => ["\r=1", "'=1"],
            'a tab and a carriage return before a formula' => ["\t\r@x", "'@x"],
            'a tab inside' => ["a\tb", 'ab'],
            'a carriage return inside' => ["a\rb", 'ab'],
            'only tabs' => ["\t\t", ''],
        ];
    }

    /** @dataProvider plainProvider */
    public function testLeavesOtherCellsUnchanged($value, $expected)
    {
        $this->assertSame($expected, ScmConsentCsv::cell($value));
    }

    public function plainProvider()
    {
        return [
            'empty' => ['', ''],
            'null' => [null, ''],
            'an equals inside' => ['a=b', 'a=b'],
            'a plus inside' => ['3+4', '3+4'],
            'a date' => ['2026-11-01 10:00:00', '2026-11-01 10:00:00'],
            'a line feed is kept' => ["a\nb", "a\nb"],
            'an integer' => [42, '42'],
            'an apostrophe first' => ["'=1", "'=1"],
        ];
    }

    public function testRenderHasTheHeaderRowAndCrLfLines()
    {
        $rows = [[
            'consent_id' => 'abc',
            'recorded_at' => '2026-11-01 10:00:00',
            'action' => 'save_selection',
            'granted' => '3,4',
            'banner_version' => '=1+1',
        ]];

        $this->assertSame(
            self::HEADER . "abc,2026-11-01 10:00:00,save_selection,\"3,4\",'=1+1\r\n",
            ScmConsentCsv::render($rows)
        );
    }

    public function testRenderOfNoRowsIsTheHeaderOnly()
    {
        $this->assertSame(self::HEADER, ScmConsentCsv::render([]));
    }

    public function testRenderHasNoByteOrderMark()
    {
        $this->assertStringStartsWith('consent_id', ScmConsentCsv::render([]));
    }

    public function testRenderIgnoresExtraKeysAndFillsMissingOnes()
    {
        $rows = [['consent_id' => 'abc', 'id_record' => '9', 'ip' => '192.0.2.1']];

        $this->assertSame(self::HEADER . "abc,,,,\r\n", ScmConsentCsv::render($rows));
    }

    public function testRenderQuotesCommasQuotesAndLineFeeds()
    {
        $rows = [[
            'consent_id' => 'a,b',
            'recorded_at' => 'say "hi"',
            'action' => "line\nbreak",
            'granted' => '',
            'banner_version' => 'plain',
        ]];

        $this->assertSame(
            self::HEADER . "\"a,b\",\"say \"\"hi\"\"\",\"line\nbreak\",,plain\r\n",
            ScmConsentCsv::render($rows)
        );
    }

    public function testRenderNeutralisesAFormulaBeforeQuoting()
    {
        $rows = [['consent_id' => '=a,b', 'recorded_at' => '', 'action' => '', 'granted' => '', 'banner_version' => '']];

        $this->assertSame(self::HEADER . "\"'=a,b\",,,,\r\n", ScmConsentCsv::render($rows));
    }

    public function testRenderEndsEveryLineWithCrLfIncludingTheLast()
    {
        $row = ['consent_id' => 'a', 'recorded_at' => 'b', 'action' => 'c', 'granted' => 'd', 'banner_version' => 'e'];

        $this->assertSame(self::HEADER . "a,b,c,d,e\r\na,b,c,d,e\r\n", ScmConsentCsv::render([$row, $row]));
    }
}
