# Design

## Context

See proposal.md (Why) for the motivation. This section records what the repository and the workspace established, and says where something could not be established.

**Measurement today: `scm_cookieconsent` 1.8.0, `master` at `f6c76f3`**

- **Head bootstrap.** `views/js/src/gcm_bootstrap.src.js` is printed inline and first in `<head>`, and its minified copy lives in `views/templates/hook/gcm_bootstrap.tpl`.
  - It pushes the Consent Mode v2 default.
  - It loads the GTM container (`SCM_COOKIE_GTM_ID`), or `gtag.js` when there is no GTM.
  - It routes events through `window.SCM_GCM.track()` / `purchase()` / `event()`. In GTM mode these are `dataLayer` object pairs; in direct mode they are `gtag()` calls.
  - `dispatchPurchase` also sends the Ads `conversion` when `mode.ads === 'gtag'` (`:150-156`).
- **E-commerce events** come from `views/js/scm_ecommerce.js`. `purchase` comes from `views/templates/hook/ecommerce_purchase.tpl`, rendered by `hookDisplayOrderConfirmation`.
  - The purchase de-dup is `sessionStorage` only (`ecommerce_purchase.tpl:20-24`).
  - There is no order-state check (`scm_cookieconsent.php:1602-1614`).
  - `value` = `total_paid_tax_incl` and `transaction_id` = `reference` (`:1656-1662`).
  - No `user_data` exists. e2e `04-account.spec.js` asserts that none is emitted today.
- **Consent state.**
  - It is stored in the cookie `scm_consent` (URL-encoded JSON `{<category id>: bool, __ts}`) with a `localStorage` mirror.
  - JS reads it through `window.SCM_Consent.status().signals` (`scm_cookieconsent.js:327-352`).
  - The category→signal mapping is in table `scm_cookie_categories.gtm_event`. `ad_user_data` belongs to the Marketing category by default.
  - No PHP code reads consent.
- **Module conventions.**
  - Config prefix `SCM_COOKIE_` through `Configuration::updateValue`. Keys are seeded in `installConfig()`, deleted in `uninstallConfig()` and read through `getAllConfig()`.
  - The admin UI is a custom tabbed `configure.tpl` with one POST form per tab (`submitScm*`); there is no HelperForm.
  - Lists are stored comma-separated.
  - Tables are `scm_cookie_*` and are created in `install()`.
  - Upgrades live in `upgrade/upgrade-X.Y.Z.php`, which seed keys only when `Configuration::get()` returns `false`.
  - Front-office JS is ES5 with no dependencies.
- **In-flight work on the same files.**
  - Changes `add-google-ads-conversion-tracking` (17/18 tasks) and `complete-ga4-ecommerce-measurement` (29/30 tasks) are not archived. Only their manual staging checks are open.
  - Another agent is building `add-ga4-friction-and-engagement-insights` (1.9.0) on `feat/ga4-friction-engagement`.
    - It edits `gcm_bootstrap.src.js` (it adds `SCM_GCM.granted()` / `onConsent()`), `scm_ecommerce.js` (`window.SCM_ECOM`), `scm_cookieconsent.php` and `configure.tpl`.
    - It adds `tests/unit` (`node --test` + jsdom) and claims `upgrade-1.9.0.php`.
- **Tests and CI.** Playwright e2e runs on a WSL Docker stack (`prestashop/prestashop:8.1-apache`, `mariadb:11`). CI only runs php -l on 7.4 and 8.3 and builds the zip.

**Live store.** The only production artefact in the workspace is the saved scmedical.pl home page of 2026-06-16.
- **Theme.** The active theme directory is `child_hummingbird`, and its source is not in the workspace. `RORO/child_child_hummingbird` is a 7-file stub whose parent is `child_hummingbird`; it holds only SCMedical brand CSS. `RORO/mytheme` is the hialumed.pl theme (`Hialumed_pl`, PS `~9.2.0`, Bootstrap 5.3.3), built on the same Hummingbird skeleton. It is used below only as evidence of how the skeleton's markup looks, not of how scmedical.pl's looks.
- **Scripts and markup.** The page loads a GTM container, a `gtag/js` script, the Meta Pixel and `scm_consent`. The cart markup carries `data-button-action="add-to-cart"` and `ps_shoppingcart`.
- **Tpay.** The Tpay module is named `tpay` and exposes `module/tpay/error`.
- **Unknown.** The production PrestaShop version cannot be determined (see Open Questions).

