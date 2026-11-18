# scm_cookieconsent — GDPR / RODO Cookie Consent

A professional cookie consent module for PrestaShop **1.7 / 8.x / 9.x** — compliant with the **GDPR** (Regulation 2016/679), Polish **UODO** guidelines and **Google Consent Mode v2**.

![Cookie consent banner — centered modal, Polish locale](docs/banner-modal-pl.png)

## Key features

| Status | Feature |
| --- | --- |
| ✅ | Granular consent per category (Essential, Analytics, Marketing, custom) |
| ✅ | **Multilanguage out of the box: Polish, English, German, French** (other shop languages fall back to English); every text editable per language from the admin panel |
| ✅ | Google Consent Mode v2 in **basic mode** (1.9.0) — `consent default` (all denied) is recorded, but no Google tag is requested until the visitor grants a category; `consent update` follows the choice |
| ✅ | Automatic tag injection: **Google Tag Manager**, **Google Analytics 4**, **Google Ads** (gtag.js) — requested only after the matching consent, never before |
| ✅ | **Google Ads purchase conversions** sent by the module itself (`conversion` event with `send_to`, value, currency, transaction_id) — in direct `gtag.js` mode, or alongside GTM with an opt-in switch |
| ✅ | **Meta Pixel** loaded only after marketing consent (`ad_storage=granted`) — zero requests to Meta before consent; `fbq consent grant/revoke` |
| ✅ | `scm_consent_update` dataLayer event after every consent change — ready-made GTM trigger |
| ✅ | **Full GA4 recommended event set** for shops: product lists and clicks, product views, cart, checkout steps (shipping, payment), purchase with vouchers, login, sign-up and search — no personal data |
| ✅ | Three banner positions: bottom bar, centered modal, bottom-left panel |
| ✅ | Active cookie removal on rejection (wildcard `*` support) |
| ✅ | Configurable consent lifetime (default and maximum 365 days), JSON `scm_consent` cookie with `SameSite=Lax` |
| ✅ | Reopen widget + a text link "Zmień ustawienia cookies" in the footer of every page (`SCM_COOKIE_SHOW_FOOTER_LINK`, on by default) |
| ✅ | Two-screen banner (1.9.0): a short first screen with three buttons ("Akceptuję wszystkie" filled, "Ustawienia cookies" and "Odrzuć opcjonalne" outlined; accept and reject are exactly the same size) and a settings screen with one expandable card and switch per category ("Wróć", "Zapisz wybór", "Akceptuję wszystkie"). Bottom sheet on phones, card docked to the bottom centre from 768 px. Optional switches never start on |
| ✅ | No pre-checked optional toggles (GDPR art. 4(11) compliant) |
| ✅ | Editable brand colors (HEX) with live preview |
| ✅ | Legal footer with GDPR art. 6(1)(a) legal basis, data subject rights and the right to lodge a complaint |
| ✅ | Full accessibility: `role="dialog"`, `role="switch"`, focus trap, ESC, `focus-visible` |
| ✅ | Zero JS dependencies (~7 kB), ES5, works in IE 11+ |
| ✅ | `prefers-reduced-motion` respected |

## Languages

Default texts and default cookie categories ship in **Polish, English, German and French**. The module picks the right language automatically:

- **Banner texts** are stored per shop language (`Configuration` multilang values). Each installed language gets the bundled translation for its ISO code; any other language receives the English fallback. All texts are editable per language in the **Texts** tab.
- **Cookie categories** store their name and description per language (`scm_cookie_categories_lang` table). The CRUD form in the **Cookie categories** tab shows one field per installed language; empty translations inherit the default-language value.
- The front-office banner always renders in the visitor's current shop language.

## Admin panel (7 tabs)

1. **Settings** — data controller (name, address, e-mail), privacy policy URL, consent lifetime, banner position, reopen widget visibility
2. **Texts** — title, intro, all button labels, toggle labels and the legal footer — each editable per language
3. **Cookie categories** — full CRUD with per-language name/description: add, edit, enable/disable, delete (required categories are protected)
4. **Integrations** — GTM / GA4 / Google Ads / Meta Pixel IDs with format validation, the **Google Ads conversion label (purchase)** and a *send Ads conversions directly from the module* switch, plus a status table that tells you whether conversions are sent by the module, expected from your GTM container, or missing a label; the module injects the tags itself in the correct order
5. **Consent Mode v2** — enable switch, `wait_for_update`, `url_passthrough`, `ads_data_redaction`, `security_storage`, regional scoping, signal map
6. **Appearance** — brand colors (primary + accent) with instant preview
7. **GDPR help** — compliance checklists, key legal bases, links to UODO, EUR-Lex, EDPB

