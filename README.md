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
| ✅ | **Google Ads checkout-start conversion** (2.1.0, optional): a second `conversion` event sent once per cart when the checkout opens, with its own label — off until a label is set |
| ✅ | **Google Ads payment-complete conversion** (2.2.0, optional): a third `conversion` event sent once per order only after the order is paid, with its own label — off until a label is set |
| ✅ | **Cookieless measurement after a choice** (2.4.0, optional, off by default): after any choice, including a reject, Google receives denied-signal pings and sets no cookie — see *Cookieless measurement after a choice (2.4.0)* |
| ✅ | **Value basis** (2.4.0): the purchase value is net products without VAT and shipping on new installs, or the gross total as before on upgraded shops (`SCM_COOKIE_VALUE_BASIS`) |
| ✅ | **Meta Pixel** loaded only after marketing consent (`ad_storage=granted`) — zero requests to Meta before consent; `fbq consent grant/revoke` |
| ✅ | `scm_consent_update` dataLayer event after every consent change — ready-made GTM trigger |
| ✅ | **Full GA4 recommended event set** for shops: product lists and clicks, product views, cart, checkout steps (shipping, payment), purchase with vouchers, login, sign-up and search — no personal data |
| ✅ | **GA4 friction and engagement events** (2.0.0): cart, voucher and form errors, rage and dead clicks, scroll depth, empty search and filter results, leads, click-to-contact, downloads — behaviour events only under analytics consent, no personal data |
| ✅ | Optional **Microsoft Clarity** — loaded only after analytics consent, sensitive pages masked, withdrawal stops it, no identification |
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

## Admin panel (8 tabs)

1. **Settings** — data controller (name, address, e-mail), privacy policy URL, consent lifetime, banner position, reopen widget visibility
2. **Texts** — title, intro, all button labels, toggle labels and the legal footer — each editable per language
3. **Cookie categories** — full CRUD with per-language name/description: add, edit, enable/disable, delete (required categories are protected)
4. **Integrations** — GTM / GA4 / Google Ads / Meta Pixel IDs with format validation, the **Google Ads conversion label (purchase)** and a *send Ads conversions directly from the module* switch, plus a status table that tells you whether conversions are sent by the module, expected from your GTM container, or missing a label; the module injects the tags itself in the correct order
5. **Conversions** — the order states for which the purchase event is sent (see *Conversions and order states*)
6. **Consent Mode v2** — enable switch, `wait_for_update`, `url_passthrough`, `ads_data_redaction`, `security_storage`, cookieless measurement after a choice (2.4.0), signal map
7. **Appearance** — brand colors (primary + accent) with instant preview
8. **GDPR help** — compliance checklists, key legal bases, links to UODO, EUR-Lex, EDPB

## Requirements

| | |
| --- | --- |
| PrestaShop | 8.1.0+ and 9.x (tested on 8.1.7, 9.1.5 and 9.2.1) |
| PHP | 7.4+ (tested on 7.4 to 8.5) |
| Theme | **any** theme — see "Theme independence" below |

**End of life.** PHP 7.4, 8.0 and 8.1 no longer receive security fixes, and neither does PrestaShop 8.1.x. The module still installs on them (the minimum is PrestaShop 8.1 and PHP 7.4), but run PrestaShop 9.2.1 (or 8.2.x, 8.2.9 or later) on PHP 8.3 or newer. Internet Explorer 11 is not supported: PrestaShop 8 and 9 do not support it either, and the module's scripts are not written for it.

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

Since 2.4.0 one `default` is sent for every visitor (there is no regional default). With the optional cookieless setting on, the Google tag also loads after a reject; see *Cookieless measurement after a choice (2.4.0)*.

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

### GA4 friction and engagement events (2.0.0)

The module sends the events below in addition to the events above. Like every other event they are delivered only after the visitor grants a category that loads a tag (Consent Mode basic, see above); until then they wait on the page and are dropped on a reject. Every event carries `page_type` (the storefront page name, such as `product`, `checkout` or `cart`). Optional parameters are left out when they have no value.

In GTM and `none` mode the events use the flat shape `{ event, … }`, with no `ecommerce` key. In direct `gtag.js` mode each event is sent as `gtag('event', name, params)`. Only `add_to_wishlist` uses the ecommerce shape.

**Shop-flow errors**

| Event | When | Parameters (besides `page_type`) | dataLayer |
| --- | --- | --- | --- |
| `cart_error` | The shop refuses an add-to-cart or a cart quantity change | `error_type` (`out_of_stock`, `minimum_quantity` or `other`), `error_message`, `item_id`, `item_variant` (when a combination is selected) | flat |
| `voucher_rejected` | The shop rejects a voucher code in the cart or checkout. The typed code is not sent. | `error_message` | flat |
| `form_error` | A tracked form shows validation errors, or the browser blocks its submit as invalid. Once per failed submit. | `form_id`, `error_fields` (comma-separated field names), `error_count` | flat |
| `shop_error` | A cart, checkout, login, registration, address, password or contact page is shown with an error. Once per page view. | `error_count`, `error_message` | flat |

`form_id` is the form's `id`. On checkout steps it is the step id without `-step`, for example `checkout-addresses`. The search box is never tracked.

**Behaviour friction** (only with analytics consent)

| Event | When | Parameters (besides `page_type`) | dataLayer |
| --- | --- | --- | --- |
| `rage_click` | At least 3 clicks within 1 second, within 30 pixels. One event per burst and element, once per page view. | `element`, `click_count` | flat |
| `dead_click` | A click on an image, or on an element with a pointer cursor, that changes nothing on the page within 1 second. At most 5 per page view. | `element` | flat |
| `scroll_depth` | The first time the visitor reaches 25, 50, 75 and 100 % of the page height. Pages that fit the window send nothing. | `percent_scrolled` (`25`, `50`, `75` or `100`) | flat |
| `form_abandon` | A tracked form was typed into, and the page was hidden or left without submitting it. Once per form per page view. | `form_id`, `last_field`, `fields_filled` | flat |

`element` is the tag name, the id and up to two class names, for example `button#add-to-cart.btn`. Digits are replaced by `n`. No text is sent.

**Empty results**

| Event | When | Parameters (besides `page_type`) | dataLayer |
| --- | --- | --- | --- |
| `search_no_results` | The search results page has no products for a search term. Once per page view. E-mail-like tokens and runs of six or more digits in the term are sent as `[redacted]`. | `search_term` | flat |
| `filter_no_results` | A facet filter or AJAX list update leaves no products. | `item_list_id`, `filter_query` (the facet query from the URL) | flat |
| `view_out_of_stock` | A product page, or a combination the visitor switches to, is out of stock and cannot be ordered. Back-orders allowed: no event. | `item_id`, `item_name`, `item_variant` (when present) | flat |

**Leads, contact and engagement**

