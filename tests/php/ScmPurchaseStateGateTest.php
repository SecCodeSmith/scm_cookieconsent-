<?php
/**
 * Contract: openspec/changes/fix-purchase-conversions-and-mobile-product-page/contract-payment-guard.md section 2.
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

    public function defaultStateIdsProvider()
    {
        $states = [
            ['id_order_state' => '1', 'paid' => '0'],
            ['id_order_state' => '2', 'paid' => '1'],
            ['id_order_state' => '3', 'paid' => '1'],
            ['id_order_state' => '4', 'paid' => '1'],
            ['id_order_state' => '6', 'paid' => '1'],
            ['id_order_state' => '7', 'paid' => '1'],
            ['id_order_state' => '8', 'paid' => '0'],
            ['id_order_state' => '10', 'paid' => '0'],
        ];

        return [
            'paid minus exclusions, ascending' => [$states, [6, 7, 8], [2, 3, 4]],
            'no exclusions' => [$states, [], [2, 3, 4, 6, 7]],
            'excluding everything paid' => [$states, [2, 3, 4, 6, 7], []],
            'exclusion of unpaid id changes nothing' => [$states, [1, 10], [2, 3, 4, 6, 7]],
            'unsorted input is sorted' => [
                [
                    ['id_order_state' => '9', 'paid' => '1'],
                    ['id_order_state' => '2', 'paid' => '1'],
                    ['id_order_state' => '5', 'paid' => '1'],
                ],
                [],
                [2, 5, 9],
            ],
            'integer paid flag' => [
                [['id_order_state' => 3, 'paid' => 1], ['id_order_state' => 4, 'paid' => 0]],
                [],
                [3],
            ],
            'no states' => [[], [1], []],
            'no paid states' => [[['id_order_state' => '1', 'paid' => '0']], [], []],
        ];
    }

    /** @dataProvider defaultStateIdsProvider */
    public function testDefaultStateIds(array $orderStates, array $excluded, array $expected)
    {
        $this->assertSame($expected, ScmPurchaseStateGate::defaultStateIds($orderStates, $excluded));
    }

    public function allowsProvider()
    {
        return [
            'in list' => [[2, 5], 5, true],
            'in list as numeric string' => [[2, 5], '2', true],
            'not in list' => [[2, 5], 3, false],
            'zero never allowed' => [[0, 2], 0, false],
            'negative never allowed' => [[2], -2, false],
            'null state' => [[2], null, false],
            'non numeric state' => [[2], 'abc', false],
            'empty list never allows' => [[], 2, false],
            'empty list and zero' => [[], 0, false],
        ];
    }

    /** @dataProvider allowsProvider */
    public function testAllows(array $list, $currentState, $expected)
    {
        $gate = new ScmPurchaseStateGate($list);
        $this->assertSame($expected, $gate->allows($currentState));
    }

    public function testConstructorNormalisesItsInput()
    {
        $gate = new ScmPurchaseStateGate([5, 0, -1, 5, 2]);
        $this->assertTrue($gate->allows(2));
        $this->assertTrue($gate->allows(5));
        $this->assertFalse($gate->allows(0));
        $this->assertFalse($gate->allows(-1));
    }

    public function testClassIsFinal()
    {
        $this->assertTrue((new ReflectionClass('ScmPurchaseStateGate'))->isFinal());
    }
}
