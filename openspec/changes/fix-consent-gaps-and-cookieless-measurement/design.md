# Design

## Context

See proposal.md (Why) for the motivation and the specs for the requirements. This section records what the code showed (observed facts, with `file:line` as of branch `feat/consent-records`, module 2.3.0) and what is assumed.

**Observed facts**

- **Bootstrap reads the store without validity.** `views/js/src/gcm_bootstrap.src.js:22-28` takes `scm_consent` from the cookie, then from the localStorage mirror; there is no lifetime or completeness check. `:44` `initial = buildPayload(stored)` feeds the `default` (`:86-91`), the returning-visitor `update` (`:112`), `startFromStored()` (`:542-547`) and Meta/Clarity (`:556-557`). Its minified copy is pasted into `views/templates/hook/gcm_bootstrap.tpl`; `tests/unit/check-bootstrap-min.js` is the drift check.
- **Banner has the rule.** `views/js/scm_cookieconsent.js:91-108` (`readConsentStore`, lifetime from `store.__ts` against `config.expiryDays`) and `:116-124` (`isStoreComplete`: an explicit value for each non-required category). `config.expiryDays` comes from `scm_expiry_days` (`scm_cookieconsent.php:1761`, `(int) EXPIRY_DAYS ?: 365`); the admin caps it at 365 (`:1098-1101`).
- **Overlay.** `scm_cookieconsent.js:808-810` binds `dismissBanner` to the overlay; `:615-625` stores `reject_optional` when there is no complete stored choice. `views/css/scm_cookieconsent.css:339` makes the overlay `pointer-events:none` on desktop only.
- **Tag loading.** `tagGrant` (`gcm_bootstrap.src.js:263`) is true only when one of `analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization` is granted. `loadTags` (`:450-525`) starts with `if (GCM.enabled && tagGrant(payload))`; the direct branch needs `!document.querySelector('script[src*="googletagmanager.com/gtag/js?"]')` unless the module itself loaded it (`:489-492`), so an external `gtag.js` leaves `mode.ecommerce` at `none` and `dispatchTrack` (`:272-280`) pushes GTM-shaped objects. `adsForceDirect` (`:511-516`) calls `directTag` which requests `gtag/js` again when `loaded.gtagjs` is false. `update()` (`:511-540`) discards `pending` and sets `ready=false` on a no-grant update.
- **Conversion guards.** `adsConversionGranted` (`:338-340`) requires `ad_storage` and `ad_user_data` (fix-vuln `ffcfa95`); `adsConversionAllowed` (`:342-344`) adds `mode.ads === 'gtag'` and checks `currentPayload` at send time (fix-vuln `683d7da`). Used by `dispatchPurchase` (`:297-309`), `dispatchCheckoutConversion` (`:327-336`), `flushCheckoutsAwaitingAds` (`:346-352`), `paidConversion` (`:414`) and `adsAllowed`. The module attaches no `user_data` anywhere today (grep of `scm_cookieconsent.php`, `views/js`, `controllers`, `classes`: `ad_user_data` appears only as a consent signal).
- **Region.** `gcm_bootstrap.src.js:93-101` pushes a denied region `default` plus an all-granted `default`. PHP: `scm_cookieconsent.php:646,672` (key list, default), `:1165-1180` (save), `:1698` (front config), `views/templates/admin/configure.tpl:870` (field), README. No spec requirement mentions regions.
- **Redaction / passthrough.** Defaults `GCM_URL_PASSTHROUGH=1`, `GCM_ADS_REDACTION=1` (`:670-671`); bootstrap `:107-108`.
- **Values.** `buildPurchasePayload` uses `total_paid_tax_incl` as `value` (`scm_cookieconsent.php:2715-2721`), `shipping` = `total_shipping_tax_incl`, `tax` = incl minus excl. `claimPurchase` already records a basis in the ledger but passes the constant `ScmPurchaseLedger::BASIS_GROSS_TOTAL` (`:2639`; constants `classes/ScmPurchaseLedger.php:12-13`). The paid label gets `round(total_paid_tax_incl, 2)` from `controllers/front/paymentstatus.php:121`. The checkout label value is `itemsValue(items)` (sum of displayed item prices x quantity, `views/js/scm_ecommerce.js:154-176`) through `dispatchCheckoutConversion` (`:327`, `sendCheckoutConversion` `:354-360`).
- **Consent record.** `views/js/scm_cookieconsent.js:172-250` (`recordBody`, `queueRecord`); `controllers/front/consentrecord.php` (checks 6-8, `storeRecord`); `classes/ScmConsentRecordRequest.php` (exact key sets, `hasExpectedKeys`); `classes/ScmConsentRecordStore.php` (`ACTIONS`, `insert`, `ROW_COLUMNS`, `assertExportRange`, `MAX_EXPORT_DAYS`); table in `scm_cookieconsent.php:367-378`; upgrade pattern in `upgrade/upgrade-2.3.0.php` (including the `getIdByName` note on the configuration cache).
- **Build.** `build.ps1` excludes `docs`, `tests`, `openspec`, `graphify-out`, `dist` and has an allow-list guard (`build.ps1:119-138`); the version is read from `scm_cookieconsent.php:110`.
- **Measured behaviour of the reference shop (x-kom.pl, 2026-11-29, headless browser, by the team leader).** Before any choice nothing went to Google. After "Odrzucam niewymagane" the Google tag loaded with all signals denied (`gcs=G100`) and sent Google Ads and GA4 pings carrying the gclid; no ad cookies were set.

