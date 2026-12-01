## MODIFIED Requirements

### Requirement: Purchase conversion event
When an Ads ID and a conversion label are configured and the resolved Ads conversion target is `gtag`, the storefront SHALL send a Google Ads `conversion` event on the order-confirmation page with `send_to` equal to `<Ads ID>/<label>`, `value` equal to the order value under the configured value basis (requirement "Configurable value basis"), `currency` equal to the order currency ISO code and `transaction_id` equal to the order reference. The GA4 `purchase` event SHALL still be sent independently of the conversion event.

#### Scenario: Conversion sent in direct mode
- **WHEN** the value basis is `gross_total`, a visitor reaches the order-confirmation page for order `ABCDEFGHI` of 149.90 PLN paid including tax, the module loaded `gtag.js` itself, and Ads ID `AW-123456789` with label `XyZ-1` are configured
- **THEN** the dataLayer receives a `gtag` command `event conversion` with `send_to: "AW-123456789/XyZ-1"`, `value: 149.9`, `currency: "PLN"`, `transaction_id: "ABCDEFGHI"`, in addition to the GA4 `purchase` event

#### Scenario: Conversion sent in direct mode, net basis
- **WHEN** the value basis is `net_products` and the same order has products worth 100.00 PLN excluding tax after discounts, 23.00 PLN VAT and 26.90 PLN shipping
- **THEN** the `conversion` carries `value: 100`

#### Scenario: Container owns the conversion
- **WHEN** a GTM container is present and the direct-send setting is off
- **THEN** no `conversion` event is sent by the module; the `purchase` dataLayer event remains available as the trigger for an Ads conversion tag inside the container

#### Scenario: Label missing
- **WHEN** an Ads ID is configured without a conversion label and the Ads conversion target is `gtag`
- **THEN** no `conversion` event is sent, while the GA4 `purchase` event is still sent

### Requirement: Consent handling for conversions
With the cookieless setting off, the conversion event SHALL be submitted only after the visitor has granted the advertising (marketing) category, and only to a tag the module loaded after that grant; at send time both `ad_storage` and `ad_user_data` SHALL be granted. Without that grant no conversion SHALL be submitted and no request SHALL go to an advertising host; cookieless pings are not used. With the cookieless setting on, the conversion event SHALL be submitted after any valid choice, to a tag the module loaded after that choice, under the signals as they stand at send time (all denied after a reject), so the cookie-free ping carries the order value and `transaction_id`. In both cases any hashed e-mail, phone or other `user_data` SHALL be attached only when `ad_user_data` is granted at send time, checked in the browser and, for server-rendered data, on the server. Before a valid choice no conversion SHALL be submitted. With Consent Mode disabled no Google tag is loaded, so no conversion is sent.

#### Scenario: Marketing consent denied
- **WHEN** the cookieless setting is off, the visitor rejected the marketing category and completes an order in direct mode
- **THEN** no `conversion` event is submitted and no request goes to `googleadservices.com` or `doubleclick.net`

#### Scenario: Marketing consent granted
- **WHEN** the visitor granted the marketing category and completes an order in direct mode
- **THEN** the `conversion` event is submitted once, after the Ads tag was requested and the consent update applied

#### Scenario: Marketing consent denied, setting on
- **WHEN** the cookieless setting is on, the visitor rejected the marketing category and completes a paid order in direct mode
- **THEN** the `conversion` event is submitted once with `value`, `currency` and `transaction_id`, the consent signals are all denied, the event carries no `user_data`, and no `_gcl_*` cookie is set

#### Scenario: ad_user_data withdrawn mid-page
- **WHEN** the visitor withdraws `ad_user_data` after the page started and before the conversion is sent
- **THEN** the conversion carries no `user_data`; with the setting off it is not sent at all when `ad_storage` or `ad_user_data` is denied

#### Scenario: Server never renders personal data without consent
- **WHEN** the order-confirmation page is rendered
- **THEN** its HTML contains no hash of the buyer's e-mail or phone, whatever the stored consent

#### Scenario: Before any choice
- **WHEN** the cookieless setting is on and the visitor has no valid choice
- **THEN** no conversion is submitted and no request goes to an advertising host

#### Scenario: Consent Mode disabled
- **WHEN** Consent Mode v2 is disabled in the module settings
- **THEN** no Google tag is loaded and no conversion event is sent

## ADDED Requirements

### Requirement: Configurable value basis
The setting `SCM_COOKIE_VALUE_BASIS` (`net_products` or `gross_total`, saved by POST with the admin token) SHALL determine `purchase.value` and every Ads conversion value the module sends (purchase, checkout-start and payment-complete labels). A new install seeds `net_products`; the 2.4.0 upgrade seeds `gross_total` only when the key is absent and shows a notice that switching changes every reported value.

#### Scenario: Definitions
- **WHEN** the value is computed
- **THEN** `net_products` is `total_products` (tax excluded) minus the non-shipping discounts (tax excluded), clamped at 0 and rounded to 2 decimals, where the shipping part of `total_discounts_tax_excl` is not subtracted if an applied cart rule gives free shipping; `gross_total` is `total_paid_tax_incl`; for the checkout-start label the server computes the cart value with the same rule, hands it to the page as data, and the page uses it instead of the sum of displayed item prices

#### Scenario: New install
- **WHEN** the module is installed on a shop that never had it
- **THEN** `SCM_COOKIE_VALUE_BASIS` is `net_products`

#### Scenario: Upgrade
- **WHEN** a shop is upgraded from 2.3.0 and the key is absent
- **THEN** the key is `gross_total`, the values reported are those of 2.3.0, and the admin tab shows the notice

#### Scenario: Upgrade repeated
- **WHEN** the 2.4.0 upgrade runs again after an employee switched to `net_products`
- **THEN** the value stays `net_products`

#### Scenario: Switch to net
- **WHEN** an employee posts `net_products` with a valid token
- **THEN** the next order of 100.00 net products, 23.00 VAT and 26.90 shipping reports 100 in the GA4 `purchase`, the purchase conversion, the paid conversion and (for the same cart at checkout start) the checkout conversion

#### Scenario: Voucher
- **WHEN** the basis is `net_products` and the order has products 1000.00 net and a 10 % voucher
- **THEN** the value is 900.00

#### Scenario: Free-shipping voucher
- **WHEN** the basis is `net_products` and the only applied rule gives free shipping
- **THEN** the value equals the net products total and the shipping reported is 0

#### Scenario: Discount above products
- **WHEN** non-shipping discounts exceed the products total
- **THEN** the value is 0

#### Scenario: Invalid basis
- **WHEN** a POST sets the basis to a value other than the two allowed, or a GET or a wrong token tries to change it
- **THEN** the setting is not changed and an error is shown for the invalid value

#### Scenario: Same value everywhere
- **WHEN** one order is reported under either basis
- **THEN** the GA4 `purchase.value`, the purchase conversion value and the paid conversion value are equal