## Requirements

| | |
| --- | --- |
| PrestaShop | 1.7.0+, 8.x, 9.x |
| PHP | 7.1+ (8.1 – 8.4 on PrestaShop 9) |
| Theme | **any** theme — see "Theme independence" below |

Front-office assets are loaded through the modern `registerStylesheet` / `registerJavascript` API with an automatic fallback to legacy `addCSS` / `addJS` on older installations.

## Theme independence

The banner, the cookie categories and Consent Mode v2 all render from the module itself — no theme template override, no theme-specific CSS classes, no jQuery/Bootstrap dependency on the front end (ES5 vanilla JS, `scm-*` prefixed CSS in its own stylesheet).

The only thing a theme must do is call the standard `displayHeader` hook, which essentially every PrestaShop theme does (it's how `<head>` assets get injected in the first place). Everything else the module needs to *display* — the banner markup and the GA4 ecommerce payload — used to depend solely on the `displayBeforeBodyClosingTag` hook, which some minimal/custom themes never call, silently leaving the shop with no consent banner at all. As of 1.6.0 that same rendering is registered on **three** hooks — `displayBeforeBodyClosingTag`, `displayFooter`, `displayFooterAfter` — and de-duplicated internally so it prints exactly once no matter how many of the three the active theme actually fires. In practice this covers Classic, Hummingbird and virtually every commercial/custom theme without any per-theme configuration.

The one hook the module cannot route around is `displayOrderConfirmation` (used for the GA4 `purchase` event and the Google Ads conversion) — if a theme's order confirmation page omits it, purchase tracking and the Ads conversion (not the banner itself) won't fire for that theme.

**1.6.4 reverted the 1.6.3 cache-busting attempt — it broke asset loading entirely.** 1.6.3 appended `?v=<module version>` to the CSS/JS URLs passed to `registerStylesheet()`/`registerJavascript()`/`addCSS()`/`addJS()` to fight stale caches. On a live store (hialumed.pl) this made the banner disappear completely: PrestaShop's asset registration runs `file_exists()` against the literal path string and does not strip the query string first, so the check failed and the CSS/JS silently never got emitted into `<head>` at all — no error, just a banner with no styles or behavior. 1.6.4 removes the query string and goes back to plain, unversioned paths. **The takeaway: don't cache-bust PrestaShop module assets via a query string on the registered path.** If stale assets are suspected after an update, clear the cache manually (Preferences → Performance, plus any CDN/reverse-proxy cache in front of the shop) instead.

**1.6.3 (reverted, see 1.6.4 above) attempted a stale-asset fix:** the 1.6.2 fixes below were verified correct in isolation, but stores that copied the updated files over a live install kept showing the old broken behavior anyway, because `scm_cookieconsent.css` / `scm_cookieconsent.min.js` / `scm_ecommerce.js` were always registered at the exact same URL, letting browsers/CDNs/PrestaShop's CCC keep serving the byte-identical old file after an update.

**1.6.2 fixed two rendering bugs surfaced by testing on a default-theme demo store:**

- The dimmed backdrop was only ever shown when `position` was `"center"` — but the banner is marked `role="dialog" aria-modal="true"` in every position, so a store using the default `"bottom"` position (most stores) got no dimming at all behind the banner. The overlay now shows for every position, matching what it already claims to be (a modal).
- `.scm-btn` had an explicit `min-width: 110px` smaller than some translated button labels (e.g. long Polish text), which let a button shrink narrower than its own text — since the text couldn't wrap (`white-space: nowrap`), it spilled outside the button's background. Removing the explicit min-width restores the browser's default "never shrink below content" protection for flex items, so buttons that don't fit wrap onto a new row (`.scm-actions` already has `flex-wrap: wrap`) instead of clipping.

**1.6.1 fixed a second, more subtle theme dependency:** the banner is centered with `position: fixed; top/left: 50%; transform: translate(-50%,-50%)`, which is normally relative to the viewport — *unless* an ancestor element has its own `transform`/`filter`/`perspective` set, in which case that ancestor becomes the containing block instead (a CSS spec quirk, not a bug in this module). Since the banner markup is injected wherever the theme's hook zone happens to sit in the DOM, a theme with a transformed ancestor there (image sliders and off-canvas mobile-menu panels commonly use one) would trap the "fixed" banner inside that small box instead of centering it on the real viewport — exactly the kind of squashed-into-a-corner rendering that showed up on a default/Classic-theme demo store while a customized theme rendered it fine. `scm_cookieconsent.js` now re-parents the banner, overlay and reopen widget onto `<body>` directly at `DOMContentLoaded`, before anything else runs — regardless of which of the three hooks placed them or how deeply the theme nested that hook zone, their containing block is always the true viewport.

## Installation

1. Copy the `scm_cookieconsent/` directory into `<prestashop_root>/modules/`
2. In the PrestaShop back office: **Modules → Module Manager** → search for *SCM Cookie Consent* → **Install**
3. Click **Configure** and fill in the data controller details and the privacy policy URL

## Default categories

| Name | Required | Consent Mode | Patterns |
| --- | --- | --- | --- |
| Essential | Yes | `security_storage` | `PrestaShop-*`, `PHPSESSID`, `id_cart`, `ps_*` |
| Functional | No | `functionality_storage` | `currency`, `language`, `viewed_products` |
| Analytics (Google Analytics) | No | `analytics_storage` | `_ga`, `_ga_*`, `_gid`, `_gat` |
| Marketing (Google Ads, Meta, TikTok) | No | `ad_storage,ad_user_data,ad_personalization` | `_fbp`, `_gcl_*`, `_gac_*`, `fr` |
| Personalisation and remarketing | No | `personalization_storage` | `personalization_id`, `test_cookie` |

## Google Consent Mode v2

The module uses Consent Mode **basic** (since 1.9.0): the `default` command is only a record on the page, and **no Google tag is requested until the visitor has granted a category that needs it**. It calls:

```js
gtag('consent', 'default', { analytics_storage: 'denied', ad_storage: 'denied', ... });  // always first, not a request
// ... nothing is requested before a grant ...
gtag('consent', 'update',  { analytics_storage: 'granted', ... });                       // after the choice
```

**Important:** if you enter IDs in the **Integrations** tab, the module loads the tags itself, and only after a grant — do not add the same tags manually. **GTM is the preferred path**: when a GTM container is configured (your own or from an external marketing module), direct `gtag.js` (GA4/Ads) is NOT loaded — configure GA4/Ads tags inside the GTM container instead. Direct `gtag.js` works only as a fallback when no GTM container exists.

### Banner colours

The banner takes its colours from the **Appearance** tab: the *primary* colour fills the main button, the switches that are on, the icon and the keyboard focus rings; the *accent* colour is the always-on (necessary) switch. The text on the filled button is chosen automatically (white or near black) for at least 4.5:1 contrast. Example, a navy brand: primary `#004b87` and accent `#146c43` (`SCM_COOKIE_COLOR_PRIMARY` and `SCM_COOKIE_COLOR_ACCENT`). Pick a dark primary: a light one cannot give readable outlines and links.

### What loads when (basic mode, 1.9.0)

| Visitor state | Direct mode (no GTM id) | GTM mode (container id set) |
| --- | --- | --- |
| No choice yet, banner closed or ignored, or optional rejected | nothing requested, no `_ga*`/`_gcl*` cookie | nothing requested |
| Analytics granted | `gtag.js` + GA4 `config` only | `gtm.js` container |
| Advertising granted | Ads `config`, Ads conversion, Meta Pixel | `gtm.js` container |
| Any of `analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization` granted | the rows above, per category | `gtm.js` container |
| Consent withdrawn | `consent update` with the signal denied, cookies of that category removed, no tag from the next page on | same |

A returning visitor with a stored grant gets the tag on every page without a click. Closing the banner (X, Escape, backdrop) on a first visit stores "optional rejected" and requests nothing.

**Events before a grant.** The module's GA4 events (`view_item`, `add_to_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info`, `purchase`, ...) raised while no grant exists are held **in page memory only**: never pushed to the `dataLayer`, never written to cookies or storage, and discarded on a reject or when the visitor leaves the page. After a grant on the current page the module (1) requests the tag, (2) pushes the `consent update`, (3) pushes the tag start commands, (4) pushes `scm_consent_update`, and (5) delivers the held events, each once and in the order raised. The once-per-order and once-per-step guards (`purchase`, `add_shipping_info`, `begin_checkout`, login/sign-up) are recorded at delivery, so reloading the confirmation page before choosing does not lose the purchase.

**Measurement effect (owner decision, 2026-11-15).** With basic mode GA4 and Google Ads see only visitors who accepted; there is no cookieless ping and no modelled data for those who refused or ignored the banner. Expect lower GA4 and Ads figures from the day 1.9.0 goes live. The shop's own order tables remain the reference for revenue. The Ads purchase conversion is sent only with advertising consent (analytics alone delivers the GA4 `purchase` but not the conversion).

**Container checklist (GTM mode).** The module can promise that `gtm.js` is not requested without a grant. After an analytics-only grant the container is loaded and runs the tags inside it, so in the container set *Advanced Settings -> Consent Settings -> Require additional consent* to `analytics_storage` for GA4 tags and to `ad_storage` (plus `ad_user_data` and `ad_personalization` for Google Ads) for Ads and remarketing tags; otherwise such a tag can still send a cookieless ping. "Analytics-only loads no Ads tag" is guaranteed by the module in direct mode only. A container or tag printed by **another module** is not gated by this module at all (see below).

### Google tag modes and event routing (1.7.0)

Once a grant has started a tag, the head bootstrap decides which Google tag it ended up with and exposes the result as `window.SCM_GCM.mode` (`ready` becomes true at the same moment). With no grant both targets stay `none`:

| Situation | `mode.ecommerce` | `mode.ads` |
| --- | --- | --- |
| GTM container present (own or external), direct-send switch off | `gtm` | `container` |
| GTM container present, direct-send switch on | `gtm` | `gtag` |
| No container — module loaded `gtag.js` itself | `gtag` | `gtag` (or `none` without an Ads ID) |
| External `gtag.js` only, direct-send on | `none` | `gtag` |
| Consent Mode disabled / nothing configured / no grant yet | `none` | `none` |

All ecommerce events go through one entry point, `window.SCM_GCM.track(name, params)`, and the purchase through `window.SCM_GCM.purchase(payload)`:

- `mode.ecommerce === 'gtag'` → events are sent as `gtag('event', name, params)`, so GA4 (and Ads remarketing) receive them. Before 1.7.0 they were silently dropped in this mode.
- `mode.ecommerce === 'gtm'` or `'none'` → the **unchanged** dataLayer contract: `dataLayer.push({ ecommerce: null })` followed by `dataLayer.push({ event: name, ecommerce: params })`. Existing GTM triggers keep working.
- Calls made before a grant (the inline purchase script runs during HTML parsing) are queued in memory, capped at the newest 100 entries, and flushed in order after the grant has started its tag. `track`, `event` and `purchase` accept an optional last argument, a once-guard key recorded at delivery.
- If the bootstrap is missing on a page, `scm_ecommerce.js` and the purchase template fall back to the dataLayer object pair.
- Non-ecommerce events (`login`, `sign_up`, `search`, since 1.8.0) go through `window.SCM_GCM.event(name, params)`. It uses the same mode and queue, but in GTM/none mode it pushes **one flat object** — `dataLayer.push({ event: 'login', method: 'PrestaShop' })` — with no `ecommerce` key and no `{ ecommerce: null }` reset.

### GA4 events sent by the module (1.8.0)

| Event | When | Key parameters |
| --- | --- | --- |
| `view_item_list` | category, search, brand, supplier, new products, best sales and prices-drop pages; again after AJAX filtering/sorting/pagination | `item_list_id` (`category_12`, `manufacturer_3`, `search`, `best_sales`, …), `item_list_name`, items with `index` |
| `select_item` | click on a product miniature of that list | `item_list_id`, `item_list_name`, the clicked item with its `index` |
| `view_item` | product page; again when the visitor switches combination | one item |
| `add_to_cart` / `remove_from_cart` | cart quantity goes up / down or a line is deleted | changed quantity; a deleted line keeps its full item data |
| `view_cart` | cart page | all cart lines |
| `begin_checkout` | every checkout page load | all cart lines, `coupon` |
| `add_shipping_info` | first checkout page after the delivery step is completed; again only if the carrier changes | `shipping_tier` (carrier name), `coupon` |
| `add_payment_info` | visitor selects a payment option | `payment_type` (payment module name, e.g. `ps_wirepayment`), `coupon` |
| `purchase` | order confirmation | `transaction_id`, `value`, `tax`, `shipping`, `currency`, `coupon` |
| `login` / `sign_up` | first page after a successful login / account creation (not for guest checkout) | `method: 'PrestaShop'` only |
| `search` | search results page | `search_term` (trimmed, max 100 characters) |

Every ecommerce event except `view_item_list` and `select_item` carries `currency` and `value`. `coupon` lists the applied voucher codes, comma-separated.

**Item shape** (all events): `item_id`, `item_name`, `price` (unit price incl. tax), `quantity`, plus `item_brand`, `item_category`, `item_variant` and `discount` only when they have a value — empty keys are left out. `item_variant` is the combination label, e.g. `Size: M, Color: Blue`, in every event. `discount` is the catalog reduction per unit.

**Upgrade note for GTM users:** before 1.8.0 `view_item` sent the product *reference* as `item_variant`; it now sends the combination label like the cart events do. Variables mapping `ecommerce.items.0.item_variant` will see different values.

**GTM setup:** add a *Custom Event* trigger for each event name above. GA4 event tags with *Send Ecommerce data → Data Layer* read the ecommerce events as they are. For `login`, `sign_up` and `search` read the top-level data layer variables `method` and `search_term`.

**Privacy:** no event carries a customer ID, e-mail, name, phone or a hash of them, and the module sets no GA4 `user_id` / `user_data`. The search term is printed into the page as escaped JSON, so a query containing HTML cannot run as script.

**Limitations:**

- `add_shipping_info` relies on PrestaShop's own checkout marking the delivery step complete. Third-party one-page-checkout modules that replace the core checkout may never do that, so this event is not sent there.
- `view_item_list` after AJAX filtering needs the `products` array in the listing response (present in PrestaShop 1.7–9 core). If a theme or module strips it, only the page-load list event is sent.
- The combination-switch `view_item` reads `#product-details[data-product]`, which the core product templates refresh. A custom theme without it sends only the initial `view_item`.
- `select_item` is sent as the browser follows the link. `gtag.js` delivers it with beacon transport; tags fired from GTM may lose some of these hits. Navigation is never delayed.

Supported Consent Mode signals: `analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization`, `functionality_storage`, `personalization_storage`, `security_storage`.

## Working with external marketing modules (GTM / TagConcierge / PS Marketing with Google)

If another module already injects Google tags (e.g. **TagConcierge GTM**, **PS Marketing with Google**, Google Analytics modules), this module automatically:

1. **Does not load a second container** — when it is about to load (after a grant) it detects an existing `gtm.js`/`gtag.js` script in the DOM and skips its own GTM/GA4/Ads injection; a warning is shown in the admin panel. **Basic mode applies to scripts printed by this module only:** a container or tag printed by another module is not blocked before consent — disable its loading or configure it to wait for the `scm_consent_update` event.
2. **Places itself first in the `displayHeader` hook** — the `consent default` signal is emitted before the external module's GTM snippet.
3. **For returning visitors it sends `consent update` already in `<head>`** — `update` takes precedence over any later external `consent default`, so the saved choice is never overwritten.
4. **Resolves the tag mode at runtime** (`window.SCM_GCM.mode`) and routes ecommerce events accordingly — an external container keeps receiving the unchanged `{ event, ecommerce }` dataLayer pushes.

The external module's tags are still governed by this module's Consent Mode v2 (default + update), and the `scm_consent_update` event can be used as a GTM trigger.

## Meta Pixel integration

The `fbevents.js` script is **not loaded** until the user accepts the marketing category (`ad_storage` signal) — no request reaches Meta's servers before consent (UODO / EDPB Guidelines 5/2020 requirement). After consent the pixel starts immediately (no page reload): `fbq('consent', 'grant')` → `init` → `PageView`. After consent withdrawal `fbq('consent', 'revoke')` is called and the `_fbp` / `_fbc` cookies are actively removed.

**What Meta receives (privacy by design, not a setting).** The module itself sends Meta the `PageView` only. Product names and categories are never sent to Meta: the shop sells medical devices, and a product name together with a Meta identifier is data about health (GDPR art. 9). Any Meta product event must carry `content_ids`, `value`, `currency` and `num_items` only. GA4 items keep their names. **Automatic advanced matching is switched off** (`fbq('set','autoConfig',false,<id>)` before `init`), so the pixel does not read e-mail, phone or address from forms; also switch it off in Meta Events Manager.

**Secrets in the page address.** On order confirmation, password reset, guest tracking and order detail pages the query string holds the order key, a reset token or an order reference. On those pages the head bootstrap sets the Google tags' `page_location` to the address without query and fragment (`gtag('set', {page_location: ...})`, read by gtag.js and by GTM's Google tag), and the Meta Pixel is not loaded at all, because it reads the address itself and cannot be told otherwise (so Meta gets no PageView on those pages). The address bar is left as it is, so a reload keeps working. A page counts as a secret page when its controller is one of those four or when its query holds a `key`, `secure_key`, `token`, `reset_token` or `order_reference` parameter, which covers the return pages of payment gateway modules. Those pages also print `<meta name="referrer" content="origin">`, so the page the visitor goes to next gets the shop's origin as referrer and not the secret address (Google reads it as `page_referrer`, Meta as `rl`). If a referrer with such a parameter still arrives (an older page, a gateway), the bootstrap sets `page_referrer` to it without the query and does not load the Meta Pixel.

