# Test contract - harden-privacy-and-consent-register

Placeholders only: GA4 `G-DEAD000`, Ads `AW-1000000`, Meta `1234567890`, e-mail `jan@example.com`, secrets are fixed test strings. Unit files loop `for (const bootstrap of ['source','minified'])` like `gtag-loader-fallback.test.js`. Next free e2e numbers: 19, 20, 21.

## S1 unit

### `tests/unit/page-address-sanitising.test.js` (D1, D2)
- U-A1 table test: for each denylisted name (`token`, `reset_token`, `key`, `secure_key`, `id_customer`, `id_cart`, `id_order`, `id_order_return`, `id_module`, `order_reference`, `email`, `passwd`, `password`, `back`, `discount_name`, and upper-case `TOKEN`, percent-encoded `t%6Fken`) analytics granted on `/p?<name>=SECRET&a=1` -> GA4 `config` third argument `page_location === 'https://shop.test/p?a=1'`; `SECRET` appears nowhere in `dataLayer`. Negative test.
- U-A2 password page (`TAGS.pageType='password'`, URL `/password-recovery?token=T1&id_customer=7&reset_token=R1&utm_source=mail#x`) -> `page_location === 'https://shop.test/password-recovery?utm_source=mail'` (no fragment).
- U-A3 `order-confirmation` with `id_cart,id_module,id_order,key` and `gclid=G1` -> only `?gclid=G1`; guest-tracking with `order_reference` and `email` -> no query.
- U-A4 unknown page type with a denylisted parameter (`/module/pay/back?key=K2&status=ok`) -> `page_location` has no query.
- U-A5 ordinary page `/search?controller=search&s=boots&page=2#top` -> unchanged address (guard).
- U-A6 referrer: `document.referrer = https://shop.test/password-recovery?token=T1&x=1` -> `page_referrer === 'https://shop.test/password-recovery?x=1'`; a referrer without query unchanged; cross-origin origin-only unchanged.
- U-A7 Meta and Clarity on `password`, `order-confirmation`, `guest-tracking` with every category granted -> `page.injectedScripts()` has no `connect.facebook.net` or `clarity.ms`, `fbq`/`clarity` undefined. Negative test.
- U-A8 same on a product page -> both start (guard); on `/p?token=T` (denylisted parameter on an ordinary page) -> both do not start.
- U-A9 cookieless allowlist guard: cookieless on, reject, `/p?x=1&gclid=G1&email=a@b.c` -> `page_location === 'https://shop.test/p?gclid=G1'` (unchanged behaviour; `cookieless-page-location.test.js` keeps passing).

### `tests/unit/cookieless-only-delivery.test.js` (D3)
Setup: cookieless on, `grant({})` after a choice (reject), `SCM_GCM.event/track/purchase` called.
- U-C1 `event('search', {search_term:'jan@example.com'})` -> no `search` command; dataLayer has no `jan@example.com`. Negative.
- U-C2 `search_no_results`, `shop_error`, `voucher_rejected`, `filter_no_results` -> none delivered (one test per name).
- U-C3 `track('begin_checkout', {coupon:'WELCOME10', items:[...]})` -> delivered without `coupon`; same for `add_shipping_info`, `add_payment_info`.
- U-C4 `purchase({transaction_id:'REF1', coupon:'WELCOME10', ...})` -> `purchase` without `coupon`, Ads conversion still carries `transaction_id: 'REF1'`.
- U-C5 `event('cart_error', {error_type:'x', error_message:'typed', item_id:'1'})` -> delivered without `error_message`.
- U-C6 `outbound_click {link_domain, link_url}` and `document_download {file_extension, file_name, link_url}` -> `link_url`, `file_name` removed.
- U-C7 queue: before the choice queue `shop_error` and `view_item`, then reject -> only `view_item` delivered; the once-guard of a dropped event is not consumed (`sessionStorage` has no entry for it).
- U-C8 guard: analytics granted -> `search` with `search_term`, `shop_error` and `coupon` all delivered unchanged.
- U-C9 guard: GTM mode (own container) with cookieless reject -> `search` not pushed to `dataLayer`, `view_item` pushed.
- U-C10 guard: events not in the policy (`login`, `generate_lead`, `form_error`, `view_out_of_stock`, `share`, `select_content`, `contact_click`, `add_to_wishlist`) pass unchanged. Table-driven from the design D3 table so a new row is a new case.

