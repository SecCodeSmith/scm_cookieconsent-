# Tasks

Specs: `specs/ga4-friction-events/spec.md`, `specs/ga4-engagement-events/spec.md`, `specs/clarity-integration/spec.md`. Approach: `design.md` (D1–D10).

Rules for every task:
- Front-office JS stays ES5 with no dependencies.
- No consent category, cookie list, banner text or GCM setting is modified.
- Each behaviour lands test-first: the failing unit or e2e test is committed (red) before the code that makes it green.
- A task is done only when its own run shows green, with raw summary lines.

## 1. Unit-test harness and bootstrap consent accessor

- [ ] 1.1 Add `tests/unit/support/load.js` (D10). It is a `vm` loader that evaluates a given bootstrap source plus front-office files with a fake `window`/`document` (elements with `getAttribute`, `parentNode`, `className`, `addEventListener` capture, `MutationObserver` stub, `getComputedStyle`), `sessionStorage`, `prestashop.on/emit`, `SCM_GCM_DATA`, `SCM_EC` and `window.__SCM_TEST__`, and returns `dataLayer` plus recorded `clarity` calls. Add a `tests/unit/smoke.test.js` that loads the current bootstrap and `scm_ecommerce.js` and asserts `view_item` in GTM mode. Verify: `node --test tests/unit` prints `pass 1` and `fail 0`.
- [ ] 1.2 Write `tests/unit/bootstrap-consent.test.js` (red). It covers: `granted('analytics_storage')` from stored consent; `onConsent` called after `update()` with a payload copy; a throwing subscriber not stopping the next subscriber or the `scm_consent_update` push; `update()` dataLayer output byte-identical to 1.8.0 for the same input. Then implement `SCM_GCM.granted()` / `SCM_GCM.onConsent()` in `views/js/src/gcm_bootstrap.src.js` (D2). Verify: the file's tests go from failing to `fail 0`.
- [ ] 1.3 Re-minify the bootstrap (`npx terser views/js/src/gcm_bootstrap.src.js -c -m`), paste it into `{literal}` in `views/templates/hook/gcm_bootstrap.tpl` and update the header comment. Make the loader able to read the minified text from the tpl. Verify: `node --test tests/unit` passes with both the source and the tpl-extracted bootstrap (parameterised run).

## 2. Clarity integration

- [ ] 2.1 Write `tests/unit/clarity.test.js` (red) for D3 and the `clarity-integration` spec, using the recorded `clarity` calls and the injected-script list:
  - no stub and no script without analytics consent;
  - marketing-only consent loads nothing;
  - grant via `update()` loads one script whose first call is `consentv2` with `analytics_Storage: 'granted'`;
  - `ad_storage` change sends a new `consentv2`;
  - withdrawal sends `consent, false` and `SCM_GCM.clarity()` is a no-op afterwards;
  - `clarityMask` sets `data-clarity-mask="true"` before the script is inserted;
  - an existing `clarity.ms/tag/` script prevents a second one;
  - no `identify` call in any scenario.
- [ ] 2.2 Implement the Clarity loader, `applyClarityConsent()` and `SCM_GCM.clarity()` in the bootstrap source (D3), then re-minify into the tpl as in 1.3. Verify: `node --test tests/unit` shows `fail 0` for `clarity.test.js` on source and minified text.
- [ ] 2.3 Add `SCM_COOKIE_CLARITY_ID` to `installConfig()`, `uninstallConfig()` and `getAllConfig()`. Validate it in `saveIntegrations()` (`Tools::strtolower(trim())`, `^[a-z0-9]{8,12}$`, Polish error text), show the information notice from the spec, and pass `clarityId` and `clarityMask` (constant list of sensitive `php_self` values) in `$tagsConfig` (D9). Verify: `php -l scm_cookieconsent.php`; a `php -r` check of the regex accepts `3t0wlogvdz` and rejects `abc"></script>` and `ABC` before lower-casing is applied.
- [ ] 2.4 Add the Clarity field, the status line and the help copy to the Integrations tab of `views/templates/admin/configure.tpl` (escaped output, `pattern` hint, Polish copy). Verify: the e2e admin spec in 2.6 renders the tab with no Smarty error and shows the saved value.
- [ ] 2.5 Add `tests/e2e/specs/helpers.js` support for Clarity. Fulfil `https://www.clarity.ms/tag/*` with a stub that records `window.clarity` calls into `window.__clarityCalls`, abort and count every other `clarity.ms` / `c.bing.com` request, and add `setClarity(id)`. Verify: used by 2.6.
- [ ] 2.6 Write `tests/e2e/specs/08-clarity.spec.js`. It covers:
  - Admin: an invalid ID is rejected and a valid one is saved with the notice; a POST without the back-office token stores nothing.
  - No Clarity request before a choice or with marketing-only consent.
  - Accepting analytics loads the stub once with `consentv2` first.
  - Returning-visitor load.
  - Withdrawal sends `consent false`, the `_clck`/`_clsk` cookies are absent, and the next page makes no Clarity request.
  - The checkout page has `data-clarity-mask` before the tag request.
  - The category page has no mask.

  Verify: `npx playwright test 08-clarity` passes in full.