Limits: the guest-account form on the order confirmation page keeps the full address in its `action` (PrestaShop needs it to turn the guest into a customer), so switch off *Form interactions* in the GA4 enhanced measurement settings, otherwise GA4 can receive it as `form_destination`. Modules with their own confirmation links (for example newsletter verification) are not covered.

After every consent change the module publishes a `dataLayer` event:

```js
{ event: 'scm_consent_update', scm_consent: { analytics_storage: 'granted', ad_storage: 'denied', ... } }
```

— use it in GTM as a trigger for consent-dependent tags.

## Google Ads conversion tracking

1. In Google Ads open the purchase conversion action → *Tag setup* → *Install the tag yourself* → **event snippet**. It contains `send_to: 'AW-123456789/AbCdEfGh_123'`.
2. In **Integrations** enter the part before the slash as the *Google Ads conversion ID* and the part after the slash as the *conversion label (purchase)*. The label is case-sensitive.
3. On the order-confirmation page the module sends:

```js
gtag('event', 'conversion', {
  send_to: 'AW-123456789/AbCdEfGh_123',
  value: 149.9,           // total paid incl. tax (same figure as the GA4 purchase value)
  currency: 'PLN',
  transaction_id: 'ORDER_REFERENCE'
});
```

The GA4 `purchase` event is still sent separately. Both are sent at most once per order per browser session (reloading the confirmation page does not report the order again), and Google de-duplicates on `transaction_id` as a second line.

