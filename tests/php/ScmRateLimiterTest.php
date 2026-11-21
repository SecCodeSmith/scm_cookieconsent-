<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmRateLimiter" and C11.
 *
 * Statement order of allow(): (1) DELETE of ended windows; (2) upsert of the client row (hits + 1) and a SELECT of its hits
 * through fetchRow(); more than 10 stops there; (3) the same for the global row '*' with the limit 600.
 *
 * The base time is aligned to a minute so that +59 s stays in the window and +60 s starts the next one.
 */
use PHPUnit\Framework\TestCase;

final class ScmRateLimiterTest extends TestCase
{
    const TABLE = 'ps_scm_cookie_rate';
    const WINDOW_START = 1789999980;
    const CLIENT = '0123456789abcdef0123456789abcdef';

    /** @var int */
    private $now;

    protected function setUp(): void
    {
        $this->now = self::WINDOW_START;
    }

    private function limiter(FakeRowsSqlExecutor $sql)
    {
        return new ScmRateLimiter($sql, self::TABLE, function () {
            return $this->now;
        });
    }

    private static function oneLine($sql)
    {
        return trim(preg_replace('/\s+/', ' ', $sql));
    }

    private static function lines(FakeRowsSqlExecutor $sql)
    {
        return array_map([self::class, 'oneLine'], $sql->statements);
    }

    private static function upsert($key, $start)
    {
        return 'INSERT INTO `' . self::TABLE . '` (`bucket_key`, `window_start`, `hits`) VALUES (\'' . $key . '\', ' . $start
            . ', 1) ON DUPLICATE KEY UPDATE `hits` = `hits` + 1';
    }

    public function testConstants()
    {
        $this->assertSame(10, ScmRateLimiter::PER_CLIENT_LIMIT);
        $this->assertSame(600, ScmRateLimiter::GLOBAL_LIMIT);
        $this->assertSame(60, ScmRateLimiter::WINDOW_SECONDS);
        $this->assertSame('*', ScmRateLimiter::GLOBAL_KEY);
    }

    public function testTheTenthHitInAWindowIsAllowedAndTheEleventhRefused()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '10'], ['hits' => '10']];
        $this->assertTrue($this->limiter($sql)->allow(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];
        $this->assertFalse($this->limiter($sql)->allow(self::CLIENT));
    }

    public function testAllowRunsTheContractedStatementsInOrder()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->limiter($sql)->allow(self::CLIENT);

        $lines = self::lines($sql);
        $this->assertCount(5, $lines);
        $this->assertSame('DELETE FROM `' . self::TABLE . '` WHERE `window_start` < ' . self::WINDOW_START, $lines[0]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[1]);
        $this->assertStringStartsWith('SELECT `hits` FROM `' . self::TABLE . '` WHERE ', $lines[2]);
        $this->assertStringContainsString("`bucket_key` = '" . self::CLIENT . "'", $lines[2]);
        $this->assertStringContainsString('`window_start` = ' . self::WINDOW_START, $lines[2]);
        $this->assertSame(self::upsert('*', self::WINDOW_START), $lines[3]);
        $this->assertStringStartsWith('SELECT `hits` FROM `' . self::TABLE . '` WHERE ', $lines[4]);
        $this->assertStringContainsString("`bucket_key` = '*'", $lines[4]);
    }

    public function testTheGlobalRowAllows600AndRefuses601()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '600']];
        $this->assertTrue($this->limiter($sql)->allow(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '601']];
        $this->assertFalse($this->limiter($sql)->allow(self::CLIENT));
    }

    public function testAClientOverTheLimitDoesNotTouchTheGlobalRow()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];
        $this->limiter($sql)->allow(self::CLIENT);

        $this->assertCount(3, $sql->statements);
        foreach ($sql->statements as $statement) {
            $this->assertStringNotContainsString("'*'", $statement);
        }
    }

    public function testAWindowEndsAfterSixtySeconds()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '2'], ['hits' => '2'], ['hits' => '1'], ['hits' => '1']];
        $limiter = $this->limiter($sql);

        $limiter->allow(self::CLIENT);
        $this->now = self::WINDOW_START + 59;
        $limiter->allow(self::CLIENT);
        $this->now = self::WINDOW_START + 60;
        $limiter->allow(self::CLIENT);

        $lines = self::lines($sql);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[1]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[6]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START + 60), $lines[11]);
        $this->assertSame('DELETE FROM `' . self::TABLE . '` WHERE `window_start` < ' . (self::WINDOW_START + 60), $lines[10]);
    }

    public function testEveryAttemptCountsSoARefusedClientStaysRefused()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11'], ['hits' => '12']];
        $limiter = $this->limiter($sql);

        $this->assertFalse($limiter->allow(self::CLIENT));
        $this->assertFalse($limiter->allow(self::CLIENT));
        $upserts = array_filter(self::lines($sql), function ($line) {
            return strpos($line, 'ON DUPLICATE KEY UPDATE `hits` = `hits` + 1') !== false;
        });
        $this->assertCount(2, $upserts);
    }

    public function testDeletesRowsOfEndedWindowsFirst()
    {
        $this->now = self::WINDOW_START + 37;
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->limiter($sql)->allow(self::CLIENT);

        $this->assertSame(
            'DELETE FROM `' . self::TABLE . '` WHERE `window_start` < ' . self::WINDOW_START,
            self::oneLine($sql->statements[0])
        );
    }

    /** @dataProvider malformedKeyProvider */
    public function testRejectsAMalformedClientKey($key)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->limiter($sql)->allow($key);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function malformedKeyProvider()
    {
        return [
            'empty' => [''],
            'too short' => [substr(self::CLIENT, 0, 31)],
            'too long' => [self::CLIENT . '0'],
            'upper case' => [strtoupper(self::CLIENT)],
            'not hex' => [str_repeat('g', 32)],
            'the global key' => ['*'],
            'trailing line feed' => [substr(self::CLIENT, 0, 31) . "\n"],
            'sql' => ["' OR '1'='1"],
            'null' => [null],
        ];
    }

    /** @dataProvider failingStatementProvider */
    public function testThrowsWhenAStatementFails(array $executeResults)
    {
        $sql = new FakeRowsSqlExecutor([], $executeResults);
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];

        $this->expectException(RuntimeException::class);
        $this->limiter($sql)->allow(self::CLIENT);
    }

    public function failingStatementProvider()
    {
        return [
            'the delete fails' => [[false]],
            'the client upsert fails' => [[true, false]],
            'the global upsert fails' => [[true, true, false]],
        ];
    }
}
