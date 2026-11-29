# Tasks

## 1. Baseline audit (outside the codebase; can start now)

- [ ] 1.1 Export the live GTM container version as JSON, store it outside git (it holds account IDs), and record the list of tags, triggers and their firing events in `baseline.md` in this change folder (names only, no IDs); verify by re-importing the export into a scratch workspace without errors
- [ ] 1.2 Record every Google Ads conversion action (name, source, primary/secondary, counting "One"/"Every", value setting, attribution model) in a dated table in `baseline.md`; verify the table identifies the action(s) that produced the 25.3 conversions of 2026-11-18
- [ ] 1.3 Record production `scm_cookieconsent` settings (GTM ID, GA4 ID, Ads ID, conversion label: "set"/"empty"; force-direct on/off) and the PrestaShop and PHP versions in `baseline.md`; verify Open Questions 1 and 3 of design.md are answered or explicitly marked still unknown
- [ ] 1.4 Record the Tpay module version, the order states it creates, and the state an order has right after the redirect and after the payment notification, using one sandbox payment; verify both state IDs are listed in `baseline.md` (answers Open Question 4)
- [ ] 1.5 Count paid orders and Ads conversions per day for the 14 days before 2026-11-18 into `baseline.md`; verify the totals match the PrestaShop orders list and the Ads report for the same range

## 2. Branch, tooling and settings (after 1.9.0 is merged to `scm_cookieconsent` master)

- [ ] 2.1 Create the branch from the merged `master` and add PHPUnit as a pinned dev dependency, `phpunit.xml.dist` and a CI job (PHPUnit plus the 1.9.0 `tests/unit` job); verify CI is green before any behaviour change and `build.ps1` still excludes test tooling from the zip
- [ ] 2.2 Write red PHPUnit tests for install, uninstall and `upgrade-2.0.0.php`: tables `scm_cookie_purchase` and `scm_cookie_cart_event` with the D2 columns and keys; keys `SCM_COOKIE_PURCHASE_STATES` (paid states minus refund/cancel/error), `SCM_COOKIE_VALUE_BASIS` (`net_products` on install, `gross_total` on upgrade), `SCM_COOKIE_TRACKING_DIAGNOSTIC=0` and `SCM_COOKIE_EMIT_FROM=now`, each seeded only when absent and removed on uninstall; commit red (Value-basis part struck:Moved to `fix-consent-gaps-and-cookieless-measurement` (value basis, its design D5).)
- [ ] 2.3 Implement install, uninstall and the upgrade script and bump the version to 2.0.0; verify 2.2 green
- [ ] 2.4 Write red tests for the Conversions tab in `configure.tpl` (POST-only `submitScm*` form with admin token, state checkboxes stored comma-separated, basis whitelist, `EMIT_FROM` validated and not clearable, diagnostic toggle, warnings for an empty or never-saved state list, upgrade notice about the net basis; GET save and wrong token rejected), then implement until green (Value-basis part struck:Moved to `fix-consent-gaps-and-cookieless-measurement` (value basis, its design D5).)
- [ ] 2.5 Update the README and the admin help (Polish, like the rest of the admin UI): value bases, picking states, emission start time, diagnostic mode, and a BREAKING note for upgraders; verify every new config key appears in the README

## 3. Purchase payload and value basis

- [ ] 3.1 ~~Write red golden-fixture tests for the purchase payload builder: plain order, 10 % voucher (value 900.00 from 1000.00), free-shipping rule (value = products, shipping 0), discount above products (value 0), `gross_total` identical to today's 1.8.0 payload, numbers as JSON numbers with ≤ 2 decimals, `transaction_id` = reference, coupon string, item shape unchanged from `buildGa4Item()`~~ Moved to `fix-consent-gaps-and-cookieless-measurement` (value basis, its design D5).
- [ ] 3.2 ~~Implement the basis-aware builder in `hookDisplayOrderConfirmation`'s payload code until 3.1 is green; verify changed-line coverage ≥ 95 %~~ Moved to `fix-consent-gaps-and-cookieless-measurement` (value basis, its design D5).

## 4. Purchase ledger, state gate and emission start time

