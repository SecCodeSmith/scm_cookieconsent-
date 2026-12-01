# Test contract (team leader, binding for testers and implementers)

Specs and design.md decide behaviour. This file fixes only the names, shapes and seams that tests and code meet on. A change to anything here goes through the team leader.

## 0. Test tooling (supersedes design D10 "no npm dependency")

- Unit tests: `tests/unit/`, run with `cd tests/unit && npm test`. The `test` script is `node --test`.
- `tests/unit/package.json` has a single devDependency, `jsdom`, pinned to an exact version published at least 14 days ago. `package-lock.json` is committed and `node_modules/` is git-ignored.
- **Why:** listeners depend on `MutationObserver`, `invalid` events, computed `cursor`, selector matching and click coordinates. A hand-made fake DOM would test the fake.
- `tests/unit/support/load.js` exports `loadStorefront(opts)`. It builds a jsdom window from `opts.html` (body markup) with `runScripts: 'outside-only'`, sets globals, and evaluates the scripts in order with `window.eval`:
  - the bootstrap, either `views/js/src/gcm_bootstrap.src.js` (`opts.bootstrap: 'source'`, the default) or the `{literal}` body extracted from `views/templates/hook/gcm_bootstrap.tpl` (`'minified'`);
  - then `views/js/<f>` for each `f` in `opts.files`.
- Options and defaults of `loadStorefront(opts)`:
  - `opts.tags`: merged over `{ gtmId:'GTM-TEST1', ga4Id:'', adsId:'', metaPixelId:'', adsConversionLabel:'', adsForceDirect:false, clarityId:'', clarityMask:false, pageType:'index' }`.
  - `opts.consent`: the stored `scm_consent` object written as a cookie before load, or `null`.
  - `opts.categories`: default = the five default categories (ids 1..5, signals as in `getDefaultCategoryData()`, id 1 required).
  - `opts.ec`: merged over the `SCM_EC` defaults (§3).
  - `opts.pageName`: `prestashop.page.page_name`.
  - `opts.prestashop`: extra props.
  - `opts.url`: default `https://shop.test/`.
  - `opts.testHooks: true`: defines `window.__SCM_TEST__ = {}` before load.
  - `opts.beforeLoad(window)`: runs before the bootstrap, e.g. to pre-install `window.clarity`.
  - `opts.config`: merged over the default `SCM_GCM_DATA.config`.
  - Accepted by the leader, 2026-11-18.
  - The loader has its own fake clock. jsdom's own `DOMContentLoaded` is suppressed; only `ready()` fires it. `readyState` is `'loading'` until then.
- What `loadStorefront` returns:
  - `{ window, document, dataLayer() /* normalised copy */, events(name) /* flat or ecommerce entries for that event name */, clarityCalls() /* arrays from window.clarity.q, Arguments → plain arrays */, injectedScripts() /* src list */, emit(name, payload) /* prestashop.emit */, ready() /* dispatch DOMContentLoaded */, grant(storeObj) /* SCM_GCM.update(storeObj) */, clock }`.
  - Fake timers come from `node:test`'s `mock.timers` (enable `setTimeout` and `Date`) or an equivalent clock with `clock.tick(ms)`.
- **Code under test may only use these timing APIs:** `window.setTimeout`, `window.clearTimeout`, `Date.now()` and, optionally, `window.requestAnimationFrame` with a fallback to `setTimeout`. No `performance.now`, no `setInterval`.
- `dataLayer()` normalisation is the e2e recorder's: an `Arguments` entry becomes `{ gtag: [...] }`.
- Mode helpers:
  - GTM mode: `tags.gtmId` set. It resolves at `ready()`.
  - Direct mode: `tags.gtmId:''` and `tags.ga4Id:'G-TEST1'`. Script injection is harmless in jsdom: scripts are not fetched.

## 1. Bootstrap additions (`window.SCM_GCM`)

| Member | Contract |
|---|---|
| `granted(signal)` | `true` iff the current consent payload has `signal === 'granted'`. The initial value is `buildPayload(stored)`. Updated by `update()`. |
| `onConsent(fn)` | Registers `fn`. After every `update()` (after the existing pushes), each fn is called with a **copy** of the payload, each inside its own try/catch. Not called on registration. |
| `clarity(name, prioritise)` | No-op unless Clarity is running (loaded or attached, and not stopped). Calls `window.clarity('event', name)`, then if `prioritise === true` also `window.clarity('upgrade', name)`. |

