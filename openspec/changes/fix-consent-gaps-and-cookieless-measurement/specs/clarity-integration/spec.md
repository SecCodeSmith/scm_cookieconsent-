## ADDED Requirements

### Requirement: Shopping steps are marked in Clarity
While Clarity is running, each of `view_item`, `add_to_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info` and `purchase` that the module delivers SHALL also be sent to Clarity as a custom event of the same name, carrying the name only. It SHALL NOT call `upgrade` or set a new custom tag.

#### Scenario: Add to cart with Clarity running
- **WHEN** analytics consent is granted, Clarity is running and the module delivers `add_to_cart`
- **THEN** Clarity receives exactly `('event', 'add_to_cart')`, with no value, currency, items, transaction id or cart id, and no `upgrade` call

#### Scenario: Tags unchanged
- **WHEN** Clarity is running through a whole order flow
- **THEN** the only custom tag ever `set` is `page_type`

#### Scenario: Purchase sent once
- **WHEN** Clarity is running and the confirmation page of an order is viewed twice
- **THEN** Clarity receives `('event', 'purchase')` once, together with the single delivered `purchase`, and no Clarity call contains the order reference or the value

#### Scenario: Events queued before consent
- **WHEN** a visitor adds a product to the cart before choosing and then grants analytics on the same page
- **THEN** Clarity receives `add_to_cart` when the queued event is delivered after the grant, not before

#### Scenario: Analytics denied, cookieless measurement on
- **WHEN** `SCM_COOKIE_GCM_COOKIELESS` is on, the visitor rejected optional cookies and the module delivers `begin_checkout` to Google under the denied state
- **THEN** no Clarity call is made and no Clarity script is requested

#### Scenario: Event outside the list
- **WHEN** Clarity is running and the module delivers `view_item_list`, `select_item`, `view_cart` or `remove_from_cart`
- **THEN** no Clarity event is sent for it

#### Scenario: Clarity from another source
- **WHEN** a Clarity tag from a GTM container or a theme is on the page and analytics consent is granted
- **THEN** the shopping events are sent to that existing Clarity instance and no second Clarity tag is loaded
