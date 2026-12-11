<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmRateLimiter" and C11.
 *
 * harden-privacy-and-consent-register D6, D9: allow() is split into allowKnownVisitor() (client bucket only) and
 * allowNewVisitor() (client bucket, then the global bucket); neither runs a DELETE (the cleanup is purgeStale()).
 * Statement order of allowNewVisitor(): (1) upsert of the client row (hits + 1) and a SELECT of its hits through
 * fetchRow(); more than 10 stops there; (2) the same for the global row '*' with the limit 600.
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
        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];
        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }

    public function testAllowRunsTheContractedStatementsInOrder()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->limiter($sql)->allowNewVisitor(self::CLIENT);

        $lines = self::lines($sql);
        $this->assertCount(4, $lines);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[0]);
        $this->assertStringStartsWith('SELECT `hits` FROM `' . self::TABLE . '` WHERE ', $lines[1]);
        $this->assertStringContainsString("`bucket_key` = '" . self::CLIENT . "'", $lines[1]);
        $this->assertStringContainsString('`window_start` = ' . self::WINDOW_START, $lines[1]);
        $this->assertSame(self::upsert('*', self::WINDOW_START), $lines[2]);
        $this->assertStringStartsWith('SELECT `hits` FROM `' . self::TABLE . '` WHERE ', $lines[3]);
        $this->assertStringContainsString("`bucket_key` = '*'", $lines[3]);
    }

    public function testTheGlobalRowAllows600AndRefuses601()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '600']];
        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '601']];
        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }

    public function testAClientOverTheLimitDoesNotTouchTheGlobalRow()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];
        $this->limiter($sql)->allowNewVisitor(self::CLIENT);

        $this->assertCount(2, $sql->statements);
        foreach ($sql->statements as $statement) {
            $this->assertStringNotContainsString("'*'", $statement);
        }
    }

    public function testAWindowEndsAfterSixtySeconds()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '2'], ['hits' => '2'], ['hits' => '1'], ['hits' => '1']];
        $limiter = $this->limiter($sql);

        $limiter->allowNewVisitor(self::CLIENT);
        $this->now = self::WINDOW_START + 59;
        $limiter->allowNewVisitor(self::CLIENT);
        $this->now = self::WINDOW_START + 60;
        $limiter->allowNewVisitor(self::CLIENT);

        $lines = self::lines($sql);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[0]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[4]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START + 60), $lines[8]);
    }

    public function testEveryAttemptCountsSoARefusedClientStaysRefused()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11'], ['hits' => '12']];
        $limiter = $this->limiter($sql);

        $this->assertFalse($limiter->allowNewVisitor(self::CLIENT));
        $this->assertFalse($limiter->allowNewVisitor(self::CLIENT));
        $upserts = array_filter(self::lines($sql), function ($line) {
            return strpos($line, 'ON DUPLICATE KEY UPDATE `hits` = `hits` + 1') !== false;
        });
        $this->assertCount(2, $upserts);
    }

    public function testAllowNewVisitorRunsNoDeleteOnTheRequestPath()
    {
        $this->now = self::WINDOW_START + 37;
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->limiter($sql)->allowNewVisitor(self::CLIENT);

        foreach (self::lines($sql) as $line) {
            $this->assertStringNotContainsString('DELETE', $line);
        }
    }

    /** @dataProvider malformedKeyProvider */
    public function testRejectsAMalformedClientKey($key)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->limiter($sql)->allowNewVisitor($key);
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
        $this->limiter($sql)->allowNewVisitor(self::CLIENT);
    }

    public function failingStatementProvider()
    {
        return [
            'the client upsert fails' => [[false]],
            'the global upsert fails' => [[true, false]],
        ];
    }
}
