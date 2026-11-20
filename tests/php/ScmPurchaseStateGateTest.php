<?php
/**
 * Contract 2.0.1: the gate is a block list. allows() is true iff the state is > 0 and not blocked.
 * ScmPurchaseStateGate is pure PHP (PHP 7.1 syntax in production, no PrestaShop calls).
 */
use PHPUnit\Framework\TestCase;

final class ScmPurchaseStateGateTest extends TestCase
{
    public function parseProvider()
    {
        return [
            'empty string' => ['', []],
            'null' => [null, []],
            'garbage only' => ['abc,,;x', []],
            'single id' => ['7', [7]],
            'spaces are trimmed' => [' 3 , 1 ,2 ', [1, 2, 3]],
            'inner space invalidates the token' => ['1 2,3', [3]],
            'duplicates collapse' => ['4,4,2,2', [2, 4]],
            'ascending order' => ['10,2,33,1', [1, 2, 10, 33]],
            'zero dropped' => ['0,5', [5]],
            'negative dropped' => ['-3,5', [5]],
            'leading zero dropped' => ['007,8', [8]],
            'plus sign dropped' => ['+4,9', [9]],
            'decimal dropped' => ['1.5,6', [6]],
            'ten digits kept' => ['2147483647,1', [1, 2147483647]],
            'eleven digits dropped' => ['12345678901,2', [2]],
            'mixed garbage and ids' => ['x,3,,y,1', [1, 3]],
            'trailing comma' => ['1,2,', [1, 2]],
            'only commas' => [',,,', []],
        ];
    }

    /** @dataProvider parseProvider */
    public function testParse($raw, array $expected)
    {
        $this->assertSame($expected, ScmPurchaseStateGate::parse($raw));
    }

    public function serializeProvider()
    {
        return [
            'empty list' => [[], ''],
            'canonical sorted unique' => [[5, 2, 2], '2,5'],
            'single' => [[9], '9'],
            'zero dropped' => [[0, 3], '3'],
            'negative dropped' => [[-1, 4], '4'],
            'numeric strings accepted' => [['6', '2'], '2,6'],
            'non-integer values dropped' => [['a', 1.5, null, 7], '7'],
            'all invalid' => [[0, -2, 'x'], ''],
        ];
    }

    /** @dataProvider serializeProvider */
    public function testSerialize(array $ids, $expected)
    {
        $this->assertSame($expected, ScmPurchaseStateGate::serialize($ids));
    }

    public function testSerializeThenParseRoundTrips()
    {
        $this->assertSame([2, 5, 11], ScmPurchaseStateGate::parse(ScmPurchaseStateGate::serialize([11, 5, 2, 5])));
    }

    public function defaultBlockedIdsProvider()
    {
        return [
            'ascending and unique' => [[8, 6, 8, 2], [2, 6, 8]],
            'numeric strings are cast' => [['6', '2'], [2, 6]],
            'zero dropped' => [[0, 3], [3]],
            'negative dropped' => [[-1, 4], [4]],
            'unset configuration reads as zero' => [[0, 0, 0], []],
            'empty configuration' => [[], []],
            'empty strings read as zero' => [['', '5', false], [5]],
            'single value' => [[9], [9]],
        ];
    }

    /** @dataProvider defaultBlockedIdsProvider */
    public function testDefaultBlockedIds(array $configuredIds, array $expected)
    {
        $this->assertSame($expected, ScmPurchaseStateGate::defaultBlockedIds($configuredIds));
    }

    public function testDefaultStateIdsIsGone()
    {
        $this->assertFalse(method_exists('ScmPurchaseStateGate', 'defaultStateIds'));
    }

    public function allowsProvider()
    {
        return [
            'blocked state is refused' => [[2, 5], 5, false],
            'blocked state as numeric string' => [[2, 5], '2', false],
            'state outside the list is allowed' => [[2, 5], 3, true],
            'unpaid awaiting-payment state is allowed' => [[6, 7, 8], 10, true],
            'zero never allowed' => [[2], 0, false],
            'zero never allowed with an empty list' => [[], 0, false],
            'negative never allowed' => [[2], -2, false],
            'negative never allowed with an empty list' => [[], -2, false],
            'null state' => [[2], null, false],
            'non numeric state' => [[2], 'abc', false],
            'empty list allows every state above zero' => [[], 2, true],
            'empty list allows a large id' => [[], 2147483647, true],
            'numeric string state outside the list' => [[2], '7', true],
        ];
    }

    /** @dataProvider allowsProvider */
    public function testAllows(array $blocked, $currentState, $expected)
    {
        $gate = new ScmPurchaseStateGate($blocked);
        $this->assertSame($expected, $gate->allows($currentState));
    }

    public function testConstructorNormalisesItsInput()
    {
        $gate = new ScmPurchaseStateGate([5, 0, -1, 5, 2]);
        $this->assertFalse($gate->allows(2));
        $this->assertFalse($gate->allows(5));
        $this->assertTrue($gate->allows(3));
        $this->assertFalse($gate->allows(0));
        $this->assertFalse($gate->allows(-1));
    }

    public function testBlockedIdsDroppedByNormalisationDoNotBlock()
    {
        $gate = new ScmPurchaseStateGate([0, -4]);
        $this->assertTrue($gate->allows(1));
    }

    public function testClassIsFinal()
    {
        $this->assertTrue((new ReflectionClass('ScmPurchaseStateGate'))->isFinal());
    }
}