**With a GTM container** the module stays hands-off by default: build the Ads conversion tag inside GTM with a *Custom Event* trigger on `purchase` and map `ecommerce.value`, `ecommerce.currency`, `ecommerce.transaction_id` from the data layer. If you prefer the module to send conversions itself, switch on *send Ads conversions directly from the module* — the module then loads `gtag.js` for the `AW-` ID next to the container and fires the conversion — and **remove the conversion tag from GTM**. Exactly one of the two must own the tag, otherwise every order is counted twice; the Integrations status table shows which one currently does.

**Consent:** the conversion event is sent only when `ad_storage` is granted (since 1.9.0). With analytics granted and marketing not granted, the GA4 `purchase` is delivered and the conversion is not; in GTM mode the conversion belongs to the container (use the checklist above). With Consent Mode disabled no Google tag is loaded at all, so nothing is sent.

## Configuration keys (`Configuration`)

| Key | Default value |
| --- | --- |
| `SCM_COOKIE_COMPANY_NAME` | shop name from PrestaShop |
| `SCM_COOKIE_COMPANY_ADDRESS` | *(empty)* |
| `SCM_COOKIE_COMPANY_EMAIL` | shop e-mail from PrestaShop |
| `SCM_COOKIE_PRIVACY_URL` | *(empty)* |
| `SCM_COOKIE_EXPIRY_DAYS` | `365` (1-365; an older, larger value is reduced to 365 by the 1.9.0 upgrade) |
| `SCM_COOKIE_POSITION` | `bottom` |
| `SCM_COOKIE_SHOW_REOPEN` | `1` |
| `SCM_COOKIE_SHOW_FOOTER_LINK` | `1` (text link "Zmień ustawienia cookies" on every page; hides the round reopen button at every width) |
| `SCM_COOKIE_COLOR_PRIMARY` | `#2fb5d2` |
| `SCM_COOKIE_COLOR_ACCENT` | `#69b92d` |
| `SCM_COOKIE_GTM_ID` | *(empty — GTM disabled)* |
| `SCM_COOKIE_GA4_ID` | *(empty — GA4 disabled)* |
| `SCM_COOKIE_ADS_ID` | *(empty — Google Ads disabled)* |
| `SCM_COOKIE_ADS_CONVERSION_LABEL` | *(empty — Ads conversions not sent)* |
| `SCM_COOKIE_ADS_FORCE_DIRECT` | `0` (with GTM the container owns the Ads tag) |
| `SCM_COOKIE_META_PIXEL_ID` | *(empty — Meta Pixel disabled)* |
| `SCM_COOKIE_GCM_*` | Consent Mode v2 settings (`GCM_ENABLED=1`, `GCM_WAIT_MS=500`, …) |
| `SCM_COOKIE_TXT_*` | banner texts, stored **per language** (PL/EN/DE/FR defaults) |