### `tests/unit/meta-pixel-consent.test.js` (D4, audit F-M2)
- U-M1 `ad_storage` granted, `ad_user_data` denied -> no script, `fbq` undefined. Negative.
- U-M2 both granted -> `fbq` calls in order: `consent grant`, `set autoConfig false 1234567890`, `init 1234567890` (no third argument), `track PageView`.
- U-M3 `ad_user_data` granted, `ad_storage` denied -> not loaded.
- U-M4 returning visitor (stored grant of both) -> loads at startup, same order as U-M2.
- U-M5 loaded, withdraw `ad_user_data` (and in a second test `ad_storage`) -> `fbq('consent','revoke')` called once. Fails when the revoke line is removed.
- U-M6 loaded, revoked, grant again -> `fbq('consent','grant')`, no second script.
- U-M7 no pixel id configured -> nothing, no error.

## S1 e2e `tests/e2e/specs/19-page-address-privacy.spec.js`
Uses the stand-in `google-stub.js` entries.
- E-A1 with analytics granted open `index.php?controller=password&token=T1&id_customer=1&reset_token=R1` -> no entry of the stub contains `T1` or `R1`; GA4 config `page_location` has no query.
- E-A2 place an order, confirmation page with `key` and `id_order` -> GA4/Ads configs without them; Meta and Clarity requests absent (route abort not needed: `requests.toHosts()` has neither host).
- E-A3 reload the confirmation page: it still renders (no `replaceState`), `purchase` is not sent twice (ledger).
- E-A4 reject with cookieless on, search `q=jan@example.com` -> no ping contains it.

## S2 PHPUnit (`tests/php`)
- `ScmConsentIdSignerTest`: issue gives `^[0-9a-f]{32}\.[0-9a-f]{32}\z`; `verify(issue())` returns the 32 hex; wrong tag, tag from another secret, truncated tag, uppercase, extra segment, empty -> `null` (negative tests, including `testWrongTagIsRejected`); constant-time compare is `hash_equals` (source pin).
- `ScmNewIdBudgetTest`: the 20000th take succeeds, the 20001st is refused; a new day starts at zero; the key is `day:<Y-m-d>`; refused attempts do not raise the stored count past the limit by more than one request's worth (fake executor).
- `ScmRateLimiterTest` (changed): `allowKnownVisitor` touches only the client bucket; `allowNewVisitor` client then global; a refused client does not touch the global bucket; `allow*` runs no `DELETE`; `purgeStale()` deletes minute buckets older than 1 hour and `day:` buckets older than 2 days only.
- `ScmConsentRecordRequestTest` (additions): signed id accepted, legacy accepted, 65+ char, wrong separator, upper-case -> `InvalidArgumentException`.
- `ScmConsentRecordDecisionTest`: table of (client limit, new/known, global, daily, whitelist, banner version, action/granted) -> refusal status; each guard removed makes a row fail.
- `ScmConsentRecordStoreTest` (additions): `hasRecordsFor`; `existsIdentical` window 600 s (599 s duplicate, 601 s not); purge stops after 2 batches; batched `listBetween` and the over-guard error naming the date.
- `ScmClientAddressTest` (addition): every constant parses as CIDR, 15 IPv4 + 7 IPv6, an address outside is untrusted, `X-Forwarded-For` is never read (source pin).

## S2 unit `tests/unit/consent-record.test.js` (additions and changes)
- U-R1 an answer with the signed id is stored in `__id`; the settings screen and `getConsentState().consentId` show only the 32 hex.
- U-R2 429 then 429 then 200 with a fake clock: sends at 0 s, +5 s, +70 s, third answer's id stored.
- U-R3 503 three times: exactly 3 sends, then silence; the choice cookie is present from the first click.
- U-R4 400 and 403: exactly 1 send (final).
- U-R5 network error: retried like 429.
- U-R6 two queued records, the first retried: order kept, the second carries the id learned.
- U-R7 legacy 32-hex answer still accepted (tolerance); malformed answer ignored (existing test).

