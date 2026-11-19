# ga4-friction-events Specification

## Purpose

Defines the GA4 events the storefront emits when a visitor gets stuck. These are shop-flow errors, behaviour friction (rage and dead clicks, scroll depth, abandoned forms) and empty results. Merchants can use them to find the page and the step where visitors drop out, without sending form values or personal data.

## Requirements

### Requirement: Delivery and common parameters
Every friction event SHALL be routed by the existing tag mode and pending queue as a flat event (GTM: `{ event: <name>, … }` with no `ecommerce` key; direct mode: `gtag('event', …)`). Every friction event SHALL carry `page_type`, the storefront page name such as `product`, `checkout`, `cart` or `authentication`.

#### Scenario: Friction event in GTM mode
- **WHEN** the ecommerce target is `gtm` and a `cart_error` event fires on a product page
- **THEN** the dataLayer receives one object `{ event: 'cart_error', page_type: 'product', … }` and no `{ ecommerce: null }` push precedes it

#### Scenario: Friction event in direct gtag.js mode
- **WHEN** the ecommerce target is `gtag` and a `rage_click` event fires
- **THEN** the dataLayer receives a `gtag` command `event rage_click` with `page_type` among its parameters

#### Scenario: Event fired before tag mode is resolved
- **WHEN** a friction event fires before the Google tag mode has been resolved
- **THEN** it is queued and delivered once, in order with the other queued events, after resolution

### Requirement: No form values or personal data in friction events
Friction events SHALL NOT contain values typed by the visitor, other than the search term, which the `search` event already sends. They SHALL NOT contain e-mail addresses, phone numbers, customer, address or order identifiers, or the visible text of the clicked element. Any `error_message` SHALL have e-mail addresses, runs of six or more digits, and any value currently typed into a form field on the page replaced by `[redacted]`. It SHALL be at most 100 characters.

#### Scenario: Error message containing an e-mail
- **WHEN** a shop error message reads `Address jan@example.com is not valid`
- **THEN** the event's `error_message` is `Address [redacted] is not valid`

#### Scenario: Error message with a phone number
- **WHEN** an error message contains `600123456`
- **THEN** the event's `error_message` contains `[redacted]` in place of the digits

#### Scenario: Message echoes a typed name
- **WHEN** a module's error message repeats the name `Zbigniew Kowalski` the visitor typed into a form field
- **THEN** the event's `error_message` contains `[redacted]` in place of the name

#### Scenario: Long message
- **WHEN** an error message is 250 characters long
- **THEN** the event's `error_message` is its first 100 characters after redaction

#### Scenario: Payload inspected
- **WHEN** a visitor triggers any friction event after filling in their e-mail, name and phone
- **THEN** no dataLayer entry contains `@`, the name or the phone digits

### Requirement: Add-to-cart refused
When the shop refuses an add-to-cart or cart quantity change, the storefront SHALL emit `cart_error` once per refusal. It SHALL carry `error_type` (`out_of_stock`, `minimum_quantity` or `other`), `item_id`, `item_variant` when a combination is selected, and `error_message`.

#### Scenario: Quantity above stock
- **WHEN** a visitor adds more units of a product than are in stock and the shop answers with an error
- **THEN** one `cart_error` event is emitted with `error_type: 'out_of_stock'` and the product's `item_id`

#### Scenario: Below minimum quantity
- **WHEN** the shop refuses an add-to-cart because the quantity is below the product's minimum
- **THEN** one `cart_error` event is emitted with `error_type: 'minimum_quantity'`

#### Scenario: Successful add to cart
- **WHEN** the shop accepts an add-to-cart
- **THEN** no `cart_error` event is emitted and `add_to_cart` behaves as before

### Requirement: Voucher rejected
When the shop rejects a voucher code entered in the cart or checkout summary, the storefront SHALL emit `voucher_rejected` with `error_message`. The event SHALL NOT include the code that was typed.

#### Scenario: Unknown code
- **WHEN** a visitor submits a voucher code that does not exist
- **THEN** one `voucher_rejected` event is emitted with the shop's error message and no voucher code

#### Scenario: Accepted voucher
- **WHEN** the shop accepts the voucher
- **THEN** no `voucher_rejected` event is emitted

### Requirement: Form validation errors
When a tracked form (checkout personal information, addresses, delivery, payment, registration, login, address, contact) shows validation errors, or the browser blocks its submit as invalid, the storefront SHALL emit `form_error` once per failed submit. It SHALL carry `form_id`, `error_fields` (comma-separated field names, at most 100 characters) and `error_count`. It SHALL NOT carry field values or message text.