## File structure

```text
scm_cookieconsent/
├── scm_cookieconsent.php
├── views/
│   ├── css/
│   │   ├── scm_cookieconsent.css      — banner styles (front)
│   │   └── admin.css                  — admin panel styles
│   ├── js/
│   │   ├── scm_cookieconsent.js       — IIFE logic (SOURCE — edit here)
│   │   ├── scm_cookieconsent.min.js   — build loaded on the front
│   │   └── src/gcm_bootstrap.src.js   — source of the inline bootstrap in gcm_bootstrap.tpl
│   └── templates/
│       ├── admin/configure.tpl        — configuration page
│       └── hook/
│           ├── cookie_banner.tpl      — banner template
│           └── gcm_bootstrap.tpl      — Consent Mode v2 bootstrap (minified)
├── LICENSE
└── README.md
```

The front office only receives minified code. After changing the sources, rebuild:

```bash
npx terser views/js/scm_cookieconsent.js -c -m -o views/js/scm_cookieconsent.min.js
npx terser views/js/src/gcm_bootstrap.src.js -c -m   # paste the result into {literal} in gcm_bootstrap.tpl
```

## Database

| Table | Purpose |
| --- | --- |
| `scm_cookie_categories` | cookie categories (base data + default-language name/description) |
| `scm_cookie_categories_lang` | per-language category name/description |