| Event | When | Parameters (besides `page_type`) | dataLayer |
| --- | --- | --- | --- |
| `generate_lead` | A contact form message was sent (`lead_source` `contact_form`), or a new newsletter subscription was made (`lead_source` `newsletter`). Once per lead. | `lead_source`, `form_location` (newsletter only: `footer`, `registration` or `other`) | flat |
| `contact_click` | A click on a `tel:`, `mailto:` or `sms:` link, or on a WhatsApp or Messenger link | `method` (`phone`, `email`, `sms`, `whatsapp` or `messenger`), `link_location` (`header`, `footer`, `product`, `contact_page` or `other`) | flat |
| `outbound_click` | A click on a link to another host. Not sent when the same click is `contact_click`, `share` or `document_download`. On masked pages only `link_domain` is sent. | `link_domain`, `link_url` (scheme, host and path only; not on masked pages) | flat |
| `document_download` | A click on a link to a document file (`pdf`, `doc`, `docx`, `xls`, `xlsx`, `csv`, `ppt`, `pptx`, `odt`, `ods`, `txt`, `zip`, `rar`, `7z`) or on a product attachment | `file_extension` (`attachment` for product attachments), `file_name`, `link_url` (no query string; on masked pages only `file_extension`) | flat |
| `select_content` | A product gallery thumbnail (`product_image`), the zoom or image modal (`product_zoom`), a product tab (`product_tab`) or a quick view opened from a list (`quick_view`). Once per content type and id per page view. | `content_type`, `content_id` (the tab id for `product_tab`, otherwise the product id), `item_id` | flat |
| `share` | A click on a share button of the share-buttons module | `method` (for example `facebook`, `twitter`, `pinterest`), `content_type` (`product`), `item_id` | flat |
| `add_to_wishlist` | The wishlist module confirms that a product was added. A failed or cancelled add sends nothing. | `currency`, `value` (when a price is known), `items` (one item in the shared item shape) | ecommerce pair: `{ ecommerce: null }`, then `{ event, ecommerce: { page_type, currency, value, items } }` |

**Custom dimensions to register in GA4**

These parameters are event-scoped. In GA4 open **Admin → Custom definitions** and register only the ones your reports need. GA4 limits how many event-scoped custom dimensions a property can have.

- `page_type`, `error_type`, `error_message`, `form_id`, `error_fields`, `error_count`
- `element`, `click_count`, `percent_scrolled`, `last_field`, `fields_filled`
- `filter_query`, `lead_source`, `form_location`, `method`, `link_location`
- `link_domain`, `link_url`, `file_extension`, `file_name`, `content_type`, `content_id`

Numbers such as `click_count`, `error_count`, `fields_filled` and `percent_scrolled` can also be registered as custom metrics.

**Tip:** mark `generate_lead` as a key event in GA4 (**Admin → Events**, *Mark as key event*). It is the event that counts contact forms and newsletter sign-ups as leads.

**Privacy of friction and engagement events**

- No value typed into a form is sent. The search term is the only typed text sent, as before.
- Error messages are cleaned before they are sent. HTML entities are decoded and fullwidth characters are normalised first, so `&#64;` and `＠` are treated like `@`. The current values of text-like fields on the page are then replaced with `[redacted]` (3 characters or more, case-insensitive), e-mail addresses are replaced, and runs of six or more digits (with spaces or dashes) are replaced. The message is cut to 100 characters. The current field values are not used for search terms, but the e-mail and digit rules are applied to the search term in `search` and `search_no_results`.
- On masked pages (checkout, order confirmation, account, order history and detail, guest tracking, contact, cart and module pages) link details are reduced. `outbound_click` sends only `link_domain`, and `document_download` sends only `file_extension`. Parcel numbers, e-mail addresses and customer file names in paths are not sent.
- No e-mail address, phone number, customer, address or order id is sent. The visible text of a clicked element is not sent. Link URLs are sent without query string and fragment.
- `rage_click`, `dead_click`, `scroll_depth` and `form_abandon` run only while the visitor's stored consent grants analytics. They start and stop when the consent changes, without a reload. Consent categories and the banner do not change.
- A single page view sends at most 30 friction events and, with a separate cap, at most 30 engagement events. Events beyond a cap are dropped silently and are not sent to Clarity either.
- Without the module's consent bootstrap (`SCM_GCM`) no friction or engagement event is sent at all. Nothing is pushed to the `dataLayer` directly, so no tag can run before a Consent Mode default exists.
- **`dead_click` is a heuristic.** It guesses from the cursor style and from whether the page changed within 1 second. Decorative elements with a pointer cursor can produce events. Read it as a signal, together with Clarity recordings, not as an exact metric.
- **`form_abandon` and GTM:** the event is sent when the page is hidden. A container tag may not finish sending it if the page closes first. In the GA4 tag in GTM set `transport_type` to `beacon`. In direct `gtag.js` mode GA4 already uses the beacon transport.
- **`outbound_click` and `document_download` use their own names.** Enhanced measurement sends `click` for outbound links and `file_download` for downloads. Report on the module's events separately from those, and do not replace one with the other.
- **`add_to_wishlist` needs blockwishlist 4.x or newer.** Older versions have no event bus that the module can listen to, so nothing is sent with them.
- **Newsletter in the footer** can send the form without a page reload. In that case `generate_lead` is sent on the visitor's next storefront page view. A visitor who leaves the shop first is not counted.
- **Themes:** the selectors are checked with the Classic and Hummingbird themes. Other themes get the generic rules (links, forms and the cart error hook), which may not match every element.

## Working with external marketing modules (GTM / TagConcierge / PS Marketing with Google)

If another module already injects Google tags (e.g. **TagConcierge GTM**, **PS Marketing with Google**, Google Analytics modules), this module automatically:

1. **Does not load a second container** — when it is about to load (after a grant) it detects an existing `gtm.js`/`gtag.js` script in the DOM and skips its own GTM/GA4/Ads injection; a warning is shown in the admin panel. **Basic mode applies to scripts printed by this module only:** a container or tag printed by another module is not blocked before consent — disable its loading or configure it to wait for the `scm_consent_update` event.
2. **Places itself first in the `displayHeader` hook** — the `consent default` signal is emitted before the external module's GTM snippet.
3. **For returning visitors it sends `consent update` already in `<head>`** — `update` takes precedence over any later external `consent default`, so the saved choice is never overwritten.
4. **Resolves the tag mode at runtime** (`window.SCM_GCM.mode`) and routes ecommerce events accordingly — an external container keeps receiving the unchanged `{ event, ecommerce }` dataLayer pushes.

The external module's tags are still governed by this module's Consent Mode v2 (default + update), and the `scm_consent_update` event can be used as a GTM trigger.

## Meta Pixel integration

