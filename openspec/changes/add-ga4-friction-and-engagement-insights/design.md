# Design

## Context

See proposal.md (Why). The current state that shapes the approach:

- **Routing.** The head bootstrap (`views/js/src/gcm_bootstrap.src.js`, minified into `gcm_bootstrap.tpl`) resolves the tag mode once at `DOMContentLoaded`. It exposes `SCM_GCM.track()` (ecommerce shape) and `SCM_GCM.event()` (flat shape), and both queue until the mode is known. All new GA4 events reuse them.
- **Consent.** `buildPayload(store)` projects categories onto the seven Consent Mode signals. `SCM_GCM.update(store)` is the only path the banner (`scm_cookieconsent.js:131`) uses after a choice. The Meta Pixel loader shows the established pattern for third-party scripts: nothing is requested until the relevant signal is granted, and loading happens from `update()` without a reload.
- **Page data.** `buildEcommercePageData()` builds `window.SCM_EC` per page in the footer hook. Server outcomes that happen before a redirect (login, sign-up) travel in the PrestaShop cookie (`setPendingUserEvent` / `takePendingUserEvent`), carrying a random id for JS de-duplication.
- **Front-office JS** is ES5: no `Object.assign`, no `Element.closest`, no dependencies, unminified, and wrapped in an IIFE that is a no-op when `prestashop` is missing.
- **Facts from research** (researcher-clarity, 2026-11-18; sources in the report):
  - **PrestaShop core JS.** Core emits `handleError` with `eventType: 'addProductToCart' | 'updateCart' | 'updateAddressForm' | …` and `resp`. Voucher errors are written into `.js-error-text` with no event. Quick view emits `clickQuickView` in classic and `clickQuickview` / `quickviewOpened` in Hummingbird.
  - **Modules.** `ps_emailsubscription` fires `actionNewsletterRegistrationAfter(email, action, &error, hookName)`. `contactform` has no hooks of its own: success is `controller->success[]` and errors are `controller->errors[]`. `blockwishlist` 4.x uses a Vue bus `window.WishlistEventBus` (`addedToWishlist`, then `showToast {type}`), announced by `prestashop.emit('wishlistEventBusInit')`.
  - **Clarity.** The tag is `https://www.clarity.ms/tag/<id>` with a queue stub. The consent call is `clarity('consentv2', { ad_Storage, analytics_Storage })`. `clarity('consent', false)` erases cookies and stops tracking until new consent. A v2 *denied* call instead restarts Clarity in cookieless mode, which still sends data. Clarity sets `_clck` (1 year) and `_clsk` (1 day). Masking uses `data-clarity-mask="true"`. Clarity reads Google Consent Mode only when a Google tag is present, and its docs contradict each other on this point.
  - **GA4.** Enhanced measurement already uses `click`, `scroll`, `file_download`, `form_start`, `form_submit` and `view_search_results`. Parameter values are capped at 100 characters, with at most 25 parameters per event.

## Goals / Non-Goals

**Goals:**
- Every event in the three specs is delivered in GTM and direct `gtag.js` modes, with no duplicate of a GA4 automatic event name.
- Consent rules hold unchanged. Behaviour listeners and Clarity react to consent changes live, without a reload.
- New logic is unit-testable in Node without a browser, and verified end-to-end in the existing Docker suite.

**Non-Goals:**
- Supporting themes other than classic and Hummingbird with dedicated selectors. Other themes get whatever matches the generic rules (links, forms, `handleError`).
- Reproducing Clarity's own heatmaps, rage-click or dead-click detection inside GA4 beyond the events specified.
- Editing consent categories or the privacy policy for the merchant.

## Decisions

