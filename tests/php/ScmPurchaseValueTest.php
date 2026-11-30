<?php
/**
 * OpenSpec change fix-consent-gaps-and-cookieless-measurement, design.md D5 and the spec requirement "Configurable value basis".
 *
 * ScmPurchaseValue is pure PHP (no PrestaShop calls); fromTotals(array $totals, $basis) returns
 * ['value' => float, 'tax' => float, 'shipping' => float]. Input keys: total_products_tax_excl, total_discounts_tax_excl,
 * total_shipping_tax_excl, total_shipping_tax_incl, total_paid_tax_incl, total_paid_tax_excl, free_shipping_applied (bool).
 *
 * Rules pinned here:
 *  - gross_total: value = total_paid_tax_incl, tax = round(paid incl - paid excl, 2), shipping = total_shipping_tax_incl
 *    (byte for byte the 2.3.0 payload; the fixture tests/php/fixtures/purchase-gross-2.3.0.json was recorded from the
 *    unchanged 2.3.0 module by tests/e2e/tools/purchase-gross-2.3.0.generate.js);
 *  - net_products: value = max(0, round(products excl - non-shipping discounts excl, 2)); tax = round(paid incl - paid excl, 2);
 *    shipping = total_shipping_tax_excl, or 0 when free_shipping_applied.
 *
 * Assumptions recorded here because the contract does not spell them out (the free-shipping fixture of the real shop
 * confirms the first one: its order row has total_discounts_tax_excl = total_shipping_tax_excl = 7.00):
 *  - when free_shipping_applied is true, total_discounts_tax_excl includes the shipping price (total_shipping_tax_excl), so the
 *    non-shipping discount is total_discounts_tax_excl - total_shipping_tax_excl; when it is false, the whole discount is
 *    subtracted from the products;
 *  - an unknown basis (anything but the two strings of ScmPurchaseLedger::BASIS_*, compared strictly) throws
 *    InvalidArgumentException, and so does a missing input key (fail loudly, no silent zero).
 */
use PHPUnit\Framework\TestCase;

final class ScmPurchaseValueTest extends TestCase
{
    const FIXTURE = __DIR__ . '/fixtures/purchase-gross-2.3.0.json';
    const NET = ScmPurchaseLedger::BASIS_NET_PRODUCTS;
    const GROSS = ScmPurchaseLedger::BASIS_GROSS_TOTAL;

    /** A 100.00 net order with 23.00 VAT and 26.90 shipping (the figures of the spec scenarios), overridable per case. */
    private static function totals(array $overrides = [])
    {
        return array_merge([
            'total_products_tax_excl' => 100.0,
            'total_discounts_tax_excl' => 0.0,
            'total_shipping_tax_excl' => 21.87,
            'total_shipping_tax_incl' => 26.9,
            'total_paid_tax_incl' => 149.9,
            'total_paid_tax_excl' => 121.87,
            'free_shipping_applied' => false,
        ], $overrides);
    }

    private static function fixtureOrders()
    {
        $decoded = json_decode(file_get_contents(self::FIXTURE), true);
        self::assertIsArray($decoded, 'the 2.3.0 fixture is valid JSON');

        return $decoded['orders'];
    }

    // ---- net_products ----

    /** @dataProvider netProvider */
    public function testNetProductsValueTaxAndShipping(array $totals, $value, $tax, $shipping)
    {
        $this->assertSame(
            ['value' => $value, 'tax' => $tax, 'shipping' => $shipping],
            ScmPurchaseValue::fromTotals($totals, self::NET)
        );
    }

