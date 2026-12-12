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
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '10'], ['hits' => '10']];
        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '11']];
        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }

    public function testAllowRunsTheContractedStatementsInOrder()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '1']];
        $this->limiter($sql)->allowNewVisitor(self::CLIENT);

        $lines = self::lines($sql);
        $this->assertCount(5, $lines);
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
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '600']];
        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '601']];
        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }

    public function testAClientOverTheLimitDoesNotTouchTheGlobalRow()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '11']];
        $this->limiter($sql)->allowNewVisitor(self::CLIENT);

        $this->assertCount(3, $sql->statements);
        foreach (array_slice($sql->statements, 1) as $statement) {
            $this->assertStringNotContainsString("'*'", $statement);
        }
    }

    public function testAWindowEndsAfterSixtySeconds()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '1'], ['hits' => '1'], ['hits' => '2'], ['hits' => '2'], ['hits' => '1'], ['hits' => '1'], ['hits' => '1']];
        $limiter = $this->limiter($sql);

        $limiter->allowNewVisitor(self::CLIENT);
        $this->now = self::WINDOW_START + 59;
        $limiter->allowNewVisitor(self::CLIENT);
        $this->now = self::WINDOW_START + 60;
        $limiter->allowNewVisitor(self::CLIENT);

        $lines = self::lines($sql);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[1]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[6]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START + 60), $lines[11]);
    }

    public function testEveryAttemptCountsSoARefusedClientStaysRefused()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '11'], ['hits' => '1'], ['hits' => '12']];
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
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '1']];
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
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '1']];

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

    // harden-privacy-and-consent-register D34 (revises D28): allowKnownVisitor meets the client bucket ONLY. The ceiling of known
    // visitors moves to allowKnownRecord(), which the controller calls just before the insert, so junk bodies never take a unit.
    public function testAllowKnownVisitorTouchesOnlyTheClientBucket()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1']];

        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));

        $lines = self::lines($sql);
        $this->assertCount(2, $lines);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[0]);
        $this->assertStringContainsString("`bucket_key` = '" . self::CLIENT . "'", $lines[1]);
        foreach ($lines as $line) {
            $this->assertStringNotContainsString("'*'", $line);
            $this->assertStringNotContainsString("'known'", $line);
            $this->assertStringNotContainsString('DELETE', $line);
        }
    }

    public function testAKnownVisitorIsNeverRefusedByTheNewVisitorGlobalBucketEvenWhenItIsFull()
    {
        $sql = new FakeRowsSqlExecutor();
        // The new-visitor global '*' (601 hits) is never looked at.
        $sql->fetchRowScript = [['hits' => '3']];

        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));
    }

    public function testAKnownVisitorIsStillRefusedAboveThePerClientLimit()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '10']];
        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '11']];
        $this->assertFalse($this->limiter($sql)->allowKnownVisitor(self::CLIENT));
    }

    public function testANewVisitorIsRefusedWhenTheGlobalBucketIsFull()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '601']];

        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }

    public function testARefusedNewVisitorClientDoesNotTouchTheGlobalBucket()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '11']];

        $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT));
        $this->assertCount(3, $sql->statements);
        foreach (array_slice($sql->statements, 1) as $statement) {
            $this->assertStringNotContainsString("'*'", $statement);
        }
    }

    public function testTheFloodFactorIsTen()
    {
        $this->assertSame(10, ScmRateLimiter::NEW_VISITOR_FLOOD_FACTOR);
    }

    /** D44: a flood of unique sources must not create client rows once the shop-wide bucket is far past its limit. */
    public function testANewVisitorIsRefusedWithoutWritingAnyRowWhenTheGlobalBucketHoldsTenTimesTheLimit()
    {
        foreach ([6000, 6001, 90000] as $hits) {
            $sql = new FakeRowsSqlExecutor();
            $sql->fetchRowScript = [['hits' => (string) $hits]];

            $this->assertFalse($this->limiter($sql)->allowNewVisitor(self::CLIENT), 'hits ' . $hits);
            $lines = self::lines($sql);
            $this->assertCount(1, $lines, 'only the read of the shop-wide bucket runs, hits ' . $hits);
            $this->assertStringStartsWith('SELECT `hits` FROM `' . self::TABLE . '` WHERE ', $lines[0]);
            $this->assertStringContainsString("`bucket_key` = '*'", $lines[0]);
            $this->assertStringContainsString('`window_start` = ' . self::WINDOW_START, $lines[0]);
            foreach ($lines as $line) {
                $this->assertDoesNotMatchRegularExpression('/^(INSERT|UPDATE)/', $line);
                $this->assertStringNotContainsString(self::CLIENT, $line);
            }
        }
    }

    public function testBelowTheFloodThresholdTheContractedStatementsRunAfterTheRead()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '5999'], ['hits' => '1'], ['hits' => '1']];

        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));
        $lines = self::lines($sql);
        $this->assertCount(5, $lines);
        $this->assertStringContainsString("`bucket_key` = '*'", $lines[0]);
        $this->assertSame(self::upsert(self::CLIENT, self::WINDOW_START), $lines[1]);
        $this->assertSame(self::upsert('*', self::WINDOW_START), $lines[3]);
    }

    public function testAnEmptyShopWideBucketIsZeroHitsNotAnError()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null, ['hits' => '1'], ['hits' => '1']];

        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));
    }

    public function testAKnownVisitorIsNotAffectedByTheFloodRead()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1']];

        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT));
        $this->assertCount(2, $sql->statements);
    }

    public function testAllowKnownVisitorRunsNoDelete()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1']];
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

    public function testTheKnownRecordCeilingAllows3000AndRefuses3001()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '3000']];
        $this->assertTrue($this->limiter($sql)->allowKnownRecord());

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '3001']];
        $this->assertFalse($this->limiter($sql)->allowKnownRecord(), 'the next stored known record meets the ceiling');
    }

    public function testAllowKnownRecordTakesOneUnitOfTheKnownBucketOfThisMinuteAndNothingElse()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1']];
        $this->limiter($sql)->allowKnownRecord();

        $lines = self::lines($sql);
        $this->assertCount(2, $lines);
        $this->assertSame(self::upsert('known', self::WINDOW_START), $lines[0]);
        $this->assertStringContainsString("`bucket_key` = 'known'", $lines[1]);
        $this->assertStringContainsString('`window_start` = ' . self::WINDOW_START, $lines[1]);
    }

    public function testTheKnownCeilingAndTheNewVisitorGlobalAreIndependentBuckets()
    {
        $known = new FakeRowsSqlExecutor();
        $known->fetchRowScript = [['hits' => '1']];
        $this->limiter($known)->allowKnownRecord();
        $new = new FakeRowsSqlExecutor();
        $new->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '1']];
        $this->limiter($new)->allowNewVisitor(self::CLIENT);

        preg_match("/VALUES \('([^']+)'/", self::oneLine($known->statements[0]), $knownKey);
        preg_match("/VALUES \('([^']+)'/", self::oneLine($new->statements[3]), $newKey);
        $this->assertSame('*', $newKey[1]);
        $this->assertNotSame($newKey[1], $knownKey[1]);
        $this->assertLessThanOrEqual(32, strlen($knownKey[1]), 'bucket_key is VARCHAR(32)');
    }

    public function testAnExhaustedKnownCeilingDoesNotRefuseAClientOrANewVisitor()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1'], ['hits' => '1'], ['hits' => '1']];
        $this->assertTrue($this->limiter($sql)->allowNewVisitor(self::CLIENT));

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['hits' => '1']];
        $this->assertTrue($this->limiter($sql)->allowKnownVisitor(self::CLIENT), 'the client check alone never meets the ceiling');
    }

    public function testAllowKnownRecordThrowsWhenTheUpsertFails()
    {
        $sql = new FakeRowsSqlExecutor([], [false]);

        $this->expectException(RuntimeException::class);
        $this->limiter($sql)->allowKnownRecord();
    }

    // ---- D35 (red team abuse F1): the cleanup must keep up with the rows an attacker can create ----
    //
    // Contract assumed: purgeStale() repeats each of its two DELETEs while a full batch (PURGE_STALE_BATCH_SIZE = 2000 rows,
    // read through affectedRows()) was removed, at most MAX_RATE_PURGE_BATCHES_PER_RUN = 10 times per statement, stops at a
    // short batch, and returns true when ANY batch was full (a backlog may remain: the purge job schedules the 60 s continuation).

    public function testTheRatePurgeConstants()
    {
        $this->assertSame(10, ScmRateLimiter::MAX_RATE_PURGE_BATCHES_PER_RUN);
        $this->assertSame(2000, ScmRateLimiter::PURGE_STALE_BATCH_SIZE);
    }

    public function testPurgeStaleRepeatsAFullBatchUntilAShortOneForEachStatement()
    {
        $sql = new FakeRowsSqlExecutor([2000, 2000, 700, 2000, 300]);

        $backlog = $this->limiter($sql)->purgeStale();

        $lines = self::lines($sql);
        $this->assertCount(5, $lines, 'minute buckets: 3 runs, day counters: 2 runs');
        $this->assertSame($lines[0], $lines[1]);
        $this->assertSame($lines[0], $lines[2]);
        $this->assertSame($lines[3], $lines[4]);
        $this->assertNotSame($lines[0], $lines[3]);
        $this->assertTrue($backlog, 'a full batch was removed, so the job schedules the continuation');
    }

    public function testPurgeStaleStopsAfterTenBatchesPerStatement()
    {
        $sql = new FakeRowsSqlExecutor(array_fill(0, 40, 2000));

        $backlog = $this->limiter($sql)->purgeStale();

        $this->assertCount(20, $sql->statements, 'ten per statement, never an unbounded loop');
        $this->assertTrue($backlog);
    }

    public function testPurgeStaleWithNothingToDeleteRunsEachStatementOnceAndReportsNoBacklog()
    {
        $sql = new FakeRowsSqlExecutor([0, 0]);

        $backlog = $this->limiter($sql)->purgeStale();

        $this->assertCount(2, $sql->statements);
        $this->assertFalse($backlog);
    }

    public function testPurgeStaleReportsNoBacklogWhenEveryBatchWasShort()
    {
        $sql = new FakeRowsSqlExecutor([1999, 1]);

        $this->assertFalse($this->limiter($sql)->purgeStale());
        $this->assertCount(2, $sql->statements);
    }

    public function testPurgeStaleStillThrowsWhenARepeatedStatementFails()
    {
        $sql = new FakeRowsSqlExecutor([2000], [true, false]);

        $this->expectException(RuntimeException::class);
        $this->limiter($sql)->purgeStale();
    }

    public function testThePurgeJobSchedulesTheContinuationWhenARateDeleteRemovedAFullBatch()
    {
        $source = file_get_contents(__DIR__ . '/../../scm_cookieconsent.php');
        $start  = strpos($source, 'function purgeConsentRecordsWhenDue');
        $this->assertNotFalse($start);
        $method = substr($source, $start, 4000);

        $this->assertMatchesRegularExpression('/=\s*\$this->consentRateLimiter\(\)->purgeStale\(\)/', $method, 'the result of purgeStale() is kept');
        $assigned = [];
        preg_match('/(\$[a-zA-Z]+)\s*=\s*\$this->consentRateLimiter\(\)->purgeStale\(\)/', $method, $assigned);
        $this->assertNotEmpty($assigned);
        $this->assertMatchesRegularExpression('/if \([^)]*' . preg_quote($assigned[1], '/') . '[^)]*\)\s*\{\s*\$this->scheduleEarlyPurgeContinuation\(\)/', $method, 'the continuation is scheduled from it');
    }
}
