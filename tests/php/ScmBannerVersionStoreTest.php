<?php
/**
 * OpenSpec change add-consent-records, design.md C2 "ScmBannerVersionStore" and C11.
 * remember() = one SELECT for (banner_version, id_shop, id_lang), and an INSERT IGNORE only when no row exists.
 */
use PHPUnit\Framework\TestCase;

final class ScmBannerVersionStoreTest extends TestCase
{
    const TABLE = 'ps_scm_cookie_banner_version';
    const NOW = 1790000000;
    const VERSION = 'fedcba9876543210';

    protected function setUp(): void
    {
        date_default_timezone_set('UTC');
    }

    private function store(FakeRowsSqlExecutor $sql)
    {
        return new ScmBannerVersionStore($sql, self::TABLE, function () {
            return self::NOW;
        });
    }

    private static function oneLine($sql)
    {
        return trim(preg_replace('/\s+/', ' ', $sql));
    }

    public function testRememberInsertsOnlyWhenTheFingerprintIsNewForTheShopAndLanguage()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [null];

        $this->store($sql)->remember(self::VERSION, 2, 3, '{"texts":[]}');

        $this->assertCount(2, $sql->statements);
        $select = self::oneLine($sql->statements[0]);
        $this->assertStringStartsWith('SELECT ', $select);
        $this->assertStringContainsString('FROM `' . self::TABLE . '`', $select);
        $this->assertStringContainsString("`banner_version` = '" . self::VERSION . "'", $select);
        $this->assertStringContainsString('`id_shop` = 2', $select);
        $this->assertStringContainsString('`id_lang` = 3', $select);

        $insert = self::oneLine($sql->statements[1]);
        $this->assertStringStartsWith(
            'INSERT IGNORE INTO `' . self::TABLE . '` (`banner_version`, `id_shop`, `id_lang`, `texts_json`, `first_seen_at`) VALUES (',
            $insert
        );
        $this->assertStringContainsString("'" . self::VERSION . "', 2, 3, '{\"texts\":[]}', '" . date('Y-m-d H:i:s', self::NOW) . "'", $insert);
    }

    public function testRememberDoesNothingMoreThanOneSelectWhenTheRowExists()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['banner_version' => self::VERSION]];

        $this->store($sql)->remember(self::VERSION, 1, 1, '{}');

        $this->assertCount(1, $sql->statements);
        $this->assertStringStartsWith('SELECT ', self::oneLine($sql->statements[0]));
    }

    public function testRememberThrowsWhenTheInsertFails()
    {
        $sql = new FakeRowsSqlExecutor([], [false]);
        $sql->fetchRowScript = [null];

        $this->expectException(RuntimeException::class);
        $this->store($sql)->remember(self::VERSION, 1, 1, '{}');
    }

    public function testExistsAndTextsForReadByVersionAndShop()
    {
        $sql = new FakeRowsSqlExecutor();
        $sql->fetchRowScript = [['banner_version' => self::VERSION], null];

        $this->assertTrue($this->store($sql)->exists(self::VERSION, 4));
        $this->assertFalse($this->store($sql)->exists(self::VERSION, 4));
        $existsStatement = self::oneLine($sql->statements[0]);
        $this->assertStringContainsString("`banner_version` = '" . self::VERSION . "'", $existsStatement);
        $this->assertStringContainsString('`id_shop` = 4', $existsStatement);

        $sql = new FakeRowsSqlExecutor();
        $sql->fetchAllScript = [[
            ['id_lang' => '1', 'texts_json' => '{"a":1}', 'first_seen_at' => '2026-11-01 10:00:00'],
            ['id_lang' => '2', 'texts_json' => '{"a":2}', 'first_seen_at' => '2026-11-01 10:00:01'],
        ]];

        $this->assertSame(
            [
                ['id_lang' => 1, 'texts_json' => '{"a":1}', 'first_seen_at' => '2026-11-01 10:00:00'],
                ['id_lang' => 2, 'texts_json' => '{"a":2}', 'first_seen_at' => '2026-11-01 10:00:01'],
            ],
            $this->store($sql)->textsFor(self::VERSION, 4)
        );
        $textsStatement = self::oneLine($sql->statements[0]);
        $this->assertStringContainsString("`banner_version` = '" . self::VERSION . "'", $textsStatement);
        $this->assertStringContainsString('`id_shop` = 4', $textsStatement);
    }

    public function testTextsForReturnsAnEmptyListWhenNoneStored()
    {
        $this->assertSame([], $this->store(new FakeRowsSqlExecutor())->textsFor(self::VERSION, 1));
    }

    /** @dataProvider badVersionProvider */
    public function testRejectsABadVersion($version)
    {
        $sql = new FakeRowsSqlExecutor();
        $store = $this->store($sql);

        foreach ([
            function () use ($store, $version) {
                $store->remember($version, 1, 1, '{}');
            },
            function () use ($store, $version) {
                $store->exists($version, 1);
            },
            function () use ($store, $version) {
                $store->textsFor($version, 1);
            },
        ] as $call) {
            try {
                $call();
                $this->fail('InvalidArgumentException expected');
            } catch (InvalidArgumentException $e) {
                $this->assertSame([], $sql->statements);
            }
        }
    }

    public function badVersionProvider()
    {
        return [
            'empty' => [''],
            'too short' => ['fedcba987654321'],
            'too long' => ['fedcba98765432100'],
            'upper case' => ['FEDCBA9876543210'],
            'not hex' => ['zzzzzzzzzzzzzzzz'],
            'trailing line feed' => ["fedcba987654321\n"],
            'sql' => ["' OR 1=1 --"],
        ];
    }
}