    public function netProvider()
    {
        return [
            'a plain order: net products, VAT of the whole order, shipping without tax' => [self::totals(), 100.0, 28.03, 21.87],
            'a 10 percent voucher: 1000.00 becomes 900.00' => [
                self::totals([
                    'total_products_tax_excl' => 1000.0,
                    'total_discounts_tax_excl' => 100.0,
                    'total_paid_tax_excl' => 921.87,
                    'total_paid_tax_incl' => 1133.9,
                ]),
                900.0, 212.03, 21.87,
            ],
            'a free-shipping rule only: the products total, shipping reported as 0' => [
                self::totals([
                    'total_discounts_tax_excl' => 21.87,
                    'free_shipping_applied' => true,
                    'total_paid_tax_excl' => 100.0,
                    'total_paid_tax_incl' => 123.0,
                ]),
                100.0, 23.0, 0.0,
            ],
            'a free-shipping rule together with a 10 percent voucher: only the voucher is subtracted' => [
                self::totals([
                    'total_products_tax_excl' => 1000.0,
                    'total_discounts_tax_excl' => 121.87,
                    'free_shipping_applied' => true,
                    'total_paid_tax_excl' => 900.0,
                    'total_paid_tax_incl' => 1107.0,
                ]),
                900.0, 207.0, 0.0,
            ],
            'the discount equals the products total: zero' => [
                self::totals(['total_discounts_tax_excl' => 100.0]),
                0.0, 28.03, 21.87,
            ],
            'a discount above the products total is clamped at zero' => [
                self::totals(['total_discounts_tax_excl' => 130.0]),
                0.0, 28.03, 21.87,
            ],
            'a free-shipping order whose discounts stay below the shipping price never lifts the value above the products total' => [
                self::totals(['total_discounts_tax_excl' => 10.0, 'free_shipping_applied' => true]),
                100.0, 28.03, 0.0,
            ],
            'a free-shipping order whose other discounts exceed the products is clamped at zero' => [
                self::totals(['total_discounts_tax_excl' => 21.87 + 150.0, 'free_shipping_applied' => true]),
                0.0, 28.03, 0.0,
            ],
            'rounds the products total down to two decimals' => [
                self::totals(['total_products_tax_excl' => 19.994999]),
                19.99, 28.03, 21.87,
            ],
            'rounds the products total up to two decimals' => [
                self::totals(['total_products_tax_excl' => 19.995001]),
                20.0, 28.03, 21.87,
            ],
            'six-decimal shop totals: 41.666667 minus 4.166667 is 37.5' => [
                self::totals(['total_products_tax_excl' => 41.666667, 'total_discounts_tax_excl' => 4.166667]),
                37.5, 28.03, 21.87,
            ],
            'a tax-free shop: tax 0 and shipping as stored' => [
                self::totals([
                    'total_shipping_tax_excl' => 7.0,
                    'total_shipping_tax_incl' => 7.0,
                    'total_paid_tax_incl' => 107.0,
                    'total_paid_tax_excl' => 107.0,
                ]),
                100.0, 0.0, 7.0,
            ],
            'tax is rounded to two decimals' => [
                self::totals(['total_paid_tax_incl' => 123.456789, 'total_paid_tax_excl' => 100.0]),
                100.0, 23.46, 21.87,
            ],
        ];
    }

    public function testNetValueIsIndependentOfTheGrossTotalsAndOfShipping()
    {
        $cheapShipping = ScmPurchaseValue::fromTotals(self::totals(['total_shipping_tax_excl' => 1.0, 'total_shipping_tax_incl' => 1.23]), self::NET);
        $dearShipping = ScmPurchaseValue::fromTotals(self::totals(['total_shipping_tax_excl' => 90.0, 'total_shipping_tax_incl' => 110.7]), self::NET);

        $this->assertSame($cheapShipping['value'], $dearShipping['value']);
    }

    // ---- gross_total ----

    public function testGrossTotalIsTheStoredPaidAmountTaxAndShippingIncludingTax()
    {
        $this->assertSame(
            ['value' => 149.9, 'tax' => 28.03, 'shipping' => 26.9],
            ScmPurchaseValue::fromTotals(self::totals(), self::GROSS)
        );
    }

    public function testGrossTotalIgnoresVouchersAndFreeShippingBecauseThePaidAmountAlreadyHoldsThem()
    {
        $totals = self::totals([
            'total_discounts_tax_excl' => 21.87,
            'free_shipping_applied' => true,
            'total_paid_tax_incl' => 123.0,
            'total_paid_tax_excl' => 100.0,
        ]);

        $this->assertSame(
            ['value' => 123.0, 'tax' => 23.0, 'shipping' => 26.9],
            ScmPurchaseValue::fromTotals($totals, self::GROSS)
        );
    }