## S2 e2e `tests/e2e/specs/20-consent-register-integrity.spec.js`
Requests by `page.request` with a spoofed `Origin: <shop origin>` (a non-browser client).
- E-R1 first record -> 200 with a signed id; row stored with the 32 hex.
- E-R2 sent id with a wrong tag -> row under a different id; the sent id has no row. Negative.
- E-R3 invented legacy 32-hex id without a row -> not stored under that id. Negative.
- E-R4 legacy id with a row -> 200, answer is the signed form of the same id.
- E-R5 fill the global bucket with first records from another client key, then a signed-id record from a fresh client -> 200; a first record -> 429.
- E-R6 duplicate within 10 minutes -> 200 and one row; `reject_optional` with `granted:[3]` -> 400.
- E-R7 daily budget: the test inserts the day's `day:<Y-m-d>` bucket row with `hits = 20000` straight into `scm_cookie_rate` (no production test hook) -> a first record answers 429 with `Retry-After`, a signed-id record still 200.
- E-R8 expired rows beyond 2000: after one storefront request at most 2000 deleted.

## S3 PHPUnit
- `ScmModuleConfigTest` (changed, F-H1): semver pattern and `version_compare(version, highest upgrade) >= 0`.
- `ScmPrivacyUrlTest`: accepted `https://shop.test/p`, `http://shop.test`, `/content/2-privacy`, empty; refused `javascript:alert(1)`, `JaVaScRiPt:1`, `data:text/html,x`, `//evil.example`, `/\evil.example`, `https://u:p@host/`, `https://ho st/`, `/p\nx`, `/p\x00`, `ftp://host/x`, `vbscript:x`. Negative tests.
- `ScmPurchaseEmissionTest`: order 89 days old emits, 91 days does not; emission start; state gate; each guard removed makes a case fail.
- `ScmPaymentStatusDecisionTest`: tokenless/forged -> forbidden; no row -> forbidden; not sending / predates / too old -> stop; cap reached -> stop and the cap is counted only after the earlier checks; `paid_emitted_at` -> done; blocked state -> stop; not paid -> pending; paid -> paid.
- `ScmPurchaseLedgerTest` (changed + additions): `recordView` second statement is the single UPDATE with `paid_checks = IF(last_view_at < <cutoff>, 0, paid_checks)` before `last_view_at`; `purgeOlderThan` statement with `LIMIT 1000`; `deleteForOrders([])` runs no SQL, ids are cast to int.
- Integration (`tests/php/integration`, MariaDB): re-arm resets only after 900 s; purge deletes only old rows; deleteForOrders deletes only the given orders.
- Source pins (existing style): GDPR hooks registered in `install()` and the upgrade; `cookie_banner.tpl` has no `json_encode nofilter`; no `catch (Exception` left on the fail-closed sites; one `INVALID_TOKEN_MESSAGE`.

## S3 e2e `tests/e2e/specs/21-hardening-lows.spec.js`
- E-H1 admin saves `javascript:alert(1)` and `//evil.example/p` -> error, value unchanged; saves `/content/2-privacy` -> saved. A value forced into the database as `javascript:x` renders no link. Negative.
- E-H2 after install and after upgrade from 2.4.1 the `hook_module` rows for both hooks exist on 8.1.7, 9.1.5, 9.2.1.
- E-H3 `actionDeleteGDPRCustomer` called through a small CLI shim with the customer's e-mail -> ledger rows of that customer's orders gone, another customer's stay.
- E-H4 ledger purge: row aged 91 days deleted by a storefront request; revisit of that order's confirmation page emits nothing.
- E-H5 upgrade 2.4.1 -> 2.4.2 twice: secret present once, second run changes nothing, returns true.
- E-H6 voucher with an e-mail address as its code, checkout -> the stub's `coupon` is `[redacted]`; voucher with a name and no code -> no `coupon`.