**Hummingbird skeleton product page, as observed in `mytheme`**
- Below the `lg` breakpoint the gallery comes before the name, price and add-to-cart.
- The first image has `fetchpriority="high"` and width/height set.
- The quantity field is `type="text" inputmode="numeric" pattern="[0-9]+"`. The buttons are about 38 px tall (Bootstrap defaults).
- The add-to-cart button submits `form#add-to-cart-or-refresh` and carries `data-button-action="add-to-cart"`. The theme JS has no submit handler, so whether the add is asynchronous depends on PrestaShop core front JS. That is not verified for scmedical.pl.
- There is no sticky bar and no Web Vitals tooling.

## Goals / Non-Goals

**Goals:**
- After cutover, Google Ads primary conversions per day equal paid orders per day that reached the confirmation page, minus tag blockers. The reconciliation tab makes every difference explainable.
- No event other than `purchase` can be counted as a primary conversion: names are distinct and only `purchase` is wired to the Ads conversion tag.
- Other stores using `scm_cookieconsent` keep their value basis and their tag mode across the upgrade. The only change they see is that unpaid and repeated purchases are no longer sent.
- The change and the in-flight 1.9.0 work never edit the same file at the same time.
- The product page meets the spec on the real theme, verified by automated checks on the Docker stack.

**Non-Goals:**
- A separate tracking module, or moving events between modules (owner decision, 2026-11-18).
- Delivery guarantees beyond the browser. A purchase whose page never runs GTM (blocker, closed tab) is not recovered here (see D11).
- Margin or profit-based conversion values (see D3).
- Changes to the consent banner or consent categories.

## Decisions

### D1: `scm_cookieconsent` stays the single owner of the e-commerce events
The owner decided against a separate module. All ten events stay where they are, and this change hardens them in place.

- **Purchase.** It gets a server ledger, an order-state gate, an emission start time, a value basis and consent-gated `user_data`.
- **`add_to_cart`.** It is emitted on confirmed success only.
- **`begin_checkout`.** It is claimed once per cart on the server.
- **All events.** They get a diagnostic mode.
- **Shared code.** The routing (`SCM_GCM.track()` / `purchase()`), the item builders (`buildGa4Item()`, `mapItem()`) and `window.SCM_ECOM` are reused unchanged. The 1.9.0 friction and engagement events keep working without coordination beyond sequencing (D15).

Alternatives rejected:
- *A new `scm_tracking` module.* Rejected by the owner. It would also have needed a cross-module consent bridge and a move of code the other agent is extending, with a double-emission risk during the move.
- *A GTM-only fix (Ads "count: one" + `transaction_id`).* Necessary and in tasks, but not sufficient: it does not stop unpaid Tpay orders and cannot explain gaps.

### D2: Purchase ledger with an atomic claim at render time
New table `PREFIX_scm_cookie_purchase`, engine `_MYSQL_ENGINE_`, created in `install()` and in `upgrade-2.0.0.php`:

| column | type | meaning |
|---|---|---|
| `id_order` | INT UNSIGNED PK | the order |
| `order_reference` | VARCHAR(32) | for the reconciliation tab |
| `first_view_at` | DATETIME | first confirmation render |
| `first_view_state` | INT UNSIGNED | `current_state` at first render |
| `last_view_at` | DATETIME | latest render |
| `emitted_at` | DATETIME NULL | set once |
| `emitted_state` | INT UNSIGNED NULL | state at emission |
| `value_basis` | VARCHAR(16) NULL | basis used |
| `value` | DECIMAL(20,6) NULL | value emitted |
| `diagnostic_at` | DATETIME NULL | last diagnostic render |

`hookDisplayOrderConfirmation` runs only inside the core order-confirmation controller, which already checks cart, order and secure key. It takes no order ID from request input. Steps:

1. Insert the row with `INSERT IGNORE` (ID, reference, now, current state), then update `last_view_at`.
2. Return nothing if any of the following holds:
   - `date_add` < `SCM_COOKIE_EMIT_FROM`;
   - the state is not in `SCM_COOKIE_PURCHASE_STATES`;
   - diagnostic mode is on. In that case set `diagnostic_at` and write the log line.
