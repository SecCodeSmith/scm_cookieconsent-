# Proposal

## Why

Google Ads reported 25.3 conversions from 120 Shopping clicks on 2026-11-18, including 10 in one hour from 7 clicks. No search term had a conversion attributed, so these are not purchases of injections costing several hundred PLN. Until a conversion means one paid order, cost per order is unknown and bidding cannot be tuned. The 2026-11-02 "fix" (commit `b7ce1d8`, Ads conversion support in `scm_cookieconsent`) did not solve it. Separately, 105 of 120 ad clicks (87 %) come from phones, so the mobile product page decides whether paid traffic converts.

The repository shows the following about measurement today, in `scm_cookieconsent` 1.8.0 on `master`:

- `scm_cookieconsent` already pushes every e-commerce event:
  - `views/js/scm_ecommerce.js` pushes the list, product, cart and checkout events.
  - `views/templates/hook/ecommerce_purchase.tpl` pushes `purchase`.
  - In direct mode, `gcm_bootstrap.src.js` also sends the Ads `conversion`.
- The only guard against a repeated `purchase` is a per-tab `sessionStorage` key (`ecommerce_purchase.tpl:20-24`). A new tab, a second device, the e-mail link back to the confirmation page, or a browser where storage throws all emit the purchase again. There is no server-side guard.
- `purchase` is emitted for every order whose confirmation page renders. Neither order state nor payment is checked (`hookDisplayOrderConfirmation`, `scm_cookieconsent.php:1602-1614`), so an unpaid Tpay order counts the same as a paid one.
- `value` is `total_paid_tax_incl`, which includes VAT and shipping (`scm_cookieconsent.php:1656-1662`).
- The repository cannot show which Google Ads conversion actions are primary, what the GTM container holds, or how counting is set. The cause is therefore not confirmed. The change starts with an audit and fixes every candidate cause, not one assumed cause.

## What Changes

`scm_cookieconsent` stays the single owner of every e-commerce `dataLayer` event. No new module is created. This change builds on the in-flight `add-ga4-friction-and-engagement-insights` (1.9.0, another branch) and ships as `scm_cookieconsent` 2.0.0.

- **Exactly one `purchase` per order.** A server-side ledger table keyed on `id_order` claims the emission atomically, so reloads, other devices and concurrent requests cannot emit it twice. This replaces the `sessionStorage` guard.
- **No `purchase` for failed orders.** Orders whose current state is in a configurable block list (by default payment error, cancelled and refunded) are recorded as *held* and not emitted. Orders still awaiting payment are emitted, because Tpay sends the buyer back before it confirms the payment (2.0.1, design D17).
- **No re-emission across the upgrade.** Orders created before the upgrade or install time are never emitted, because the old code already counted them.
- **`purchase` payload:**
  - `transaction_id` = order reference;
  - `value` computed by a configurable basis. New installs default to net product value after discounts, without VAT and shipping. Upgraded installs keep today's gross value until an employee switches. See design.md D3.
  - `currency`, `tax`, `shipping`, `coupon` and line `items`.
- **Enhanced-conversion user data.** SHA-256 hashes of e-mail and phone are added only when the module's own consent state has `ad_user_data` granted, checked on the server and again in the browser.
- **Funnel events keep their own names.** `view_item`, `add_to_cart` and `begin_checkout` keep their names, so only `purchase` can be wired as a primary conversion.
  - `add_to_cart` fires only after a successful cart update.
  - `begin_checkout` fires once per cart, decided on the server.