    /** @dataProvider fixtureOrderProvider */
    public function testGrossTotalEqualsThe230PurchasePayloadOfTheFixtureOrders($orderName)
    {
        $order = self::fixtureOrders()[$orderName];

        $result = ScmPurchaseValue::fromTotals($order['totals'], self::GROSS);

        $this->assertEquals($order['purchase']['value'], $result['value'], 'value');
        $this->assertEquals($order['purchase']['tax'], $result['tax'], 'tax');
        $this->assertEquals($order['purchase']['shipping'], $result['shipping'], 'shipping');
        $this->assertIsFloat($result['value']);
        $this->assertIsFloat($result['tax']);
        $this->assertIsFloat($result['shipping']);
    }

    public function fixtureOrderProvider()
    {
        return ['plain order' => ['plain'], 'voucher order' => ['voucher'], 'free-shipping order' => ['free_shipping']];
    }

    // ---- net on the real orders of the fixture (the shop has no VAT, so tax is 0) ----

    /** @dataProvider fixtureNetProvider */
    public function testNetProductsOnTheFixtureOrders($orderName, $value, $shipping)
    {
        $result = ScmPurchaseValue::fromTotals(self::fixtureOrders()[$orderName]['totals'], self::NET);

        $this->assertSame(['value' => $value, 'tax' => 0.0, 'shipping' => $shipping], $result);
    }

    public function fixtureNetProvider()
    {
        return [
            'plain order: the products total' => ['plain', 19.12, 7.0],
            'voucher order: the products total minus the 10 percent voucher' => ['voucher', 17.21, 7.0],
            'free-shipping order: the products total and no shipping' => ['free_shipping', 19.12, 0.0],
        ];
    }

    // ---- the fixture itself ----

    public function testTheFixtureHoldsTheThreeRecordedOrdersWithTheirTotals()
    {
        $orders = self::fixtureOrders();

        $this->assertSame(['plain', 'voucher', 'free_shipping'], array_keys($orders));
        foreach ($orders as $name => $order) {
            $this->assertSame(
                ['total_products_tax_excl', 'total_discounts_tax_excl', 'total_shipping_tax_excl', 'total_shipping_tax_incl',
                    'total_paid_tax_incl', 'total_paid_tax_excl', 'free_shipping_applied'],
                array_keys($order['totals']),
                $name
            );
            $this->assertSame(['transaction_id', 'value', 'tax', 'shipping', 'currency'], array_slice(array_keys($order['purchase']), 0, 5), $name);
        }
    }

    // ---- bad input ----

    /** @dataProvider unknownBasisProvider */
    public function testAnUnknownBasisThrows($basis)
    {
        $this->expectException(InvalidArgumentException::class);
        ScmPurchaseValue::fromTotals(self::totals(), $basis);
    }

    public function unknownBasisProvider()
    {
        return [
            'an empty string' => [''],
            'null' => [null],
            'a made-up basis' => ['margin'],
            'upper case' => ['NET_PRODUCTS'],
            'a trailing space' => ['gross_total '],
            'a prefix of a basis' => ['net'],
            'a number' => [1],
            'true' => [true],
            'a list' => [['net_products']],
        ];
    }

    /** @dataProvider missingKeyProvider */
    public function testAMissingInputKeyThrows($basis, $missingKey)
    {
        $totals = self::totals();
        unset($totals[$missingKey]);

        $this->expectException(InvalidArgumentException::class);
        ScmPurchaseValue::fromTotals($totals, $basis);
    }

    public function missingKeyProvider()
    {
        return [
            'net without the products total' => [self::NET, 'total_products_tax_excl'],
            'net without the discounts' => [self::NET, 'total_discounts_tax_excl'],
            'net without the shipping excluding tax' => [self::NET, 'total_shipping_tax_excl'],
            'net without the paid total including tax' => [self::NET, 'total_paid_tax_incl'],
            'net without the paid total excluding tax' => [self::NET, 'total_paid_tax_excl'],
            'gross without the paid total including tax' => [self::GROSS, 'total_paid_tax_incl'],
            'gross without the paid total excluding tax' => [self::GROSS, 'total_paid_tax_excl'],
            'gross without the shipping including tax' => [self::GROSS, 'total_shipping_tax_incl'],
        ];
    }

    public function testAnUnknownBasisThrowsBeforeAnyTotalIsRead()
    {
        $this->expectException(InvalidArgumentException::class);
        ScmPurchaseValue::fromTotals([], 'margin');
    }
}