- Clarity input: `TAGS.clarityId` (string, `''` = off), `TAGS.clarityMask` (bool), `TAGS.pageType` (string).
- **First time `analytics_storage` is granted** (at bootstrap end for stored consent, or inside `update()`), in this order:
  1. if `clarityMask`, then `document.documentElement.setAttribute('data-clarity-mask','true')`;
  2. `window.clarity = window.clarity || stub` (standard queue stub, `.q`);
  3. `clarity('consentv2', { analytics_Storage:'granted', ad_Storage:<payload.ad_storage> })`;
  4. `clarity('set','page_type', TAGS.pageType)`;
  5. inject `<script async src="https://www.clarity.ms/tag/<encodeURIComponent(id)>">` before the first script. Skip step 5 when `window.clarity` existed before step 2, or when `script[src*="clarity.ms/tag/"]` is in the document.
- **While running:** an `ad_storage` change sends a new `consentv2` with both keys.
- **Order inside `update()`:** the Clarity branch runs **before** `gtag('consent','update', …)`. Clarity's Google Consent Mode listener calls `consentv2` directly; once Clarity is stopped, `consentv2` returns early (`!core.active()`).
- **Withdrawal** (`analytics_storage` becomes denied while running, including before the tag has loaded): exactly one `clarity('stop')`. Never `consent, false` or `consentv2` denied: Clarity source `data/metadata.ts` restarts tracking without cookies 250 ms after a denied consent (leader-verified 2026-11-18, reviewer HIGH finding).
  - The module then deletes the `_clck` and `_clsk` cookies itself: `path=/`, expired, for the bare host and each parent domain of `location.hostname`.
  - The state becomes stopped, and later `SCM_GCM.clarity()` calls are no-ops.
- **Before the tag has loaded:** the queued `stop` runs after Clarity's own `start` (Clarity moves `start` to the front of its queue).
- **Re-grant on the same page after a stop:** in this order, `clarity('start')`, then `consentv2` with `analytics_Storage: 'granted'` and the current `ad_storage`, then `set page_type`. Running again, with no second script.
- `identify` is never called.

## 2. Shared item helper from `scm_ecommerce.js` (added by the leader)

`window.SCM_ECOM = { mapItem(presentedProduct, qty) -> GA4 item, listItem(idProduct) -> item | null, listId() -> string, currency() -> ISO }` (defined synchronously when `scm_ecommerce.js` runs).

Load timing: every front-office file runs in `<head>`. `prestashop` (core JS) appears only at the end of `<body>`, so the new files subscribe to `prestashop.on` with the same 400 ms retry as `scm_ecommerce.js`. Page events run on `DOMContentLoaded`, which is when `SCM_EC` exists. Document-level listeners (`click`, `submit`, `invalid`, `input`, `change`) are attached at load in the capture phase. These are the same functions `scm_ecommerce.js` already uses internally. Friction and engagement must use them, not copy the variant or price logic, and must tolerate `SCM_ECOM` being absent (fall back to `{ item_id }`).

## 3. `window.SCM_EC` additions (PHP → JS), defaults in brackets

| Key | Shape |
|---|---|
| `pageType` [`''`] | `php_self` |
| `posted` [`false`] | `true` when the request method is POST |
| `pageErrors` [`null`] | `{ count:int, message:string }`. Only on whitelisted pages with non-empty `controller->errors`. The message is the first error, raw (JS redacts). |
| `searchEmpty` [`false`] | `true` on `search` with an empty listing **and a non-empty search term** |
| `unavailable` [`null`] | `{ item: GA4 item }` on product pages when `quantity <= 0` and back-orders are not allowed |
| `leads` [`[]`] | Array of `{ source:'contact_form'\|'newsletter', location:'footer'\|'registration'\|'other'\|'', id:<12 hex> }` |

- PHP sensitive pages for `clarityMask`: `order`, `order-confirmation`, `authentication`, `registration`, `password`, `my-account`, `identity`, `address`, `addresses`, `history`, `order-detail`, `order-slip`, `discount`, `guest-tracking`, `order-follow`, `order-return`, plus every module front controller with `auth === true` (customer-only module pages). Leader decision 2026-11-18, reviewer finding F4.
- PHP `pageErrors` pages: `cart`, `order`, `order-confirmation`, `authentication`, `registration`, `password`, `address`, `identity`, `contact`.

## 4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`)

`page_type` = `prestashop.page.page_name`, or else `SCM_EC.pageType`, or else `''`. It is on every event below.

