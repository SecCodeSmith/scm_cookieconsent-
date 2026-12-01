<?php
/**
 * scm_cookieconsent — CSV writer for the consent export, with a guard against spreadsheet formula injection
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentCsv
{
    const COLUMNS    = ['consent_id', 'recorded_at', 'action', 'granted', 'banner_version'];
    const LINE_BREAK = "\r\n";

    const FORMULA_STARTS    = ['=', '+', '-', '@'];
    const FORMULA_GUARD     = "'";
    const SEPARATOR         = ',';
    const QUOTE             = '"';
    const CHARACTERS_TO_QUOTE = [self::SEPARATOR, self::QUOTE, "\n"];

    private function __construct()
    {
    }

    /**
     * Strips tab and carriage return first (a spreadsheet ignores them in front of a formula), then neutralises a formula.
     *
     * @return string
     */
    public static function cell($value)
    {
        $text = str_replace(["\t", "\r"], '', (string) $value);

        return in_array(substr($text, 0, 1), self::FORMULA_STARTS, true) ? self::FORMULA_GUARD . $text : $text;
    }

    /**
     * @param array[] $rows associative rows; keys outside COLUMNS are ignored, missing ones are empty cells
     *
     * @return string the header and one CRLF-terminated line per row, without a byte order mark
     */
    public static function render(array $rows)
    {
        $csv = self::line(self::COLUMNS);

        foreach ($rows as $row) {
            $cells = [];
            foreach (self::COLUMNS as $column) {
                $cells[] = self::cell(isset($row[$column]) ? $row[$column] : '');
            }
            $csv .= self::line($cells);
        }

        return $csv;
    }

    private static function line(array $cells)
    {
        return implode(self::SEPARATOR, array_map([self::class, 'quoteWhenNeeded'], $cells)) . self::LINE_BREAK;
    }

    private static function quoteWhenNeeded($cell)
    {
        foreach (self::CHARACTERS_TO_QUOTE as $character) {
            if (strpos($cell, $character) !== false) {
                return self::QUOTE . str_replace(self::QUOTE, self::QUOTE . self::QUOTE, $cell) . self::QUOTE;
            }
        }

        return $cell;
    }
}