- [ ] 2.7 Add the README section "Microsoft Clarity". It covers: consent behaviour (loaded only after analytics consent, withdrawal, cookieless when marketing is denied), masked pages, Strict masking, the privacy-policy and category-text note, the `_clck`/`_clsk` cookies, no `identify`, CSP hosts (`https://www.clarity.ms`, `https://*.clarity.ms`, `https://c.bing.com`), and "do not also add Clarity in GTM". Verify: every claim matches a passing scenario in 2.1 or 2.6.

## 3. Friction events: shop-flow errors

- [ ] 3.1 Write `tests/unit/friction-errors.test.js` (red). It covers the `redactMessage` cases (an e-mail, `600123456`, `600 123 456`, a 250-character message, PL/DE/EN core messages unchanged) and `classifyCartError` (quantity above stock, below minimum, back-orders allowed, no product JSON). It also covers these spec scenarios: *Quantity above stock*, *Below minimum quantity*, *Successful add to cart*, *Unknown code*, *Accepted voucher*, *Wrong postcode at checkout*, *Browser blocks an empty required field*, *Failed login*, *Same errors after reload*, *Payment module returns an error*, *Page without errors*, *Friction event in GTM mode*, *Friction event in direct gtag.js mode*, *Event fired before tag mode is resolved*, *Script-driven flood* and *Payload inspected*.
- [ ] 3.2 Create `views/js/scm_friction.js` with the emitter (`page_type`, a 30-per-page cap, `SCM_GCM.event` with direct-push fallback, Clarity mirror per D8) and the shop-flow handlers from D4. Register it in `hookDisplayHeader()` (priority 170, legacy `addJS` fallback). Verify: `node --test tests/unit` shows `fail 0` for `friction-errors.test.js`.
- [ ] 3.3 Extend `buildEcommercePageData()` with `posted` and `pageErrors` (`php_self` whitelist constant, first message raw) per D4. Verify: `php -l`; a `php -r` stub run shows `pageErrors` only for whitelisted pages with non-empty `errors`.
- [ ] 3.4 Write `tests/e2e/specs/06-friction.spec.js` part 1, in both tag modes:
  - add to cart beyond stock gives `cart_error` with `out_of_stock`;
  - an unknown voucher gives `voucher_rejected` with no code;
  - checkout address with a bad postcode gives `form_error` with `checkout-addresses` and `postcode`;
  - a wrong login gives `form_error` with `login-form` and no `login`;
  - a GET reload gives no repeat;
  - a forced controller error on checkout (SQL toggling a carrier off after selection, or a test-only error module, documented in the spec file) gives `shop_error`;
  - the recorder finds no `@` or digits from the filled personal data in any entry.

  Verify: `npx playwright test 06-friction` passes.
- [ ] 3.5 Document `cart_error`, `voucher_rejected`, `form_error` and `shop_error` in the README event table and the admin GTM how-to (Polish), with the parameters to register as custom dimensions and the redaction rule. Verify: the event and parameter names in README equal the spec names (checked with a `grep` list in the task note).

## 4. Friction events: behaviour (consent-gated) and empty results