### D1. Two new front-office files, one shared emitter
- `views/js/scm_friction.js` holds errors, behaviour friction and empty results. `views/js/scm_engagement.js` holds leads, contact, outbound, downloads and product engagement. Each file has one reason to change, and neither grows `scm_ecommerce.js` (already 378 lines).
- Both are registered in `hookDisplayHeader()` after `scm_ecommerce.js` (priorities 170 and 180, `position: head`, legacy `addJS` fallback). Each file starts with a short emitter. The emitter adds `page_type` (from `prestashop.page.page_name`) and enforces the per-page cap (friction only). It then calls `SCM_GCM.event()` (or `SCM_GCM.track()` for `add_to_wishlist`), and if `SCM_GCM` is missing it pushes the GTM shape directly, mirroring `scm_ecommerce.js`.
- Pure helpers live inside each IIFE and are reachable for tests through `window.__SCM_TEST__` only when that object exists before load. Production never defines it. The helpers are `redactMessage`, `describeElement`, `classifyCartError`, `contactMethodOf`, `linkInfo` and `isRageBurst`.
- *Alternative:* one `scm_insights.js`. Rejected because it would mix two concerns and become a 700+ line file.
- *Alternative:* a build step with modules. Rejected: the project ships unbundled ES5 on purpose.

### D2. Read-only consent accessor in the bootstrap
- The bootstrap keeps the current payload in a closure. It exposes `SCM_GCM.granted(signal)`, which returns a boolean, and `SCM_GCM.onConsent(fn)`, which is called after every `update()` with a copy of the payload.
- `update()` keeps its exact behaviour and then notifies the subscribers. Subscriber errors are caught per subscriber, so one bad listener cannot break consent propagation.
- The friction file attaches its behaviour listeners once at load. Every handler and timer callback checks `granted('analytics_storage')` at the moment it runs and returns early without it, so a grant or withdrawal takes effect immediately without subscribing to `onConsent`. *As implemented, leader-accepted 2026-11-18.*
- *Alternative:* re-parse the `scm_consent` cookie in every file. Rejected: it duplicates the bootstrap logic and misses on-page changes until a reload.

### D3. Clarity loader in the bootstrap, after the Meta pattern
- `TAGS.clarityId` (validated on save; D9) and `TAGS.clarityMask` (a boolean set by PHP from `php_self` in a constant list of sensitive pages) are added to `scm_tags_config`.
- `applyClarityConsent(payload)` runs on the initial payload and inside `update()`. It makes no Clarity request before analytics consent and loads the tag on grant. On withdrawal it erases Clarity cookies and stops forwarding:
  - **Granted, first time.** If `clarityMask` is set, it puts `data-clarity-mask="true"` on `document.documentElement`. It then installs the queue stub and calls `clarity('consentv2', { analytics_Storage: 'granted', ad_Storage: payload.ad_storage })` and `clarity('set', 'page_type', …)`. Finally it injects the script, unless `script[src*="clarity.ms/tag/"]` already exists or `window.clarity` is a real loaded function. In that case it only sends the consent call.
  - **Granted again, with `ad_storage` changed.** It sends a new `consentv2`.
  - **Withdrawn.** It calls `clarity('stop')`, deletes `_clck`/`_clsk` itself and sets the stopped state. This happens *before* the gtag consent update, so Clarity's own Google Consent Mode listener finds it inactive. Neither `consent(false)` nor a v2 *denied* call is used: in Clarity's source both clear cookies, stop, and restart tracking without cookies 250 ms later, so data would keep flowing after withdrawal. The next page does not load Clarity, because the stored consent is denied.
    - *Changed during apply (2026-11-18):* the plan first used `consent(false)`. Implementer-bootstrap's reviewer found the restart (HIGH), and the leader verified it in `microsoft/clarity` `packages/clarity-js/src/data/metadata.ts` and `consent.ts`.
- `SCM_GCM.clarity(name, prioritise)` is the only mirror entry point. It does nothing unless Clarity is loaded and not stopped. It calls `clarity('event', name)` and, when `prioritise` is true, `clarity('upgrade', name)`.
- *Alternative:* rely on Clarity reading Google Consent Mode. Rejected: it only works with a Google tag on the page, and Microsoft's docs contradict each other.
- *Alternative:* load Clarity in cookieless mode before consent. Rejected: data would reach Microsoft without consent, which breaks the module's UODO stance and the user's constraint.

