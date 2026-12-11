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

    // ---- harden-privacy-and-consent-register D6: the split API ----

    // harden-privacy-and-consent-register D28: a known visitor meets the client bucket and then its OWN global ceiling
    // (KNOWN_GLOBAL_LIMIT_PER_MINUTE), a bucket separate from the new-visitor global '*'.
    public function testAllowKnownVisitorTouchesTheClientBucketAndItsOwnGlobalBucketNeverTheNewVisitorOne()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];

        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));

        $lines = self::lines($sql);
        $this->assertCount(4, $lines);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[0]);
        $this->assertStringContainsString("`bucket_key` = '" . self::CLIENT . "'", $lines[1]);
        $this->assertMatchesRegularExpression("/^INSERT INTO `" . self::TABLE . "` \(`bucket_key`, `window_start`, `hits`\) VALUES \('([^']+)', " . self::WINDOW_START . ", 1\)/", $lines[2]);
        preg_match("/VALUES \('([^']+)'/", $lines[2], $knownGlobal);
        $this->assertNotSame('*', $knownGlobal[1], 'a separate bucket from the new-visitor global');
        $this->assertNotSame(self::CLIENT, $knownGlobal[1]);
        foreach ($lines as $line) {
            $this->assertStringNotContainsString("'*'", $line);
            $this->assertStringNotContainsString('DELETE', $line);
        }
    }

    public function testAKnownVisitorIsNeverRefusedByTheNewVisitorGlobalBucketEvenWhenItIsFull()
    {
        $sql = new FakeRowsSqlExecutor();
        // The new-visitor global '*' (601 hits) is never looked at; the known-visitor ceiling (3 hits) has room.
        $sql->fetchRowScript = [['hits' => '3'], ['hits' => '3']];
        $sql->executeResults = [];

        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));
    }

    public function testAKnownVisitorIsStillRefusedAboveThePerClientLimit()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '10'], ['hits' => '1']];
        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];
        $this->assertFalse($this->limiter($sql)->allowKnownVisitor(self::CLIENT));
    }

    public function testANewVisitorIsRefusedWhenTheGlobalBucketIsFull()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '601']];

        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }

    public function testARefusedNewVisitorClientDoesNotTouchTheGlobalBucket()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];

        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
        $this->assertCount(2, $sql->statements);
        foreach ($sql->statements as $statement) {
            $this->assertStringNotContainsString("'*'", $statement);
        }
    }

    public function testAllowKnownVisitorRunsNoDelete()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->limiter($sql)->allowKnownVisitor(self::CLIENT);

        foreach (self::lines($sql) as $line) {
            $this->assertStringNotContainsString('DELETE', $line);
        }
    }

    /** @dataProvider malformedKeyProvider */
    public function testAllowKnownVisitorRejectsAMalformedClientKeyBeforeAnySql($key)
    {
        $sql = new FakeRowsSqlExecutor();

        try {
            $this->limiter($sql)->allowKnownVisitor($key);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function testAllowKnownVisitorThrowsWhenTheUpsertFails()
    {
        $sql = new FakeRowsSqlExecutor([], [false]);

        $this->expectException(RuntimeException::class);
        $this->limiter($sql)->allowKnownVisitor(self::CLIENT);
    }

    // ---- D9: the cleanup is a separate, bounded job ----

    public function testPurgeStaleDeletesMinuteBucketsOlderThanOneHourAndDayBucketsOlderThanTwoDays()
    {
        date_default_timezone_set('UTC');
        $sql = new FakeRowsSqlExecutor();
        $this->limiter($sql)->purgeStale();

        $lines = self::lines($sql);
        $this->assertCount(2, $lines);
        foreach ($lines as $line) {
            $this->assertStringStartsWith('DELETE FROM `' . self::TABLE . '` WHERE ', $line);
        }

        $oneHourAgo = self::WINDOW_START - 3600;
        $dayCutoff  = 'day:' . date('Y-m-d', self::WINDOW_START - 2 * 86400);
        $minute     = array_values(array_filter($lines, function ($line) use ($oneHourAgo) {
            return strpos($line, '`window_start` < ' . $oneHourAgo) !== false;
        }));
        $day        = array_values(array_filter($lines, function ($line) use ($dayCutoff) {
            return strpos($line, "'" . $dayCutoff . "'") !== false;
        }));

        $this->assertCount(1, $minute, 'one statement for minute buckets older than 1 hour');
        $this->assertCount(1, $day, 'one statement for day buckets older than 2 days');
        // Day rows carry window_start 0, so the minute statement must leave the day: keys alone.
        $this->assertStringContainsString('day:', $minute[0]);
        $this->assertStringContainsString('`bucket_key`', $day[0]);
    }

    public function testPurgeStaleThrowsWhenAStatementFails()
    {
        $sql = new FakeRowsSqlExecutor([], [true, false]);

        $this->expectException(RuntimeException::class);
        $this->limiter($sql)->purgeStale();
    }

    // ---- D28 (S2 H1): the global ceiling of known visitors ----

    public function testTheKnownVisitorGlobalCeilingIsThreeThousandAMinute()
    {
        $this->assertSame(3000, ScmRateLimiter::KNOWN_GLOBAL_LIMIT_PER_MINUTE);
    }

    public function testTheKnownVisitorCeilingAllows3000AndRefuses3001()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '3000']];
        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '3001']];
        $this->assertFalse($this->limiter($sql)->allowKnownVisitor(self::CLIENT), 'the next known record meets the ceiling');
    }

    public function testAClientOverItsLimitDoesNotTouchTheKnownVisitorCeiling()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];

        $this->assertFalse($this->limiter($sql)->allowKnownVisitor(self::CLIENT));
        $this->assertCount(2, $sql->statements, 'only the client bucket was touched');
    }

    public function testTheKnownCeilingAndTheNewVisitorGlobalAreIndependentBuckets()
    {
        $known = new FakeRowsSqlExecutor();
        $known->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->limiter($known)->allowKnownVisitor(self::CLIENT);
        $new = new FakeRowsSqlExecutor();
        $new->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->limiter($new)->allowNewVisitor(self::CLIENT);

        preg_match("/VALUES \('([^']+)'/", self::oneLine($known->statements[2]), $knownKey);
        preg_match("/VALUES \('([^']+)'/", self::oneLine($new->statements[2]), $newKey);
        $this->assertSame('*', $newKey[1]);
        $this->assertNotSame($newKey[1], $knownKey[1]);
        $this->assertLessThanOrEqual(32, strlen($knownKey[1]), 'bucket_key is VARCHAR(32)');
    }

    public function testAnExhaustedNewVisitorGlobalDoesNotRefuseAKnownVisitorAndTheOtherWayRound()
    {
        // The new-visitor global is full (601), the known ceiling has room: a known visitor passes.
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '2']];
        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));

        // The known ceiling is full (3001): a new visitor is decided by '*' only, so it still passes with 1 hit there.
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1']];
        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }
}
