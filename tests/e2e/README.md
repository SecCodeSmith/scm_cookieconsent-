# scm_cookieconsent - end-to-end tests (Playwright)

Real-storefront proof for the GA4 events (OpenSpec change `complete-ga4-ecommerce-measurement`) and for
Consent Mode basic (change `consent-mode-basic`, module 1.9.0). The logic is unit-tested elsewhere; these tests drive a real
PrestaShop 8.1 (classic theme, demo catalog) and read every `dataLayer` push.

## Prerequisites

- Windows with Docker running inside a WSL distro (default name `Debian`, override with
  `SCM_E2E_WSL_DISTRO`). No sudo needed.
- Microsoft Edge installed (tests use `channel: 'msedge'`; override with `SCM_E2E_CHANNEL`).
  Do NOT run `playwright install`.
- Node.js on Windows; `cd tests/e2e && npm install` once.

## Stack control

`stack.sh` runs inside WSL (compose project `scmcc-e2e`, shop on http://localhost:8088, override with
`SCM_E2E_PORT`). From Git Bash:

```
wsl -d Debian -e bash -lc 'cd /mnt/<drive>/<path to the clone>/tests/e2e && ./stack.sh <cmd>'
```

| command | effect |
| --- | --- |
| `up` | start PrestaShop + MariaDB, wait until the shop answers |
| `reset [git-ref]` | up + sync working tree (or a git ref such as `HEAD`) + (re)install module - a clean starting point |
| `sync [git-ref]` | copy the module into the shop (working tree, or a git ref such as `HEAD`) |
| `install` / `uninstall` / `upgrade` | module lifecycle through the PrestaShop console |
| `config KEY VALUE` | set `SCM_COOKIE_<KEY>` |
| `sql "..."` | run SQL against the shop database |
| `down` | stop and delete the stack (database included) |

Admin: http://localhost:8088/admin-e2e/ - `e2e@example.com` / `e2e-Passw0rd`.

A second PrestaShop version runs the same specs: set `SCM_E2E_PS_TAG` (image tag, default `8.1.7-apache`) and `SCM_E2E_ADMIN_DIR`
(admin folder, default `admin-e2e`; the 9.x image only finds `admin-dev`) for every `stack.sh` call and for Playwright, for example
`SCM_E2E_PS_TAG=9.1.5-apache SCM_E2E_ADMIN_DIR=admin-dev SCM_E2E_PORT=8091 SCM_E2E_PROJECT=scmcc-ps9`. `stack.sh reset` then
switches the shop from hummingbird to the classic theme the specs expect.

## Running

```
cd tests/e2e
npx playwright test                 # everything, serial, list reporter
npx playwright test 03              # one spec
```

Specs run in numeric order on one worker (one shared shop). Each spec sets the Google tag mode it needs
(`setMode('gtag'|'gtm')`) and only requires the module to be installed. `01-upgrade` uninstalls and
reinstalls the module and runs `stack.sh reset` afterwards, so later specs find 1.9.0 installed.
Whole suite takes about 4 minutes. `SCM_E2E_TEST_TIMEOUT` (ms) shortens the checkout journey timeout when debugging.

Failures keep a trace in `test-results/` (`npx playwright show-trace <trace.zip>`).

## Helpers (`specs/helpers.js`)

- fixture `requests`: records every request URL of the test (`requests.toHosts()`, `.tracking()`, `.since(mark)`, `.mark()`); analytics and
  advertising hosts (`googletagmanager.com`, `google-analytics.com`, `analytics.google.com`, `doubleclick.net`, `googleadservices.com`,
  `googlesyndication.com`, `connect.facebook.net`) are answered with an empty stub script, so no real hit is sent and a late grant sees a
  normal load. Specs must not assume the tag runs: the stub sets no cookies.