3. Run `UPDATE … SET emitted_at = NOW(), emitted_state = ?, value_basis = ?, value = ? WHERE id_order = ? AND emitted_at IS NULL`. Only when `Db::Affected_Rows() === 1` is the purchase template rendered.

InnoDB row locking serialises the conditional UPDATE, so of two concurrent renders the second matches 0 rows.

The claim is taken just before the markup is returned, so a failure after the claim loses one purchase and never duplicates it. Undercounting is the safe direction for bidding. `ecommerce_purchase.tpl` drops its `sessionStorage` guard and keeps the single `SCM_GCM.purchase(p)` call. Because `dispatchPurchase` is the only caller of the direct Ads `conversion`, that conversion inherits the claim.

`begin_checkout` uses the same pattern in `PREFIX_scm_cookie_cart_event` (`id_cart`, `event`, `claimed_at`, PK on `id_cart, event`).
- The checkout page event is put into the page data only when the claim wins.
- Rows older than 30 days are purged at most once a day. The purge is triggered from the same code path and throttled by a config timestamp.

Alternatives rejected:
- *Keep `sessionStorage`.* It is the current defect, and the request forbids it.
- *Rely on Google's de-dup by `transaction_id`.* It works only within one Ads conversion action, does not stop GA4-imported or funnel actions, and is invisible to us.
- *A browser acknowledgement beacon.* It needs a new public front endpoint and is deferred to D11's follow-up.
- *`SELECT` then `INSERT`.* It races.

### D3: `value` is net product value after discounts for new installs; upgrades keep gross
**I agree with your lean, with refinements.**

`SCM_COOKIE_VALUE_BASIS` takes one of two values:

- **`net_products`.**
  - `value` = `total_products` (tax excl.) minus non-shipping discounts (tax excl.), clamped at 0 and rounded to 2 decimals.
  - Non-shipping discounts = `total_discounts_tax_excl` minus `total_shipping_tax_excl` when any applied cart rule has `free_shipping`, and minus nothing otherwise.
  - `shipping` = `total_shipping_tax_excl`, or 0 when free shipping applied.
  - `tax` = `total_paid_tax_incl − total_paid_tax_excl`.
  - Item `price` = `unit_price_tax_excl`.
- **`gross_total`.** Today's figure: `total_paid_tax_incl`, with prices including tax.

Why net:
- VAT is not the store's money, and shipping is mostly a pass-through cost.
- With a gross value, ROAS is inflated by VAT plus shipping on every order. That skew matters most for thin-margin, high-ticket products.
- `tax` and `shipping` stay as separate fields, so gross can be rebuilt in GA4.

Why upgrades keep gross: `scm_cookieconsent` is used by other stores. Silently switching their revenue to net on an upgrade would break their reporting without notice. Upgrades therefore seed `gross_total` and show a notice, new installs get `net_products`, and scmedical.pl switches during its cutover (task 14.1).

Thin margins: net revenue still overstates profit, so the bidding target must carry the margin. On a net-value basis, break-even ROAS = `1 / gross margin %`. At a 12 % margin, for example, 100 PLN of clicks must return 833 PLN of net value. Any tROAS target has to come from that calculation; it is in tasks as account work.

**Against a margin basis in this change:**
- It needs a cost price on every product, and whether `wholesale_price` is maintained is unknown.
- It would publish your margin in the browser `dataLayer`, readable by the buyer and by every third-party script on the page (Meta Pixel, Clarity from 1.9.0).
- Google supports profit bidding properly through server-side mechanisms, which are out of scope.

Only two bases are offered, because every switch breaks the ROAS time series and needs an annotation.

### D4: Purchase states and the emission start time
*Superseded by D17 in 2.0.1: the list now names the states that block the purchase.*
`SCM_COOKIE_PURCHASE_BLOCKED_STATES` is a comma-separated list of `id_order_state`, edited with one checkbox per `OrderState::getOrderStates()` entry on a new **Conversions** tab of `configure.tpl`.
- Install and upgrade seed it with `PS_OS_ERROR`, `PS_OS_CANCELED` and `PS_OS_REFUND`.
- The tab shows a warning until an employee has saved the list once. Tpay installs its own states, and their IDs are not in the repo, so a Tpay error state must be ticked by hand.
- The state is read from `Order::current_state` at render time.