- [x] 4.1 Write red tests for the claim: first render emits, reload does not, held order then paid emits once, state outside the list holds, empty list never emits, order before `EMIT_FROM` never emits
- [x] 4.2 Write a red integration test against MariaDB in Docker where two connections claim the same order concurrently and exactly one wins with one row
- [ ] 4.3 Implement the claim (`INSERT IGNORE` + conditional `UPDATE` + `Affected_Rows()`), render `ecommerce_purchase.tpl` only on a won claim as a JSON data island with safe flags, and remove its `sessionStorage` guard; verify 4.1 and 4.2 green
- [ ] 4.4 Write red tests and implement the `begin_checkout` once-per-cart claim and the throttled purge of rows older than 30 days; verify a checkout reload emits no second `begin_checkout`
- [ ] 4.5 Add Playwright e2e on the Docker stack: confirmation reload, second browser context, cleared storage, two parallel requests (`Promise.all`), unpaid state then state change then reload, no cookie or storage key written for the purchase; verify all green
- [ ] 4.6 Add e2e for direct mode: Ads `conversion` sent once with the claimed purchase, none on reload, none for a held order, none with funnel events; verify green

- [ ] 4.7 (2.0.1, D17) Write red tests for the block list: gate unit tests, `09` return before the payment notification, failed and cancelled orders, a held order paid later, an empty list, the admin save; `03-checkout` without its bank-wire setup change; `01-upgrade` from 6263eaa to 2.0.1. Fix `helpers.chooseConsent()` for the two-screen banner in its own commit
- [ ] 4.8 (2.0.1, D17) Implement the block list, `upgrade-2.0.1.php` and the admin tab; bump the version to 2.0.1; verify 4.7 and the full suite green and build the zip

## 5. Consent reading and user data

- [ ] 5.1 Write red PHPUnit tests for `readConsentSignals()` (granted, denied, no decision, malformed cookie, required categories, OR-combine), pinned against the results of JS `getStatus()` for the same fixtures, then implement until green
- [ ] 5.2 Write red tests for hashing (e-mail trim/lowercase/gmail dot rule, phone to E.164 with +48) against known SHA-256 vectors, then implement
- [ ] 5.3 Write red tests for the double gate: the server omits `user_data` without consent and the page HTML holds no hash of the buyer's e-mail or phone; the client strips `user_data` when `SCM_GCM.granted('ad_user_data')` is false; direct mode issues `gtag('set','user_data',…)` only under consent; then implement until green
- [ ] 5.4 Spawn the security reviewer for consent reading, hashing and the data island (personal data, GDPR, output encoding); apply the findings and re-run the suites; verify the verdict and the green summary are recorded in the PR

## 6. Front-office events

- [ ] 6.1 Write red jsdom tests (1.9.0 loader) for `scm_ecommerce.js`: `add_to_cart` only on a successful `updateCart`, none on `handleError` or `hasError`; event pair format in GTM mode; `window.SCM_ECOM` contract unchanged; then implement until green
- [ ] 6.2 Add an e2e audit: each event of the e-commerce set appears exactly once per trigger, and conversion tracking loads no Google script beyond the existing loader; verify green

## 7. Diagnostic mode and reconciliation tab

- [ ] 7.1 Write red tests for diagnostic mode: no `dataLayer` push and no Ads conversion, one log line per purchase without personal data, `diagnostic_at` set and `emitted_at` NULL, a later live render emits, client events go to `window.scmTrackingDiagnostic` and the console; regenerate the minified bootstrap and run the harness against it; then implement until green
- [ ] 7.2 Write red tests for the Reconciliation tab: buckets emitted / held / never viewed / emitted-no-longer-paid, range validation (bad date, end < start, > 366 days), wrong token and employee without module configure rights get no data, output escaped; then implement
- [ ] 7.3 Document the Reconciliation tab and the D11 rate formula in the README; verify the documented example matches an e2e fixture

## 8. scm_cookieconsent full verification