- fixture `ga`: records every `dataLayer` push of every page of a test (survives navigations); `ga.events(name)`
  works for both shapes (GTM object `{event, ecommerce}` / flat `{event, ...}` and gtag command
  `{gtag:['event', name, params]}`); `ga.waitFor(name, n)`; JS dialogs are recorded too. Google/Meta network
  requests are blocked.
- fixture `clarity`: the Clarity tag is served by a local stub, every other `clarity.ms` / `c.bing.com` request is aborted and counted; `clarity.calls()` lists every `window.clarity(...)` call, `clarity.order()` the order of mask attribute and tag insertion. `chooseConsent(page, ['analytics'])` makes a choice through the real banner; `setClarity(id)`, `openAdminConfig(browser)`, `registerCustomer()`, `snapshotRows()` (arrange and restore shop data).
- `specs/google-stub.js`: `installGoogleStub(page)` answers every Google host locally and records it (`libraries`, `pings` with their `gcs`), models a gtag.js that replays the dataLayer and writes Google cookies only for a granted signal; `googleCookies(context)`, `consentCommands(ga)`, `configCommands(ga)`. `specs/admin-form.js`: find a back-office form by field name and replay it as POST, GET or with a wrong token. `setConfigRow()` / `restoreConfigRow()` create a setting row the installed module does not know yet (red phase) and put it back.
- `tools/purchase-gross-2.3.0.generate.js`: regenerates `tests/php/fixtures/purchase-gross-2.3.0.json` from the unchanged 2.3.0 module (`npx playwright test -c tools/playwright.tools.config.js`); it is not part of the suite.
- `stack()`, `sql()`, `setMode()`, `go()` (opens a URL, accepts the cookie banner and waits for `SCM_GCM.ready`), `createVoucher()`,
  `addToCart()`, `fillGuest()`, `fillAddress()`, `chooseCarrier()`.

## What each spec covers

