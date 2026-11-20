## ADDED Requirements

### Requirement: Payment-complete conversion setting
The Integrations tab SHALL offer a *conversion label (payment complete)* text setting next to the other conversion labels. It SHALL be validated exactly like the purchase label: 4–40 characters from letters, digits, `_` and `-`, case preserved, and rejected without an Ads ID. An empty value SHALL disable the payment-complete conversion and the wait for payment.

#### Scenario: Valid paid label saved
- **WHEN** the merchant saves Ads ID `AW-123456789` and paid label `PaId_done-1`
- **THEN** the label is stored with its casing and a success message is shown

#### Scenario: Malformed paid label rejected
- **WHEN** the merchant saves a paid label containing a slash, a space or the `AW-` prefix
- **THEN** no setting is saved and an error explains the expected format

#### Scenario: Paid label without Ads ID rejected
- **WHEN** the merchant saves a paid label while the Ads ID is empty
- **THEN** no setting is saved and an error states that a conversion ID is required

### Requirement: Payment-complete conversion event
When the module is the Ads sender, the storefront SHALL send a Google Ads `conversion` for a paid order, at most once per order across all browsers and reloads. It SHALL carry `send_to: <Ads ID>/<paid label>`, the order total paid including tax as `value`, the order currency ISO code and the order reference as `transaction_id`. The module is the sender when an Ads ID and a paid label are set and either no GTM ID is set or direct send is on.

#### Scenario: Order already paid when the page loads
- **WHEN** a visitor with advertising consent opens the confirmation page of order `ABCDEFGHI` of 149.90 PLN that is already paid, in direct mode with paid label `PaId_done-1`
- **THEN** one `conversion` is sent with `send_to: "AW-123456789/PaId_done-1"`, `value: 149.9`, `currency: "PLN"`, `transaction_id: "ABCDEFGHI"`, besides the unchanged purchase conversion

#### Scenario: Unpaid order
- **WHEN** the confirmation page of a bank-wire order that stays unpaid is open for longer than the wait period
- **THEN** no payment-complete conversion is sent, and the purchase conversion behaves as before

#### Scenario: Page reloaded after the conversion was sent
- **WHEN** the confirmation page of an order whose payment-complete conversion was already sent is reloaded, in this or another browser
- **THEN** no second payment-complete conversion is sent

#### Scenario: Container is the sender
- **WHEN** a GTM ID is set and direct send is off
- **THEN** the module sends no payment-complete conversion and does not ask for the payment status

### Requirement: Wait for payment on the confirmation page
While the confirmation page is open and the payment-complete conversion is enabled, the storefront SHALL ask for the order's payment status every 5 seconds for at most 3 minutes from page load. It SHALL stop at the first answer that the order is paid, already reported, failed or not eligible, and SHALL stop on an error. The status SHALL be asked only while advertising consent (both `ad_storage` and `ad_user_data`) is granted.

#### Scenario: Tpay notification arrives after the buyer returns
- **WHEN** the buyer, with advertising consent, lands on the confirmation page while the order still awaits payment, and the shop records the payment 20 seconds later
- **THEN** the payment-complete conversion is sent within about 5 seconds of the payment being recorded, and the page asks no further

#### Scenario: Consent granted on the confirmation page
- **WHEN** the visitor grants advertising on the confirmation page of a paid order after first dismissing the banner
- **THEN** the status is asked only after the grant, and the conversion is sent once

#### Scenario: Advertising not granted
- **WHEN** the visitor never grants advertising on the confirmation page
- **THEN** the payment status is never asked, nothing is reported for the order, and a later visit to the page with consent can still report it

#### Scenario: Wait period ends
- **WHEN** the order is still unpaid 3 minutes after the page loaded
- **THEN** the page stops asking; reloading the page later starts a new wait

### Requirement: Payment status endpoint
The module SHALL expose a payment status endpoint for the storefront. It SHALL:
- accept only POST requests carrying a signed token for one order, issued on that order's confirmation page and valid for 15 minutes;
- reject a missing, malformed, foreign, altered or expired token, or another method, with a generic error that reveals no order data;
- answer at most 60 status checks per order;
- return conversion data only once per order, and only for a paid order.

#### Scenario: Paid order first check
- **WHEN** a valid token for a paid, unreported order is posted
- **THEN** the response is `paid` with value, currency and transaction ID, and the order is marked reported

#### Scenario: Unpaid order
- **WHEN** a valid token for an order awaiting payment is posted
- **THEN** the response is `pending` with no order data

#### Scenario: Already reported
- **WHEN** a valid token for an order already reported is posted
- **THEN** the response is `done` with no order data

#### Scenario: Failed order
- **WHEN** a valid token for an order in a failed or cancelled state is posted
- **THEN** the response is `stop` with no order data

#### Scenario: Tampered or foreign token
- **WHEN** a token with a changed order id, a wrong signature, or an expired time is posted
- **THEN** the request is rejected with HTTP 403 and a generic body, and nothing is marked reported

#### Scenario: Wrong method
- **WHEN** the endpoint is requested with GET and a valid token
- **THEN** the request is rejected with HTTP 405 and nothing is marked reported

#### Scenario: Check limit reached
- **WHEN** the 61st status check for one order is posted with a valid token
- **THEN** the response is `stop` and the order is not reported by that request

#### Scenario: Order predates the emission start
- **WHEN** a valid token is posted for an order created before the configured emission start time
- **THEN** the response is `stop` and nothing is reported

### Requirement: Payment-complete conversion status in the admin panel
The Integrations status table SHALL show the payment-complete conversion as one of:
- *sent by the module* (paid label set and the module is the Ads sender);
- *needs direct send* (paid label set, GTM ID set, direct send off);
- *disabled* (no paid label).

The label help SHALL recommend marking this action Primary and the purchase and checkout-start actions Secondary, so one order is not counted twice for bidding.

#### Scenario: Module is the sender
- **WHEN** Ads ID and paid label are set and no GTM ID is configured
- **THEN** the row shows *sent by the module*

#### Scenario: Container without direct send
- **WHEN** Ads ID, paid label and GTM ID are set and direct send is off
- **THEN** the row shows *needs direct send*

#### Scenario: No label
- **WHEN** the paid label is empty
- **THEN** the row shows *disabled*

### Requirement: Upgrade seeds the payment-complete settings
Upgrading to the version that introduces this conversion SHALL:
- create the empty paid label only when it is missing;
- create a random token secret only when it is missing;
- add the per-order reported time and check counter to the purchase ledger without changing existing rows.

Running the upgrade again SHALL change nothing, and the storefront SHALL behave as before until a paid label is entered.

#### Scenario: Store upgraded from 2.1.0
- **WHEN** a 2.1.0 store with purchase and checkout labels set is upgraded
- **THEN** the paid label exists and is empty, a token secret exists, both existing labels are unchanged, existing ledger rows keep their values, and no payment status is asked on the storefront

#### Scenario: Upgrade repeated
- **WHEN** the upgrade runs again after the merchant set a paid label
- **THEN** the label and the token secret are unchanged