The `fbevents.js` script is **not loaded** until the user accepts the marketing category (`ad_storage` signal) — no request reaches Meta's servers before consent (UODO / EDPB Guidelines 5/2020 requirement). After consent the pixel starts immediately (no page reload): `fbq('consent', 'grant')` → `init` → `PageView`. After consent withdrawal `fbq('consent', 'revoke')` is called and the `_fbp` / `_fbc` cookies are actively removed.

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

**Consent:** the conversion event is sent only when `ad_storage` and `ad_user_data` are both granted at the moment of sending (`ad_storage` since 1.9.0, `ad_user_data` since 2.1.0); withdrawing either on the same page stops it. With analytics granted and marketing not granted, the GA4 `purchase` is delivered and the conversion is not; in GTM mode the conversion belongs to the container (use the checklist above). With Consent Mode disabled no Google tag is loaded at all, so nothing is sent.

## Microsoft Clarity

Microsoft Clarity records heatmaps and session recordings. The integration is optional and off by default.

- **Set the ID:** in **Integrations → Microsoft Clarity — ID projektu** enter the project ID from the `clarity.ms/tag/…` address. It is 8 to 12 lowercase letters and digits. An empty value turns the integration off.
- **Consent:** Clarity loads only after the visitor grants analytics consent (`analytics_storage`), either in the banner or from a stored choice. Until then the module makes no request to any `clarity.ms` host.
- **Marketing consent:** without marketing consent Clarity runs without cookies, so each page view is its own session. With marketing consent Clarity also receives the `ad_storage` signal.
- **Withdrawal:** when the visitor withdraws analytics consent, the module stops Clarity on the page. It does not restart Clarity in cookieless mode. It deletes the `_clck` and `_clsk` cookies. Later page views do not load Clarity.
- **Leftover cookies:** whenever a Clarity ID is set and analytics consent is not granted, the module deletes any `_clck` and `_clsk` cookies left from an earlier visit. No Clarity request is made.
- **Masked pages:** checkout, order confirmation, login and registration, password, my account, identity and addresses, order history and details, credit slips, vouchers, guest tracking, merchandise returns, contact, cart, and every module front-controller page are fully masked before Clarity loads. Other pages use Clarity's own masking of input fields.
- **Set masking to Strict** in the Clarity dashboard.
- **No identification:** the module never calls `identify`. No customer, e-mail, order or cart id is sent. The only custom tag is `page_type`.
- **Stuck sessions:** the friction events are sent to Clarity as custom events with the same name. Events that report a problem also ask Clarity to keep the session recording (`upgrade`). `scroll_depth` is sent as a custom event only, without that request. `generate_lead` is sent as a custom event. Engagement events are not sent to Clarity. Events dropped by the cap are not sent.
- **Shopping steps (2.4.0):** while Clarity runs, the module also sends `view_item`, `add_to_cart`, `begin_checkout`, `add_shipping_info`, `add_payment_info` and `purchase` to Clarity as custom events with the same name (since 2.4.2 not `purchase`: Clarity stays off on the order-confirmation page, see "Privacy and register hardening"). Only the name is sent: no value, items, transaction or cart ID.
- **Consent text and privacy policy:** the module does not change your consent settings. In the description of the analytics category and in the privacy policy, name Microsoft Clarity and its cookies `_clck` and `_clsk`.
- **Audience:** do not use Clarity on sites aimed at people under 18.
- **Content Security Policy:** allow `https://www.clarity.ms`, `https://*.clarity.ms` and `https://c.bing.com`.
- **Do not add Clarity in GTM as well.** If a Clarity tag is already on the page, from GTM or from the theme, the module does not load a second one. It sends its consent calls to the existing tag.

## Google Ads checkout-start conversion (2.1.0)

Optional second Google Ads conversion, sent when the visitor opens the checkout. It helps Smart Bidding on shops where few visitors finish a purchase.

- **Setting:** Integrations tab, *Google Ads — etykieta konwersji (rozpoczęcie zakupu)* (`SCM_COOKIE_ADS_CHECKOUT_LABEL`). Enter only the part after the slash of `send_to`. The value is case-sensitive, 4 to 40 letters, digits, `_` or `-`, and needs the Google Ads ID. Empty (the default) turns the conversion off.
- **What is sent:** after `begin_checkout`, a `conversion` event with `send_to: AW-ID/label`, the cart value, the currency and `transaction_id: checkout-<cart id>`. It is sent once per cart (the checkout reload guard of `begin_checkout`), only with advertising consent (`ad_storage` and `ad_user_data`), only when the cart id is known (without it Google Ads cannot de-duplicate the conversion, so none is sent), and only when the module is the Ads sender (no GTM, or *Konwersje Google Ads bezpośrednio z modułu* on). With a GTM container and direct sending off, create a tag in GTM with the trigger `begin_checkout` instead.
- **Google Ads setup:** create a **separate** conversion action for it and set it as **Secondary** (*Dodatkowa*), so bidding keeps optimising for purchases. If the action is Primary, Ads would optimise for people who start a checkout.
- **Double counting:** with GTM and direct sending both on, remove the Ads conversion tags (purchase and checkout start) from the container.
- The Integrations status table shows the state under the Google Ads row: *wysyłane przez moduł*, *oczekiwane z kontenera GTM* or *wyłączone*.

## Upgrade to 2.1.0

- The upgrade adds the configuration key `SCM_COOKIE_ADS_CHECKOUT_LABEL` (empty, so the new conversion stays off) only when it is missing. Nothing else changes; existing labels, the purchase conversion and consent settings are untouched.
- To use it, create the Secondary conversion action in Google Ads and enter its label in the Integrations tab.

## Google Ads payment-complete conversion (2.2.0)

Optional third Google Ads conversion, sent once per order **only when the order is paid**. It gives Smart Bidding a signal that excludes unpaid orders (a Tpay buyer returns to the confirmation page before the payment is confirmed).

