<?php
/**
 * OpenSpec change fix-consent-gaps-and-cookieless-measurement, design.md L23. ScmBinaryFlag::fromPosted() turns a posted
 * Consent Mode switch into the int 0 or 1, and accepts exactly the strings '0' and '1'. Anything else (empty, null, other
 * strings, padded or zero-led strings, ints, booleans, arrays) throws InvalidArgumentException, so a tampered form never
 * writes a value the storefront would read as enabled.
 */
use PHPUnit\Framework\TestCase;

final class ScmBinaryFlagTest extends TestCase
{
    public function testTheStringZeroBecomesTheIntegerZero()
    {
        $this->assertSame(0, ScmBinaryFlag::fromPosted('0'));
    }

    public function testTheStringOneBecomesTheIntegerOne()
    {
        $this->assertSame(1, ScmBinaryFlag::fromPosted('1'));
    }

    /** @dataProvider rejectedValueProvider */
    public function testAnythingButTheStringsZeroAndOneIsRejected($value)
    {
        $this->expectException(InvalidArgumentException::class);
        ScmBinaryFlag::fromPosted($value);
    }

    public function rejectedValueProvider()
    {
        return [
            'empty string' => [''],
            'null' => [null],
            'yes' => ['yes'],
            'two' => ['2'],
            'leading space' => [' 1'],
            'trailing space' => ['1 '],
            'leading zero' => ['01'],
            'negative' => ['-1'],
            'integer one' => [1],
            'integer zero' => [0],
            'boolean true' => [true],
            'boolean false' => [false],
            'float' => [1.0],
            'array' => [['1']],
        ];
    }
}
