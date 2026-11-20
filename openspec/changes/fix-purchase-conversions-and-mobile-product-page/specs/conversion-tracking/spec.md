# Spec Delta

## Purpose

Defines how the store reports shopping-journey events to `dataLayer` so that one paid order produces exactly one `purchase` with a known value, funnel steps stay distinguishable from purchases, and every emission can be reconciled against orders.

## ADDED Requirements

### Requirement: Single owner of the e-commerce event set
The consent module SHALL be the only source that pushes events of the e-commerce event set to `dataLayer`. The set is `view_item_list`, `select_item`, `view_item`, `add_to_cart`, `remove_from_cart`, `view_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info` and `purchase`. Each trigger SHALL produce one push. Theme scripts and other modules SHALL NOT push these names.

#### Scenario: Product page view
- **WHEN** a visitor opens a product page
- **THEN** `dataLayer` contains exactly one `view_item` entry for that page view
- **AND** every entry of the e-commerce event set on the page was pushed by the consent module's scripts

#### Scenario: Theme sticky bar add
- **WHEN** a visitor adds a product through the theme's sticky purchase bar
- **THEN** exactly one `add_to_cart` entry is pushed, by the consent module, and none by the theme

### Requirement: GTM data layer format
When a GTM container is the event target, each e-commerce event SHALL be pushed as two `dataLayer` entries in this order: `{ ecommerce: null }`, then `{ event: <name>, ecommerce: <payload> }`. In GTM mode the module SHALL NOT issue `gtag()` commands for these events.

#### Scenario: Event shape in GTM mode
- **WHEN** a GTM container ID is configured and any e-commerce event is emitted
- **THEN** the entry immediately before it is `{ ecommerce: null }`
- **AND** the event entry has a string `event` and an object `ecommerce` holding `currency` and an `items` array

### Requirement: No new scripts, cookies or storage for conversion tracking
Purchase de-duplication, order-state gating and user data SHALL use no cookie, `localStorage`, `sessionStorage` or IndexedDB. Conversion tracking SHALL load no Google script beyond the module's existing GTM or `gtag.js` loader.

#### Scenario: Confirmation page audit
- **WHEN** a buyer loads the confirmation page of a paid order
- **THEN** no cookie and no web-storage key is written for the purchase or its de-duplication
- **AND** the only Google scripts on the page are those loaded by the existing loader for the configured tag IDs

### Requirement: Purchase emitted once per order
The store SHALL emit at most one `purchase` per order over the order's lifetime. The server SHALL decide this by atomically claiming the order's row in a ledger keyed on the order ID. The decision SHALL NOT depend on cookies or browser storage.

#### Scenario: First view of the confirmation page
- **WHEN** the buyer of a paid order loads its order confirmation page for the first time
- **THEN** the page contains one `purchase` push for that order
- **AND** the ledger records the order as emitted, with the emission time

#### Scenario: Page reload
- **WHEN** the same buyer reloads the confirmation page of an already emitted order
- **THEN** the response contains no `purchase` push

#### Scenario: Other browser, device or cleared storage
- **WHEN** the confirmation page of an already emitted order is opened in another browser, in a private window, or after browser storage was cleared
- **THEN** the response contains no `purchase` push

#### Scenario: Two concurrent requests for the same order
- **WHEN** two requests render the confirmation page of the same paid, not yet emitted order at the same time
- **THEN** exactly one of the two responses contains the `purchase` push
- **AND** the ledger holds exactly one row for that order

### Requirement: Purchase blocked only for failed order states
The store SHALL emit `purchase` for an order unless the order's current state, read at render time, is in the configured list of blocked states. A blocked order SHALL emit nothing and be recorded as held with that state. A later confirmation render of a held order whose state is no longer blocked SHALL emit it once. The list SHALL default to the payment-error, cancelled and refunded states, so an order still awaiting payment is emitted.

#### Scenario: Buyer returns from Tpay before the payment notification
- **WHEN** a buyer returns from Tpay and the order's current state is still "awaiting payment", which is not blocked
- **THEN** the confirmation page contains exactly one `purchase` push
- **AND** a reload after the order becomes paid contains none

#### Scenario: Unpaid offline payment
- **WHEN** a buyer confirms an order paid by bank wire, whose state is "awaiting bank wire"
- **THEN** the confirmation page contains exactly one `purchase` push

#### Scenario: Failed payment
- **WHEN** an order's current state is the payment-error or cancelled state
- **THEN** the confirmation page contains no `purchase` push
- **AND** the ledger records the order as held with that state ID

#### Scenario: Held order is paid and the page is reloaded
- **WHEN** a held order moves to a state that is not blocked and its confirmation page is rendered again
- **THEN** the page contains one `purchase` push, and later renders contain none

#### Scenario: Empty block list
- **WHEN** the configured list of blocked states is empty
- **THEN** every order created after the emission start time is emitted under the de-duplication rules