- [ ] 8.1 Run the full suite (PHPUnit, `tests/unit`, all e2e specs including the 1.9.0 friction/engagement/Clarity specs and `04-account.spec.js`) and `build.ps1` on a fresh clone; verify all green with raw summary lines
- [ ] 8.2 Run `graphify update .`; verify the graph lists the new ledger and consent nodes

## 9. Theme: source, layout and touch targets (no overlap with 1.9.0; can start now)

- [ ] 9.1 Import the production `child_hummingbird` theme into a git repository (Open Question 2), add a Docker e2e target, and record whether add-to-cart currently reloads the page; verify the imported product page matches production at 360×640 (screenshot diff)
- [ ] 9.2 Write red Playwright tests for above-the-fold visibility at 360×640 (normal, 120-character name, combinations), touch targets ≥ 48×48, quantity field attributes and invalid entry
- [ ] 9.3 Implement the gallery height limit (or the D10 fallback order), the touch-target overrides and the quantity field changes; verify 9.2 green

## 10. Theme: sticky bar, add-to-cart path and errors

- [ ] 10.1 Write red Playwright tests for the sticky bar (shown only when the main button is fully out of view, hidden at ≥ 768 px, same request as the main button, exactly one `add_to_cart` pushed by `scm_cookieconsent`, price follows a combination change, footer reachable, no layout shift > 0) and for the unavailable state
- [ ] 10.2 Write red Playwright tests for add to cart without a reload (URL and scroll unchanged, cart count updated, confirmation shown, double tap = one request, no-JS form submit) and for the error path (stock error text, HTTP 500, network abort, 10 s timeout, error shown in the sticky bar when it was used)
- [ ] 10.3 Implement the bar, the pending state, the inline `role="alert"` errors and the timeout guard per D9 and D12; verify 10.1 and 10.2 green

## 11. Theme: performance measurement

- [ ] 11.1 Add `web-vitals`, pinned to an exact version published ≥ 14 days earlier, pushing `web_vitals` events per D13 on product pages only; verify with a test that each metric is pushed at most once and no cookie or storage is written
- [ ] 11.2 Add Lighthouse CI (pinned) with the 3 fixture URLs, mobile preset, 5 runs, median assertions LCP ≤ 2500 ms, CLS ≤ 0.1, TBT ≤ 200 ms; verify it fails on a deliberately oversized image and passes on the release candidate
- [ ] 11.3 Commit the CrUX check script and the BigQuery p75 query under `docs/` with the 200-visit minimum; verify the script runs against the CrUX API and prints "insufficient data" or the three p75 values

## 12. Red team

- [ ] 12.1 Run the red team on the `scm_cookieconsent` 2.0.0 diff and the theme changes (injection, authz, secrets, privacy, abuse, dependencies); write the report to `build/red-team/<date>-scm_cookieconsent-2.0.0.md`; verify there is no open high or critical finding
- [ ] 12.2 Fix accepted findings one per `fix-vuln:` commit with a reproducing test; verify the touched dimensions re-run clean

## 13. GTM rebuild and production upgrade (outside the codebase)

- [ ] 13.1 In a new GTM workspace, create Custom Event triggers for each event of the set and GA4 event tags reading `ecommerce.*`; verify in GTM Preview on the Docker or staging store that each tag fires once per event
- [ ] 13.2 Create the Google Ads conversion tag on the `purchase` custom event only, with transaction ID `ecommerce.transaction_id`, value `ecommerce.value`, currency `ecommerce.currency` and user-provided data from `user_data`; verify in Preview that it fires once on a purchase and never on `view_item`, `add_to_cart` or `begin_checkout`
- [ ] 13.3 Remove or pause the old conversion tags and triggers listed in 1.1 (BREAKING), without publishing; verify the workspace diff shows only the intended changes
- [ ] 13.4 Upgrade production to 2.0.0 with diagnostic mode on, confirm `SCM_COOKIE_ADS_FORCE_DIRECT` is off (GTM owns the Ads tag), review the purchase states against 1.4, and set `EMIT_FROM` to the planned cutover time; place one test order and verify the diagnostic log line and that `dataLayer` holds no `purchase`

## 14. Cutover and verification (outside the codebase)

