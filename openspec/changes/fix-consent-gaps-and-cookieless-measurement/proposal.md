# Proposal

## Why

A review of the 2.3.0 consent flow found four places where the stored choice, the banner and the Google tag disagree with each other, and one measurement gap that the owner wants to close in a way that stays inside the consent model:

- **F1 Stale or incomplete stored choice.** The banner script discards a choice older than the configured lifetime or one that misses a current category, but the head bootstrap does not. A year-old or half-complete `scm_consent` still sets the Consent Mode `default` and `update`, loads Google, Meta and Clarity while the banner shows again (`views/js/src/gcm_bootstrap.src.js:22-28,44,112,542-557`; the banner rule is `views/js/scm_cookieconsent.js:91-124`).
- **F3 A tap outside the banner stores a one-year refusal on phones.** The overlay click calls `dismissBanner` (`scm_cookieconsent.js:808-810`); only the desktop CSS makes the overlay ignore pointer events (`views/css/scm_cookieconsent.css:339`).
- **F4 External gtag.js.** When another module already printed `gtag/js` and there is no GTM, the direct branch is skipped, the ecommerce mode stays `none`, and GA4 events are pushed in the GTM shape that gtag.js ignores. `adsForceDirect` loads gtag.js a second time to work around it (`gcm_bootstrap.src.js:450-525`).
- **Region mode** (`GCM_REGION`) adds a second all-granted `default` for everyone outside the listed countries. It is a legal footgun for a shop that sells in Poland and it is untested; the owner removes it.
- **F5 Conversion value is gross.** `purchase.value`, the paid Ads label and (by item prices) the checkout label report a value with VAT and shipping, which inflates ROAS. This was designed (D3 of `fix-purchase-conversions-and-mobile-product-page`) but never built.
- **Gap: Google loses the click after a refusal.** Measured on x-kom.pl on 2026-11-29: nothing goes to Google before a choice; after "Odrzucam niewymagane" the Google tag loads with every signal denied (`gcs=G100`) and sends cookie-free Ads and GA4 pings that carry the gclid, with no ad cookies set. This module sends nothing after a refusal, so every refused click is invisible to Ads. The owner chose to offer the same model as an opt-in setting, and to measure how many clicks are still lost before a choice (F7).

## What Changes

- **F1.** The bootstrap applies the banner's validity rule at read time: lifetime from `__ts` (capped at 365 days) and an explicit value for every current optional category. An invalid store counts as no choice for the default, the update, tag loading, Meta and Clarity. `expiryDays` is injected into `SCM_GCM_DATA.gcm`. A shared golden fixture is read by the bootstrap test and the banner test, so the two scripts cannot drift.
- **F3.** A tap or click on the overlay does nothing on every viewport. The X button and Escape keep today's behaviour (`reject_optional` on a first decision).
- **F4.** With an external `gtag/js` and no GTM the module reuses it: mode `gtag`, `config` for its own ids, never a second `gtag/js` request, also on the `adsForceDirect` path.
- **Region mode removed. BREAKING for shops that set it:** `GCM_REGION` leaves the admin form, the front config and the bootstrap (a single `default`); `upgrade/upgrade-2.4.0.php` deletes the key; README updated.
- **F5 value basis.** New setting `SCM_COOKIE_VALUE_BASIS` (`net_products` or `gross_total`): new installs get `net_products`, upgrades keep `gross_total` until an employee switches. It drives `purchase.value`, `tax`, `shipping`, the purchase item prices and every Ads conversion value the module sends. **BREAKING for reporting** the day a shop switches: values drop by VAT and shipping, so a target ROAS must be recalculated. The value-basis tasks in the old change are struck with a pointer here.
- **Cookieless measurement after a choice.** New setting `SCM_COOKIE_GCM_COOKIELESS`, off by default on install and upgrade. Off: unchanged. On: nothing loads before a valid choice; after any valid choice (reject, partial, accept) the Google tag loads, denied signals stay denied, Google sends cookie-free pings, and no Google cookie or storage is written for a denied signal. `ads_data_redaction` is not set. Queued e-commerce events and the three Ads conversions are delivered under the denied state; hashed e-mail or phone and anything personal still need `ad_user_data` at send time, in the browser and on the server. Meta Pixel, Clarity and non-Google tags never load without their category. README, the cookie-policy text for merchants and the advertising category text describe the pings and the legal basis, and state that the applicability of art. 399 of the Polish Electronic Communications Law (ePrivacy art. 5(3)) to cookie-free pings is unsettled.
- **Measure the remaining loss (F7).** The consent record gets a `choice_page` field (`landing` or `later`, derived from a same-origin `document.referrer`), validated server-side as a whitelist; the *Rejestr zgód* tab shows counts per action and per landing/later.
- **Clarity diagnostics for ad traffic.** While Clarity runs (analytics consent only), the six shopping steps (`view_item`, `add_to_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase`) are also sent to Clarity as custom events, name only. With the owner's Clarity–Google Ads link and a unique `utm_campaign` per campaign, recordings of ad visitors can be filtered by campaign and by the step where they stopped. No new tag, identifier or storage.
- Version 2.4.0; `upgrade/upgrade-2.4.0.php`.