`SCM_COOKIE_EMIT_FROM` (datetime) is set to the current time by `install()` and by `upgrade-2.0.0.php`, so stores keep emitting without a manual go-live step and old orders are never sent again.
- The Conversions tab can move it to a later time, which scmedical.pl uses at cutover so the new GTM version and the module switch together.
- It cannot be cleared.

### D5: Consent is read by the module itself, gated twice
A new private PHP method `readConsentSignals(): array` (signal => bool) parses the `scm_consent` cookie with strict JSON decoding; any failure counts as "no decision". It maps granted categories to their signals by OR, with required categories always granted, mirroring JS `getStatus()`. Both read the same `scm_cookie_categories` table, so they cannot drift. A golden test pins PHP and JS to the same results.

- **Server gate.** `user_data` is computed and printed only when `ad_user_data` is true at render time.
- **Client gate.** Just before the push, the purchase template checks `SCM_GCM.granted('ad_user_data')` (added by 1.9.0), falling back to `SCM_Consent.status().signals.ad_user_data`, and deletes `user_data` when it is not granted.
- **Hashing on the server.**
  - E-mail: SHA-256 hex of the trimmed, lower-cased address. For `gmail.com`/`googlemail.com`, dots are removed from the local part, per Google's normalisation guide.
  - Phone: the invoice-address phone in E.164, with `+48` added for 9-digit numbers.
  - Field names are `sha256_email_address` and `sha256_phone_number`. GTM's User-Provided Data variable reads them; in direct mode they are sent with `gtag('set', 'user_data', …)` just before the conversion.
- **Trusting a client cookie.** The cookie is client-controlled, but it only states the visitor's own consent about their own data, so trusting it is correct.

Alternatives rejected:
- *Always print the hashes and let JS decide.* That is processing personal data for advertising before consent.
- *Plain-text e-mail for GTM to hash.* Every script on the page could read it.

### D6: Front-office changes
- **Purchase.** The template prints the payload as a JSON data island (`type="application/json"`, encoded with `JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT`). A short inline caller reads it and calls `SCM_GCM.purchase(p)`. Routing, the GTM/direct modes and the queue are unchanged.
- **`add_to_cart`** in `scm_ecommerce.js` is pushed only from `updateCart` when the response reports success (`resp.success === true` and no `hasError`). A `handleError` pushes nothing. The 1.9.0 friction events listen to the same failure, which is complementary.
- **`begin_checkout`** comes from the server page data only when the D2 cart claim wins.
- **Other events.** Their names and payloads are unchanged.

### D7: Diagnostic mode
`SCM_COOKIE_TRACKING_DIAGNOSTIC` (0/1) is passed to the bootstrap as `config.trackingDiagnostic`.
- **Client.** `dispatchTrack` and `dispatchPurchase` skip the push and the Ads conversion. Instead they append `{name, params}` to `window.scmTrackingDiagnostic` and call `console.info`.
- **Server.** The purchase is logged with `PrestaShopLogger::addLog('scm_cookieconsent: diagnostic purchase …', 1, null, 'scm_cookieconsent', id_order, true)`. The entry carries ID, reference, basis, value and "user_data: would include/would omit", never the data itself.
- **Ledger.** `diagnostic_at` is set and `emitted_at` stays NULL.

### D8: Reconciliation tab
This is a new **Reconciliation** tab in `configure.tpl`. Using the module's own page keeps the module free of admin controllers and puts access control on the core `AdminModules` configure permission and token.
- **Input.** The tab is filtered by a GET form. Dates must be `YYYY-MM-DD`, `end >= start`, with at most 366 days.
- **Query.** It joins `orders` (with `date_add >= SCM_COOKIE_EMIT_FROM`) LEFT JOIN the ledger and is read-only.
- **Buckets:**
  - *emitted*;
  - *held at view time*: a row exists and `emitted_at` is NULL;
  - *confirmation never viewed*: no row exists;
  - *emitted, no longer in a purchase state*: refunded or cancelled after emission.
- **Values.** Missing orders show the value the current basis would give; emitted orders show the stored value.
- **Output.** It is escaped in Smarty. There is no CSV export in this change.

### D9: The sticky bar belongs in the theme, not in a module
The bar is presentation. It is tied to the theme's product markup, breakpoints, z-index scale (sticky header, toasts) and design tokens, and it must survive the theme re-rendering the add-to-cart block on `updatedProduct`. Its button calls `click()` on the main `[data-button-action="add-to-cart"]` button, so there is one add path, one request, and one `add_to_cart` pushed by `scm_cookieconsent`.