- [ ] 14.1 In one session: set the value basis to `net_products`, turn diagnostic mode off, and publish the GTM version at `EMIT_FROM`; verify on a page view that each e-commerce event is pushed once
- [ ] 14.2 In Google Ads, make the payment-complete action (`add-ads-payment-complete-conversion`, 2.2.0) the only primary conversion with counting "One"; set the purchase (order placed) and checkout-start actions to secondary; verify the conversion actions list shows exactly one primary action (changed 2026-11-20: the merchant's goal is paid orders, not placed orders)
- [ ] 14.3 Place a real test order paid through Tpay; verify in GTM Preview one `purchase` with the expected reference, net value and items, in GA4 DebugView one `purchase` event, and no second `purchase` after a reload or in a second browser; then cancel the order
- [ ] 14.4 Annotate the rollout date in GA4 and as a note in Google Ads, stating the value basis change; verify both annotations are visible on the date
- [ ] 14.5 For 14 days, record per day: paid orders, emitted purchases (Reconciliation tab), Ads primary conversions, held and never-viewed counts; verify the day-14 summary states the D11 rate r, its sample size and the action chosen from the D11 table
- [ ] 14.6 If a tROAS target is used, recalculate it from gross margin (break-even ROAS = 1 / margin) and record the calculation; verify the target in Ads matches the record

## 15. Theme release and field check

- [ ] 15.1 Release the theme after 11.2 passes; verify the lab report is attached to the release
- [ ] 15.2 28 days after release, run the CrUX check (or the BigQuery query); verify p75 LCP ≤ 2500 ms, CLS ≤ 0.1 and INP ≤ 200 ms for phones, or record "insufficient data" with the visit counts

## 16. Integration

- [ ] 16.1 Run every suite (scm_cookieconsent PHPUnit + `tests/unit` + e2e, theme Playwright + Lighthouse CI) on a fresh clone of each repository; verify all green with raw summary lines

## 17. Measurement and Ads playbook (added 2026-11-20; GA4/Ads/Clarity setup, outside the codebase except 17.5)

- [ ] 17.1 Before any theme release (section 15), build a GA4 Funnel exploration `view_item → add_to_cart → begin_checkout → add_shipping_info → add_payment_info → purchase`, broken down by device category, for the last 28 days; record step counts and drop-off per device in `baseline.md`; verify the mobile step with the largest drop is named
- [ ] 17.2 Register the GA4 custom dimensions the friction reports need (`page_type`, `error_type`, `error_fields`, `last_field`, `element`) and mark `generate_lead` as a key event; verify they appear under Admin → Custom definitions and show values in a test report after 48 h
- [ ] 17.3 Review 15 Microsoft Clarity recordings of mobile visitors on product and checkout pages filtered by rage click, dead click or form abandon; record each observed problem with page, element and count in `baseline.md`; verify every theme task in sections 9–10 either addresses a recorded problem or says why not
- [ ] 17.4 In Google Ads (with GA4 linked), create the remarketing audience "started checkout, no payment in 7 days" from `begin_checkout` minus the payment-complete conversion, membership 30 days; verify the audience shows a size estimate (it fills only from visitors with advertising consent)
- [ ] 17.5 Add a README section "Reading the funnel" (the steps of 17.1–17.4 and what Primary/Secondary means); verify a docs review against this section
- [ ] 17.6 28 days after the theme release, repeat 17.1 for the same length of period and compare mobile step conversion with the baseline; verify the comparison is recorded next to the CrUX result of 15.2

## Workflow follow-up

- Archive `add-google-ads-conversion-tracking` and `complete-ga4-ecommerce-measurement` first; task 14.3 supersedes their open manual checks. Then add MODIFIED deltas in this change for `google-ads-conversion-tracking` (Purchase conversion event, Per-order de-duplication, Consent handling for conversions) and `ga4-ecommerce-events` (Cart change events, Cart and checkout start, Purchase payload completeness, Event value and currency) before archiving this change.
- Archive `add-ga4-friction-and-engagement-insights` (1.9.0) before this change, so its specs are main specs when this change is archived.
- Archive this change after 14.5 and 15.2 are complete.