- [ ] 4.1 Write `tests/unit/friction-behaviour.test.js` (red). It covers: *Analytics consent not given*, *Consent granted during the visit*, *Consent withdrawn*, *Visitor hammers a button*, *Normal double click*, *Click on a product image without zoom*, *Click that opens something*, *Many dead clicks*, *Read to the middle*, *Scroll back up and down*, *Visitor leaves the address step*, *Form submitted*, *Search box*, *Unknown term*, *Term with results*, *Two facets with no match*, *Filter with products*, *Unavailable product*, *Unavailable combination* and *Back-orders allowed*. Use a fake clock for the 1000 ms windows.
- [ ] 4.2 Implement the D5 behaviour listeners (attached through `SCM_GCM.onConsent`/`granted`) and the D6 client handlers in `scm_friction.js`. Verify: `node --test tests/unit` shows `fail 0` for `friction-behaviour.test.js` and still `fail 0` for every earlier file.
- [ ] 4.3 Add `searchEmpty` and `unavailable` (with item) to `buildEcommercePageData()` per D6. Verify: `php -l`; a `php -r` stub run gives `searchEmpty: true` for an empty listing and `unavailable` only when stock ≤ 0 and back-orders are off.
- [ ] 4.4 Extend `06-friction.spec.js` part 2:
  - no behaviour events before consent;
  - after accepting analytics, a 4× click on the add-to-cart button gives one `rage_click`;
  - a click on a plain image gives `dead_click`;
  - scrolling to 60 % gives 25 and 50;
  - filling two address fields then navigating away gives `form_abandon` (GTM mode recorder);
  - search `zzqx` gives `search_no_results`;
  - an empty facet combination gives `filter_no_results`;
  - an out-of-stock demo product (set via `sql`) gives `view_out_of_stock`.

  Verify: `npx playwright test 06-friction` passes in full.
- [ ] 4.5 Document the behaviour events (consent rule, caps, heuristics, the `form_abandon` GTM beacon note), `search_no_results`, `filter_no_results` and `view_out_of_stock` in the README and the admin how-to. Verify: README names equal the spec names.

## 5. Engagement events

- [ ] 5.1 Write `tests/unit/engagement.test.js` (red). It covers `contactMethodOf` and `linkInfo` (query and fragment stripped, 100-character cap, shop host detection) and these spec scenarios: *Lead in GTM mode*, *Wishlist in GTM mode*, *Phone in the header*, *Payload inspected* (mailto), *Manufacturer website*, *Internal link*, *Product data sheet attachment*, *PDF on another host*, *Thumbnail clicked*, *Tab opened twice*, *Quick view from a category* (classic `clickQuickView` and Hummingbird `clickQuickview`), *Share on Facebook*, *Product added to a wishlist* (bus `addedToWishlist` plus success toast), *Guest asked to log in*, and *Ad blocker active* (no `preventDefault`, no throw without `SCM_GCM`).
- [ ] 5.2 Create `views/js/scm_engagement.js` per D7 (link classifier order, selector map, quick view, wishlist bus) and register it in `hookDisplayHeader()` (priority 180, legacy fallback). Verify: `node --test tests/unit` shows `fail 0` for `engagement.test.js` and every earlier file.
- [ ] 5.3 Add the leads per D7:
  - `SCM_EC.lead` for a successful contact POST;
  - `hookActionNewsletterRegistrationAfter` storing a whitelisted token under its own cookie key;
  - the `newsletter:registration` token in `hookActionCustomerAccountAdd`;
  - `takePendingLead()` with whitelist validation and a random id;
  - `actionNewsletterRegistrationAfter` registered in `install()`.

  JS emits `generate_lead` once per id and mirrors it to Clarity. Verify: `php -l`; unit scenarios *Message sent*, *Message rejected*, *Contact page opened again*, *New subscriber*, *Already subscribed* and *Newsletter box ticked at registration* pass; a forged cookie token `newsletter:<script>` is dropped by the whitelist (unit test on the PHP whitelist via `php -r`).