Implementation details:
- **Markup.** The bar is server-rendered in `product.tpl` with `hidden`, so it causes no CLS.
- **Visibility.** An `IntersectionObserver` on the main button, re-bound after `updatedProduct`, toggles the bar below 768 px using `matchMedia`.
- **Space.** `body.page-product` reserves `padding-bottom` equal to the bar's height from first paint below 768 px.
- **Errors.** The bar has its own `role="alert"` slot.

Alternatives rejected:
- *A module rendered via `displayFooterProduct`.* It would duplicate the theme's markup and tokens and break when the theme re-renders blocks. Its only benefit, reuse on hialumed.pl, is out of scope, and that store uses a different theme.
- *`position: sticky` on the real block.* It only sticks within its container and cannot hide while the main button is in view.
- *Putting it in `scm_cookieconsent`.* A consent module must not own product-page UI.

### D10: Above-the-fold layout at 360×640
The saved page's `scroll-padding-top: 116px` suggests a 116 px sticky header. This must be measured on the real theme.

Space budget, if that holds:
- The viewport leaves 524 px below the header.
- Name (2 lines, about 56 px), price (about 36), availability (about 24), button (48) and gaps (about 48) need about 212 px.
- That leaves the gallery at most about 300 px.

Chosen layout:
- The gallery is capped at `max-height: 45svh` (288 px at 640) with `object-fit: contain`. It stays first, because recognising the product matters for branded injections.
- Fallback, if the measurement fails: below `md`, move name and price before the gallery with CSS `order`.
- The first image keeps `fetchpriority="high"` and its dimensions, and `sizes` is corrected to the real column widths.

Touch targets and the quantity field:
- A product-scoped SCSS override sets `min-height: 48px` and `min-width: 48px` on the purchase-area controls.
- The quantity field `pattern` becomes `[0-9]*`.

### D11: Customers who pay at Tpay and never return: measure first, then act by rate
The ledger measures this without extra code.
- **Orders that never came back.** Orders now in a purchase state with no ledger row (bucket *never viewed*).
- **Orders that came back too early.** Orders with a held row and no emission came back before Tpay's notification marked them paid (bucket *held*).

The rate is r = (never viewed + held) / (orders in purchase states), over the first 14 days after cutover. It needs at least 30 paid orders; if there are fewer, the window is extended.

| r | Action |
|---|---|
| < 5 % | Accept it as a known undercount and document it. |
| 5–15 %, mostly *held* | New change. The confirmation page of a held order polls a read-only state endpoint every 5 s for up to 2 min and emits through the same claim. The endpoint checks ownership (secure key and customer) and is rate-limited. It needs a red team, so it is not built speculatively now. |
| 5–15 %, mostly *never viewed* | Check Tpay's return settings first: automatic redirect, and the return URL pointing to `order-confirmation`. Then re-measure. |
| > 15 % | Client-side code cannot recover these. A separate change for server-side delivery would be needed: Ads click-conversion import with a stored `gclid`, or server-side GTM. That is out of scope. |

### D12: Add to cart without a reload and its error path
The theme does not write its own request. Hummingbird relies on PrestaShop core front JS for `[data-button-action="add-to-cart"]`. Core emits `updateCart` on success and `handleError` (`eventType: 'addProductToCart'`) on failure. This is assumed from the skeleton and verified by the first theme e2e task.

The theme adds:
- **Pending state.** The buttons are disabled and `aria-busy` is set while the request runs.
- **Inline error.** A `role="alert"` message from `handleError` or `resp.hasError` appears next to the button that was used. It shows the store's message, or generic copy for HTTP and network errors.
- **Timeout.** A 10 s guard re-enables the button and shows the error if no event arrives.
- **No-JS fallback.** The normal form submit still works.

If e2e shows that the current theme reloads, the theme binds to core's add-to-cart path rather than writing a new `fetch` client. That keeps `updateCart` as the single success signal that `scm_ecommerce.js` relies on.

