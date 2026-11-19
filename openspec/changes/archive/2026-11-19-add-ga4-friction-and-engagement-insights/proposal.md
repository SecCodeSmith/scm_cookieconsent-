# Proposal

## Why

Module 1.8.0 records the whole GA4 shopping journey (lists, product, cart, checkout steps, purchase, login, sign-up, search). It does not say **why** a visitor drops out. The store owner can see that people leave between `begin_checkout` and `add_payment_info`. They cannot see that the voucher was rejected, that the postcode field failed validation, that the product was out of stock, or that visitors kept clicking an image that does nothing. Micro-conversions that are not purchases (contact form, newsletter, phone click, file download, product engagement) are not recorded either, so "full event collection" is not yet true.

The owner wants every one of these signals in GA4 and wants to watch heatmaps and session recordings of the pages where visitors get stuck. The consent setup (RODO) must stay exactly as it is.

## What Changes

- **Shop-flow error events.** These fire when the shop refuses something the visitor tried: add to cart refused (out of stock, minimum quantity), cart update error, voucher rejected, form errors on checkout, address, registration, login and contact (field **names** only, never values), and server-side page errors on the cart, checkout and account pages.
- **Behaviour friction events.** `rage_click` (repeated clicks on one spot), `dead_click` (a click on something that looks clickable and does nothing), `scroll_depth` (25/50/75/100 %) and `form_abandon` (the visitor started a form and left without sending it, with the last field name). These listeners run **only while analytics consent is granted**.
- **Empty-result events.** `search_no_results`, `filter_no_results` (a facet filter returned an empty list) and `view_out_of_stock` (an unavailable product or combination was viewed).
- **Micro-conversions.** `generate_lead` for a sent contact form and a newsletter sign-up (`lead_source`), `contact_click` for `tel:`, `mailto:`, WhatsApp, Messenger and SMS links (method only, never the number or address), `outbound_click` and `document_download` (including PrestaShop product attachments), and product engagement: `select_content` for the image gallery, zoom, product tabs and quick view, `share` for share buttons and `add_to_wishlist` where the wishlist module is installed.
- **Microsoft Clarity (heatmaps and session recordings), consent-gated.** A new optional *Clarity project ID* field on the Integrations tab. The Clarity script is **not loaded** until the existing analytics consent is granted, follows the Meta Pixel loader pattern, receives Clarity's consent signal, and stops and clears its cookies when consent is withdrawn. Checkout, account and order pages are fully masked, and `identify` is never called. Friction events are mirrored to Clarity as custom events, so the recordings of stuck sessions can be filtered.
- **No change to consent (RODO) settings.** Categories, their Consent Mode signals, banner texts, GCM defaults, region, wait time and cookie lists stay untouched, on install and on upgrade. When a Clarity ID is saved, the admin shows an information notice that the merchant should name Clarity in the analytics category description and the privacy policy. The module does not edit them itself.
- **Routing reused.** Every new GA4 event goes through the existing `SCM_GCM.event()` (flat GTM shape / direct `gtag`) or `SCM_GCM.track()` (when it carries `items`), so it works in GTM and direct `gtag.js` modes without new routing. The bootstrap gains a small read-only consent accessor (`SCM_GCM.granted()`, `SCM_GCM.onConsent()`) used by the friction listeners and the Clarity loader.
- **Committed unit tests.** A dependency-free `node:test` suite under `tests/unit/` for the new front-office JS, next to new Playwright e2e specs in the existing Docker suite.
- **Docs.** README event table, GTM trigger names, the GA4 custom-definition list to register, and a Clarity section covering consent, masking and the privacy-policy note.

Not a breaking change. Existing events, payloads, config keys and consent behaviour stay as they are. Module version `1.8.0 → 1.9.0`.

## Capabilities

### New Capabilities

- `ga4-friction-events`: signals that show where a visitor got stuck. These are shop-flow errors, behaviour friction (rage and dead clicks, scroll depth, form abandonment) and empty results, with their trigger rules, payloads, rate limits, the consent rule for behaviour listeners, and the rule that no form values or personal data are sent.
- `ga4-engagement-events`: non-purchase conversions and engagement. These are leads (contact, newsletter), click-to-contact, outbound links, document downloads and product engagement (gallery, zoom, tabs, quick view, share, wishlist).
- `clarity-integration`: optional Microsoft Clarity heatmaps and recordings. It covers the admin setting and its validation, loading only under the existing analytics consent, consent withdrawal, page masking, the no-identify rule, and mirroring of friction events.

### Modified Capabilities

_None._ `openspec/specs/` is empty. The events here rely on the `SCM_GCM.event()` / `SCM_GCM.track()` routing that the in-progress changes `add-google-ads-conversion-tracking` (`google-tag-integration`) and `complete-ga4-ecommerce-measurement` (`ga4-user-events`) specify. This change does not alter those requirements. The `search` event keeps its shape, and the zero-result case is a separate new event.

## Impact

- **Head bootstrap** `views/js/src/gcm_bootstrap.src.js`: consent accessor plus the consent-gated Clarity loader. Its minified copy in `views/templates/hook/gcm_bootstrap.tpl` is regenerated.
- **New front-office JS** (ES5, no dependencies, unminified like `scm_ecommerce.js`): `views/js/scm_friction.js` and `views/js/scm_engagement.js`, registered in `hookDisplayHeader()`.
- **PHP module** `scm_cookieconsent.php`:
  - `buildEcommercePageData()` adds server-side signals: page errors, zero-result search, out-of-stock product, a pending lead event.
  - `hookDisplayHeader()` passes the Clarity ID and the mask flag.
  - `saveIntegrations()` validates the Clarity ID.
  - New config key `SCM_COOKIE_CLARITY_ID`.
  - Hook registration for the newsletter outcome, plus the contact-form outcome as the research confirms.
  - `upgrade/upgrade-1.9.0.php`. Version `1.9.0`.
- **Admin template** `views/templates/admin/configure.tpl`: the Clarity field and the help copy (Polish), the GTM how-to, and the event list.
- **Tests**: `tests/unit/` (new, `node --test`) and new specs in `tests/e2e/specs/`. `build.ps1` already excludes `tests/`.
- **Third-party data flow**: Clarity sends recordings to Microsoft. This only happens after analytics consent, with masking, and is documented for the merchant's privacy policy. It is opt-in: an empty Clarity ID means nothing loads.
- **No new runtime dependencies.** Red team after implementation (new config, new outbound script, new hooks, personal-data-adjacent signals).
- **Out of scope (follow-ups):** JavaScript error and 404 / Core Web Vitals events (not chosen), Clarity `identify` and any `user_id`, new consent categories, automatic edits of category texts, and server-side Measurement Protocol.
