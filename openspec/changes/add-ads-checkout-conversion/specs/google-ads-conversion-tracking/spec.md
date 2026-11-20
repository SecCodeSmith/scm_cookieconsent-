## ADDED Requirements

### Requirement: Checkout-start conversion setting
The Integrations tab SHALL offer a *conversion label (checkout start)* text setting next to the purchase label. It SHALL be validated exactly like the purchase label (4–40 characters from letters, digits, `_` and `-`, case preserved, rejected without an Ads ID). An empty value SHALL disable the checkout-start conversion.

#### Scenario: Valid checkout label saved
- **WHEN** the merchant saves Ads ID `AW-123456789` and checkout label `ChEcK_out-1`
- **THEN** the label is stored with its casing and a success message is shown

#### Scenario: Malformed checkout label rejected
- **WHEN** the merchant saves a checkout label containing a slash or a space
- **THEN** no setting is saved and an error explains the expected format

#### Scenario: Checkout label without Ads ID rejected
- **WHEN** the merchant saves a checkout label while the Ads ID is empty
- **THEN** no setting is saved and an error states that a conversion ID is required

### Requirement: Checkout-start conversion event
When an Ads ID and a checkout label are set and the Ads conversion target is `gtag`, delivering a cart's `begin_checkout` SHALL also send a Google Ads `conversion` with `send_to: <Ads ID>/<checkout label>`, the `value` and `currency` of that `begin_checkout`, and `transaction_id: checkout-<cart id>`; without a known cart id it SHALL NOT be sent. It SHALL share the once-guard of `begin_checkout` and SHALL NOT be sent when the GTM container is the target.

#### Scenario: Checkout conversion sent in direct mode
- **WHEN** a visitor with advertising consent opens the checkout for cart 42 worth 300.00 PLN, and Ads ID `AW-123456789` with checkout label `ChEcK_out-1` are configured in direct mode
- **THEN** a `conversion` event is sent with `send_to: "AW-123456789/ChEcK_out-1"`, `value: 300`, `currency: "PLN"`, `transaction_id: "checkout-42"`, in addition to `begin_checkout`

#### Scenario: Checkout reloaded
- **WHEN** the same visitor moves through the checkout steps and the checkout page reloads
- **THEN** no second checkout conversion is sent for cart 42

#### Scenario: Unknown cart id
- **WHEN** the checkout page is rendered without a known cart id
- **THEN** `begin_checkout` is delivered and no checkout conversion is sent

#### Scenario: Advertising withdrawn on the same page
- **WHEN** the visitor granted marketing, then withdrew `ad_storage` or `ad_user_data` while keeping analytics, and a checkout or purchase is then delivered
- **THEN** the GA4 event is delivered and no Ads conversion is sent

#### Scenario: No checkout label
- **WHEN** the checkout label is empty
- **THEN** `begin_checkout` is delivered and no checkout conversion is sent

#### Scenario: Advertising consent denied
- **WHEN** the visitor rejected the marketing category and opens the checkout
- **THEN** no checkout conversion is sent and no request goes to an advertising host

#### Scenario: Container owns the conversion
- **WHEN** a GTM ID is set and direct-send is off
- **THEN** the module sends no checkout conversion; `begin_checkout` reaches the dataLayer for the container

#### Scenario: Purchase still counted
- **WHEN** a visitor with advertising consent starts checkout and completes the order in direct mode with both labels set
- **THEN** one checkout conversion and one purchase conversion are sent, each with its own label

### Requirement: Ads conversions check consent at send time
The purchase and the checkout-start conversion SHALL each be sent only while `ad_storage` and `ad_user_data` are both granted in the visitor's current consent state, re-checked at the moment of sending.

#### Scenario: Partial withdrawal before a purchase
- **WHEN** the visitor granted marketing, then withdrew `ad_user_data` while keeping analytics, and then reaches the order confirmation
- **THEN** the GA4 `purchase` is delivered and no Ads conversion is sent

### Requirement: Checkout conversion status in the admin panel
The Integrations status table SHALL show, under the Google Ads row, the checkout-start conversion as *sent by the module* (with `<Ads ID>/<checkout label>`), *expected from the GTM container (trigger begin_checkout)*, or *off* (no checkout label), using the same sender rule as the purchase conversion. The setting's help text SHALL recommend marking the action as secondary in Google Ads so bidding keeps optimising for purchases.

#### Scenario: Checkout conversion sent by the module
- **WHEN** Ads ID and checkout label are set and no GTM ID is configured
- **THEN** the status shows the checkout conversion as sent by the module with the ID and label

#### Scenario: Checkout conversion off
- **WHEN** the checkout label is empty
- **THEN** the status shows the checkout conversion as off, without a warning badge

### Requirement: Upgrade seeds the checkout label
Upgrading to 2.1.0 SHALL create `SCM_COOKIE_ADS_CHECKOUT_LABEL` empty when it does not exist and SHALL keep an existing value. No other setting SHALL change.

#### Scenario: Upgrade from 2.0.x
- **WHEN** a shop on 2.0.0 or 2.0.1 with a purchase label upgrades to 2.1.0
- **THEN** the checkout label exists and is empty, the purchase label is unchanged, and no checkout conversion is sent until a label is entered