- **Setting:** Integrations tab, *Google Ads — etykieta konwersji (płatność zakończona)* (`SCM_COOKIE_ADS_PAID_LABEL`). Enter only the part after the slash of `send_to`. The value is case-sensitive, 4 to 40 letters, digits, `_` or `-`, and needs the Google Ads ID. Empty (the default) turns the conversion off. It is sent only when the module is the Ads sender (no GTM, or *Konwersje Google Ads bezpośrednio z modułu* on) and only with advertising consent (`ad_storage` and `ad_user_data`).
- **Google Ads setup:** create a **Purchase** conversion action with transaction-specific values and set it as **Primary**. Set the purchase action and the checkout-start action as **Secondary** (*Dodatkowa*). If two of them are Primary, one order counts twice in bidding. With GTM and direct sending both on, remove all three Ads conversion tags from the container.
- **What counts as paid:** PrestaShop's own definition. The order history contains an order status with the **Consider the associated order as validated** (paid) flag, for example *Payment accepted*, *Shipped* or *Delivered*. Check in the back office that the status your payment module (for example Tpay) sets on success has this flag. An order whose current status is on the Conversions block list (failed or cancelled) is never sent.
- **How it works:** the confirmation page carries a signed token that expires after 15 minutes and a small script. While advertising consent is granted, the script asks the shop every 5 seconds whether the order is paid, for up to 3 minutes. When it is paid, the conversion is sent once with the order total (tax incl.), the currency and the order reference as `transaction_id`. The server marks the order, so reloads and other browsers send nothing more. A visitor without advertising consent sends no request and does not use up the order, so a later visit with consent can still report it.
- **Limits:**
  - A payment recorded more than 3 minutes after the buyer opened the page, or after the buyer closed it, is not counted. Opening the confirmation URL again waits again, but only while the order has checks left.
  - Bank wire and cash on delivery are normally paid days later (or never in the shop), so they are not counted. The purchase conversion still records them.
  - Each order accepts at most 60 status checks in total (36 per full wait), and none when the paid label is cleared. The orders before the emission start time (Conversions tab) are never sent.
  - The 60 checks are shared by every tab and reload of the same order, so several open tabs use them up faster.
  - The server marks the order as reported when it answers `paid`, before the browser sends the conversion. If the tab is closed or advertising consent is withdrawn at that moment, that order is not counted. Errors only ever under-count; an order is never counted twice.
  - The token works for anyone who has it, for 15 minutes. It only reveals that order's total, currency and reference, which the confirmation page already shows. Consent is checked in the browser, not by the server.
  - The signing secret is stored in the shop's configuration table, like other module settings. Anyone with database access can read it, but it only signs these status tokens.
- **Endpoint:** `/module/scm_cookieconsent/paymentstatus`. POST only, with the form field `token`. It answers JSON `{"status":"pending"|"paid"|"done"|"stop"}` (`paid` adds `conversion`), 405 for other methods and 403 for an invalid, expired or unknown token. It answers with `Cache-Control: no-store` and never returns the token, the secret or another order's data. The signing secret (`SCM_COOKIE_PAYMENT_STATUS_SECRET`) is created at install or upgrade and is never shown in the back office.
- The Integrations status table shows the state under the Google Ads row: *Płatność zakończona:* *wysyłane przez moduł*, *wymaga wysyłki bezpośredniej* or *wyłączone*.

## Upgrade to 2.2.0

- The upgrade adds, each only when missing: the configuration key `SCM_COOKIE_ADS_PAID_LABEL` (empty, so the new conversion stays off), the signing secret `SCM_COOKIE_PAYMENT_STATUS_SECRET`, and the columns `paid_emitted_at` and `paid_checks` of the purchase ledger table. Running it again changes nothing. Existing labels, ledger rows and consent settings are untouched.
- To use it, create the Primary conversion action in Google Ads, set the other two Secondary, and enter its label in the Integrations tab. Rollback: clear the label, or install the 2.1.0 zip (the extra columns are harmless).

## Consent records (2.3.0)

The shop keeps a register of consent choices, so you can show what a visitor agreed to and when.

- **What is stored:** one record per saved choice (accept all, reject optional, save selection, or a later change from the footer). A record holds the consent ID, the server time, the action (`accept_all`, `reject_optional` or `save_selection`), the optional categories switched on (`granted`) and the banner version. Required categories are not stored. No IP address, user agent, customer ID, e-mail or URL is stored. The record is kept minimal on purpose: an IP address or user agent would add personal data with its own retention and access duties.
- **Banner version:** a 16-character fingerprint of the banner texts and of the categories (their ids, required flags, names and descriptions) in the visitor's language. Any edit of those changes it. The texts of each version are stored once, so the admin can show what the visitor saw.
- **Consent ID:** the shop issues a random 32-character ID with the first choice. The browser keeps it in the `scm_consent` store next to the choice, and sends it with later choices. The settings screen shows it only after a choice, as *Identyfikator zgody: <ID>* with a short note.
- **Endpoint:** `/module/scm_cookieconsent/consentrecord`. POST only, from the shop's own origin (`Origin`, or `Referer` when `Origin` is missing; a request with neither is refused). The body is JSON with `consent_id` (optional), `action`, `granted` and `banner_version`, at most 2 KB. Unknown fields, unknown category ids or an unknown banner version are refused.
  - Limits: 10 records per client per minute and 600 per minute in total. Clients are counted with a daily random key and a keyed hash of the connection address, so the address itself is not stored.
  - Answers: `200` with `{"status":"ok","consent_id":"..."}`; `400` bad fields; `403` foreign origin; `405` other methods (with `Allow: POST`); `413` body over 2 KB; `415` content type not JSON; `429` over a limit (with `Retry-After: 60`); `503` database error. Refusals use the same generic body and store nothing.
  - Saving a choice never waits for the answer. The choice applies at once. A failed or refused record shows no error; since 2.4.2 the banner retries it twice (see *Privacy and register hardening (2.4.2)*).
- **Retention:** setting *Przechowuj zapisy zgód przez (miesiące, 13-72)* in the *Rejestr zgód* tab (`SCM_COOKIE_CONSENT_RETENTION_MONTHS`). Default 24 months, allowed 13 to 72. A value outside the range is refused and nothing is saved. Older records are deleted in batches of 1000, at most once an hour, during storefront traffic. No cron job is needed.
- **Admin tab *Rejestr zgód*:** needs configure rights on the module. Every form carries the admin token.
  - *Wyszukaj zapisy po identyfikatorze zgody:* lists the records of one consent ID with time, action, categories (`Zgoda: 3, 4 | Odmowa: 2, 5`) and banner version. The version links to its texts. An ID that is not 32 lowercase hex characters is refused.
  - *Eksport CSV:* a date range of at most 366 days, inclusive. The file has the columns `consent_id,recorded_at,action,granted,banner_version`. Cells that start with `=`, `+`, `-` or `@` get a leading apostrophe, and tab and carriage return are removed. The file is named `scm-consent-records-<from>-<to>.csv`.
  - *Usuń zapisy na żądanie:* deletes all records of one consent ID. It asks for confirmation and runs only on POST. A GET with the same parameters deletes nothing.