#### Scenario: Upgrade from 2.0.0
- **WHEN** the module is upgraded from 2.0.0, whose list named the states allowed to emit
- **THEN** the allow list is removed, the block list holds the payment-error, cancelled and refunded states, and the list is marked as not yet reviewed
- **AND** the purchase ledger and the emission start time are unchanged

### Requirement: No purchase for orders before the emission start time
The store SHALL NOT emit `purchase` for an order created before the emission start time. Install and the 2.0.0 upgrade SHALL set that time to the moment they run, because the previous code already counted earlier orders. An employee MAY move it later but SHALL NOT clear it.

#### Scenario: Old confirmation link reopened after the upgrade
- **WHEN** a buyer opens the confirmation page of a paid order created one day before the upgrade to 2.0.0
- **THEN** the page contains no `purchase` push
- **AND** the reconciliation tab does not list the order as missing

#### Scenario: Upgrade sets the start time
- **WHEN** the module is upgraded from 1.9.x to 2.0.0
- **THEN** the emission start time equals the upgrade time
- **AND** orders created after it are emitted under the state and de-duplication rules

### Requirement: Purchase payload
The `purchase` payload SHALL contain:
- `transaction_id`: the order reference;
- `value`: by the configured basis, rounded to 2 decimals;
- `currency`: the order currency's ISO 4217 code;
- `tax`: total tax paid;
- `shipping`: in the basis' tax treatment;
- `items`: one entry per order line;
- `coupon`: the cart-rule codes, when any apply.

#### Scenario: Plain paid order
- **WHEN** an order with reference `ABCDEFGHI`, two lines and no discount is emitted
- **THEN** `ecommerce.transaction_id` is `"ABCDEFGHI"`, `ecommerce.currency` is the order currency code (e.g. `"PLN"`) and `ecommerce.items` has 2 entries
- **AND** each item has `item_id`, `item_name`, `price` and `quantity`, and `price` uses the same tax treatment as `value`

#### Scenario: Numeric fields are numbers
- **WHEN** any `purchase` is emitted
- **THEN** `value`, `tax`, `shipping` and every item `price` are JSON numbers with at most 2 decimals, never strings

### Requirement: Configurable value basis
The value basis SHALL be a setting with two options.
- `net_products`: the product total excluding tax, minus non-shipping discounts excluding tax, never below 0.
- `gross_total`: the total paid including tax.

New installs SHALL default to `net_products`. The 2.0.0 upgrade SHALL set `gross_total`. A change of basis SHALL affect only orders emitted after it.

#### Scenario: Discounted order under the net basis
- **WHEN** the basis is `net_products` and an order has products worth 1000.00 PLN excluding tax and a 10 % voucher worth 100.00 PLN excluding tax
- **THEN** `value` is `900.00`
- **AND** `coupon` contains the voucher code

#### Scenario: Free-shipping voucher does not reduce value
- **WHEN** the basis is `net_products` and the order's only discount is a free-shipping cart rule
- **THEN** `value` equals the product total excluding tax
- **AND** `shipping` is `0`

#### Scenario: Discount larger than products
- **WHEN** the basis is `net_products` and non-shipping discounts exceed the product total
- **THEN** `value` is `0`

#### Scenario: Gross basis
- **WHEN** the basis is `gross_total`
- **THEN** `value` equals the order's total paid including tax
- **AND** item `price` values include tax

#### Scenario: Upgrade keeps gross
- **WHEN** an existing install is upgraded to 2.0.0
- **THEN** the basis is `gross_total` until an employee changes it
- **AND** the configuration page shows a notice that explains the net option

### Requirement: Ads conversion follows the purchase claim
When the module itself sends the Google Ads `conversion` event (direct mode), it SHALL do so only in the same push as a claimed `purchase`, with the same `transaction_id`, `value` and `currency`. It SHALL send it for no other event.

#### Scenario: Direct mode reload
- **WHEN** the module sends Ads conversions directly and the buyer reloads an emitted order's confirmation page
- **THEN** no `conversion` event is sent

#### Scenario: Direct mode held order
- **WHEN** the module sends Ads conversions directly and the order is held because its state is blocked
- **THEN** no `conversion` event is sent

#### Scenario: Funnel events never convert
- **WHEN** `view_item`, `add_to_cart` or `begin_checkout` is emitted in direct mode
- **THEN** no `conversion` event is sent with it

### Requirement: Funnel events under their own names
`view_item`, `add_to_cart` and `begin_checkout` SHALL be emitted only under those names, each on its own trigger:
- `view_item`: a product page view or a combination change;
- `add_to_cart`: a cart addition the store confirmed;
- `begin_checkout`: the first checkout page render for a cart, decided on the server.

None of them SHALL carry a `transaction_id` or be emitted as `purchase`.

#### Scenario: Successful add to cart
- **WHEN** a visitor adds 2 units of a product and the store confirms the cart update
- **THEN** one `add_to_cart` is pushed with that product as the single item and `quantity` 2
- **AND** no `purchase` entry is pushed