| spec | OpenSpec task | proves |
| --- | --- | --- |
| `01-upgrade.spec.js` | 6.1, consent-mode-basic 4.1 | 1.7.0 (b7ce1d8) installs without the later hooks; 1.8.0 (f6c76f3) registers `actionAuthentication` / `actionCustomerAccountAdd`; 1.9.0 as live (a18be76, consent-mode-basic) clamps a 730-day lifetime to 365 and seeds `SHOW_FOOTER_LINK`; 2.0.0 (HEAD) registers `actionNewsletterRegistrationAfter`, creates `SCM_COOKIE_CLARITY_ID`, the purchase ledger table, `SCM_COOKIE_EMIT_FROM` and the purchase-state list, and leaves the consent categories, texts and every `SCM_COOKIE_GCM_*` / `SCM_COOKIE_TXT_*` row unchanged |
| `02-catalog.spec.js` | 3.1, 5.3 | category `view_item_list` (id/name/index = displayed miniatures); facet filter re-emits; `select_item` with list and index recorded before navigation; `view_item` with combination label + discount; size switch emits a second `view_item`; `search` (trimmed term, `search` list); empty query silent; script-like query reported verbatim, no dialog; GTM mode: search is flat, no `ecommerce`, no `{ecommerce:null}` before it |
| `03-checkout.spec.js` | 4.2, 6.4 (checkout) | `add_to_cart` variant equals `view_item` variant; `view_cart`; voucher `E2E10` -> `begin_checkout.coupon`; guest checkout (Poland, "My carrier") -> `add_shipping_info` with tier + coupon, and SQL check of `ps_cart.checkout_session_data` (`*delivery*` step complete); `add_payment_info` (`ps_wirepayment`) once; `purchase` with order reference, coupon, EUR, base item name + variant; no second `purchase` on reload; no `sign_up` for guests; `remove_from_cart` of a deleted line |
| `04-account.spec.js` | 5.1, 5.2 | registration -> exactly one `sign_up`, no `login`, none after reload; logout/login -> one `login`; wrong password -> none; no e-mail/hash/customer id in any event; GTM mode: `login` is flat |
| `05-admin.spec.js` | 3.5 | back-office config page, Integrations tab ("Jak to dziala" lists `add_shipping_info`), Consent Mode tab (GTM how-to "Krok 4" with the new trigger names) and GDPR help tab render without Smarty/PHP errors; Integrations tab basic-mode notice and GTM checklist; a lifetime of 400 days is refused, 365 accepted |
| `06-consent-basic.spec.js` | consent-mode-basic 1.2-3.2 | request log, no Google host before a grant or after a reject / close; late grant order (tag, `update`, `scm_consent_update`, events); full journey in direct and GTM mode; analytics-only (no Ads config or conversion) and marketing added later; withdrawal; purchase guard at delivery, `begin_checkout` once, single preselected payment option; equal buttons at 390x844 and 1366x768, footer link, no overlap of add-to-cart, 365-day lifetime |
| `06-friction.spec.js` | 3.4, 4.4 | friction events in both tag modes: `cart_error`, `voucher_rejected`, `form_error`, `shop_error`, no personal data; behaviour events only under analytics consent (`rage_click`, `dead_click`, `scroll_depth`, `form_abandon`); `search_no_results`, `filter_no_results`, `view_out_of_stock` |
| `07-engagement.spec.js` | 5.4 | `generate_lead` (contact form, newsletter footer / registration), `contact_click`, `outbound_click`, `document_download`, `select_content`, `share`, `add_to_wishlist` in both tag modes; shop data is arranged with `sql()` and restored |
| `08-clarity.spec.js` | 2.6 | Clarity admin setting (valid, rejected, wrong token, empty), no request before analytics consent, `consentv2` first, withdrawal, masking on sensitive pages, no `identify`, friction mirrored to Clarity |
| `14-cookieless-measurement.spec.js` | fix-consent-gaps-and-cookieless-measurement 1.4 | with `SCM_COOKIE_GCM_COOKIELESS` on: nothing before a choice; after a reject, partial choice, accept and on the next page one `gtag/js`, `config` per id, pings under `gcs=G100` (G101 analytics only, G111 all), no Google cookie, no Meta or Clarity; events queued before a reject are delivered; withdrawal ordering; GTM mode; purchase, paid and checkout conversions once after a reject; conversion before any choice; stale stored choice loads nothing; one `default`, no region; redaction not set while on; the setting in the back office (POST with token only); no hash of e-mail or phone in the confirmation HTML. Guards (green on 2.3.0): the same checks with the setting off |
| `15-value-basis.spec.js` | fix-consent-gaps-and-cookieless-measurement 1.4 | `SCM_COOKIE_VALUE_BASIS`: new install seeds `net_products`; one order per basis, the same value in GA4 `purchase`, purchase conversion, paid conversion (page and status endpoint) and checkout conversion (`window.SCM_ECOM.checkoutValue`); gross equals the recorded 2.3.0 payload; voucher and free-shipping orders; the admin form accepts only the two values, POST with token only |
| `16-overlay-tap.spec.js` | fix-consent-gaps-and-cookieless-measurement 1.4 | a tap on the overlay stores nothing, keeps the banner, sends no record and no request (phone and desktop, setting on and off); X and Escape still store `reject_optional` |
| `17-external-gtag.spec.js` | fix-consent-gaps-and-cookieless-measurement 1.4 | a `gtag/js` printed by another module (injected into every shop document): reused, one `gtag/js` request, events as `gtag` commands, also with direct send; never two `gtm.js` or `gtag/js` |

## Notes

- Searching uses `/search?controller=search&s=...`. `/index.php?controller=search&s=...` is 302-redirected by
  PrestaShop core to `/search` and drops the query.
- The vouchers UI is only shown when `PS_CART_RULE_FEATURE_ACTIVE=1`; `createVoucher()` sets it because the
  voucher is created by SQL.
- Task 6.4 (manual GA4 DebugView / GTM Preview run) is not replaceable by these tests: the tests prove what
  the page pushes, not what Google receives.