- **Answering a visitor's request:** ask the visitor for the ID on their settings screen. Records hold no customer or e-mail data, so the ID is the only key. Use the lookup to see the choices and banner versions, the export to give a copy for a date range, or the delete to remove the ID's records.
- **Behind Cloudflare:** detected automatically. When the connection comes from a Cloudflare address, the per-client limit uses the visitor address that Cloudflare sends in `CF-Connecting-IP`. The header is believed only from Cloudflare's published ranges (https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6, built into `ScmClientAddress`, fetched 2026-12-11, unchanged since 2026-11-22); from any other address it is ignored, so a client cannot fake it by calling the shop directly. A Cloudflare Worker on someone else's account can still set the header if they know your server's own IP address; at most that lets one sender spread over several per-client limits (the shop-wide limit of 600 a minute still holds). To close it, keep the origin IP private and let the server accept only Cloudflare traffic (Cloudflare Authenticated Origin Pulls, Cloudflare Tunnel, or a firewall rule; ask your host). If your host already restores the visitor address (`mod_remoteip`), nothing changes. If Cloudflare ever changes its ranges, the module needs an update.
- **Behind another reverse proxy or CDN:** the per-client limit uses the connection address (`REMOTE_ADDR`). Without a forwarded address, all visitors share one limit of 10 records per minute. Make the web server pass the real visitor address into `REMOTE_ADDR` only from your proxy addresses: Apache `mod_remoteip`, or nginx `real_ip`. The module does not read `X-Forwarded-For`, because a client could send it.
- **RODO checklist for the merchant:**
  - The privacy policy names Google (Google Analytics 4 and Google Ads), Microsoft (Microsoft Clarity), and Meta if the Meta Pixel is used. It states the purposes of each category.
  - The privacy policy states how long the consent register is kept, and the retention setting should match it. It also states why the register is kept: to be able to demonstrate consent (RODO art. 7(1)), on the basis of art. 6(1)(c) or (f).
  - The consent ID is random and the register holds no name, e-mail or address, but an ID with its timestamps is still a pseudonymous identifier and therefore personal data. Treat the register and its CSV exports as personal data: limit who has the configure right and delete exports you no longer need.
  - The register shows what the visitor's browser reported. It is evidence, not a tamper-proof log: anyone can send records under new random IDs, within the rate limits.
  - The privacy policy states that data may be transferred to the USA under the EU-US Data Privacy Framework. The framework has been challenged in court. Check its current status and keep a fallback (standard contractual clauses) in mind.
  - Check the category descriptions in the *Categories* tab. New installs get default descriptions that name the providers and the Data Privacy Framework. Upgraded stores keep their own texts.

## Upgrade to 2.3.0

- The upgrade creates, only when missing, the tables `scm_cookie_consent_record`, `scm_cookie_banner_version` and `scm_cookie_rate`, and the configuration key `SCM_COOKIE_CONSENT_RETENTION_MONTHS` with the value 24. Running it again changes nothing.
- It leaves the category names and texts, the banner texts and the existing settings untouched.
- Records start with the first choices made after the upgrade. Choices made before it have no record, and a visitor gets a consent ID with the next choice.
- Rollback: install the 2.2.0 zip. The extra tables are harmless and are dropped on uninstall.

## Cookieless measurement after a choice (2.4.0)

Optional setting `SCM_COOKIE_GCM_COOKIELESS` (*Pomiar bez plików cookie po dokonaniu wyboru*, Consent Mode v2 tab). It is **off by default** on new installs and after an upgrade.

- **Off:** basic mode as in 1.9.0 to 2.3.0. Nothing is requested before a grant, and a reject requests nothing.
- **On:** after any valid choice, including a reject, the Google tag loads (the GTM container, or `gtag.js` with the GA4 and Ads configurations) with every signal the visitor did not grant set to denied. Before a choice nothing is loaded.
- **What is sent:** Google receives cookieless pings with the visitor's IP address, the browser data and the visit and purchase data (search, checkout start, the order reference and value on a purchase).
- **Page address:** while a configuration runs only because of the setting (its signal denied), the page address keeps the origin and path, and only the query parameters `gclid`, `gbraid`, `wbraid`, `dclid` and the campaign tags `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_id`, `utm_source_platform`, `utm_creative_format` and `utm_marketing_tactic`. Other parameters, including any other `utm_*` name, such as an order key or a reset token, are dropped. The referrer keeps only its domain. This cleaning applies only to the configurations the module starts with `gtag.js`. It does not apply to a GTM container's tags or to another module's `gtag.js`, which send the page address as they are configured.
- **GA4 enhanced measurement:** while the setting is on, turn off outbound clicks, file downloads and site search in the GA4 data stream. Google's own code reads those from the live link or URL, so the cleaning above does not cover them.
- **No cookies:** the module writes no Google cookie or storage item for a denied signal (`_ga`, `_gid`, `_gcl_au`, `_gcl_aw`, `_gcl_dc`).
- **Search and engagement events:** after a reject the search and the GA4 engagement events also go out as denied pings. The Ads conversions (purchase, checkout start, payment complete) are sent as denied pings too, without `user_data`.
- **Meta Pixel and Clarity** do not change: they load only with their own category granted.
- **Legal basis:** the merchant would rely on art. 6 ust. 1 lit. f RODO (legitimate interest). Whether art. 399 of the Prawo komunikacji elektronicznej applies to these cookieless pings is unsettled. Turn the setting on only after legal advice.
- **Redaction:** `ads_data_redaction` is not applied while the setting is on. The admin form shows a note.
- **GTM container:** the module cannot gate tags inside a container. With the setting on the container loads after a reject, and the tags in the container decide what they send. Check each tag in the container, and require the matching consent for it (see *Google Consent Mode v2*).
- **Earlier choices:** a choice saved before the setting was on is asked again once, unless it granted every Google signal. The visitor then sees the banner with the cookieless sentence before any denied ping is sent.
- **Banner:** while the setting is on, the first banner screen also shows the cookieless sentence, not only the settings screen. A reject on the first screen is therefore made after the visitor has read it.
- **Privacy policy and cookie policy:** paste the paragraph from `docs/cookie-policy-cookieless-pl.md` into both before you turn the setting on.

## Value basis (2.4.0)

The setting `SCM_COOKIE_VALUE_BASIS` (Conversions tab) sets the value of the GA4 `purchase` event and of every Google Ads conversion the module sends: purchase, checkout start and payment complete.

- **`net_products`** (new installs): products without VAT, after discounts, and without shipping. If a voucher gives free shipping, the shipping part of the discount is not subtracted. The value is never below 0.
- **`gross_total`** (upgraded shops): the order total including VAT and shipping (`total_paid_tax_incl`), as reported in 2.3.0.
- **Warning:** switching the basis changes every reported value. A target ROAS (tROAS) in Google Ads is a percentage of the reported value, so set the target again after the switch.

## Consent register (2.4.0)

- **`choice_page`:** each record says whether the choice was made on the `landing` page of the visit or `later`. `later` means the visitor came from another page of the same shop. Records saved before 2.4.0 have no value.
- **Counts:** the *Rejestr zgód* tab shows the record counts per action (`accept_all`, `reject_optional`, `save_selection`) and per page (`landing`, `later`, unknown) for a date range of at most 366 days. The table shows no single record.
- **The counts are indicative.** Records come from the browser, so a visitor who is asked again is counted again, and an empty referrer counts as `landing`. The tab shows this note under the table.