- **Diagnostic mode.** The module logs what it would emit and emits nothing.
- **Reconciliation tab** on the module's configuration page. For a date range it compares orders with emitted purchases. It lists each paid order with no emission and the reason: *held at view time* or *confirmation never viewed*.
- **No new scripts or cookies for tracking.** The conversion path adds no Google script beyond the existing GTM/gtag loader, and no cookie or browser storage. The direct-mode Ads `conversion` stays for stores that use it. It now fires only for a claimed, paid order.
- **BREAKING (`scm_cookieconsent` 2.0.0).** `purchase` and the module's Ads `conversion` are no longer sent in three cases: for unpaid states, on repeat views of the confirmation page, and for orders created before the upgrade. Stores whose reports relied on that inflated count will see lower numbers from the upgrade date.
- **BREAKING (GTM container and Google Ads account).** The existing conversion tags and triggers in GTM and the current primary conversion actions in Google Ads are removed or demoted. The Ads conversion tag is rebuilt on the `purchase` `dataLayer` event, and `purchase` becomes the only primary conversion.
- **Mobile product page (theme `child_hummingbird`):**
  - At 360×640, name, price, availability and the add-to-cart button are visible without scrolling.
  - Below 768 px, a sticky bottom bar with price and add-to-cart is shown only while the main button is out of view. It has an unavailable state.
  - Add to cart works without a reload, and errors are shown where the visitor is looking.
  - Touch targets are at least 48×48 CSS px, and the quantity field opens a numeric keypad.
  - Performance budget at the 75th percentile of real phone visits: LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms. It is measured in the field and checked in an automated lab run before each release.

## Capabilities

### New Capabilities

- `conversion-tracking`: the store's e-commerce `dataLayer` events and how they are counted. Covers single ownership, names and payloads, purchase de-duplication and order-state gating, the value basis, consent-gated user data, the no-new-scripts/no-cookies rule, diagnostic mode, and orders-versus-emissions reconciliation.
- `mobile-product-page`: layout and behaviour of the product page on phones. Covers what is visible without scrolling, the sticky purchase bar, add to cart without a reload and its error path, the unavailable state, touch-target size, the quantity keypad, and the measured Core Web Vitals budget.

### Modified Capabilities

_None._ `openspec/specs/` is empty. The in-progress changes `add-google-ads-conversion-tracking` (specs `google-ads-conversion-tracking`, `google-tag-integration`) and `complete-ga4-ecommerce-measurement` (spec `ga4-ecommerce-events`) are not archived, so they are not main specs yet. This change supersedes their requirements on purchase de-duplication, the purchase payload value, and when the Ads conversion fires. tasks.md (Workflow follow-up) lists the archive order and the MODIFIED deltas to add once they are archived.

## Impact

- **`scm_cookieconsent` (2.0.0, after 1.9.0 is merged to `master`):**
  - PHP: `hookDisplayOrderConfirmation`, payload builder, install/upgrade, a new ledger table and a cart-event table, new `SCM_COOKIE_` settings, a PHP consent reader.
  - `views/templates/hook/ecommerce_purchase.tpl` (the `sessionStorage` guard is removed).
  - `views/js/scm_ecommerce.js`: success-only `add_to_cart`, diagnostic mode, client consent gate for `user_data`.
  - `gcm_bootstrap.src.js` and its minified copy.
  - `configure.tpl`: a Conversions tab and a Reconciliation tab.
  - `upgrade/upgrade-2.0.0.php`, PHPUnit, `tests/unit`, e2e specs.
  - The same files are being edited by the 1.9.0 change, so this work starts only after that merge, on its own branch.
- **Theme `child_hummingbird`.** The source is not in this workspace and must be brought under version control first. Changes: product templates, SCSS, the sticky-bar script, and a field Web Vitals reporter (pinned `web-vitals` package).
- **GTM container and Google Ads.** Tags, triggers and conversion actions are rebuilt and reconfigured after a recorded baseline export. This is account work outside the code.
- **GA4 and Ads revenue.** Reported revenue for scmedical.pl changes from gross to net on the cutover date, which needs an annotation.
- **Privacy.** No new third party and no new front-office endpoint. Hashed e-mail and phone reach `dataLayer` only under `ad_user_data` consent. Logs never hold personal data.
- **Out of scope:** campaign structure, bids and negative keywords; the product feed and Merchant Center; hialumed.pl; server-side measurement (Measurement Protocol, server-side GTM, offline conversion import).