## Guard -> test mapping (audit F-M1; acceptance = the auditor's mutants die)
| Mutant | Guard | Test that must fail without it |
|---|---|---|
| M13 | `adminPageTokenIsValid` (`scm_cookieconsent.php:934-936`) | source pin on the call before `runStateChangingActions` + e2e `16-admin-token` wrong token case under mutation |
| M14 | `recordsTokenIsValid` (`:928-931`) | source pin + e2e `16`/`17` records export with a wrong token |
| M15 | `requestIsPost` (`:2352`) | `ScmPaymentStatusDecisionTest`/pin on use; e2e `17-admin-post-only` GET case |
| M16 | `claimPurchase` state gate | `ScmPurchaseEmissionTest` state-gate rows |
| M17 | emission start (`orderPredatesEmissionStart`) | `ScmPurchaseEmissionTest` emission-start rows |
| M18 | consent-record rate refusal | `ScmConsentRecordDecisionTest` rate rows + E-R5 |
| M19 | granted-key whitelist | `ScmConsentRecordDecisionTest` whitelist rows + e2e 13 |
| M20 | payment-status token check | `ScmPaymentStatusDecisionTest` forbidden rows + pin |
| M21 | paid-check cap | `ScmPaymentStatusDecisionTest` cap rows + `ScmPurchaseLedgerTest` |
| M22 | `hasBeenPaid` | `ScmPaymentStatusDecisionTest` pending/paid rows |
The auditor's exact mutant numbering is in `build/reports/2026-12-11-full-audit-2.4.2.md`; the implementer maps any difference in the report.

## Existing tests that must change (each a `test-change(pending):` commit the leader approves)
1. `tests/php/ScmModuleConfigTest.php:48-50` (`testTheModuleVersionIs241`): pins 2.4.1, red today (F-H1).
2. `tests/php/ScmRateLimiterTest.php` (`testAllowRunsTheContractedStatementsInOrder` :68, `testAWindowEndsAfterSixtySeconds` :109 and the others that pin the per-call `DELETE`): the DELETE leaves `allow`, the API splits (D6, D9).
3. `tests/php/ScmConsentRecordStoreTest.php`: purge loop of 20 batches becomes 2 (D11); export cap test becomes the over-guard error (D18).
4. `tests/php/ScmPurchaseLedgerTest.php`: the `recordView` statement list changes (D13).
5. `tests/php/ScmConsentRecordRequestTest.php`: any case that pins a longer id as invalid, if present (D5); check.
6. `tests/php/ScmRedTeamFixesSourcePinsTest.php`: pins on `catch (Exception`, `Validate::isUrl` or the old controller structure, if present (D14, D20); check.
7. `tests/unit/cookieless-page-location.test.js:97,105` ("L26 guard: no `page_location` override when granted"): the granted config now carries the sanitised address (D1).
8. `tests/unit/cookieless-measurement.test.js:240-282`: delivers `search` after a cookieless reject; now dropped (D3). The order tests (update before view before search) keep their `view_item`/other event and drop `search`.
9. `tests/unit/consent-record.test.js` (record failure tests, e.g. around :437, :506): a refused record is no longer final for 429/5xx; the id fixtures that are 32 hex stay valid (tolerated), the new tests are additions (D7).
10. `tests/e2e/specs/13-consent-records.spec.js`: id shape (32 hex pins in answers), the global-bucket and rate scenarios, and `recordsUnderTwoFingerprints` (:674) (D5, D6).
11. `tests/unit/check-bootstrap-min.js:13,20` terser pin 5.51.2 -> 5.51.4 and the banner comparison (D21).
12. `tests/e2e/specs/14-cookieless-measurement.spec.js`: any search/coupon expectation under a reject (check; D3).
13. `tests/e2e/specs/12-ads-payment-complete-conversion.spec.js` and `10-purchase-ledger.spec.js`: any `paid_checks` or purge-by-age expectation (check; D12, D13).
Unchanged on purpose: e2e 03/15 coupon `E2E10` with analytics granted (code, no digits run), `external-gtag`, `gtag-loader-fallback`, `basic-mode-golden`.