## Hooks

| Hook | Purpose |
| --- | --- |
| `displayHeader` | CSS + JS loading, Consent Mode v2 bootstrap |
| `displayBeforeBodyClosingTag` | banner rendering + inline configuration (1st candidate — see "Theme independence") |
| `displayFooter` | banner rendering fallback for themes that don't call the hook above |
| `displayFooterAfter` | banner rendering fallback for themes that don't call either hook above |
| `displayOrderConfirmation` | GA4 `purchase` event with real order data + Google Ads `conversion` event (when a conversion label is configured) |
| `actionAuthentication` | marks a pending GA4 `login` event for the next page (only the event name is stored in the PrestaShop cookie) |
| `actionCustomerAccountAdd` | marks a pending GA4 `sign_up` event for the next page (skipped for guest accounts) |

The three banner-rendering hooks all call the same internal `renderBannerAndEcommerce()` method, which renders the banner (and the footer link) exactly once per page even if a theme fires more than one of them.

## Checks

GitHub Actions (`.github/workflows`) run these checks. A pull request needs CI and Security green.

| Workflow | When | What it checks |
| --- | --- | --- |
| `ci.yml` | every pull request, push to the default branch, manual | PHP syntax on PHP 7.1 (the oldest supported) and 8.4; the "SecCodeSmith Commercial License v1.1" header in every shipped source file (`tools/check-license-headers.js`); the bootstrap scenarios (`tests/unit/gcm_bootstrap.harness.js`); the minified bootstrap equals its source (`tests/unit/check-bootstrap-min.js`); then a test build with `build.ps1`, checked by `tools/verify-package.ps1` and kept as an installable artifact. The build runs only when every check passed |
| `security.yml` | every pull request, push to the default branch, weekly, manual | gitleaks over the tree and the whole history; Semgrep on the PHP, JavaScript and templates; `npm audit` of `tests/e2e`; dependency review on pull requests |
| `e2e.yml` | weekly, manual | the Playwright suite in `tests/e2e` on a Dockerised PrestaShop 8.1 with MariaDB |
| `smoke.yml` | weekly, manual | install, front page 200 with the banner markup, uninstall without leftovers, on PrestaShop 8.1, 8.2, 9.0 and 9.1 |
| `release.yml` | manual (input: version `x.y.z`, started from the default branch) | runs the CI and Security checks, sets the module version, builds and verifies the zip, tags `v<version>`, publishes a GitHub Release with the zip and opens a pull request with the version bump |