### D4. Shop-flow errors
- **`cart_error`.** Subscribe to `prestashop.on('handleError', e)` where `e.eventType === 'addProductToCart'` or `'updateCart'`. The error type is decided from page data, not from translated text: `classifyCartError(requestedQty, product)` uses `#product-details[data-product]` (`quantity`, `minimal_quantity`, `allow_oosp` / `availability`) and `#quantity_wanted`. `requestedQty < minimal_quantity` gives `minimum_quantity`. Requested quantity above stock with no back-orders gives `out_of_stock`. Anything else, including list-page adds with no product JSON, gives `other`. `error_message` is `resp.errors[0]`, after redaction.
- **`voucher_rejected`.** A delegated `submit` listener on forms that contain `[data-link-action="add-voucher"]`, or have that action, arms a `MutationObserver` on `.js-error-text` for 5 s. The first non-empty text change emits the event. The input value is never read.
- **`form_error`.**
  - *Server-rendered errors* are found on `DOMContentLoaded`: `.has-error`, `.is-invalid`, `.form-control-comment.alert-danger` and `.help-block .alert-danger` inside a tracked form. They count only when PHP reports the page as the answer to a form POST (`SCM_EC.posted = true` when `$_SERVER['REQUEST_METHOD'] === 'POST'`). A GET reload or back navigation therefore emits nothing (*Same errors after reload*). A browser "resend form" on reload is a real new submit and emits again, which is correct.
  - *Browser-blocked submits* are found by a capture-phase `invalid` listener. The listener collects field names, then flushes one event in a `setTimeout(0)`.
  - *`form_id`* is the form's `id`. Otherwise it is the closest `.checkout-step` id without its `-step` suffix (`checkout-personal-information`, `checkout-addresses`, `checkout-delivery`, `checkout-payment`). Otherwise it is `data-link-action`. Forms without any of these are not tracked. Field names come from the `name` attribute, with `[]` and indexes stripped.