### D13: Core Web Vitals in the field, gated in the lab
**Field measurement.**
- The theme bundles `web-vitals` on product pages only, pinned to an exact version published at least 14 days earlier.
- `onLCP`, `onCLS` and `onINP` push `{event:'web_vitals', metric_name, metric_value, metric_rating, metric_id, page_type:'product', device_class}`. `device_class` is `phone` below 768 px with a coarse pointer.
- A GA4 event tag in GTM sends them under Consent Mode.
- This is not an e-commerce event, so it is outside D1's ownership rule.

**p75.**
- CrUX first: PageSpeed Insights or the CrUX API, form factor PHONE.
- Otherwise the GA4 BigQuery export with `APPROX_QUANTILES` over 28 days, with at least 200 visits per metric. The query is committed under `docs/`.

**Lab gate.** Lighthouse CI (`@lhci/cli`, pinned) runs on the WSL Docker stack with fixture products: mobile preset, 5 runs, median assertions. TBT stands in for INP in the lab.

### D14: Versions and tests
**Versions.** `scm_cookieconsent` goes to 2.0.0 after 1.9.0. `upgrade-2.0.0.php` does the following:
- creates both tables;
- seeds `SCM_COOKIE_PURCHASE_STATES`, `SCM_COOKIE_VALUE_BASIS=gross_total`, `SCM_COOKIE_TRACKING_DIAGNOSTIC=0` and `SCM_COOKIE_EMIT_FROM=now`, each only when absent;
- returns `true`.

`installConfig()` seeds the same keys with `net_products`. `uninstallConfig()` and `dropTable()` remove them, following the existing uninstall behaviour. `ps_versions_compliancy` stays as it is.

**Tests.**
- **PHPUnit** (new for this module, pinned dev dependency, excluded from the zip like `tests/`):
  - payload golden fixtures: plain, discounted, free shipping, gross, discount above products;
  - hashing vectors;
  - the state gate;
  - consent parsing, pinned against JS `getStatus()` results.
- **Claim integration test** against MariaDB in Docker: two connections race.
- **`tests/unit`** (the 1.9.0 `node --test` + jsdom loader): success-only `add_to_cart`, the diagnostic path, the client `user_data` gate.
- **Playwright e2e:**
  - reload, a second browser context, two parallel requests (`Promise.all`);
  - a state change followed by a reload;
  - the storage/cookie audit;
  - every `mobile-product-page` scenario at 360×640 and 768×1024.
- The existing assertion in `04-account.spec.js` (no user data in account events) stays valid. `user_data` appears only on `purchase` and only under consent.

### D15: Coordination with the in-flight 1.9.0 change
The 1.9.0 change edits `scm_cookieconsent.php`, `configure.tpl`, `gcm_bootstrap.src.js`/`.tpl` and `scm_ecommerce.js`, and owns `tests/unit/support/load.js`. This change edits the same files. Rules:
1. No code task in groups 2–8 starts before 1.9.0 is merged to `master`. The work runs on its own branch from that merge.
2. The theme (groups 9–11) and the account audit (group 1) have no file overlap and can start now.
3. The test loader contract of 1.9.0 (`contract.md`) is reused as is. Any extension, such as a `trackingDiagnostic` option, goes through the team leader.
4. This change uses `SCM_GCM.granted()` from 1.9.0 and does not redefine it.

