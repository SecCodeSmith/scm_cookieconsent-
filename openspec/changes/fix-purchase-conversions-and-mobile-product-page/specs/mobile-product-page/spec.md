# Spec Delta

## Purpose

Defines how the product page behaves on phones so that a visitor arriving from a paid click can see what the product costs, whether it is available, and add it to the cart without scrolling, waiting or losing their place, with the speed measured on real visits.

## ADDED Requirements

### Requirement: Key purchase information above the fold on phones
At a 360×640 CSS px viewport with touch emulation, the top of the product page SHALL fully show, without scrolling: the product name, the current price, the availability message and the main add-to-cart button. Each SHALL be within the viewport and not covered by another element. Measured with a stored consent decision.

#### Scenario: Available product at 360×640
- **WHEN** a product page with an in-stock product loads at 360×640 with consent already stored, and the page is not scrolled
- **THEN** the bounding boxes of the name, price, availability message and add-to-cart button each lie fully between y = 0 and y = 640 and between x = 0 and x = 360
- **AND** `document.elementFromPoint` at the centre of each of them returns that element or one of its descendants

#### Scenario: Long product name
- **WHEN** the product name is 120 characters long
- **THEN** the price, availability message and add-to-cart button still meet the same visibility check

#### Scenario: Product with combinations
- **WHEN** the product has a combination selector
- **THEN** the name, price, availability message and add-to-cart button still meet the same visibility check, and the selector may start below them or below the fold

### Requirement: Sticky purchase bar on narrow viewports
Below 768 CSS px viewport width, the product page SHALL show a bar fixed to the bottom edge with the current price and an add-to-cart button. It SHALL be visible only while the main add-to-cart button is fully out of view. At 768 px and wider it SHALL never be shown.

#### Scenario: Main button scrolled out of view
- **WHEN** a visitor at 360×640 scrolls until the main add-to-cart button is fully outside the viewport
- **THEN** the sticky bar becomes visible, showing the same price text as the main price block

#### Scenario: Main button back in view
- **WHEN** the visitor scrolls back until any part of the main add-to-cart button is inside the viewport
- **THEN** the sticky bar is hidden and removed from the accessibility tree

#### Scenario: Wide viewport
- **WHEN** the product page is shown at 768×1024 or wider, at any scroll position
- **THEN** the sticky bar is not displayed

#### Scenario: Bar uses the same add-to-cart path
- **WHEN** the visitor taps the sticky bar's add-to-cart button
- **THEN** the selected combination and quantity of the main form are added through the same request as the main button
- **AND** exactly one `add_to_cart` event is emitted on success

#### Scenario: Bar does not hide page content or shift layout
- **WHEN** the visitor scrolls to the end of the page while the bar is visible
- **THEN** the last element of the footer can be scrolled fully above the bar
- **AND** showing or hiding the bar adds no layout-shift entry with a value above 0

#### Scenario: Price follows combination change
- **WHEN** the visitor changes the combination and the price changes
- **THEN** the sticky bar shows the new price after the product block updates

### Requirement: Unavailable state of the purchase controls
When the product or selected combination cannot be ordered, the main button and the sticky bar button SHALL both be disabled (`disabled` and `aria-disabled="true"`). The sticky bar SHALL show the availability message in place of the add-to-cart label. Choosing an orderable combination SHALL re-enable both.

#### Scenario: Product unavailable
- **WHEN** a visitor opens a product that is out of stock and does not allow back orders
- **THEN** the main add-to-cart button and the sticky bar button are disabled
- **AND** the sticky bar shows the availability message instead of the add-to-cart label
- **AND** tapping either button sends no cart request and emits no `add_to_cart`

#### Scenario: Unavailable combination, then an available one
- **WHEN** the visitor selects an unavailable combination and then an available one
- **THEN** both buttons are disabled after the first selection and enabled after the second

### Requirement: Add to cart without a page reload
Tapping add-to-cart with JavaScript available SHALL add the product with an asynchronous request, without navigating. On success the cart count in the header SHALL update and a confirmation SHALL be shown. While the request is pending the buttons SHALL be disabled. Without JavaScript the form SHALL still submit normally.

#### Scenario: Successful add
- **WHEN** a visitor taps add-to-cart for an available product
- **THEN** the page URL and scroll position are unchanged and no document navigation happens
- **AND** the header cart count increases by the quantity added
- **AND** a confirmation naming the product is shown

#### Scenario: Double tap
- **WHEN** the visitor taps the button twice within 300 ms
- **THEN** exactly one cart request is sent

#### Scenario: JavaScript unavailable
- **WHEN** the page is loaded with JavaScript disabled and the visitor submits the add-to-cart form
- **THEN** the product is added to the cart through a normal form submission