| Event | Parameters besides `page_type` |
|---|---|
| `cart_error` | `error_type`, `error_message`, `item_id`?, `item_variant`? |
| `voucher_rejected` | `error_message` |
| `form_error` | `form_id`, `error_fields`, `error_count` |
| `shop_error` | `error_count`, `error_message` |
| `rage_click` | `element`, `click_count` |
| `dead_click` | `element` |
| `scroll_depth` | `percent_scrolled` (number 25/50/75/100) |
| `form_abandon` | `form_id`, `last_field`, `fields_filled` |
| `search_no_results` | `search_term` |
| `filter_no_results` | `item_list_id`, `filter_query` |
| `view_out_of_stock` | `item_id`, `item_name`, `item_variant`? |
| `generate_lead` | `lead_source`, `form_location` (newsletter only) |
| `contact_click` | `method`, `link_location` |
| `outbound_click` | `link_domain`, `link_url` |
| `document_download` | `file_extension` (`'attachment'` for product attachments), `file_name`, `link_url` |
| `select_content` | `content_type`, `content_id`, `item_id`. `content_id` = tab id for `product_tab`, otherwise the item id. |
| `share` | `method`, `content_type:'product'`, `item_id` |
| `add_to_wishlist` (ecommerce) | `currency`, `value`?, `items:[item]` |

`?` means the key is omitted when there is no value, never `''` or `null`. Numbers are numbers; ids are strings.

- **Friction events** (first 11 rows):
  - counted against a 30-per-page cap in `scm_friction.js`;
  - mirrored with `SCM_GCM.clarity(name, true)`;
  - `generate_lead` is mirrored with `SCM_GCM.clarity('generate_lead', false)`;
  - engagement events are not mirrored.

## 5. Test hooks (only when `window.__SCM_TEST__` exists before load)

- `__SCM_TEST__.friction = { redactMessage(s)->string /* also scrubs current values (≥3 chars, case-insensitive) of input[type=text|email|tel], untyped inputs and textarea on the page, except search forms */, describeElement(el)->string, classifyCartError(requestedQty, product|null)->'out_of_stock'|'minimum_quantity'|'other', isRageBurst([{t,x,y}])->bool }`
  - `classifyCartError` reads `product.quantity`, `product.minimal_quantity` and `product.allow_oosp`, where truthy means back-orders are allowed.
- `__SCM_TEST__.engagement = { contactMethodOf(href)->'phone'|'email'|'sms'|'whatsapp'|'messenger'|null, linkInfo(href, shopHost)->{ internal:bool, link_domain, link_url, file_extension:string|null, isAttachment:bool } }`
  - `isAttachment` is true when the query has `controller=attachment`, or the path ends in `/attachment` with an `id_attachment` param.

## 6. DOM and theme seams

- **`form_id`** precedence:
  1. closest `.checkout-step[id]` with its `-step` suffix removed;
  2. the form `id`;
  3. `data-link-action`;
  4. otherwise untracked.
- **Search forms are never tracked:** `#search_widget form`, `form[data-search-controller-url]`, `form[action*="controller=search"]`.
- **Server form errors:** inputs inside `.has-error` or `.is-invalid` containers, or inputs having `.is-invalid`, give `error_fields`. `error_count` = the count of `.help-block .alert-danger, .invalid-feedback` inside the form, minimum 1 when any field is marked.
- **Cart errors:** `prestashop.on('handleError', e)` where `e.eventType` is one of `addProductToCart`, `updateCart`, `updateProductInCart`, `updateProductQuantityInCart`.
  - message: `e.resp.errors` (first if array), else `e.resp.error`, else `''`;
  - requested quantity: `#quantity_wanted` value, else 1;
  - product: JSON from `#product-details[data-product]`, else `null`.
- **Voucher:** a `submit` on `form[data-link-action="add-voucher"]`. Within 5 s, the first mutation that leaves `.js-error-text` with non-empty text emits once.
- **Combination switch:** `prestashop.on('updatedProduct')` re-reads `#product-details[data-product]`. Unavailable when `quantity <= 0 && !allow_oosp`.
- **Product id for share and select_content:** `#product-details[data-product]`.`id_product`, else `input[name="id_product"]`.
- **Engagement selectors:**
  - thumbs `.js-thumb, [data-ps-ref="product-thumbnail"]`
  - zoom `[data-target="#product-modal"], [data-bs-target="#product-modal"], .js-product-images-modal`
  - tabs `.nav-tabs a[data-toggle="tab"], .accordion-button[data-bs-target^="#product_"]`, with the tab id taken from `href` or `data-bs-target` without `#`
  - share `.social-sharing a`, with the method from the first class of the link or its `li` in `facebook|twitter|pinterest|linkedin|whatsapp|email`, else `other`
  - quick view `prestashop.on('clickQuickView'|'clickQuickview', e)`, with the id from `e.dataset.idProduct`