- [ ] 5.4 Write `tests/e2e/specs/07-engagement.spec.js` in both tag modes:
  - contact form sent gives one `generate_lead` `contact_form` with no `@`;
  - an invalid contact e-mail gives none;
  - a footer newsletter with a new e-mail gives `newsletter`/`footer`, and the same e-mail again gives none;
  - registration with the newsletter box gives `sign_up` and `generate_lead` `registration`;
  - `tel:` and outbound links injected into a CMS page via `sql` give `contact_click` and `outbound_click`, and the link still navigates;
  - a product attachment gives `document_download`;
  - a thumbnail, a tab and a quick view give `select_content`;
  - a share button gives `share`;
  - a wishlist add as a logged-in customer gives `add_to_wishlist` in the ecommerce shape.

  First confirm in the stack that `contactform`, `ps_emailsubscription`, `ps_sharebuttons` and `blockwishlist` are installed in the demo, and install them in `stack.sh reset` if not. Verify: `npx playwright test 07-engagement` passes.
- [ ] 5.5 Document the engagement events, the `generate_lead` key-event tip, the `outbound_click`/`document_download` vs enhanced-measurement note, the custom dimensions and the blockwishlist version note in the README and the admin how-to. Verify: README names equal the spec names.

## 6. Version, upgrade and integration checks

- [ ] 6.1 Set `$this->version = '1.9.0'` and add `upgrade/upgrade-1.9.0.php` (same header and licence as `upgrade-1.8.0.php`): add `SCM_COOKIE_CLARITY_ID` when missing and register `actionNewsletterRegistrationAfter`. Extend `tests/e2e/specs/01-upgrade.spec.js` to cover:
  - upgrading 1.8.0 to 1.9.0 registers the hook and creates the key;
  - a before/after dump of `ps_scm_cookie_category`, `ps_scm_cookie_category_lang` and every `SCM_COOKIE_GCM_*` / `SCM_COOKIE_TXT_*` row is identical.

  Verify: `php -l upgrade/upgrade-1.9.0.php`; `npx playwright test 01-upgrade` passes.
- [ ] 6.2 Run the full checks: `find . -name '*.php' -not -path './tests/*' -print0 | xargs -0 -n1 php -l`, `node --test tests/unit`, `npx playwright test` (whole suite, so earlier GA4 events are checked for regressions) and `./build.ps1`. Verify:
  - zero lint errors;
  - unit `fail 0`;
  - Playwright all passed;
  - `dist/scm_cookieconsent-1.9.0.*.zip` contains `views/js/scm_friction.js`, `views/js/scm_engagement.js` and `upgrade/upgrade-1.9.0.php`, and has no `tests/` entry.
- [ ] 6.3 Have an independent verifier re-run 6.2 on a fresh worktree and return the raw summary lines. Verify: the verifier's output matches 6.2 (all green).

## 7. Red team and fixes

- [ ] 7.1 Run the red team for this major update (new config key, outbound script, hook, personal-data-adjacent events). It runs in parallel `red-team-injection` (Clarity ID to the script URL, `error_message`/`element`/`filter_query`/`link_url` into JSON and the dataLayer), `red-team-authz` (Integrations save token), `red-team-secrets`, `red-team-privacy` (redaction gaps, Clarity before consent or after withdrawal, masking coverage, data to Microsoft), `red-team-abuse` (event floods, GA4 quota, `upgrade` spam) and `security-researcher-deps` (Clarity tag, Playwright pin, Docker images). Each starts with `graphify query`. Write the report to `build/red-team/2026-11-<dd>-1.9.0.md`. Verify: the report exists, and every high or critical finding has an independently reproducing test or request.
- [ ] 7.2 Fix every accepted finding as its own `fix-vuln: …` commit. Each fix starts with a reproducing test (attack succeeds), then the fix (attack rejected), and the test stays. Re-run the touched red-team dimensions. Verify: no open high or critical finding, and `node --test tests/unit` plus `npx playwright test` are green after the last fix.

## Workflow follow-up

- Run `graphify update .` after the code changes.
- Archive `add-google-ads-conversion-tracking` and `complete-ga4-ecommerce-measurement` before this change, so their `google-tag-integration` and `ga4-user-events` specs exist in `openspec/specs/` when this one lands.
- Follow-ups listed in the proposal: JavaScript error and 404 / Core Web Vitals events, Hummingbird e2e coverage, server-side Measurement Protocol.