**Assumptions (not verified in code; the tester's first tests settle them)**

- A1. The Consent Mode `default` with all signals denied followed by `config` makes gtag.js send cookie-free pings (Google's "advanced" Consent Mode). This is Google's documented behaviour and matches the x-kom observation, but the reference shop's own container may differ. The e2e asserts it by request capture against a stubbed `googletagmanager.com` and `google-analytics.com`, not against Google.
- A2. `ps_order_cart_rule` has a `free_shipping` column on every supported PrestaShop (inherited from D3 of the old change).
- A3. The banner fingerprint input (`scm_cookieconsent.php:1820`, `$categoryList`) is the same list the banner renders, so a render-time sentence added to that list is covered (the red test for the fingerprint proves or disproves it).
- A4. An empty `document.referrer` on the first page is, for the count, a landing page. A same-origin referrer is "later". A privacy extension that strips referrers makes a later choice look like landing; the counts are therefore an upper bound for landing.
- A5. The X button and Escape storing `reject_optional` on a first decision is the owner's accepted reading of the UODO guidance. It stays.

## Goals / Non-Goals

**Goals**
- The head bootstrap and the banner decide "is there a valid choice" by one rule and one shared fixture.
- No accidental refusal on touch devices.
- No second `gtag.js` request on any path.
- One `default` command; no region mode.
- A value basis that is the same in every number sent to Google.
- An opt-in, default-off cookie-free measurement after a choice, with the personal-data guards kept.
- A number for how many desktop choices happen on the landing page.

**Non-Goals**
- Any request or cookie before a valid choice.
- Enhanced conversions or any `user_data` sending (the module sends none; this change only keeps the guard).
- Server-side tagging, Meta CAPI, margin-based value.
- A legal opinion on art. 399 PKE; the module documents the uncertainty and leaves the decision to the merchant.
- Changing the purchase block list, the ledger claim or the paid-order check (2.0.x/2.2.0).

## Decisions

### D1: One validity rule in both scripts, one golden fixture
`gcm_bootstrap.src.js` gets a function `storeIsValid(store)` run before `stored` is used: `store` is a non-array object, `store.__ts` parses, age is at most `min(expiryDays, 365)` days, and every `CATS` entry with `required === false` has an own key in the store. If it fails, `stored = null` (the cookie and mirror are left in place: the banner removes the mirror, and a later save overwrites both). `expiryDays` is added to the injected `gcm` object (`'expiryDays' => (int) $cfg['EXPIRY_DAYS'] ?: 365`, capped at 365, next to `:1695-1698`). `window.SCM_GCM.stored` becomes the validated value or `null`; because `initial`, the `default`, the `update`, `startFromStored`, Meta and Clarity all derive from `stored`, one gate covers all of them. A store without `__ts` is treated as valid for age (the banner does the same, `scm_cookieconsent.js:100`) and the fixture records it. Edge: age exactly equal to the lifetime is valid (banner uses `age > lifetime` to expire).

The fixture `tests/unit/fixtures/consent-validity-cases.js` exports an array of `{ name, now, expiryDays, categories, store, valid }`. Two tests read it: the existing bootstrap suite (`tests/unit/bootstrap-consent.test.js` through `gcm_bootstrap.harness.js`, asserting `SCM_GCM.stored === null` and the dataLayer) and a new `tests/unit/store-validity.test.js` for the banner (`SCM_Consent.status()` and whether the banner is shown).

Alternatives rejected:
- *Have the bootstrap call the banner's function.* The bootstrap runs first in `<head>` and must not depend on the deferred banner script.
- *Share one source file.* The bootstrap is inlined minified in the template; a build step to share code would change the release pipeline for 30 lines.
- *Clean the expired cookie in the bootstrap.* A write in `<head>` before consent; the banner already clears its mirror.

### D2: The overlay does nothing; X and Escape stay
Remove the `overlay.addEventListener('click', dismissBanner)` binding (`scm_cookieconsent.js:808-810`). The overlay element stays, so a tap on it is absorbed by the overlay and does not reach the page. CSS stays as it is (desktop `pointer-events:none` is then only cosmetic). `dismissBanner` keeps its two callers (X, Escape).

Alternatives rejected:
- *`pointer-events:none` on phones too.* Taps would reach links behind the banner and navigate away with the banner open.
- *Close the banner without storing.* The owner decided the overlay does nothing; closing would also lose the visitor's route to the choice until the next page.
- *Store a distinct `dismiss` action.* The follow-up list of `add-consent-records` proposes it for X and Escape; out of scope here (A5).

### D3: Reuse an external `gtag.js`
In `loadTags`, replace the "skip if a `gtag/js` script exists" guard by a flag `externalGtag = !loaded.gtagjs && !!document.querySelector('script[src*="googletagmanager.com/gtag/js?"]')`. When there is no GTM:
- `directTag(id)` pushes `config` only and does NOT call `loadScript` or `gtag('js', ...)` when `externalGtag` (the other module already started the library); it still sets `loaded.gtagjs` so a later call cannot request it.
- `mode.ecommerce = 'gtag'` once a GA4 or Ads config was pushed, exactly as for an own load.
- `adsForceDirect` goes through the same `directTag`, so it never requests a second `gtag.js`.
`config` for ids the external tag already configures is idempotent in gtag.js for our purposes (same id, same page).

Alternatives rejected:
- *Keep skipping and push GTM-shaped events.* gtag.js ignores them (the observed bug).
- *Remove the external script.* Not ours to remove, and fragile.
- *Always request our own `gtag.js`.* A second library instance doubles hits.

### D4: Remove region mode
Delete `GCM_REGION` from the key list and defaults (`scm_cookieconsent.php:646,672`), the save handler (`:1165-1180`, incl. the `GCM_REGION` special case at `:1178`), the front config (`:1698`), the form field (`configure.tpl:870`), the bootstrap block (`gcm_bootstrap.src.js:93-101`) and the README. `upgrade-2.4.0.php` calls `Configuration::deleteByName`. A REMOVED requirement is impossible because no requirement existed; the new ADDED requirement "One Consent Mode default and no region mode" pins the behaviour instead.

Alternatives rejected: *keep it but off by default* (a legal footgun that the owner removes); *migrate regions to the setting value* (nothing to migrate to).

### D5: Value basis, computed once on the server
A pure class `ScmPurchaseValue` (`classes/ScmPurchaseValue.php`, no PrestaShop calls; the module builds its input array from the Order or Cart) with `fromTotals(array $totals, $basis)` returning `['value' => float, 'tax' => float, 'shipping' => float]`. Inputs: `total_products_tax_excl`, `total_discounts_tax_excl`, `total_shipping_tax_excl`, `total_shipping_tax_incl`, `total_paid_tax_incl`, `total_paid_tax_excl`, `free_shipping_applied`. Rules are the ones in the spec. Consumers:
1. `buildPurchasePayload` (`:2715-2721`), including purchase item `price` = unit price excluding tax under `net_products`.
2. `claimPurchase` passes the configured basis to the ledger instead of `BASIS_GROSS_TOTAL` (`:2639`) and records the same value.
3. `controllers/front/paymentstatus.php:121` uses the same builder so the paid label equals `purchase.value`.
4. The checkout label: under `net_products` only, the page data island (`ecommerce_data.tpl`) carries `checkoutValue`, built from the cart with the same rule (`Cart::getOrderTotal(false, Cart::ONLY_PRODUCTS)` minus `Cart::ONLY_DISCOUNTS` excluding the shipping part, clamped at 0), exposed as `window.SCM_ECOM.checkoutValue`. `sendCheckoutConversion` uses it when it is a finite number; otherwise it uses `p.value`. Under `gross_total` the island has no `checkoutValue`, so the checkout label stays byte-identical to 2.3.0 (today it sums the displayed item prices, which is gross for a tax-included theme; this is an observed behaviour the upgrade must not change).
`begin_checkout.value` itself (the GA4 event) is not changed: the basis applies to `purchase` and to Ads conversion values.

Config: `SCM_COOKIE_VALUE_BASIS`, whitelist `net_products|gross_total`, saved through the existing POST handler pattern (admin token, configure right). Install seeds `net_products` (in the install config defaults near `:660-673`); `upgrade-2.4.0.php` seeds `gross_total` only when `!Configuration::getIdByName(...)`. Uninstall deletes it.

This is D3 of `fix-purchase-conversions-and-mobile-product-page` adopted; the table of values per item (`net_products` item price excl. tax) is taken over unchanged.

Alternatives rejected: *margin basis* (needs a maintained cost price and would publish the margin in the page; the old design's reasons stand); *change gross to net for everyone on upgrade* (silently breaks other shops' reporting); *a separate basis per label* (the same order would report different values to GA4 and Ads, which is the thing to avoid).

### D6: Cookieless gate is one predicate
New setting `SCM_COOKIE_GCM_COOKIELESS` (config key, `'GCM_COOKIELESS' => 0` default), front config `gcm.cookieless` (bool). In the bootstrap:
- `choiceMade` is true when the validated `stored` is non-null at start, and set true in `update()`.
- `measurementAllowed(payload) = tagGrant(payload) || (GCM.cookieless && choiceMade)`. It replaces `tagGrant` in `startFromStored`, in `loadTags`'s opening condition, and in `update()` (`grant`). With the setting off the predicate equals `tagGrant`, so basic mode is unchanged by construction; the golden fixture proves it.
- In `loadTags`, `analytics` and `ads` flags become `granted || GCM.cookieless` for the Google configs (GA4 and Ads `config`); Meta and Clarity paths are not touched and keep reading the real payload.
- `update()` with no grant but `cookieless`: runs `loadTags(payload, pushUpdate)` and `becomeReady()` instead of discarding `pending`.
- `if (GCM.adsRedaction && !GCM.cookieless)` guards the `ads_data_redaction` push (`:107`); `url_passthrough` unchanged.
- The order inside `update()` is unchanged (tag request, consent `update`, `scm_consent_update`, queue), so the pings of the first hits see the denied (or granted) state.
- Same-page withdrawal: `update()` already sets `currentPayload` first; delivered events after it carry the new state. Cookies of withdrawn categories are removed by the existing banner code; the test asserts `_ga*` and `_gcl_*` are gone.
- No Google cookie for a denied signal: that is Google's behaviour when `analytics_storage`/`ad_storage` are denied; the module adds no write of its own. e2e asserts the cookie jar after reject (`_ga`, `_ga_*`, `_gid`, `_gcl_au`, `_gcl_aw`, `_gcl_dc`).
- GTM mode: the container loads after any valid choice; the module cannot gate tags inside it, and the README tells the merchant that GA4 and Ads tags must keep Consent Mode checks (built-in consent checks send the cookie-free pings).

Alternatives rejected:
- *Consent Mode "advanced" before any choice* (what Google's default recommends). The owner decided nothing loads before a choice.
- *Default on.* A legal decision belongs to the merchant; default off keeps every existing shop byte-identical.
- *A second setting per tag or per category.* Not requested; one switch is auditable.
- *Hit Google from the server (Measurement Protocol) instead.* More code, and the click identifier would have to be stored first.

### D7: Conversion guards split into permission and personal data
`adsConversionGranted(payload)` stays (`ad_storage` AND `ad_user_data`) for the setting-off path. A new `adsConversionPermitted()` is `mode.ads === 'gtag' && (GCM.cookieless ? choiceMade : adsConversionGranted(currentPayload))` and replaces `adsConversionAllowed` in `dispatchPurchase`, `dispatchCheckoutConversion`, `flushCheckoutsAwaitingAds`, `paidConversion` and `SCM_GCM.adsAllowed`. A new `SCM_GCM.userDataAllowed()` returns `isGranted(currentPayload, 'ad_user_data')` and is the only gate for any `user_data` field; the conversion calls pass no `user_data` today and a test pins the exact key set of every `conversion` event (`send_to`, `value`, `currency`, `transaction_id`). `checkoutsAwaitingAds` is cleared on withdrawal only in the setting-off path (with the setting on a queued checkout is delivered under the denied state after a reject, as the spec says). The server side: the page HTML never contains a hash of e-mail or phone (test greps the rendered confirmation HTML for the SHA-256 of a fixture e-mail and phone).

The fix-vuln negative tests of `ffcfa95` and `683d7da` (`tests/unit/ads-conversion-consent-withdrawal.test.js` and e2e `12-ads-payment-complete-conversion.spec.js`, `11-ads-checkout-conversion.spec.js`) stay and run unchanged with the setting off. With the setting on, new cases cover the denied-state send and the "no conversion before a choice" case.

Alternatives rejected: *drop the guards when cookieless is on* (the personal-data rule would then depend on one flag); *send the conversion only after granting* (the whole point is the refused clicks).

### D8: `choice_page` on the consent record
- Banner (`scm_cookieconsent.js`): `choicePage()` returns `'later'` when `document.referrer` is non-empty and its origin equals `location.origin`, else `'landing'`; `queueRecord` stores it with the item and `recordBody` adds `body.choice_page` (`:172-181`).
- Endpoint: `ScmConsentRecordRequest` gets `FIELD_CHOICE_PAGE = 'choice_page'`, constants `CHOICE_PAGES = ['landing', 'later']`, `hasExpectedKeys` accepts the four key sets (with or without `consent_id`, with or without `choice_page`), a value outside the whitelist, or a non-string, throws, and `choicePage()` returns `null` when absent. `consentrecord.php:97-102` passes it to `insert`.
- Store: `insert(..., $choicePage = null)` writes `NULL` or the quoted whitelisted value; `ROW_COLUMNS` and the CSV export are not changed (the field is statistics, not part of a consent proof; the export of a lookup may include it later). New `countByActionAndPage($idShop, $fromDate, $toDate)` runs one `GROUP BY action, choice_page` query after `assertExportRange` and returns `[action => ['landing' => n, 'later' => n, 'unknown' => n]]`.
- Table: `choice_page ENUM('landing','later') NULL DEFAULT NULL` added to `consentTablesSql()` (`:372-374` area) for new installs and by `ALTER TABLE ... ADD COLUMN` in `upgrade-2.4.0.php`, guarded by `SHOW COLUMNS ... LIKE 'choice_page'`.
- Admin: *Rejestr zgód* tab gets a range form (POST, admin token, same validation as the export) and a table; values escaped with `escape:'html':'UTF-8'`.
- The rate limit and the body size cap (`MAX_BODY_BYTES` 2048) are untouched; the added key fits.

Alternatives rejected: *store the referrer or its host* (new personal-data-adjacent data); *store a free-text page type* (needs validation surface, no gain); *a separate counter table* (a column on the row keeps retention and purge in one place).

### D9: Banner sentence, texts and docs
When the setting is on, the sentence from the spec is appended at render time to the description of every category whose signals include `ad_storage`, before the list reaches both the banner template and the fingerprint (`scm_cookieconsent.php:1820`, A3). Stored texts are not edited, so switching the setting off removes it. The Polish admin hint, the cookie-policy paragraph and the README section are in the spec scenario "Shipped Polish texts"; `docs/cookie-policy-cookieless-pl.md` holds the cookie-policy text for the merchant to copy (it is in `docs/`, excluded from the zip by the build).

### D10: Upgrade 2.4.0 and version
`upgrade/upgrade-2.4.0.php` (`upgrade_module_2_4_0($module)`, CRLF like 2.3.0), idempotent:
1. `Configuration::deleteByName('SCM_COOKIE_GCM_REGION')`.
2. After the delete, seed with `Configuration::getIdByName` (not `hasKey`, per the cache note in `upgrade-2.3.0.php`): `SCM_COOKIE_VALUE_BASIS = gross_total`, `SCM_COOKIE_GCM_COOKIELESS = 0` when absent.
3. Add the `choice_page` column when missing; return false if it is still missing.
Version `'2.4.0'` at `scm_cookieconsent.php:110`. Install: `GCM_COOKIELESS` 0, `VALUE_BASIS` `net_products`, no `GCM_REGION`; uninstall deletes both new keys.

### D12: Clarity shows where ad visitors drop out
Owner request 2026-11-29: use Clarity together with Google Ads to find the problem in the funnel. Facts checked by the team leader on 2026-11-29 against Microsoft's and Google's pages:
- Clarity links a Google Ads account in Clarity itself (Settings → Setup → Get Started → Google sign-in → Link) and then shows an Advertising Dashboard with per-campaign links to recordings and heatmaps; no site code is documented (learn.microsoft.com/en-us/clarity/advertising-dashboard/ad-getting-started).
- Sessions are mapped to campaigns by UTM: "Ensure your campaigns have UTM parameters configured" and "each campaign uses a unique UTM campaign parameter value"; Campaign Insights need "utm_source and utm_campaign" (…/ad-campaign-insights). gclid and auto-tagging are not mentioned. Whether `utm_campaign` may be a campaign ID instead of a name is not stated, and Google has no ValueTrack parameter for the campaign name (support.google.com/google-ads/answer/6305348).
- GA4 keeps priority for auto-tagging over UTM ("in Google Analytics 4 (GA4), auto-tagging is prioritized over manual tagging", answer/3095550), so adding UTM does not change GA4 or Ads attribution.
- Custom events "appear with your other Smart events in the Filters, Dashboard, Settings, and Recordings"; Smart events are listed under the filters' Exclude column, but excluding a custom event is not stated (…/clarity-api, …/filters/clarity-filters). Combining traffic and behaviour filters into a segment is implied, not stated.
- Clarity does not send a playback URL to GA4 (…/ga4-integration), and keeps up to 100,000 recordings per project per day (…/clarity-api).
- URL parameters are masked only on request to Clarity support, page URL only (…/faq).

Decision: the module adds the one thing Clarity cannot get by itself, the shopping steps. In `deliver()` (`gcm_bootstrap.src.js:378`), after the event is dispatched to the Google tag, the six listed event names go to `SCM_GCM.clarity(name, false)`, which already does nothing unless Clarity is running (analytics granted). Name only, no `upgrade`. Everything else is configuration by the owner (tasks 4.3).

Alternatives rejected:
- *An `ad_click` custom tag from `gclid`/`gbraid`.* Clarity documents tags only per page ("A single page can have no more than 128 tags"), not as session filters, and `wbraid`/`gad_source` could not be confirmed in Google's pages; Clarity's own UTM-based Channel and Campaign filters are the documented route. It would also widen the "tags limited to `page_type`" rule.
- *Sending the gclid value as a tag.* An advertising identifier to Microsoft, and Clarity maps by UTM anyway.
- *`identify`.* Forbidden by the existing Clarity requirement.
- *`upgrade` for ad sessions or checkout steps.* The shop is far below 100,000 sessions a day, so prioritising changes nothing.
- *Building on the Clarity–GA4 link.* No playback URL is passed.

### D11: Test contract

| What | Where / name |
|---|---|
| Validity fixture | `tests/unit/fixtures/consent-validity-cases.js` (cases: fresh complete; exactly at lifetime; one day over; lifetime 30 vs age 31; lifetime 800 capped to 365; missing `__ts`; unparsable `__ts`; missing category; extra unknown category id; required category absent from the store; array; string; `null`) |
| Bootstrap validity test | `tests/unit/bootstrap-consent.test.js` (extend) reading the fixture; asserts `SCM_GCM.stored`, `default`, no `update`, no `<script>` for Google, Meta, Clarity |
| Banner validity test | `tests/unit/store-validity.test.js` (new), same fixture, via `SCM_Consent.status()` and `#scm-cookie-banner` visibility |
| Basic-mode golden | `tests/unit/fixtures/basic-mode-golden.json`, produced by running the 2.3.0 bootstrap through the harness for: no choice, reject, partial, accept, returning reject, withdrawal; asserted equal (dataLayer commands and script requests) with `GCM.cookieless=false` |
| Cookieless unit | `tests/unit/cookieless-measurement.test.js`: first visit loads nothing; reject loads `gtag/js` once, `config` per id, all signals denied; stored reject on a later page; pending events delivered after reject; withdrawal ordering; Meta/Clarity not loaded; GTM mode; redaction not pushed; conversions after reject carry exactly `send_to`, `value`, `currency`, `transaction_id`; `userDataAllowed()` false after withdrawal; no conversion before a choice |
| External gtag.js | `tests/unit/external-gtag.test.js`: a `<script src="https://www.googletagmanager.com/gtag/js?id=G-X">` in the document, no GTM; asserts `mode.ecommerce === 'gtag'`, events as `gtag` commands, zero added `gtag/js` scripts, also with `adsForceDirect`; combos with own GTM and external GTM never produce a second `gtm.js` or `gtag/js` |
| Overlay | `tests/unit/overlay-dismiss.test.js` (jsdom: click on `.scm-overlay` stores nothing, banner stays, no record sent; X and Escape still store `reject_optional`); e2e phone project: tap outside the sheet |
| Region | PHPUnit `tests/php/ScmModuleConfigTest.php` or the existing install/upgrade e2e `01-upgrade.spec.js`: key absent after 2.4.0; `SCM_GCM_DATA.config` has no `region`; form has no field; dataLayer has one `default` |
| Value | `tests/php/ScmPurchaseValueTest.php` with `tests/php/fixtures/purchase-gross-2.3.0.json` and net cases (plain, 10 % voucher, free-shipping rule, discount above products, rounding, `gross_total` identical to 2.3.0); e2e `15-value-basis.spec.js` (one order under each basis: GA4 `purchase.value`, purchase conversion, paid conversion (status endpoint `value`), checkout conversion are equal under net and identical to 2.3.0 under gross; switch by POST with and without token) |
| Record field | `tests/php/ScmConsentRecordRequestTest.php` (accepted/rejected values, four key sets), `tests/php/ScmConsentRecordStoreTest.php` (insert with and without the field; `countByActionAndPage` with fixtures incl. unknown; range validation), `tests/unit/consent-record.test.js` (referrer same-origin, foreign, empty), e2e `13-consent-records.spec.js` (extend: row has no referrer; 400 on `other`; counts table) |
| Cookieless e2e | `tests/e2e/specs/14-cookieless-measurement.spec.js`: Google hosts stubbed with `page.route` (`googletagmanager.com`, `google-analytics.com`, `googleadservices.com`, `doubleclick.net`), requests captured; setting on: no request before a choice; after reject the stub receives the library and a collect hit with `gcs=G100`; cookie jar has none of `_ga`, `_ga_*`, `_gid`, `_gcl_au`, `_gcl_aw`, `_gcl_dc`; partial, accept, second page; order flow after reject sends purchase, paid and checkout conversions once; withdrawal; setting off identical to `06-consent-basic.spec.js`; projects phone (390x844) and desktop (1366x768) |
| Config key names | `SCM_COOKIE_GCM_COOKIELESS` (0/1), `SCM_COOKIE_VALUE_BASIS` (`net_products`/`gross_total`), removed `SCM_COOKIE_GCM_REGION`; form field names equal the key names (the module's convention, `CONFIG_PREFIX . 'GCM_COOKIELESS'`) |
| Selectors | `#scm-btn-close`, `#scm-overlay`, reject/accept buttons as in `tests/e2e/specs/helpers.js` `chooseConsent`, `SCM_GCM.stored`, `SCM_GCM.mode`, `window.SCM_ECOM.checkoutValue` |
| Upgrade | `01-upgrade.spec.js`: chain ends at 2.4.0; region deleted; `VALUE_BASIS=gross_total`, `GCM_COOKIELESS=0` when absent; kept when present; column exists; second run is a no-op |
| Docs | a test that every new config key and `choice_page` appear in README (as in the 2.0.0 plan) |
| Clarity shopping steps | `tests/unit/clarity-diagnostics.test.js` (jsdom, Clarity stub recording calls): each of the six events gives exactly `['event', name]`; no `upgrade`; no other argument; `view_item_list`, `select_item`, `view_cart`, `remove_from_cart` give nothing; queued `add_to_cart` reaches Clarity only after the grant; analytics denied with `GCM.cookieless=true` gives no Clarity call; only `page_type` is ever `set`. e2e `08-clarity.spec.js` (extend): an order flow with analytics granted records the six names once each and no call contains the order reference |

## Risks / Trade-offs

- **[Legal grey area of cookie-free pings]** The module sends a request to Google after a refusal; whether art. 399 PKE / ePrivacy 5(3) covers it is unsettled, and art. 6(1)(f) RODO is the claimed basis for the processing. → Default off, an explicit admin hint, README and cookie-policy text, banner sentence while on; the owner decides per shop. Not legal advice.
- **[Ads modelling impact]** Cookie-free pings feed conversion modelling; the modelled share and its latency are Google's, and the reported conversions can include modelled ones. → The owner keeps the paid action as the only Primary conversion and reads the action breakdown before judging results (memory: the earlier micro-conversion mix-up).
- **[Value change moves ROAS]** Net value drops by VAT and shipping, so every target ROAS must be recalculated (break-even ROAS = 1 / margin on a net basis). → Upgrades keep gross; the notice names it; an owner task in tasks.md.
- **[Redaction off]** With the setting on, `ads_data_redaction` is not set, so ad-click identifiers stay in the pings. → That is the point of the setting; the admin form says so; the merchant's policy text says so.
- **[GTM containers]** In GTM mode the module cannot control tags inside the container; a container tag without consent checks could write cookies after a refusal. → README warning, e2e uses the module's own direct mode, the red team checks the documented container case.
- **[Stale-store gating can re-ask visitors]** Visitors with an old or incomplete store now see the banner and are tracked as no choice, as the banner already did. → Intended (F1); the consent register shows the re-asks.
- **[Landing counts are an upper bound]** Referrer-stripping makes later choices look like landing (A4). → Documented next to the table.
- **[Overlay change]** Some visitors expect a tap outside to close. → The X button remains; the owner decided.
- **[Region removal]** A shop that relied on region mode loses all-granted outside the list. → The upgrade deletes the key and the README states it; BREAKING in the proposal.
- **[Unarchived specs overlap]** `add-consent-records`, `add-ads-checkout-conversion`, `add-ads-payment-complete-conversion` and `fix-purchase-conversions-and-mobile-product-page` have specs not yet merged into `openspec/specs/`. → Archive in that order before this change; this change's `consent-records` delta is ADDED-only, and its conversion-guard text is a MODIFIED of the main spec requirement that will need a re-check against "Ads conversions check consent at send time" at archive time.
- **[Clarity sees the gclid in page URLs]** With analytics granted but advertising refused, Clarity (Microsoft) records the landing URL with its click parameters. → Owner task 4.3 asks Clarity support to mask `gclid`, `gbraid`, `wbraid`; UTM mapping does not depend on them.
- **[Clarity matching is configuration]** Without a unique `utm_campaign` per campaign Clarity cannot map sessions, and the ID-vs-name question is undocumented. → Owner task 4.3 uses literal campaign-level suffixes and checks the Advertising Dashboard after 3–5 days.
- **[`user_data` guard without a feature]** The module sends no `user_data` today, so the guard is a regression pin. → Documented as such; a future enhanced-conversions change must go through `userDataAllowed()` and the server check.

## Migration Plan

1. Merge 2.3.0 (`add-consent-records`) first; this branch stacks on it.
2. Deploy 2.4.0 zip; the upgrade deletes the region key, seeds `gross_total` and `GCM_COOKIELESS=0`, adds the column. Behaviour on an upgraded shop is 2.3.0 plus F1/F3/F4 and the region removal; Google numbers do not change.
3. Owner (after deploy, not code): read the *Rejestr zgód* counts for a week; when ready turn `Pomiar bez plików cookie` on and update the privacy and cookie policy text; later switch the value basis, recalculate and set the Ads tROAS (net break-even), annotate Ads and GA4 with the switch date; keep the paid action the only Primary conversion.
4. Rollback: switch the setting off (basic mode returns immediately); switch the basis back to `gross_total`; the column and keys are harmless; a downgrade to 2.3.0 ignores the new keys and column (the old request parser would 400 a body with `choice_page`, so roll back the JS and PHP together).

## Open Questions

- Whether the reference shop's GTM container should get a Consent Mode template check; deferrable, it does not change the module.
- Whether to export `choice_page` in the CSV of a lookup; deferrable.

## Leader decisions during apply (2026-11-29)

From the red-test round (tester-consent-js):
- **L1.** An unparsable `__ts` makes a store invalid in both scripts (D1 "`__ts` parses"); a missing `__ts` stays valid. The banner's `readConsentStore` changes accordingly.
- **L2.** The banner caps the lifetime at `min(expiryDays, 365)` like the bootstrap.
- **L3.** `SCM_Consent.status().hasConsent` follows the same verdict, so an invalid or incomplete store reports `false` (one rule everywhere).
- **L4.** For a valid store the `default` carries the stored grants, as in 2.3.0 and the basic-mode golden; the spec scenario "Complete store within its lifetime" was corrected (it said "denied").
- **L5.** `security_storage` stays granted under `securityGranted`; "every signal denied" in the scenarios means the other signals.
- **L6.** The bootstrap ignores any `config.region` it might still receive (one `default`, no `region` key), not only the PHP side.
- **L7.** The existing `consent-record.test.js` body assertions gain `choice_page: 'landing'` once D8 lands. That expectation change is approved and goes in its own `test:` commit that says why.
- **L8.** The harness `tests/unit/support/load.js` now writes an explicit `false` for every optional category a test's `opts.consent` omits, so pre-existing stores stay complete under D1. This is a harness change, not an assertion change.

From the red-test round (tester-consent-php-e2e):
- **L9.** The front config object is `window.SCM_GCM_DATA.config`, as in 2.3.0 and the JS harness; earlier mentions of `SCM_GCM_DATA.gcm` were a naming slip and now read `.config`.
- **L10.** `ScmConsentRecordStore::insert(..., $choicePage = null)` omits the column when the value is null. The column defaults to NULL, so the stored row matches D8, and the existing six-column insert test stays valid.
- **L11.** `submitScmGcm` (and every save that touches the two new settings) is POST-only with the admin token; a GET changes nothing. This closes the GET-save gap for this tab as part of 2.2.
- **L12.** The admin counts form follows the tester's selectors: `#scm-records-counts-form`, fields `scm_counts_from`, `scm_counts_to`, `scm_records_token`, button `#scm-records-counts-submit`, table `#scm-records-counts` with `tr.scm-count-row[data-action]` and `td.scm-count-landing|later|unknown`. `countByActionAndPage` returns all three actions in `ACTIONS` order with integer `landing`, `later`, `unknown`.
- **L13.** `ScmPurchaseValue::fromTotals` returns floats `value`, `tax`, `shipping`; an unknown basis or a missing input key throws `InvalidArgumentException`. Under a free-shipping rule the non-shipping discount is `total_discounts_tax_excl - total_shipping_tax_excl`, as the generated 2.3.0 fixture shows.
- **L14.** Approved expectation changes for 2.4.0, in their own `test:` commit: the `2.3.0` version pins in `01-upgrade`, `09-payment-guard:425`, `12-ads-payment-complete-conversion` and `13-consent-records` move to `2.4.0`; the exact column list in `13-consent-records` gains `choice_page`; `06-consent-basic` test 1b drops the phone overlay tap as a closer, because D2 makes that tap do nothing (covered by `16-overlay-tap`); L7 for `consent-record.test.js`.
- **L15.** The "employee without configure rights" case for the counts form is not automated (it needs a restricted back-office profile); wrong-token, missing-token and GET cases are, and `red-team-authz` checks the rights path in 3.2.
- **L16.** `06-friction.spec.js:494` fails on the unchanged 2.3.0 module because the e2e recorder loses entries: the module pushes `form_abandon` on `pagehide`, but the `exposeFunction` binding call made during the page's own unload is dropped on Edge 158 with Playwright 1.64.1. The recorder in `tests/e2e/specs/helpers.js` keeps entries pushed after `beforeunload`/`pagehide` in `sessionStorage` and hands them over on the next page, with an id so none is counted twice. This is a harness fix, not an assertion change; it has its own `test(e2e):` commit.
- **L17.** (reviewer of implementer-js, medium) A reject saved under 2.3.0 must not turn into cookieless pings without the visitor seeing the new sentence. With the setting on, the banner stamps a saved choice `__cl: 1`; an unstamped store that leaves any Google signal denied counts as no choice, so the banner asks once. An unstamped accept-all stays valid, so granted visitors are not asked again. The stamp is ignored with the setting off, so the basic-mode golden is unchanged. New requirement in `consent-gated-tag-loading`.
- **L18.** (reviewer, info, adopted) A `__ts` more than one day in the future is invalid in both scripts, so a skewed or forged timestamp cannot keep a store alive forever.
- **L19.** Approved test changes: the basic-mode golden comparison drops only Clarity `['event', <name>]` calls whose name is one of the six D12 shopping steps (the golden stays the 2.3.0 recording); `cookieless-measurement.test.js` "Withdrawal on the page" asserts "no second request" over Google hosts only, because its own tags configure Meta and Clarity, which accept-all correctly loads. Own `test:` commit.
- **L20.** Docs (2.8) say that after a reject with the setting on, `search` and the engagement events also go out as denied pings. `scm_cookieconsent.php` injects `expiryDays` as `(int) EXPIRY_DAYS ?: 365` (D1).

From the implementation round (implementer-php, implementer-js and their reviewers):
- **L21.** Approved test fix: `cookieless-stamp.test.js` mapped `ad_personalization` to category 5, but the module grants it from category 4 (category 5 is `personalization_storage`). The "everything but personalisation" partial is replaced by "everything but advertising", and a store denying only category 5 is kept as a passing guard. The two later-page cookieless tests seed a stamped reject (L17). Own `test:` commit.
- **L22.** The module's own `adminPageTokenIsValid()` compares the URL `token` with `Tools::getAdminTokenLite('AdminModules')`, the same value the core checks before `getContent`. A test cannot tell the two checks apart, so the e2e wrong-token and GET cases prove the combined guard; the module check is defence in depth. `red-team-authz` checks it in 3.2.
- **L23.** The free-shipping value fix (`max(0, discounts - shipping)`, reviewer L1) gets a PHPUnit regression case. The other Consent Mode flags saved by `submitScmGcm` (`GCM_ENABLED`, `GCM_URL_PASSTHROUGH`, `GCM_ADS_REDACTION`, `GCM_SECURITY_GRANTED`) get the same exact `'0'`/`'1'` whitelist as `GCM_COOKIELESS`, through one pure, tested helper.
- **L24.** The `TypeError ... reading 'mode'` printed by `friction-errors.test.js` is a test artefact present since before 2.4.0: those tests delete `window.SCM_GCM` and then fire DOMContentLoaded, so the bootstrap's own listener fails. No production change.
- **L25.** Release note (2.8): consent records answer 503 between copying the 2.4.0 files and running the upgrade; GET saves on the other admin tabs stay the known follow-up 4.1 of fix-purchase-conversions-and-mobile-product-page.

From the red team on 2.4.0 (report `build/red-team/2026-11-30-2.4.0.md`, local):
- **L26.** (privacy F1, medium, accepted) Cookieless pings after a reject would send the full page URL, including order keys or reset tokens in the query. While a configuration runs only because of the cookieless setting (its signal denied), `page_location` keeps the origin, path and only `gclid`, `gbraid`, `wbraid`, `dclid`, `utm_*`; `page_referrer` is the referrer origin. Granted configurations are unchanged (basic-mode golden stays).
- **L27.** (privacy F2, low, accepted) "anonimowy" is wrong, because an IP address is personal data. The banner sentence and the policy paragraph now say "pomiar bez plików cookie", and the paragraph names the visit and purchase data (search, checkout start, order number and value). The docs test constant changes with it, in its own `test:` commit.
- **L28.** (privacy F3, low, accepted) If no category controls `ad_storage`, the sentence goes on the first optional category, so a choice stamped `__cl` always followed a shown notice.
- **L29.** (abuse F3, medium, accepted) Covering index `idx_counts (id_shop, recorded_at, action, choice_page)` in install and in the 2.4.0 upgrade.
- **L30.** (abuse F4, low, accepted) The upgrade re-checks column and index after a failed `ALTER` and succeeds when they exist.
- **L31.** (abuse F1 and F5, medium and low, accepted as notes) Records come from the browser, so the counts are indicative; a signed banner nonce is out of scope for 2.4.0. The counts tab and README say so, and that re-asked visitors are counted again and an empty referrer counts as landing.
- **L32.** Not accepted, with reasons: abuse F2 (the checkout conversion value has always come from the visitor's browser and consent was never an abuse gate; Google drops conversions without a click id); abuse F6 (the bootstrap defines `window.SCM_GCM` synchronously in the head before the banner script runs, so the stamp source cannot be missing while the bootstrap is present); authz info (the POST gate sits in `handleRequestActions`, the only caller); injection info (`choice_page` can be spoofed, covered by L31).
- **L33.** Dev and CI only (security-researcher-deps): `.github/workflows/build.yml` gets `permissions: contents: read`, actions pinned to commit SHAs with version comments and `persist-credentials: false`; the e2e images are pinned to exact versions. The PrestaShop 8.1.7 test image stays as the oldest target and the README says shops should run 8.2.9 / 9.2.1 or later. Nothing of this ships in the zip.
- **L34.** (reviewer of the L26 fix) Campaign tags are an exact list (`utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_id`, `utm_source_platform`, `utm_creative_format`, `utm_marketing_tactic`), not the `utm_` prefix, so an invented `utm_*` parameter cannot carry an e-mail address to Google. Bypass cases (`gclid[]=`, percent-encoded names, fragments, `javascript:` or credentialed referrers, empty referrer, `adsForceDirect` beside a GTM id) become unit tests, and one e2e case opens an order confirmation with `key=SECRET&gclid=A` after a reject and checks that no captured Google request contains `SECRET`. Not in scope, documented in the README: a GTM container's own tags and another module's `gtag.js` configuration send what they are configured to send; a theme or server Referrer-Policy of `unsafe-url` would expose the query in the Referer header (browsers default to `strict-origin-when-cross-origin`). Whether the Ads tag takes its URL from `page_location` is not documented by Google; the e2e stub checks the command, not Google's processing.

From the red-team re-run on the fixes (privacy):
- **L35.** (N1, medium, accepted) The category sentence sits in a collapsed accordion on the settings screen, so a reject on the first screen was stamped `__cl` without the visitor seeing it, against L28. While the setting is on, the intro of the first screen also ends with the sentence (render time, part of the fingerprint). The category sentence stays as the detail. New requirement in `consent-banner-choices`.
- **L36.** (N2 and N3, low, accepted as docs) The page-address cleaning covers the configurations the module starts with `gtag.js`; a GTM container, another module's `gtag.js` and GA4 enhanced measurement (outbound clicks, file downloads, site search read from the live URL) are outside it. `docs/cookie-policy-cookieless-pl.md` gets a note for the merchant to drop the bracket about the page address when the shop uses GTM or another module's `gtag.js`; README and owner task 4.1 say to turn off enhanced measurement for outbound clicks, file downloads and site search while the setting is on.
- **L37.** (N4, info, not accepted) The path is kept: stock PrestaShop puts keys and tokens in the query, not in the path; a third-party module that puts a token in a path segment is outside this module.
- **L38.** (abuse re-run, low, accepted) With a PrestaShop query cache on, the identical `SHOW COLUMNS` / `SHOW INDEX` re-check in `upgrade-2.4.0.php` could return the cached "absent" answer after a successful `ALTER`, so the upgrade reports failure and the version does not advance (a rerun fixes it). Both schema checks call `executeS($sql, true, false)` (no cache). The abuse re-run found no way for the re-check to report success on a missing column or index.
