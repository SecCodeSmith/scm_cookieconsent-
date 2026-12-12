<?php
/**
 * OpenSpec change harden-privacy-and-consent-register, design D30 (S2 M3): one client address may mint at most 50 new consent ids a day,
 * checked BEFORE the shop-wide budget of ScmNewIdBudget::take() is touched. Uses the in-memory rate-table stand-in
 * CountingBudgetSqlExecutor declared in ScmNewIdBudgetTest.php (both files are loaded before any test runs).
 */
use PHPUnit\Framework\TestCase;

if (!class_exists('ScmNewIdBudget', false) && is_file(__DIR__ . '/../../classes/ScmNewIdBudget.php')) {
    require_once __DIR__ . '/../../classes/ScmNewIdBudget.php';
}

final class ScmNewIdPerClientCapTest extends TestCase
{
    const TABLE = 'ps_scm_cookie_rate';
    const NOON = 1789992000;

    /** @var int */
    private $now;

    protected function setUp(): void
    {
        date_default_timezone_set('UTC');
        $this->now = self::NOON;
    }

    private function budget(CountingBudgetSqlExecutor $sql)
    {
        return new ScmNewIdBudget($sql, self::TABLE, function () {
            return $this->now;
        });
    }

    private function today()
    {
        return 'day:' . date('Y-m-d', $this->now);
    }

    const CLIENT_A = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
    const CLIENT_B = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

    public function testTheNewIdsPerClientLimitIsFifty()
    {
        $this->assertSame(50, ScmNewIdBudget::NEW_IDS_PER_CLIENT_PER_DAY);
    }

    public function testThe50thNewIdOfOneClientSucceedsAndThe51stIsRefused()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);

        for ($newId = 1; $newId <= 50; $newId++) {
            $this->assertTrue($budget->takeForClient(self::CLIENT_A), 'new id #' . $newId);
        }

        $this->assertFalse($budget->takeForClient(self::CLIENT_A), 'the 51st new id from one client in a day');
    }

    public function testAnotherClientAndTheNextDayAreUnaffected()
    {
        $sql    = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);
        for ($newId = 1; $newId <= 51; $newId++) {
            $budget->takeForClient(self::CLIENT_A);
        }

        $this->assertTrue($budget->takeForClient(self::CLIENT_B));
        $this->now += 86400;
        $this->assertTrue($budget->takeForClient(self::CLIENT_A));
    }

    public function testTheClientCapNeverTouchesTheShopWideBudget()
    {
        $sql = new CountingBudgetSqlExecutor();
        $budget = $this->budget($sql);
        for ($newId = 1; $newId <= 51; $newId++) {
            $budget->takeForClient(self::CLIENT_A);
        }

        $this->assertArrayNotHasKey($this->today(), $sql->hits, 'a refused client never spends the shop-wide 20000');
        foreach (array_keys($sql->hits) as $key) {
            $this->assertLessThanOrEqual(32, strlen($key), 'bucket_key is VARCHAR(32)');
        }
        $this->assertLessThanOrEqual(ScmNewIdBudget::NEW_IDS_PER_CLIENT_PER_DAY + 1, max($sql->hits));
    }

    /** @dataProvider malformedClientKeyProvider */
    public function testAMalformedClientKeyIsRejectedBeforeAnySql($clientKey)
    {
        $sql = new CountingBudgetSqlExecutor();

        try {
            $this->budget($sql)->takeForClient($clientKey);
            $this->fail('InvalidArgumentException expected');
        } catch (InvalidArgumentException $e) {
            $this->assertSame([], $sql->statements);
        }
    }

    public function malformedClientKeyProvider()
    {
        return [[''], ['*'], [strtoupper(self::CLIENT_A)], [substr(self::CLIENT_A, 0, 31)], ["' OR '1'='1"], [null]];
    }

    // ---- D35 (red team abuse F1): no per-client row once the shop-wide budget is spent ----
    //
    // Contract assumed: takeForClient() looks at today's shop-wide row first (a read, no write) and returns false without any
    // INSERT/UPDATE when it is already at DAILY_LIMIT, so an exhausted shop cannot be used to create one nid: row per client.

    public function testNoClientRowIsWrittenWhenTheShopWideBudgetIsSpent()
    {
        $sql = new CountingBudgetSqlExecutor();
        $sql->hits[$this->today()] = ScmNewIdBudget::DAILY_LIMIT;

        $allowed = $this->budget($sql)->takeForClient(self::CLIENT_A);

        $this->assertFalse($allowed, 'a new id would be refused by the shop-wide budget anyway');
        foreach ($sql->statements as $statement) {
            $this->assertDoesNotMatchRegularExpression('/^\s*(INSERT|UPDATE|REPLACE|DELETE)\b/i', $statement);
        }
        $this->assertSame([$this->today() => ScmNewIdBudget::DAILY_LIMIT], $sql->hits, 'not a single per-client counter appeared');
    }

    public function testManyClientsAgainstASpentShopBudgetCreateNoRows()
    {
        $sql = new CountingBudgetSqlExecutor();
        $sql->hits[$this->today()] = ScmNewIdBudget::DAILY_LIMIT;
        $budget = $this->budget($sql);

        for ($client = 0; $client < 30; $client++) {
            $budget->takeForClient(str_pad(dechex($client), 32, '0', STR_PAD_LEFT));
        }

        $this->assertCount(1, $sql->hits);
    }

    public function testAClientIsStillCountedWhileTheShopWideBudgetHasRoom()
    {
        $sql = new CountingBudgetSqlExecutor();
        $sql->hits[$this->today()] = ScmNewIdBudget::DAILY_LIMIT - 1;

        $this->assertTrue($this->budget($sql)->takeForClient(self::CLIENT_A));
        $this->assertCount(2, $sql->hits, 'the shop row and the client row');
    }
}