- **`shop_error`.** PHP adds `SCM_EC.pageErrors = { count, message }` when `$controller->errors` is non-empty and `php_self` is in a constant whitelist. Errors from `redirectWithNotifications` are not restored into `$this->errors`: core hands them to Smarty as `notifications.error`, so PHP merges both sources (finding F2 of implementer-php's reviewer, leader-approved 2026-11-18). That covers payment-module redirects. PHP sends the first message raw, and JS applies the same `redactMessage` as every other message, so the rule has one implementation.
- **`redactMessage`.** It replaces the current values of the page's text-like form fields (text, email, tel, textarea; at least 3 characters; case-insensitive), compared in memory and never sent (leader decision 2026-11-18: third-party modules can echo typed input). It then replaces e-mail patterns (`\S+@\S+`) and `\d[\d\s-]{4,}\d` digit runs (six or more digits with separators) with `[redacted]`, collapses whitespace, and truncates to 100. It is unit-tested with Polish, German and English messages. *Alternative:* never send message text. Rejected: the owner's goal is to find *what* broke. The redaction plus the red-team privacy pass is the mitigation.

### D5. Behaviour friction (consent-gated, D2)
- **`rage_click`.** A capture-phase `click` listener keeps the last clicks as (time, x, y, target descriptor). A burst is three or more clicks within 1000 ms, each within 30 px of the first. The event is emitted when the burst ends, after 1000 ms with no further click, so `click_count` is final. It is emitted once per descriptor per page.
- **`dead_click`.** A candidate is a click on an `img`, or on an element whose computed `cursor` is `pointer`, that has no interactive ancestor. Interactive ancestors are `a[href]`, `button`, `input`, `select`, `textarea`, `label`, `summary`, `[role=button|link|tab|menuitem]`, `[onclick]`, `[data-toggle]` and `[data-bs-toggle]`, found by walking up the tree. For a candidate, the listener arms a `MutationObserver` on `document.body` (subtree, attributes, childList) plus `scroll`, `hashchange` and `pagehide` listeners for 1000 ms. If none fires, the event is emitted. At most 5 per page.
- **`describeElement`** returns `tag#id.class1.class2`, lower-cased and truncated to 100. It never reads text, `value` or `href`.
- **`scroll_depth`.** A passive `scroll` listener, throttled with `requestAnimationFrame` when available and 200 ms otherwise, emits 25, 50, 75 and 100 once each. It returns early when `scrollHeight <= innerHeight` or consent is missing. The name is custom, because GA4's automatic `scroll` (90 %) must not be duplicated.
- **`form_abandon`.**
  - *Trigger.* An `input` listener marks a tracked form as dirty and records the last field name and the count of distinct fields touched. On `submit` the form is cleared. The search widget form is excluded (`#search_widget form`, `[data-search-controller-url]`, `form[action*="controller=search"]`). On `pagehide`, or `visibilitychange` to hidden, one event is emitted per dirty form, and the form is then cleared so a return-and-leave does not double count.
  - *Delivery.* In direct `gtag` mode GA4 sends with its own beacon transport. In GTM mode the push is synchronous and container tags decide delivery. That is documented as a limitation.

### D6. Empty results
- **`search_no_results`.** PHP sets `SCM_EC.searchEmpty = true` on `search` when `listing.products` is empty. `buildGa4List()` already returns `null` there, and the term is already in `SCM_EC.search`.
- **`filter_no_results`.** Inside the existing `updateProductList` flow, an array `data.products` with length 0 emits the event. `filter_query` is the `q` parameter of `data.current_url`, decoded and truncated to 100. This lives in `scm_friction.js` through its own `prestashop.on('updateProductList')` subscription, so `scm_ecommerce.js` is not touched.
- **`view_out_of_stock`.** PHP adds `SCM_EC.unavailable = true` with the item on product pages when the presented product has `quantity <= 0` and cannot be ordered (`add_to_cart_url` empty / `allow_oosp` false). Combination switches re-read `#product-details[data-product]` on `updatedProduct` with the same predicate in JS. A per-`id_product_attribute` guard applies.

### D7. Engagement events
- **One delegated capture-phase `click` listener** resolves the closest `a[href]` by walking the parent chain. Classification is ordered so a click yields at most one link event: share button, then contact link, then document, then outbound. `link_location` is the first match of `header` / `#header`, `footer` / `#footer`, `#product` / `.product-container`, or page name `contact`, and `other` otherwise.
- **Product engagement selectors** are kept in one constant map per theme feature:
  - thumbnails `.js-thumb`, `[data-ps-ref="product-thumbnail"]`
  - zoom `[data-target="#product-modal"]`, `[data-bs-target="#product-modal"]`, `.js-product-images-modal`
  - tabs `.product-tabs a[data-toggle="tab"]`, `.nav-tabs a[data-toggle="tab"]`, `.accordion-button[data-bs-target^="#product_"]`
  - share `.social-sharing a`
  - quick view `prestashop.on('clickQuickView' | 'clickQuickview')` with `dataset.idProduct` (`idProduct` / `id-product`)
- **Leads.**
  - *Contact.* PHP sets `SCM_EC.lead = { source: 'contact_form', id }` when `php_self === 'contact'`, the request is a POST with `submitMessage`, and `$controller->success` is non-empty. No hook is needed, and it renders in the same request.
  - *Newsletter.* A new `hookActionNewsletterRegistrationAfter($params)` stores a pending lead token in the PrestaShop cookie under a separate key (`scm_ga4_lead`) when `$params['action']` is the subscribe action and `$params['error']` is empty. The token is a whitelisted string, `newsletter:footer` when `hookName` contains `Footer`, otherwise `newsletter:other`.
  - *Registration.* `hookActionCustomerAccountAdd` also stores `newsletter:registration` when `newCustomer->newsletter` is true.
  - *Reading the token.* `takePendingLead()` validates it against the whitelist, clears it, and returns `{ source, location, id }`. JS de-dupes on the random id, as for `login`.
  - *Alternative:* extend the existing single-value user-event cookie. Rejected: registration can need both `sign_up` and a lead, and changing that value's format would alter the `ga4-user-events` contract.
- **Wishlist** (pairing made order-independent by contract §8 R8 after the real-shop run: the module emits the toast *before* `addedToWishlist`, and emits `addedToWishlist` even on failure). On `prestashop.on('wishlistEventBusInit')`, or immediately if `window.WishlistEventBus` exists, the listener subscribes to `addedToWishlist` and stores `{productId, productAttributeId}` with a timestamp. The next `showToast` with `detail.type === 'success'` within 5 s emits `add_to_wishlist`. The item comes from the product page JSON or the list map when it matches. Otherwise it is `{ item_id }` only, and `value` is the item price or omitted. With blockwishlist 3.x or older (no bus), nothing is emitted; this is documented.
- **No collision with automatic names.** `outbound_click` and `document_download` deliberately avoid enhanced measurement's `click` and `file_download`, so a stream with enhanced measurement on gets two distinct event names rather than double-counted ones. The README tells merchants which to use.

### D8. Clarity mirroring
- The friction emitter calls `SCM_GCM.clarity(name, true)` after the GA4 call. The lead emitter calls `SCM_GCM.clarity('generate_lead', false)`. Engagement events are not mirrored, to keep Clarity's event list focused on problems.

### D9. Admin, configuration and upgrade
- **Configuration.** New key `SCM_COOKIE_CLARITY_ID`, default `''`. It is added to `installConfig()`, `uninstallConfig()` and `getAllConfig()`.
- **Saving.** `saveIntegrations()` validates it with `^[a-z0-9]{8,12}$` after `Tools::strtolower(trim())`, using the existing error-collection pattern. This is the defensive range from the only documented example (10 characters). If a real ID is ever rejected, the fix is a one-line pattern change with a test.
- **Admin form.** The form already runs under the module's back-office token, through the standard `AdminModules` controller. On save with a non-empty ID it shows `displayInformation`. Polish copy names the analytics category, the privacy policy, `_clck` / `_clsk`, *Strict* masking and the under-18 restriction.
- **Template.** In `configure.tpl` the field sits next to Meta Pixel, escaped with `|escape:'html':'UTF-8'`, with an HTML `pattern` hint. The status panel lists Clarity like Meta.
- **Upgrade.** `upgrade/upgrade-1.9.0.php` sets the config key when it is missing (`Configuration::hasKey`) and registers `actionNewsletterRegistrationAfter`. Install registers the hook too. The upgrade script reads and writes no category, text or GCM key; the e2e upgrade spec asserts this with a before/after DB dump of `scm_cookie_category*` and the relevant `ps_configuration` rows.
- **Version.** `1.9.0`.

### D10. Tests
- **Unit.** `tests/unit/*.test.js` use `node:test` and `node:assert` (Node ≥ 18; the dev machine has 24). They load the IIFE files into **jsdom**, a single exact-pinned dev dependency in `tests/unit/package.json`; the lock file is committed. A loader in `tests/unit/support/load.js` exposes `window.__SCM_TEST__`, `prestashop.on/emit`, `dataLayer` and recorded Clarity calls. Command: `cd tests/unit && npm test`.
  - *Decision changed during apply (leader, 2026-11-18):* this was "no npm dependency, hand-made fake DOM". The listeners depend on `MutationObserver`, `invalid` events, computed `cursor` and selector matching, and a fake DOM would test the fake instead of the code. jsdom is dev-only, never shipped (`build.ps1` excludes `tests/`), and goes through the `security-researcher-deps` check.
  - Seams are fixed in `contract.md`.
- **e2e.** New Playwright specs `06-friction`, `07-engagement`, `08-clarity` and an extended `01-upgrade` run in the existing PrestaShop 8.1 Docker stack. Requests to `www.clarity.ms/tag/*` are fulfilled with a local stub script that records `window.clarity` calls. Other `clarity.ms` hosts are aborted and counted, which is how the "no request before consent" checks are asserted.

## Risks / Trade-offs

- [The redaction misses a personal value in a third-party module's error text] → Allow-list sources (core and module notifications only, never field values), digit and e-mail redaction, a 100-character cap, a red-team privacy pass, and unit tests with real PrestaShop messages.
- [Heuristic dead-click noise (e.g. decorative `cursor:pointer`)] → 5-per-page cap, the interactive-ancestor exclusion, and README guidance to read it as a signal with Clarity recordings, not a metric.
- [`form_abandon` lost in GTM mode on page hide] → Documented. Direct mode uses the beacon transport. GTM users can set `transport_type: beacon` in the tag.
- [Theme selectors drift (classic / Hummingbird updates)] → One selector map, e2e on classic. Hummingbird selectors are taken from its source (research) and unit-tested with fixtures only. This is recorded as a coverage gap.
- [blockwishlist emits `addedToWishlist` even on failure] → Pair it with the success toast within 5 s.
- [Clarity ID pattern is inferred] → Clear error text. The pattern can be widened with a test if a real ID fails.
- [With only analytics consent, Clarity runs without cookies (it logs cookies only when both are granted), so each page is its own session] → Honest consent wins. This is documented for the merchant.
- [GA4 quota or cardinality from `element`, `error_message`, `filter_query`] → 100-character cap, per-page caps, README advice to register only the dimensions needed.
- [A Clarity tag injected by GTM without consent gating] → The module cannot control it. When the module did not start that Clarity, its consent calls reach the other instance only if it exposes `window.clarity` (D3). The admin notice and README warn against adding Clarity in GTM as well.

- [Accepted residual privacy gaps of `redactMessage`, friction reviewer finding I1] Partial echoes of a typed value are not caught. HTML entities in PHP-side messages are not decoded. A server-only echo of data not typed on the current page (e.g. a payment module printing the card-holder name after a redirect) is caught only by the e-mail and digit rules. → The red-team privacy pass checks these. The 100-character cap limits exposure.
- [Programmatic clicks not filtered (`isTrusted`)] A filter would break synthetic test events. Script floods are bounded by the 30-event cap.

- [Accepted residuals from the 1.9.0 red team, see build/red-team/2026-11-18-1.9.0.md]
  - Element descriptors keep digit-free ids and classes (privacy L4). Those events are consent-gated.
  - A self-forged `notifications` cookie can fake the visitor's own `shop_error` (abuse L2).
  - `filter_query` and link paths on normal pages are attacker-influenceable report values (abuse info 4).
  - A JS-running client can inflate its own leads (abuse info 5, authz info).
  - Error and empty-result events and engagement clicks follow the module's existing Consent Mode stance: they are pushed and Consent Mode governs sending. Only the behaviour listeners are gated (privacy I1). The owner confirms this.

## Migration Plan

1. Deploy 1.9.0. The upgrade adds `SCM_COOKIE_CLARITY_ID = ''` and the newsletter hook. All new GA4 events start immediately. Clarity stays off until an ID is saved.
2. The merchant registers the README's custom dimensions in GA4. Optionally they mark `generate_lead` as a key event, add the Clarity ID, set Clarity masking to *Strict*, and update the analytics category text and privacy policy.
3. Rollback: reinstall 1.8.0 files. The extra config key and hook registration are inert for 1.8.0. Clearing the Clarity ID disables Clarity without a rollback.

## Open Questions

- Whether GA4 enhanced measurement events fire through a GTM-deployed Google tag affects only README wording, not the event names (D7).
- Real-world Clarity project ID lengths outside 8–12 characters. If one appears, it is a pattern change (D9).