### Requirement: Visible add-to-cart error path
When an add-to-cart request is rejected or fails, the page SHALL show an error message next to the button the visitor used and announce it with `role="alert"`. It SHALL re-enable the button, keep the chosen quantity and combination, and leave the cart count unchanged. Failures are a store error, an HTTP error, a network error, or no response within 10 s.

#### Scenario: Store rejects the quantity
- **WHEN** the visitor asks for more units than are in stock and the store answers with an error
- **THEN** the store's error text is shown next to the button with `role="alert"`
- **AND** the quantity field still holds the requested value

#### Scenario: Network failure
- **WHEN** the cart request fails at network level or returns HTTP 5xx
- **THEN** a generic error message is shown next to the button with `role="alert"`, without technical details
- **AND** the button is enabled again

#### Scenario: Timeout
- **WHEN** the cart request has not answered after 10 seconds
- **THEN** the error message is shown and the button is enabled again

#### Scenario: Error from the sticky bar
- **WHEN** the add fails after a tap on the sticky bar button
- **THEN** the error message is shown inside the visible sticky bar area and not only next to the off-screen main button

### Requirement: Touch target size
Below 768 CSS px viewport width, every control in the purchase area SHALL have a rendered hit area of at least 48×48 CSS px: the main and sticky add-to-cart buttons, the quantity increment and decrement buttons, the quantity field and each combination option.

#### Scenario: Measured hit areas
- **WHEN** the product page is rendered at 360×640
- **THEN** `getBoundingClientRect()` of each listed control reports a width and a height of at least 48

### Requirement: Numeric keypad for quantity
The quantity field SHALL request a numeric keypad on touch devices, accept only whole numbers of at least the product's minimal quantity, and keep a text input type so that browsers do not apply number-spinner rounding.

#### Scenario: Field attributes
- **WHEN** the product page is rendered
- **THEN** the quantity field has `inputmode="numeric"`, `pattern="[0-9]*"` and `type="text"`

#### Scenario: Invalid entry
- **WHEN** the visitor enters `0`, a letter or a value below the minimal quantity and taps add-to-cart
- **THEN** no cart request is sent and a message stating the minimal quantity is shown next to the field

### Requirement: Field performance budget
At the 75th percentile of real phone visits to product pages over a rolling 28 days, LCP SHALL be ≤ 2500 ms, CLS ≤ 0.1 and INP ≤ 200 ms. The source is CrUX for phones when it reports the product URLs or origin. Otherwise it is the store's own field measurement, which needs at least 200 phone product-page visits per metric.

#### Scenario: CrUX data available
- **WHEN** the CrUX API returns phone data for the product URLs, or for the origin when the URLs have none, for the last 28 days
- **THEN** the reported p75 LCP is at most 2500 ms, p75 CLS at most 0.1 and p75 INP at most 200 ms

#### Scenario: CrUX data unavailable
- **WHEN** CrUX reports insufficient data
- **THEN** the p75 of the store's own field measurement of phone product-page visits over the last 28 days meets the same three limits
- **AND** each metric is computed from at least 200 visits, otherwise the result is reported as "insufficient data" and not as a pass

### Requirement: Field measurement of Core Web Vitals
Product pages SHALL measure LCP, CLS and INP of each visit in the browser. Each final value SHALL be pushed once to `dataLayer` as a `web_vitals` event with metric name, value, rating and device class. The measurement SHALL set no cookie and SHALL be delivered only by tags governed by Consent Mode.

#### Scenario: One push per metric
- **WHEN** a phone visitor views a product page, interacts once and leaves
- **THEN** `dataLayer` received at most one `web_vitals` entry each for `LCP`, `CLS` and `INP`, each with a numeric `metric_value`

#### Scenario: No consent
- **WHEN** analytics consent is denied
- **THEN** the measurement still sets no cookie and writes no browser storage

### Requirement: Lab performance gate before release
Before a theme release, an automated lab run SHALL pass on 3 product URLs (one simple product, one with combinations, one unavailable). It uses mobile emulation, simulated slow-4G throttling and 4× CPU slowdown, and takes the median of 5 runs per URL. Limits: LCP ≤ 2500 ms, CLS ≤ 0.1, TBT ≤ 200 ms.

#### Scenario: Passing release
- **WHEN** the lab run is executed against the release candidate
- **THEN** for each of the 3 URLs the median LCP is at most 2500 ms, median CLS at most 0.1 and median TBT at most 200 ms

#### Scenario: Regression blocks release
- **WHEN** any median exceeds its limit
- **THEN** the run reports failure with the URL and the metric, and the release is not deployed