- **`link_location`:**
  - an ancestor `<header>` or `#header` gives `header`;
  - an ancestor `<footer>` or `#footer` gives `footer`;
  - otherwise page `product` gives `product`, page `contact` gives `contact_page`, and anything else gives `other`.
- **Wishlist:**
  - subscribe to `window.WishlistEventBus.$on('addedToWishlist', fn)` if the bus exists at `DOMContentLoaded`, else on `prestashop.on('wishlistEventBusInit')`;
  - emit on the first `showToast` **emitted on the same bus** (`WishlistEventBus.$on('showToast', fn)`, payload `{ detail: { type, message } }`) with `detail.type === 'success'` within 5 s after `addedToWishlist` (payload `{ detail: { productId, productAttributeId, listId } }`). It is a bus event, not a DOM event.
- **Once-guards:**
  - leads: `sessionStorage` `scm_lead_<id>`;
  - other events: in-memory per page.

## 7. PHP contract (implementer-php)

- **New config:** key `SCM_COOKIE_CLARITY_ID`, validated as in design D9.
- **Tag config:** `$tagsConfig` gains `clarityId`, `clarityMask` and `pageType`.
- **New hook:** `hookActionNewsletterRegistrationAfter($params)`.
  - It stores the cookie key `scm_ga4_lead`, holding one token or a comma list of tokens from the whitelist `newsletter:footer`, `newsletter:other`, `newsletter:registration`.
  - It stores only when `$params['action']` is the module's subscribe action and `$params['error']` is empty.
- **Registration:** `hookActionCustomerAccountAdd` additionally appends `newsletter:registration` when `newCustomer->newsletter`.
- **Reading leads:** `takePendingLeads()` returns whitelisted entries only and clears the key. The contact lead is added when `php_self === 'contact'`, the request is a POST with `submitMessage`, and `controller->success` is not empty.
- **Assets:** register `scm_friction.js` (priority 170) and `scm_engagement.js` (priority 180) next to `scm_ecommerce.js`, with the legacy fallback.

## 8. Rules added after the first real-shop e2e run (leader, 2026-11-18)

These close the e2e findings in cf9c006. Each rule gets a red unit test before the code changes.

- **R1, browser-blocked submits:** an `invalid` event counts only within 1 s after a user submit attempt on the same form (`submit` event, a `click`/`pointerdown` on a `[type=submit]` or `button:not([type])` inside it, or Enter `keydown` in one of its fields). `invalid` events from scripts calling `checkValidity()` / `reportValidity()` on re-renders are ignored. All `invalid` events of one attempt are flushed as ONE `form_error` after a 50 ms quiet window.
- **R2, server-rendered errors:** these are scanned once per page view, at `DOMContentLoaded`, only when `SCM_EC.posted`. AJAX re-renders (checkout step refresh, `updatedAddressForm`) never trigger a scan.
- **R3, withdrawal:** after analytics consent is withdrawn, no behaviour event is emitted. This includes bursts or dead-click watches already in progress: pending timers drop their event if `granted('analytics_storage')` is false when they fire.
- **R4, rage-click input:** rage clicks are counted from `pointerdown`, because browsers dispatch it even on disabled buttons. A `click` counts only when no `pointerdown` happened in the previous 500 ms (synthetic or keyboard clicks). Dead clicks stay on `click`.
- **R5, `filter_query`:** it comes from the URL argument of `prestashop.emit('updateFacets', url)` (the requested facet URL, `q` parameter), remembered until the next `updateProductList`. It falls back to `current_url`.
- **R6, `form_abandon` fields:** a field counts as filled only after it received a `focusin` (user focus) earlier in the page view. Programmatic `change`/`input` events on unfocused fields are ignored. A form that was submitted in this page view never reports `form_abandon`.
- **R7, `pageErrors`:** PHP de-duplicates identical messages before counting.
- **R8, wishlist signal:** pairing is order-independent.
  - Facts (blockwishlist v3.0.1 and v4.0.0, `ChooseList.vue` `select()`): `showToast` `{detail:{type}}` is emitted first and `addedToWishlist` second, in the same tick. `addedToWishlist` fires even when the add failed.
  - Rule: remember the last `showToast` `{type, at}` and the last `addedToWishlist` `{productId, productAttributeId, at}`. Emit `add_to_wishlist` once when both exist within 5000 ms and the toast type is `success`, whichever of the two arrives second. Then consume both.
  - An `error` toast clears the pending add, and nothing is emitted.