## Upgrade to 2.4.2

2.4.2 keeps Google Ads working when the GA4 id is refused, and tightens what leaves the shop (see *Privacy and register hardening (2.4.2)* below). No table change. `upgrade/upgrade-2.4.2.php` creates the consent-id secret (`SCM_COOKIE_CONSENT_ID_SECRET`) and the signed-since marker, and registers the two GDPR hooks; it is safe to run again.

- **A refused id no longer stops the others.** The module loads gtag.js with the first configured id. If Google refuses that library (for example a GA4 `G-` id that Google no longer serves), the module requests it again with the next configured id, normally the Google Ads `AW-` id. The commands the module already queued are not sent again. Each id is tried at most once per page.
- **Console warning.** For each refused id the browser console shows `scm_cookieconsent: gtag.js failed for <id>`.
- **Clear the cache after installing.** With *Smart cache for JavaScript* on (Advanced Parameters → Performance), PrestaShop keeps serving the old combined JavaScript until the cache is cleared.
- A refused id still has to be fixed or removed, see *Troubleshooting* below. Its own tag stays silent until then.

## Privacy and register hardening (2.4.2)

- **Page address sent to Google.** Every Google `config` the module pushes carries a cleaned `page_location` and `page_referrer`. Parameters named in a fixed list are removed (`token`, `reset_token`, `key`, `secure_key`, `id_customer`, `id_cart`, `id_order`, `id_order_return`, `id_module`, `order_reference`, `email`, `passwd`, `password`, `back`, `discount_name`, `token_cart`, `recover_cart`, `adtoken`, `id_employee`, `reference`; any case, URL-encoded or with `[]`). On the password, order-confirmation and guest-tracking pages, and on any page whose address holds one of those names, only the ad click ids and `utm_*` tags stay. The fragment (`#...`) is never sent. A parameter (name or value) that holds an at sign (`@`, its fullwidth or small forms, `%40`, a double-encoded `%2540`) or cannot be decoded is dropped, and a path segment that holds one becomes `redacted`. After a reject (cookieless), a click id or `utm_*` tag stays only when its value is 1–64 characters of `A-Z a-z 0-9 _ . -`. The list cannot catch identifiers under other names (for example a mailer's own subscriber id): keep such parameters out of shop links, or remove them in the GA4 data stream settings. This covers the module's own gtag.js configuration. Tags inside a Google Tag Manager container, or in another module's gtag.js, read the address themselves: override `page_location` in the container too.
- **Meta Pixel and Clarity stay off on URL-secret pages.** They cannot be told to hide the address, so they do not start on the password, order-confirmation and guest-tracking pages, on a page whose address holds a name from the list, or on the page that follows one of them (its referrer still carries the secret). Clarity therefore no longer receives the `purchase` shopping step (it is sent on the confirmation page); the other five steps still arrive. The module sends no Meta `Purchase`, so it loses the Meta `PageView` of the confirmation page only; a Purchase configured in your own container is not affected. Those pages also get `<meta name="referrer" content="strict-origin">`, so the next page sees only the origin.
- **Meta Pixel needs `ad_storage` and `ad_user_data`.** The pixel loads only while both are granted, starts with automatic form and text matching off (`autoConfig` false) and is revoked when either is withdrawn. If your categories map only `ad_storage`, the pixel no longer loads: add `ad_user_data` to the advertising category.
- **Cookieless measurement after a reject drops free text.** With the cookieless setting on and analytics not granted, the module does not send `search`, `search_no_results`, `shop_error`, `voucher_rejected` or `filter_no_results`, and strips `coupon` (checkout and purchase events), `error_message` (`cart_error`), `link_url` and `file_name` (outbound clicks and downloads). The Ads conversion keeps its `transaction_id`. Visitors who accept analytics are not affected. GA4 Enhanced Measurement events (outbound clicks, file downloads, site search, form interactions) are sent by Google's tag itself, outside these rules: turn them off in the GA4 data stream if the cookieless stream must carry no link or search text.
- **Voucher code only.** The coupon in events is the cart rule's code (never its name), with personal data redacted and cut to 64 characters. A discount without a code adds no coupon.
- **Signed consent ids.** The shop signs the consent id (HMAC with a per-shop secret). The browser keeps the signed form; the settings screen and the admin show only the first 32 hex. A forged or altered id is treated as a new visitor. Deleting `SCM_COOKIE_CONSENT_ID_SECRET` makes old ids unknown; their rows stay.
- **Register limits.** A client (connection address, IPv6 by /64) may save 10 records a minute and mint 50 new ids a day; new visitors share 600 a minute; the shop accepts 20000 new ids a day (a constant in `ScmNewIdBudget`; lower it in code for a small shop); one id may store 10 records a day; known visitors share a ceiling of 3000 records a minute. An identical record within 10 minutes is not stored again. During a flood of new visitors (ten times the shared limit in a minute) further new visitors are refused before any per-client row is written, and the hourly purge keeps running every minute until the rate table is back to size. Known limit: about 60 addresses sending 10 new-visitor records a minute each keep the shared new-visitor limit full for as long as they keep sending; new visitors then lose only the register copy.
- **What a 429 means for a visitor.** Nothing visible. The banner and the choice cookie work as before; only the register copy is missing. The banner retries a refused record twice (after about 5 and 65 seconds, with some jitter, and never sooner than the server's `Retry-After`); it does not retry when `Retry-After` is longer than 5 minutes (a daily limit). The admin CSV export is a POST form and streams up to 100000 rows. When the daily budget is spent, new visitors get no register row until midnight.
- **Purchase ledger retention.** `scm_cookie_purchase` rows are deleted 90 days after the first view; the module also sends no purchase for an order older than 90 days. When a customer is deleted (the official *psgdpr* module, or the core), their ledger rows go too (hooks `actionDeleteGDPRCustomer`, `actionObjectCustomerDeleteAfter`). A deletion request in a shape psgdpr does not send is answered with an error, so it is never recorded as done. Consent records cannot be linked to a customer: they hold a random id, no customer id, address or e-mail.
- **Behind a proxy.** Without `mod_remoteip` or nginx `real_ip`, all visitors share one per-client limit: let the server put the real visitor address into `REMOTE_ADDR` from your proxy addresses only. `X-Forwarded-For` is never trusted.
- **Refreshing the Cloudflare ranges.** The ranges are a constant in `classes/ScmClientAddress.php` (last fetched 2026-12-11, unchanged). When Cloudflare publishes new ones: fetch https://www.cloudflare.com/ips-v4 and https://www.cloudflare.com/ips-v6, replace the constant, update the date comment, run `tests/php` (`ScmClientAddressTest` checks the format).
- **Build.** `scm_cookieconsent.min.js` and the minified bootstrap in `gcm_bootstrap.tpl` are built with terser 5.51.4; `node tests/unit/check-bootstrap-min.js` checks both byte for byte and `build.ps1` stops when either is stale (`--write` regenerates them).

## Upgrade to 2.4.1

2.4.1 makes the admin work on PrestaShop 9 and closes GET saves. No database change; no upgrade script.

- **PrestaShop 9: saves work again.** On 9.x the back-office token changes on every page load, so the Conversions tab, the Consent Mode tab and the consent register actions answered *Nieprawidłowy token* even after a reload. The module now checks the token through PrestaShop's own token manager on 9.x and keeps the fixed-token check on 1.7 and 8.x. A wrong, missing or another employee's token is still rejected.
- **Every change needs a POST from the module page with a valid token.** This covers the settings, texts, appearance, integrations, Consent Mode, conversions, categories, the consent register retention and deletion. A link (GET) changes nothing and shows *Nieprawidłowy token*, also with a valid token. The category buttons (enable all, disable all, restore defaults, active toggle, delete) are small forms now; they look and work as before.
- **Out-of-stock on PrestaShop 9.** With stock quantities hidden, PrestaShop 9 leaves the quantity out of the product data. `view_out_of_stock` and the `out_of_stock` cart error now read its availability instead. Wanting more than the stock is not reported as sold out.
- **Clear the cache after installing.** With *Smart cache for JavaScript* on (Advanced Parameters → Performance), PrestaShop keeps serving the old combined JavaScript until the cache is cleared.
- Tested on PrestaShop 8.1.7, 9.1.5 and 9.2.1.

## Upgrade to 2.4.0 (BREAKING)

**Breaking change:** the region setting of Consent Mode (`SCM_COOKIE_GCM_REGION`) is removed. The module sends one `default` for every visitor. The upgrade deletes the key, and a region value posted later is ignored.

- The upgrade adds `SCM_COOKIE_GCM_COOKIELESS` (`0`, so the setting stays off) and `SCM_COOKIE_VALUE_BASIS` only when they are missing. An upgraded shop gets `gross_total`, the basis it reported before. A new install gets `net_products`. Running the upgrade again changes nothing.
- The upgrade adds the column `choice_page` to the consent register. Older rows keep no value.
- **Run the module upgrade right after deploying the files.** Between copying the 2.4.0 files and running the upgrade, the consent records endpoint answers `503`, because the new column is missing.
- **Banner:** a tap or click on the overlay outside the banner no longer stores a choice, on phones too. The X button and Escape still reject on a first visit.
- Other admin tabs still accepted GET saves in 2.4.0; 2.4.1 closes that.
- Run PrestaShop 8.2.9 or 9.2.1 or later. Core advisories affect older releases; this module does not use the affected core paths.
- Changing the value basis after the upgrade: see *Value basis (2.4.0)* above.

## Conversions and order states (2.0.1)

The `purchase` event and the module's own Google Ads conversion are rendered on the order confirmation page for **every order**, unless the order's **current status** is checked in the **Conversions** tab. Checked statuses form a **block list**: an order in a checked status sends nothing.

- On install and upgrade the block list holds the PrestaShop statuses *payment error*, *cancelled* and *refunded*. The tab shows a warning (*Sprawdź listę statusów*) until you save it once.
- **Tick a Tpay error status by hand** if Tpay adds its own failed-payment status.
- **Do not tick awaiting-payment statuses** (Tpay, bank transfer, cash on delivery). Tpay sends the buyer back to the confirmation page before it confirms the payment, so an order is usually still unpaid at that moment, and blocking it would lose the conversion.
- An empty list blocks nothing; every order sends a purchase.
- **Once per order.** The module keeps a small ledger table (`scm_cookie_purchase`, one row per order). The first time the confirmation page is opened for an order in a checked status, the purchase (and the direct Google Ads conversion) is sent and the order is marked as emitted. Reloads, other browsers and concurrent opens send nothing more.
- **Held orders.** An order opened while its status is checked (for example cancelled) is recorded as *held* and sends nothing. When its status is no longer checked and the confirmation page is opened again, the purchase is sent once. The module does not send purchases without a page view.
- **Emission start time.** Orders placed before the *Zakupy od* time in the Conversions tab (default: the moment of install or upgrade) never send a purchase and get no ledger row, so old orders do not reappear after an upgrade. The value must be a valid `RRRR-MM-DD GG:MM:SS` date in shop time; an invalid value saves nothing.
- The list is saved by a POST request from the module page in the back office and is protected by the standard back-office token and access rights.

## Upgrade to 2.0.1

2.0.0 sent a purchase only for an allow list of paid statuses. That lost conversions: Tpay returns the buyer before its payment notification marks the order paid, and bank transfer and cash on delivery are always unpaid at that moment. 2.0.1 inverts the gate into a block list (see above).

- The upgrade adds `SCM_COOKIE_PURCHASE_BLOCKED_STATES` (payment error, cancelled, refunded) and `SCM_COOKIE_PURCHASE_BLOCKED_SAVED` (`0`) only when they are missing, and removes the 2.0.0 keys `SCM_COOKIE_PURCHASE_STATES` and `SCM_COOKIE_PURCHASE_STATES_SAVED`. Ledger rows and the emission start time are not changed.
- After the upgrade, open the **Conversions** tab, review the list, tick a Tpay error status if Tpay has one, and save.

## Upgrade to 2.0.0 (BREAKING)

**Breaking change:** the purchase event and the module's Google Ads conversion were gated by order status, with an allow list of paid states (replaced by a block list in 2.0.1). Before 2.0.0 they were sent for every order that reached the confirmation page.

- Superseded by 2.0.1: the order-state allow list this version introduced is now a block list, and its two configuration keys are removed. Consent categories, banner texts and Consent Mode settings are not changed.
- The upgrade creates the ledger table `scm_cookie_purchase` and sets `SCM_COOKIE_EMIT_FROM` to the time of the upgrade when it has no value, so orders placed before the upgrade do not send a purchase.

- Friction, engagement and Clarity events (first built as 1.9.0 on a separate branch, released with 2.0.0): the upgrade adds the configuration key `SCM_COOKIE_CLARITY_ID` (empty, so Clarity stays off) when it is missing and registers the hook `actionNewsletterRegistrationAfter`, used to send `generate_lead` for newsletter sign-ups.
- After the upgrade, register the custom dimensions and mark `generate_lead` as a key event in GA4 (see above). Add the Clarity ID only if you use Clarity, and then update the analytics category text and the privacy policy.

## Upgrade to 1.9.0

- Consent Mode basic and the two-screen banner: see *Google Consent Mode v2* above.
- A consent lifetime above 365 days is reduced to 365; `SCM_COOKIE_SHOW_FOOTER_LINK` (`1`) and the texts of the settings screen are added when they are missing, in every shop language.

## Troubleshooting

### Google tag does not load / Ads conversions stop

The module requests gtag.js only after the visitor has granted the matching category. Check each id the module is configured with (Integrations tab). Open this address in a browser, once for each id, with the id replaced:

- GA4: `https://www.googletagmanager.com/gtag/js?id=G-XXXXXXXXXX`
- Google Ads: `https://www.googletagmanager.com/gtag/js?id=AW-XXXXXXXXXX`

- **200:** Google serves the id as a loader. The id is healthy.
- **404:** Google does not serve that id as a loader. Possible causes:
  - the id is wrong, for example a typo or the id of another account;
  - the GA4 stream or property was deleted, or it is in the trash (GA4 keeps a trashed property for 35 days);
  - the `G-` id was combined into another Google tag, such as the Google Ads tag. The `G-` id then still works through that tag, even though this address returns 404. Leave the module's GA4 field empty in this case, otherwise GA4 is configured twice.

Fix or remove the refused id in the Integrations tab. Since 2.4.2 a refused id does not stop the Google Ads tag, but its own tag does nothing until the id is fixed.

**In the browser:** in the DevTools Network tab, filter by `gtag/js`. A refused request shows as failed. An ad blocker can also block the request. The console shows `scm_cookieconsent: gtag.js failed for <id>` for each refused id (2.4.2 and later).

## Security notes

- Run PrestaShop 8.2.9 or 9.2.1 or later. PrestaShop 8.1.x and 1.7.x no longer receive core security fixes.
- The Clarity tag (`https://www.clarity.ms/tag/…`) is unversioned, so it cannot be checked with Subresource Integrity (SRI). Your Content Security Policy is the control: allow only the Clarity hosts listed in the Microsoft Clarity section.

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
| `SCM_COOKIE_ADS_CHECKOUT_LABEL` | *(empty — checkout-start conversion off)* |
| `SCM_COOKIE_ADS_PAID_LABEL` | *(empty — payment-complete conversion off)* |
| `SCM_COOKIE_PAYMENT_STATUS_SECRET` | *(64 random hex characters created at install or upgrade; signs the payment-status tokens; never shown or exported)* |
| `SCM_COOKIE_ADS_FORCE_DIRECT` | `0` (with GTM the container owns the Ads tag) |
| `SCM_COOKIE_META_PIXEL_ID` | *(empty — Meta Pixel disabled)* |
| `SCM_COOKIE_CLARITY_ID` | *(empty — Microsoft Clarity disabled)* |
| `SCM_COOKIE_PURCHASE_STATES` | comma-separated order state ids that send the purchase (paid states without refund, cancelled and error) |
| `SCM_COOKIE_PURCHASE_STATES_SAVED` | `0` until the list is saved once in the Conversions tab, then `1` |
| `SCM_COOKIE_EMIT_FROM` | shop-time date (`Y-m-d H:i:s`); purchases are sent only for orders placed from then on (install or upgrade time) |
| `SCM_COOKIE_CONSENT_RETENTION_MONTHS` | `24` (13-72; consent records older than this are purged) |
| `SCM_COOKIE_CONSENT_LAST_PURGE` | shop-time date of the last consent-record purge; created on first purge, not shown in the admin |
| `SCM_COOKIE_RATE_KEY` / `SCM_COOKIE_RATE_KEY_DAY` | daily random key (64 hex) for the consent-record rate limiter and the day it was made; replaced each day, never shown |
| `SCM_COOKIE_GCM_COOKIELESS` | `0` (2.4.0; `1` sends denied-signal pings after any choice, see *Cookieless measurement after a choice (2.4.0)*) |
| `SCM_COOKIE_VALUE_BASIS` | `net_products` on new installs, `gross_total` on upgraded shops (2.4.0; `net_products` or `gross_total`) |
| `SCM_COOKIE_GCM_*` | Consent Mode v2 settings (`GCM_ENABLED=1`, `GCM_WAIT_MS=500`, …) |
| `SCM_COOKIE_TXT_*` | banner texts, stored **per language** (PL/EN/DE/FR defaults) |

## File structure

```text
scm_cookieconsent/
├── scm_cookieconsent.php
├── classes/
│   ├── ScmPurchaseStateGate.php       — purchase order-state gate (pure PHP)
│   ├── ScmPurchaseLedger.php          — once-per-order ledger (pure PHP)
│   ├── ScmSqlExecutor.php             — SQL seam interface
│   ├── ScmPrestaShopSqlExecutor.php   — seam over Db::getInstance()
│   ├── ScmPaymentStatusToken.php      — signed payment-status token (2.2.0)
│   └── ScmConsent*.php, ScmBanner*.php, ScmClient*.php, ScmRateLimiter.php, … — consent records (2.3.0)
├── controllers/front/                — paymentstatus.php (2.2.0), consentrecord.php (2.3.0)
├── upgrade/                          — upgrade scripts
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
| `scm_cookie_purchase` | purchase ledger: one row per order (first and last view, state, emitted at, value) |
| `scm_cookie_categories_lang` | per-language category name/description |
| `scm_cookie_consent_record` | consent records (2.3.0): consent ID, time, action, granted category ids, banner version, and `choice_page` (2.4.0); no personal data |
| `scm_cookie_banner_version` | banner and category texts per banner-version fingerprint, shop and language |
| `scm_cookie_rate` | counters of the consent-record endpoint: minute buckets, and day buckets (new ids, per-id records), keyed by a daily HMAC, no address stored |

## Hooks

| Hook | Purpose |
| --- | --- |
| `displayHeader` | CSS + JS loading, Consent Mode v2 bootstrap |
| `displayBeforeBodyClosingTag` | banner rendering + inline configuration (1st candidate — see "Theme independence") |
| `displayFooter` | banner rendering fallback for themes that don't call the hook above |
| `displayFooterAfter` | banner rendering fallback for themes that don't call either hook above |
| `displayOrderConfirmation` | GA4 `purchase` event with real order data + Google Ads `conversion` event (when a conversion label is configured) |
| `actionAuthentication` | marks a pending GA4 `login` event for the next page (only the event name is stored in the PrestaShop cookie) |
| `actionCustomerAccountAdd` | marks a pending GA4 `sign_up` event for the next page (skipped for guest accounts); with the newsletter box ticked it also marks a pending `generate_lead` |
| `actionNewsletterRegistrationAfter` | marks a pending GA4 `generate_lead` for a new newsletter subscription (footer or other form); already subscribed and invalid e-mails are not marked |
| `actionDeleteGDPRCustomer` | removes the purchase-ledger rows of a customer deleted through the official *psgdpr* module |
| `actionObjectCustomerDeleteAfter` | the same for a customer deleted through the core |

The three banner-rendering hooks all call the same internal `renderBannerAndEcommerce()` method, which renders the banner (and the footer link) exactly once per page even if a theme fires more than one of them.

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