#### Scenario: Add-to-cart failure
- **WHEN** the store rejects an add-to-cart request (out of stock, minimum quantity, or a server or network error)
- **THEN** no `add_to_cart` is pushed

#### Scenario: Begin checkout reloaded
- **WHEN** a visitor reloads the checkout page, or opens it again later, for the same cart
- **THEN** `begin_checkout` was pushed only on the first checkout page render for that cart

### Requirement: Enhanced-conversion user data under consent
`purchase` SHALL include `user_data` only when the module's consent state has `ad_user_data` granted. The check SHALL run both when the server renders the page and when the browser pushes. `user_data` holds the SHA-256 of the normalised e-mail and, when known, of the phone in E.164. Otherwise no user data or hash SHALL appear in the page.

#### Scenario: Consent granted
- **WHEN** `ad_user_data` is granted at render time and at push time, and a paid order is emitted
- **THEN** the `purchase` entry has `user_data.sha256_email_address` as 64 lowercase hex characters
- **AND** no plain-text e-mail or phone appears in any `dataLayer` entry

#### Scenario: No consent
- **WHEN** the visitor denied marketing consent, or has not answered the banner
- **THEN** the `purchase` entry has no `user_data` key
- **AND** the HTML of the confirmation page contains no SHA-256 hash of the buyer's e-mail or phone

#### Scenario: Consent withdrawn before the push
- **WHEN** the server rendered `user_data` but the browser reports `ad_user_data` denied at push time
- **THEN** the `purchase` is pushed without `user_data`

#### Scenario: Malformed consent cookie
- **WHEN** the stored consent cannot be parsed
- **THEN** `ad_user_data` is treated as denied

### Requirement: Diagnostic mode
With diagnostic mode on, the module SHALL push no e-commerce event and no Ads `conversion`. It SHALL record what it would have pushed: in the shop log on the server, and in a page-local diagnostic list and the browser console on the client. Diagnostic renders SHALL NOT mark an order as emitted.

#### Scenario: Diagnostic purchase
- **WHEN** diagnostic mode is on and a paid order's confirmation page is rendered
- **THEN** `dataLayer` contains no `purchase` entry
- **AND** the shop log has one entry naming the order ID, reference, value basis, value and whether user data would be included, without any e-mail, phone, name or address

#### Scenario: Switching diagnostic mode off
- **WHEN** an order was viewed only in diagnostic mode and its confirmation page is rendered after diagnostic mode is turned off
- **THEN** the page contains one `purchase` push for it

#### Scenario: Diagnostic funnel event
- **WHEN** diagnostic mode is on and a visitor adds a product to the cart
- **THEN** no `add_to_cart` reaches `dataLayer`
- **AND** the event name and payload are added to the page's diagnostic list and written to the console

### Requirement: Orders-versus-emissions reconciliation
The module configuration SHALL offer a read-only reconciliation for a date range of order creation. It SHALL show four totals: orders, orders whose current state is not blocked, emitted purchases, and the sum of emitted values. It SHALL list every order whose current state is not blocked and that has no emission, with the reason: held at view time, or confirmation never viewed.

#### Scenario: Range with missing emissions
- **WHEN** an employee opens the reconciliation for 2026-12-01 to 2026-12-14, and one paid order in that range never had its confirmation page rendered
- **THEN** that order is listed with its reference, date, current state, computed value and the reason "confirmation never viewed"

#### Scenario: Held order that is now paid
- **WHEN** an order was held at view time and its current state is no longer blocked, with no later render
- **THEN** it is listed with the reason "held at view time" and the state recorded at that time

#### Scenario: Invalid range
- **WHEN** the end date is before the start date, a date is not a valid `YYYY-MM-DD`, or the range is longer than 366 days
- **THEN** no query runs and the tab shows a validation message

### Requirement: Back-office access control
The conversion settings and the reconciliation SHALL require an authenticated employee with rights to configure the module and a valid admin token. Saving settings SHALL be POST-only with that token. The reconciliation SHALL change no data.

#### Scenario: Missing or wrong token
- **WHEN** the reconciliation is requested with a wrong or missing admin token
- **THEN** no order data is returned

#### Scenario: Employee without rights
- **WHEN** an employee whose profile cannot configure modules requests the reconciliation
- **THEN** access is denied and no order data is returned

#### Scenario: Settings change by GET
- **WHEN** a conversion setting change is sent with the GET method
- **THEN** no setting is changed

### Requirement: Event payloads and logs carry no personal data
No `dataLayer` entry and no log line written for conversion tracking SHALL contain a customer's name, e-mail, phone, postal address or customer ID. The only exception is consented, hashed `user_data` on `purchase`.

#### Scenario: Logged-in customer journey
- **WHEN** a logged-in customer goes from product page to confirmation with diagnostic mode on
- **THEN** neither the `dataLayer` entries nor the log lines contain the customer's name, e-mail, phone, address lines or customer ID