#### Scenario: Wrong postcode at checkout
- **WHEN** the address step is submitted and the shop marks `postcode` as invalid
- **THEN** one `form_error` event is emitted with `form_id: 'checkout-addresses'`, `error_fields: 'postcode'` and `error_count: 1`

#### Scenario: Browser blocks an empty required field
- **WHEN** a visitor submits the registration form with the required `email` field empty and the browser blocks the submit
- **THEN** one `form_error` event is emitted with `form_id: 'customer-form'` and `error_fields` containing `email`

#### Scenario: Failed login
- **WHEN** a visitor submits wrong credentials on the login form
- **THEN** one `form_error` event is emitted with `form_id: 'login-form'` and no `login` event is emitted

#### Scenario: Same errors after reload
- **WHEN** the page with the shown errors is reloaded without a new submit
- **THEN** no further `form_error` event is emitted for it

### Requirement: Server-side page errors
When the cart, checkout, order-confirmation, authentication, registration, password, address, identity or contact page is rendered with error notifications, the storefront SHALL emit `shop_error` once per page view. It SHALL carry `error_count` and the first error's `error_message`.

#### Scenario: Payment module returns an error
- **WHEN** a payment module redirects the visitor back to the checkout page with an error notification
- **THEN** one `shop_error` event is emitted with `page_type: 'checkout'`, `error_count: 1` and the redacted message

#### Scenario: Page without errors
- **WHEN** the checkout page renders with no error notification
- **THEN** no `shop_error` event is emitted

### Requirement: Behaviour listeners run only under analytics consent
`rage_click`, `dead_click`, `scroll_depth` and `form_abandon` SHALL be observed and emitted only while the visitor's stored consent grants `analytics_storage`. They SHALL start as soon as analytics consent is granted, with no page reload, and SHALL stop when consent is withdrawn. Consent settings and banner behaviour SHALL NOT change.

#### Scenario: Analytics consent not given
- **WHEN** a visitor who has not granted analytics consent clicks the same spot five times
- **THEN** no `rage_click` event is emitted

#### Scenario: Consent granted during the visit
- **WHEN** the visitor grants analytics consent in the banner and then scrolls past half the page
- **THEN** `scroll_depth` events for 25 and 50 are emitted without a page reload

#### Scenario: Consent withdrawn
- **WHEN** the visitor withdraws analytics consent and then clicks the same spot five times
- **THEN** no `rage_click` event is emitted

### Requirement: Rage click
The storefront SHALL emit `rage_click` when at least 3 clicks land within 1 second inside a 30-pixel radius. It SHALL carry `element` (tag name, id and up to two class names, digits replaced by `n`, at most 100 characters) and `click_count`. One burst SHALL emit one event, and the same element SHALL emit at most one per page view.

#### Scenario: Visitor hammers a button
- **WHEN** a visitor clicks the add-to-cart button four times within one second
- **THEN** one `rage_click` event is emitted with an `element` naming the button and `click_count: 4`

#### Scenario: Normal double click
- **WHEN** a visitor double-clicks a word
- **THEN** no `rage_click` event is emitted

### Requirement: Dead click
The storefront SHALL emit `dead_click` when a visitor clicks an image, or an element rendered with a pointer cursor, that is not a link, button, form control, label or element with a click role, and within 1 second the page neither changes its DOM, scrolls nor navigates. It SHALL carry `element`. A page view SHALL emit at most 5 `dead_click` events.

#### Scenario: Click on a product image without zoom
- **WHEN** a visitor clicks a product image that has no link or zoom and nothing on the page changes
- **THEN** one `dead_click` event is emitted with an `element` naming the image

#### Scenario: Click that opens something
- **WHEN** a visitor clicks an element and a modal opens within one second
- **THEN** no `dead_click` event is emitted

#### Scenario: Many dead clicks
- **WHEN** a visitor produces eight dead clicks on one page
- **THEN** exactly five `dead_click` events are emitted

### Requirement: Scroll depth
The storefront SHALL emit `scroll_depth` with `percent_scrolled` of 25, 50, 75 and 100 the first time the visitor reaches each threshold of the page height in a page view. Pages no taller than the viewport SHALL emit nothing.

