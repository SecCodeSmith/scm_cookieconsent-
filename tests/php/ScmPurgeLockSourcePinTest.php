<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, S2 review M2 (fixed in 3fa36df): source pin for the purge lock statements.
 */
use PHPUnit\Framework\TestCase;

final class ScmPurgeLockSourcePinTest extends TestCase
{
    // harden-privacy-and-consent-register S2 review M2 (3fa36df): PrestaShop's Db::getValue() caches a read statement unless it is told not to,
    // and a cached GET_LOCK answer would make the purge lock useless (or RELEASE_LOCK a no-op). The statements bypass the query cache.
    public function testThePurgeLockStatementsBypassTheQueryCache()
    {
        $source = file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');

        $this->assertStringContainsString("getValue(\"SELECT GET_LOCK('scm_cookie_purge', 0)\", false)", $source);
        $this->assertStringContainsString("getValue(\"SELECT RELEASE_LOCK('scm_cookie_purge')\", false)", $source);
        $this->assertSame(0, preg_match("/getValue\(\"SELECT (GET|RELEASE)_LOCK\([^)]*\)\"\)/", $source), 'no lock statement without the no-cache flag');
    }
}
