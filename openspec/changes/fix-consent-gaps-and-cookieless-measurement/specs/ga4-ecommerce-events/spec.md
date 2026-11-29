## MODIFIED Requirements

### Requirement: Event value and currency
Every ecommerce event except `select_item` and `view_item_list` SHALL carry `currency` (shop currency ISO code) and `value` (sum of `price × quantity` over its items, rounded to 2 decimals, or for `purchase` the order value under the configured value basis).

#### Scenario: Add two units
- **WHEN** a visitor adds 2 units of a product priced 49.95 in PLN
- **THEN** `add_to_cart` carries `currency: 'PLN'` and `value: 99.9`

#### Scenario: Purchase under the net basis
- **WHEN** the value basis is `net_products` and an order has net products 100.00 PLN, VAT 23.00 and shipping 26.90
- **THEN** `purchase` carries `value: 100`

### Requirement: Purchase payload completeness
The `purchase` event SHALL carry `transaction_id`, `value`, `tax`, `shipping`, `currency` and items built from the confirmed order. It SHALL carry `coupon` with the order's voucher codes (comma-separated, falling back to voucher names when a voucher has no code) when the order used vouchers. Items SHALL follow the item payload shape. `value` follows the configured value basis. Under `gross_total`, `value` is `total_paid_tax_incl`, `shipping` is `total_shipping_tax_incl` and item prices include tax, exactly as in 2.3.0. Under `net_products`, `value` is the net products value after discounts, `shipping` is `total_shipping_tax_excl` (0 when free shipping applied), `tax` is `total_paid_tax_incl` minus `total_paid_tax_excl`, and the item `price` of the purchase event is the unit price excluding tax. The other ecommerce events keep their item prices.

#### Scenario: Order with two vouchers
- **WHEN** an order used vouchers with codes `WELCOME10` and `FREESHIP`
- **THEN** `purchase` carries `coupon: 'WELCOME10,FREESHIP'`

#### Scenario: Order without vouchers
- **WHEN** an order used no voucher
- **THEN** `purchase` has no `coupon` key

#### Scenario: Gross basis is unchanged
- **WHEN** the basis is `gross_total`
- **THEN** the `purchase` payload equals the 2.3.0 payload for the same order, key for key (golden fixture `tests/php/fixtures/purchase-gross-2.3.0.json`)

#### Scenario: Net basis payload
- **WHEN** the basis is `net_products` and the order has products 100.00 net, VAT 23.00 and shipping 26.90
- **THEN** `value` is 100, `tax` is 23 (the order's total VAT), `shipping` is the shipping excluding tax, and every item `price` is the unit price excluding tax

#### Scenario: Numbers are numbers
- **WHEN** the purchase payload is rendered
- **THEN** `value`, `tax`, `shipping` and item prices are JSON numbers with at most 2 decimals
