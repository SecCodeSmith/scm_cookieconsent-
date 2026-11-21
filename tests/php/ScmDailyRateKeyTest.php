<?php
/**
 * OpenSpec change add-consent-records, design.md C1 and C2 "ScmDailyRateKey" and C11.
 * Settings names: SCM_COOKIE_RATE_KEY (64 lowercase hex) and SCM_COOKIE_RATE_KEY_DAY (Y-m-d). The key is written first,
 * the day second, so a crash between them leaves "day != today" and the next call rotates again.
 */
use PHPUnit\Framework\TestCase;

final class ScmDailyRateKeyTest extends TestCase
{
    const KEY_NAME = 'SCM_COOKIE_RATE_KEY';
    const DAY_NAME = 'SCM_COOKIE_RATE_KEY_DAY';
    const NOW = 1790000000;
    const STORED_KEY = 'cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc';

    /** @var int */
    private $now;

    protected function setUp(): void
    {
        date_default_timezone_set('UTC');
        $this->now = self::NOW;
    }

    private function dailyKey(FakeSettings $settings)
    {
        return new ScmDailyRateKey($settings, function () {
            return $this->now;
        });
    }

    private static function today()
    {
        return date('Y-m-d', self::NOW);
    }

    public function testCreatesAKeyAndTheDayWhenMissing()
    {
        $settings = new FakeSettings();
        $key = $this->dailyKey($settings)->current();

        $this->assertMatchesRegularExpression('/^[0-9a-f]{64}\z/', $key);
        $this->assertSame($key, $settings->values[self::KEY_NAME]);
        $this->assertSame(self::today(), $settings->values[self::DAY_NAME]);
    }

    public function testKeepsTheKeyOnTheSameDay()
    {
        $settings = new FakeSettings([self::KEY_NAME => self::STORED_KEY, self::DAY_NAME => self::today()]);

        $this->assertSame(self::STORED_KEY, $this->dailyKey($settings)->current());
        $this->assertSame([], $settings->writes);
    }

    public function testReplacesTheKeyWhenTheDayChanges()
    {
        $settings = new FakeSettings([self::KEY_NAME => self::STORED_KEY, self::DAY_NAME => '2026-09-20']);

        $key = $this->dailyKey($settings)->current();

        $this->assertNotSame(self::STORED_KEY, $key);
        $this->assertMatchesRegularExpression('/^[0-9a-f]{64}\z/', $key);
        $this->assertSame($key, $settings->values[self::KEY_NAME]);
        $this->assertSame(self::today(), $settings->values[self::DAY_NAME]);
    }

    public function testRotatesWhenTheClockCrossesMidnight()
    {
        $settings = new FakeSettings();
        $dailyKey = $this->dailyKey($settings);
        $first = $dailyKey->current();

        $this->assertSame($first, $dailyKey->current());
        $this->now = self::NOW + 86400;
        $second = $dailyKey->current();

        $this->assertNotSame($first, $second);
        $this->assertSame(date('Y-m-d', self::NOW + 86400), $settings->values[self::DAY_NAME]);
    }

    /** @dataProvider malformedKeyProvider */
    public function testReplacesAMalformedKey($stored)
    {
        $settings = new FakeSettings([self::KEY_NAME => $stored, self::DAY_NAME => self::today()]);

        $key = $this->dailyKey($settings)->current();

        $this->assertMatchesRegularExpression('/^[0-9a-f]{64}\z/', $key);
        $this->assertNotSame($stored, $key);
        $this->assertSame($key, $settings->values[self::KEY_NAME]);
    }

    public function malformedKeyProvider()
    {
        return [
            'short' => ['abc'],
            'upper case' => [strtoupper(self::STORED_KEY)],
            'not hex' => [str_repeat('g', 64)],
            'one char too long' => [self::STORED_KEY . 'c'],
            'empty with a day' => [''],
        ];
    }

    public function testWritesTheKeyBeforeTheDay()
    {
        $settings = new FakeSettings();
        $this->dailyKey($settings)->current();

        $this->assertSame([self::KEY_NAME, self::DAY_NAME], array_map(function ($write) {
            return $write[0];
        }, $settings->writes));
    }

    public function testTwoRotationsGiveDifferentKeys()
    {
        $first = $this->dailyKey(new FakeSettings())->current();
        $second = $this->dailyKey(new FakeSettings())->current();

        $this->assertNotSame($first, $second);
    }

    public function testAFailedSettingsWriteThrows()
    {
        $settings = new FakeSettings();
        $settings->failOnSet = true;

        $this->expectException(RuntimeException::class);
        $this->dailyKey($settings)->current();
    }
}
