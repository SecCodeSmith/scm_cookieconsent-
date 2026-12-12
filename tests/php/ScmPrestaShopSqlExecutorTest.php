<?php
/**
 * Audit F2 (design D47): the LIMIT strip of ScmPrestaShopSqlExecutor::fetchRow was only pinned as source text, so removing the strip,
 * widening it to any LIMIT n or dropping its end anchor survived. These tests call the real methods against a stand-in Db that records
 * what getRow()/executeS() receive. Each test runs in its own process: ScmGdprHookAnswerTest defines another, smaller Db stand-in in
 * the shared process, and a class cannot be defined twice.
 *
 * Mutants killed: F1 strip removed, F2 pattern widened to LIMIT \d+, F3 end anchor dropped, F4 empty row not null,
 * F5 query cache on, F6 fetchAll false not an error.
 */
use PHPUnit\Framework\TestCase;

if (!defined('_PS_VERSION_')) {
    define('_PS_VERSION_', '8.1.7');
}

if (!class_exists('Db', false)) {
    class Db
    {
        /** @var Db|null */
        private static $instance;
        /** @var array[] list of [sql, useCache] that getRow() received */
        public $rowCalls = [];
        /** @var array[] list of [sql, array, useCache] that executeS() received */
        public $allCalls = [];
        /** @var mixed what getRow() answers */
        public $rowAnswer = [];
        /** @var mixed what executeS() answers */
        public $allAnswer = [];

        public static function getInstance()
        {
            if (self::$instance === null) {
                self::$instance = new self();
            }

            return self::$instance;
        }

        public function getRow($sql, $useCache = true)
        {
            $this->rowCalls[] = [$sql, $useCache];

            return $this->rowAnswer;
        }

        public function executeS($sql, $array = true, $useCache = true)
        {
            $this->allCalls[] = [$sql, $array, $useCache];

            return $this->allAnswer;
        }
    }
}

final class ScmPrestaShopSqlExecutorTest extends TestCase
{
    private function executor()
    {
        require_once __DIR__ . '/../../classes/ScmSqlExecutor.php';
        require_once __DIR__ . '/../../classes/ScmSqlRowsExecutor.php';
        require_once __DIR__ . '/../../classes/ScmPrestaShopSqlExecutor.php';

        return new ScmPrestaShopSqlExecutor();
    }

    /**
     * @runInSeparateProcess
     * @preserveGlobalState disabled
     * @dataProvider strippedStatementProvider
     */
    public function testFetchRowHandsGetRowTheStatementWithoutItsTrailingLimitOne($given, $expected)
    {
        Db::getInstance()->rowAnswer = ['hits' => '1'];

        $this->executor()->fetchRow($given);

        $this->assertSame($expected, Db::getInstance()->rowCalls[0][0]);
    }

    public function strippedStatementProvider()
    {
        return [
            'a final LIMIT 1 is removed once' => ['SELECT 1 FROM t WHERE a = 1 LIMIT 1', 'SELECT 1 FROM t WHERE a = 1'],
            'lower case, a semicolon and trailing space' => ["SELECT 1 FROM t\nlimit 1 ; \n", 'SELECT 1 FROM t'],
            'only one LIMIT 1 goes' => ['SELECT 1 FROM t LIMIT 1 LIMIT 1', 'SELECT 1 FROM t LIMIT 1'],
            'LIMIT 10 stays' => ['SELECT 1 FROM t LIMIT 10', 'SELECT 1 FROM t LIMIT 10'],
            'LIMIT 5 stays' => ['SELECT 1 FROM t LIMIT 5', 'SELECT 1 FROM t LIMIT 5'],
            'LIMIT 1, 5 stays' => ['SELECT 1 FROM t LIMIT 1, 5', 'SELECT 1 FROM t LIMIT 1, 5'],
            'a LIMIT 1 inside a quoted value stays' => ["SELECT 1 FROM t WHERE a = 'x LIMIT 1 y'", "SELECT 1 FROM t WHERE a = 'x LIMIT 1 y'"],
            'no LIMIT at all' => ['SELECT 1 FROM t WHERE a = 1', 'SELECT 1 FROM t WHERE a = 1'],
        ];
    }

    /**
     * @runInSeparateProcess
     * @preserveGlobalState disabled
     */
    public function testFetchRowDoesNotUseTheQueryCache()
    {
        Db::getInstance()->rowAnswer = ['hits' => '1'];

        $this->executor()->fetchRow('SELECT 1');

        $this->assertFalse(Db::getInstance()->rowCalls[0][1], 'the cache stores "no row" as an empty array');
    }

    /**
     * @runInSeparateProcess
     * @preserveGlobalState disabled
     * @dataProvider notARowProvider
     */
    public function testFetchRowAnswersNullWhenThereIsNoRow($answer)
    {
        Db::getInstance()->rowAnswer = $answer;

        $this->assertNull($this->executor()->fetchRow('SELECT 1'));
    }

    public function notARowProvider()
    {
        return ['an empty array' => [[]], 'false' => [false], 'null' => [null]];
    }

    /**
     * @runInSeparateProcess
     * @preserveGlobalState disabled
     */
    public function testFetchRowAnswersTheRowItself()
    {
        Db::getInstance()->rowAnswer = ['hits' => '7'];

        $this->assertSame(['hits' => '7'], $this->executor()->fetchRow('SELECT 1'));
    }

    /**
     * @runInSeparateProcess
     * @preserveGlobalState disabled
     */
    public function testFetchAllReadsWithoutTheQueryCacheAndReturnsTheRows()
    {
        Db::getInstance()->allAnswer = [['id_record' => '1']];

        $this->assertSame([['id_record' => '1']], $this->executor()->fetchAll('SELECT 1'));
        $this->assertSame(['SELECT 1', true, false], Db::getInstance()->allCalls[0]);
    }

    /**
     * @runInSeparateProcess
     * @preserveGlobalState disabled
     */
    public function testFetchAllTurnsAFailedReadIntoAnError()
    {
        Db::getInstance()->allAnswer = false;

        $this->expectException(RuntimeException::class);
        $this->executor()->fetchAll('SELECT 1');
    }

    /**
     * @runInSeparateProcess
     * @preserveGlobalState disabled
     */
    public function testFetchAllAnswersAnEmptyListForNoRows()
    {
        Db::getInstance()->allAnswer = [];

        $this->assertSame([], $this->executor()->fetchAll('SELECT 1'));
    }
}