## Capabilities

### New Capabilities
- `consent-records`: only the requirements this change adds (the choice-page field and its counts). The capability is introduced by the unarchived change `add-consent-records`; this delta uses ADDED only, so the two merge in either order of archiving as long as `add-consent-records` is archived first.
- `clarity-integration`: only the requirement this change adds (shopping steps marked in Clarity). The capability is introduced by the unarchived change `add-ga4-friction-and-engagement-insights`; ADDED only, archive that change first.

### Modified Capabilities
- `consent-banner-choices`: a stored choice is valid only when fresh and complete (both scripts); the overlay does nothing; the advertising category text names the cookie-free measurement.
- `consent-gated-tag-loading`: the "first-choice" rules, the basic-mode wording, the queue, stored grants, withdrawal, per-category loading, the GTM mode and the Ads conversion rule gain the opt-in cookieless branch; invalid store counts as no choice.
- `google-tag-integration`: external `gtag.js` is reused; the Ads-only direct tag never requests `gtag.js` a second time; tag mode resolution covers the reuse; no region-scoped default; no `ads_data_redaction` when cookieless is on.
- `google-ads-conversion-tracking`: conversion value follows the configured basis; the consent rule for conversions covers the denied-state send and keeps personal data behind `ad_user_data`.
- `ga4-ecommerce-events`: `purchase` value, tax, shipping and item prices follow the value basis.

## Impact

- Code: `views/js/src/gcm_bootstrap.src.js` and its minified copy in `views/templates/hook/gcm_bootstrap.tpl`; `views/js/scm_cookieconsent.js` (+ `.min.js`); `views/js/scm_payment_wait.js` only for the value it relays; `scm_cookieconsent.php` (config keys, admin form, front config, purchase payload, ledger basis, records tab); `controllers/front/paymentstatus.php:121`; `controllers/front/consentrecord.php`; `classes/ScmConsentRecordRequest.php`, `classes/ScmConsentRecordStore.php`; `views/templates/admin/configure.tpl`; `upgrade/upgrade-2.4.0.php`; README.
- Data: one nullable column on `scm_cookie_consent_record`; two configuration keys added, one removed. No new personal data.
- Behaviour with the new setting on: requests to Google after a refusal. This is a legal and an Ads-modelling decision for the shop owner, not a default.
- Clarity: the six shopping-step names reach Clarity only while it already runs under analytics consent; linking Google Ads in Clarity and the UTM suffixes are owner configuration, not code.
- Out of scope: Clarity custom tags beyond `page_type`, Meta Conversions API, server-side tagging, margin-based value, per-shop settings beyond what exists, the unfinished mobile product page work.