Run the quick checks locally:

```
node tools/check-license-headers.js
node tests/unit/gcm_bootstrap.harness.js
node tests/unit/consent_cookie.harness.js
node tests/unit/check-bootstrap-min.js
pwsh ./build.ps1 && pwsh ./tools/verify-package.ps1 -Zip dist/<built zip> -ExpectedVersion <version>
```

The e2e suite runs against Docker inside WSL on Windows (see `tests/e2e/README.md`). With `SCM_E2E_NATIVE=1` (or on Linux) it calls `stack.sh` directly, and `SCM_E2E_CHANNEL=bundled` selects the Chromium installed by `npx playwright install chromium`; the e2e workflow uses both.

## Security fixes in 1.9.3

Found by a second red-team review, each fixed with a regression test:

| Area | Fix |
| --- | --- |
| Tracking | A page address with a secret in its query no longer reaches Google or Meta through the referrer of the next page: see "Secrets in the page address" under Meta Pixel integration. |
| Back office | Opening the settings page re-asserts the hook position only for an employee who may change settings. The form token is bound to the back-office session (checked on PrestaShop 8 and 9). |
| Repository | `.claude/` is no longer tracked and is ignored; the build and the package check already left it out. |

## Fix in 1.9.2: empty banner texts

A shop that installed an early 1.9.0 build before the settings texts existed kept the settings button, the back button and the settings title and intro empty, because PrestaShop does not run the 1.9.0 upgrade script again for the same version. 1.9.2 fixes it in three places:

- The banner and the Texts tab show the default of the shop language for any text that is stored empty or only whitespace (a language without defaults gets the English text). A text the owner has set is shown as set.
- Saving the Texts tab stores the default for a blank field instead of an empty value.
- `upgrade/upgrade-1.9.2.php` writes the default of every shop language for each text that is missing or empty and never changes a text that has a value. It can run twice with the same result.

A category without a description (no value in the language row and none in the base row) is shown without an expand arrow, not as an empty panel.

## Security fixes in 1.9.1

Found by a red-team review, each fixed with a regression test:

| Area | Fix |
| --- | --- |
| Back office | Saving settings, adding, editing, deleting and switching categories needs UPDATE on the Module Manager tab and on this module. Delete, switch, bulk and reseed are POST forms with a per-session token; a GET link changes nothing. |
| Privacy policy URL | Only an absolute http(s) URL or a path starting with a single `/` is accepted (no `javascript:`, no `//host`); checked again when the banner is printed. |
| Banner script | Labels and position are printed with the HEX-escaping JSON encoder. |
| Tracking | On order-confirmation, password-reset, guest-tracking and order-detail pages the Google tags get an address without query string and fragment and the Meta Pixel is not loaded; Meta automatic advanced matching is off; Meta never receives product names (see Meta Pixel integration). |
| Consent cookie | `Secure` is set on HTTPS pages (SameSite=Lax kept). |
| Repository | `graphify-out/` is no longer tracked; GitHub actions are pinned to commit SHAs; MariaDB and gitleaks images to digests. |

The default cleanup patterns already contain `_ga`, `_ga_*`, `_gcl_*`, `_fbp` and `_fbc`, so rejecting or withdrawing consent deletes them. No upgrade script is needed: no table, hook or configuration key changed.

## Disclaimer

This module is a technical tool that supports GDPR compliance, but it does not replace legal advice. Consult your privacy policy and record of processing activities with a lawyer or DPO.

## License

**SecCodeSmith Commercial License v1.1** — © 2026 SCM Jakub Berechowski

| User type | Terms |
| --- | --- |
| Individuals, non-commercial projects | Free |
| Small and medium businesses (< 500 employees and < €50M revenue) | Free |
| Enterprises (≥ 500 employees or ≥ €50M revenue) | Commercial license required |

To purchase an Enterprise license, contact: [admin@seccodesmith.pl](mailto:admin@seccodesmith.pl)

Full license text: [LICENSE](LICENSE)
