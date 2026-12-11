<?php
/**
 * scm_cookieconsent — the export range holds more rows than the in-memory CSV may carry
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmConsentRecordExportTooLarge extends RuntimeException
{
    /** @var string Y-m-d of the first record that did not fit */
    private $firstDateNotFitting;

    public function __construct($firstDateNotFitting)
    {
        $this->firstDateNotFitting = $firstDateNotFitting;
        parent::__construct('The export range holds more records than one file may carry; the first date that did not fit is ' . $firstDateNotFitting . '.');
    }

    /** @return string Y-m-d */
    public function firstDateNotFitting()
    {
        return $this->firstDateNotFitting;
    }
}