### D16: Integration with the live consent-mode-basic 1.9.0 (team leader, 2026-11-19)
Two branches were numbered 1.9.0: `openspec/consent-mode-basic` (PR #1, a18be76, **live on the shop**) and `feat/ga4-friction-engagement` (38f83ce, never released). Both are merged into this 2.0.0 branch.
1. **Upgrade numbering.** `upgrade-1.9.0.php` is PR #1's file, unchanged, because it has already run on the live shop. The friction branch's 1.9.0 steps (register `actionNewsletterRegistrationAfter`, add an empty `SCM_COOKIE_CLARITY_ID`) move into `upgrade-2.0.0.php`, because PrestaShop never runs a second 1.9.0 script on a shop that is already at 1.9.0. Both steps are idempotent. The e2e upgrade chain is 1.7.0 → 1.8.0 → 1.9.0 (a18be76) → 2.0.0.
2. **Head bootstrap.** PR #1's consent-mode-basic loader (no optional request before a grant, an in-page queue, delivery-time guards) is the base. The friction branch's additions are layered on top unchanged: `granted()`, `onConsent()`, the Clarity state machine (applied before the consent `update`), and isolated Meta and Clarity sinks.
3. **Purchase once per order.** PR #1 guarded the purchase in `sessionStorage` at delivery, so a buyer who reloaded the confirmation page before any consent choice could still be counted after a late grant. This change requires server-side de-duplication with no browser storage. The ledger wins: the order is claimed when the confirmation page first renders. The live spec requirement "Once-only guards are recorded at delivery" is modified accordingly (`specs/consent-gated-tag-loading`).
   - **Why nothing is lost in practice:** PR #1's first-visit banner is a modal, so a buyer cannot click through checkout without a choice. A buyer who granted gets the purchase once. A buyer who rejected gets none, which is correct under basic mode.
   - **Residual case:** the consent cookie expires or is deleted during checkout. The purchase is then held, and is lost if no grant follows on that page. It can only undercount, the reconciliation view shows it as an order without emission, and it is covered by the first risk below.
   - **Test change:** the second half of PR #1's `06-consent-basic` test cleared the choice and the guard of an order that was already delivered, and expected a second delivery. It now expects none.

### D17: Block list instead of allow list (team leader, 2026-11-20, 2.0.1)
**Incident.** 2.0.0 went live on scmedical.pl on the evening of 2026-11-19. On 2026-11-20 Google Ads reported almost no conversions. 2.0.0 emitted `purchase` only for orders whose state at the first confirmation render was in a list of paid states. Tpay sends the buyer back before its payment notification marks the order paid, so the order was held and the buyer never reloaded the page. Bank-wire and cash-on-delivery orders are always unpaid at that point. The e2e suite did not catch it: `03-checkout` added the bank-wire state to the list as an approved setup change, and the consent-mode-basic journey tests that failed with "no purchase" were read as merge fallout.

**Decision.** The list is inverted. `SCM_COOKIE_PURCHASE_BLOCKED_STATES` names the states that block the purchase: by default `PS_OS_ERROR`, `PS_OS_CANCELED` and `PS_OS_REFUND`. Every other state emits, once per order through the ledger. An empty list blocks nothing. The reviewed flag becomes `SCM_COOKIE_PURCHASE_BLOCKED_SAVED`.
- The only state knowable at render time is the state before the notification, so an allow list of paid states cannot work with a redirect-first operator. A block list keeps the part of the guard that is decidable: an order that is already failed or cancelled is not counted.
- *Alternative rejected:* add the awaiting states to the allow list. Tpay's state IDs are not in the repo, and every new payment module would silently lose conversions again.
- *Alternative rejected for now:* emit from the payment notification on the server. That is server-side measurement, which is out of scope.

**Migration.** `upgrade-2.0.1.php` seeds the block list and its flag when missing and deletes `SCM_COOKIE_PURCHASE_STATES` and `SCM_COOKIE_PURCHASE_STATES_SAVED`. It does not convert the old allow list: its complement would block the awaiting states again. `upgrade-2.0.0.php` no longer writes any state key. Ledger rows and `EMIT_FROM` are kept, so orders held under 2.0.0 emit if their confirmation page is rendered again.

**Lost conversions.** Orders held on 2026-11-19 and 2026-11-20 cannot be sent from the browser later. They are listed by the ledger (`emitted_at` empty).

**Tests.** `03-checkout` loses its setup change: a bank-wire order with the default list must emit. `09-payment-guard` covers return before the payment notification, failed and cancelled orders, a held order that is paid later, and an empty list. `01-upgrade` adds the step from the shipped 2.0.0 (6263eaa) to 2.0.1.

## Risks / Trade-offs

- [The claim is taken but the browser never delivers it (blocker, tab closed before GTM loads, JS error)] → It can only undercount, never duplicate. Compare emitted purchases with Ads conversions daily for 14 days. A persistent gap above 10 % triggers D11's server-side follow-up.
- [Tpay's notification arrives after the redirect, so paid orders are held] → Happened in production with the 2.0.0 allow list (D17). Fixed in 2.0.1: awaiting-payment states are not blocked.
- [An order that is awaiting payment at render time later fails] → It is counted once. Accepted: Ads de-duplicates on `transaction_id`, and the reconciliation shows emitted orders that end in an error state.
- [Other stores see fewer purchases after upgrading] → This is intended: they no longer count unpaid orders and repeats. The README and changelog mark it BREAKING. Their value basis and tag mode do not change.
- [Old code and the new GTM tags overlap during cutover, so double counting] → Upgrade with `EMIT_FROM` moved to the planned cutover time. Publish the GTM version at that time. Verify a single `purchase` in GTM Preview. Orders from before the cutover are never emitted.
- [GA4 and Ads revenue change from gross to net at cutover (scmedical.pl only)] → Annotate both with the date and recalibrate any tROAS target from the margin (D3).
- [The GTM rebuild breaks other tags (Meta Pixel, GA4 page views)] → Export the container version first, build in a workspace, verify in Preview, and roll back by republishing the export.
- [A merge conflict with the 1.9.0 branch] → Sequencing per D15. This branch is created only from `master` after the merge.
- [The theme source is not under version control] → The first theme task imports `child_hummingbird` from production into git and diffs it against the saved page.
- [The consent banner covers the purchase area on a first visit, and most Ads visitors are first-time] → The spec measures with consent already stored. The banner's phone layout is an Open Question.
- [A full-page cache serves the confirmation page] → Core does not cache `order-confirmation`. The audit checks any cache module's exclusions, and e2e checks a second render.
- [The order state changes from paid to an error state between the state check and the claim in the same request (review finding 7)] → Accepted residual risk. The window is one request, paid-then-error transitions are rare, and Google Ads de-duplicates on `transaction_id`. Revisit if the reconciliation tab shows emitted orders that end in an error state.
- [A client-forged consent cookie] → It affects only the visitor's own data, so the risk is accepted.
- [Lab results on Docker differ from production] → The lab is a regression gate only. Pass or fail is decided by field p75.

## Migration Plan

1. **Baseline (no code).**
   - Export the GTM container version.
   - Record the Google Ads conversion actions: primary or secondary, source, counting, value.
   - Record the production module settings: GTM ID, Ads ID, label, force-direct.
   - Record 14 days of orders against Ads conversions.
2. **Prepare (after 1.9.0 is live).** Build and test 2.0.0 on the Docker stack. In a GTM workspace, prepare:
   - the GA4 e-commerce tags;
   - the Ads conversion tag on `purchase` (transaction ID, value, currency, user-provided data);
   - removal of the old conversion tags.
3. **Upgrade scmedical.pl to 2.0.0** with diagnostic mode on:
   - review the purchase states and confirm a test order's diagnostic log line;
   - set `EMIT_FROM` to the planned cutover time.
4. **Cutover window**, in one session:
   - (a) set the basis to `net_products` and turn diagnostic mode off;
   - (b) at `EMIT_FROM`, publish the GTM version;
   - (c) in Google Ads, make `purchase` the only primary conversion with count "One", and demote the rest;
   - (d) place a test order and verify it in GTM Preview and GA4 DebugView;
   - (e) annotate the date.
5. **For 14 days**, reconcile daily and apply D11.
6. **Theme release** after the lab gate; check the field budget at day 28.

**Rollback**, reverse order, each step independent:
- republish the exported GTM version;
- restore the Ads primary actions;
- set the basis back to `gross_total`;
- if needed, re-upload `scm_cookieconsent` 1.9.x. The 2.0.0 tables and keys are inert for 1.9.x code. Re-upgrading reuses the ledger, so no order is emitted twice.
- Theme: redeploy the previous tag.

## Open Questions

1. Which PrestaShop and PHP versions does scmedical.pl run in production? The repo only shows PS 8.1 in the e2e stack and `~9.2.0` for the hialumed.pl theme. The answer sets the e2e image; the design assumes 8.1–9.x.
2. Where is the source of `child_hummingbird`, the active theme on the saved page? Is `child_child_hummingbird` meant to replace it?
3. What do the GTM container and Google Ads conversion actions contain today: which are primary, which counting, and whether any are imported from GA4? Is `SCM_COOKIE_ADS_FORCE_DIRECT` on in production? This confirms the cause; the design removes every candidate either way.
4. Does the Tpay module create the order before redirecting, and in which state? Which state IDs does it set for paid, awaiting and error? Does a failed payment return to `order-confirmation` or to `module/tpay/error`?
5. Should the consent banner's phone layout leave the purchase area usable on a first visit? That would be a separate change.
6. Is GA4 BigQuery export enabled? It is needed only if CrUX lacks phone data.
7. Is a full-page cache module installed in production?