#### Scenario: Read to the middle
- **WHEN** a visitor scrolls to 60 % of a long category page
- **THEN** `scroll_depth` is emitted once with 25 and once with 50, and not with 75

#### Scenario: Scroll back up and down
- **WHEN** the visitor scrolls back to the top and down to 60 % again
- **THEN** no further `scroll_depth` event is emitted

### Requirement: Abandoned form
When a visitor has typed into at least one field of a tracked form and the page is hidden or left without that form being submitted, the storefront SHALL emit `form_abandon` once per form per page view. It SHALL carry `form_id`, `last_field` (field name) and `fields_filled` (count). Values SHALL NOT be sent.

#### Scenario: Visitor leaves the address step
- **WHEN** a visitor fills `firstname` and `lastname` on the address step and closes the tab
- **THEN** one `form_abandon` event is emitted with `form_id: 'checkout-addresses'`, `last_field: 'lastname'` and `fields_filled: 2`

#### Scenario: Form submitted
- **WHEN** the visitor submits the form and the next page loads
- **THEN** no `form_abandon` event is emitted for that form

#### Scenario: Search box
- **WHEN** a visitor types into the header search box and leaves
- **THEN** no `form_abandon` event is emitted

### Requirement: Search with no results
When the search results page shows no products, the storefront SHALL emit `search_no_results` once per page view with `search_term`. The term SHALL use the same trimming, safe encoding and redaction as the `search` event.

#### Scenario: Unknown term
- **WHEN** a visitor searches `zzqx` and no product matches
- **THEN** `search` and `search_no_results` are each emitted once with `search_term: 'zzqx'`

#### Scenario: Search term with an e-mail
- **WHEN** a visitor searches `jan.kowalski@example.com` or `600 123 456` and nothing matches
- **THEN** both `search` and `search_no_results` carry `search_term: '[redacted]'` (red team F3, privacy M1)

#### Scenario: Empty search
- **WHEN** a visitor opens the search page with no search term
- **THEN** no `search_no_results` event is emitted

#### Scenario: Term with results
- **WHEN** a search returns at least one product
- **THEN** no `search_no_results` event is emitted

### Requirement: Filter with no results
When a facet filter or AJAX list update on a listing page returns no products, the storefront SHALL emit `filter_no_results`. It SHALL carry `item_list_id` and `filter_query`, the shop's facet query from the updated URL, at most 100 characters.

#### Scenario: Two facets with no match
- **WHEN** a visitor applies the size `XL` and the colour `Pink` filters on a category and the list becomes empty
- **THEN** one `filter_no_results` event is emitted with the category's `item_list_id` and a `filter_query` naming both facets

#### Scenario: Filter with products
- **WHEN** a filter leaves at least one product
- **THEN** no `filter_no_results` event is emitted and `view_item_list` behaves as before

### Requirement: Out-of-stock product viewed
When a product page is shown, or a combination is switched, and the shown product or combination cannot be added to the cart because it is out of stock, the storefront SHALL emit `view_out_of_stock` with `item_id`, `item_name` and `item_variant` when present. It SHALL be emitted once per product and combination per page view.

#### Scenario: Unavailable product
- **WHEN** a visitor opens a product page whose product is out of stock and cannot be ordered
- **THEN** one `view_out_of_stock` event is emitted with the product's `item_id`

#### Scenario: Unavailable combination
- **WHEN** a visitor switches to a combination with no stock that cannot be ordered
- **THEN** one `view_out_of_stock` event is emitted with that combination's `item_variant`

#### Scenario: Back-orders allowed
- **WHEN** a product has zero stock but can still be ordered
- **THEN** no `view_out_of_stock` event is emitted

### Requirement: No events without the consent bootstrap
When the module's head bootstrap (`SCM_GCM`) is missing, friction and engagement scripts SHALL emit nothing, and SHALL NOT push to `dataLayer` directly. Without the bootstrap no Consent Mode default exists, and another container could fire tags without consent (red team F8, privacy I1).

#### Scenario: Bootstrap missing
- **WHEN** `SCM_GCM` is absent and a cart error occurs
- **THEN** no `cart_error` entry reaches `dataLayer` and no script error is thrown

### Requirement: Friction event cap per page
A single page view SHALL emit at most 30 friction events in total. Events beyond the cap SHALL be dropped silently.

#### Scenario: Script-driven flood
- **WHEN** an automated script triggers 100 rage clicks and form errors on one page
- **THEN** at most 30 friction events reach the dataLayer
