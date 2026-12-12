## 0. Order and ownership (design D27)

S4 phase A (4.1) -> S1 and S2 in parallel -> S3 after S2 is green (`scm_cookieconsent.php` shared, disjoint regions) -> S4 phase B (4.2-4.6). Each stream: tester commits red tests first (`test:`), implementer makes them green, a `test-change(pending):` commit is separate and waits for the leader's approval. Raw summary lines in every report.

## 1. S1 bootstrap privacy (P1, P2, P3) - files: `views/js/src/gcm_bootstrap.src.js`, `views/templates/hook/gcm_bootstrap.tpl` (minified copy), comment-only in `scm_ecommerce.js`, `scm_friction.js`, `scm_engagement.js`, `scm_payment_wait.js`

- [ ] 1.1 tester: `tests/unit/page-address-sanitising.test.js` (U-A1..U-A9, 'source' and 'minified'), `tests/unit/cookieless-only-delivery.test.js` (U-C1..U-C10), `tests/unit/meta-pixel-consent.test.js` (U-M1..U-M7), per `contract-tests.md`. Verify: `cd tests/unit && node --test page-address-sanitising.test.js cookieless-only-delivery.test.js meta-pixel-consent.test.js` red on the new behaviours, green on the guards, rest of the unit suite green.
- [ ] 1.2 tester: e2e `tests/e2e/specs/19-page-address-privacy.spec.js` (E-A1..E-A4). Verify: red on 2.4.2 HEAD (token in `page_location`).
- [ ] 1.3 implementer: sanitiser and denylist (D1) in `gcm_bootstrap.src.js`: `bareConfig` and `cookielessConfig` pass `page_location`/`page_referrer`. Verify: U-A* green on 'source'.
- [ ] 1.4 implementer: URL-secret page check and early return in `applyMetaConsent`/`applyClarityConsent` (D2). Verify: U-A7..U-A9 green.
- [ ] 1.5 implementer: `COOKIELESS_ONLY_POLICY` and its use in `deliver()` before the once-guard (D3). Verify: U-C* green.
- [ ] 1.6 implementer: Meta consent (`ad_storage` and `ad_user_data`, `autoConfig` off, revoke on withdraw) (D4). Verify: U-M* green.
- [ ] 1.7 implementer: regenerate the minified template (`node tests/unit/check-bootstrap-min.js --write`). Verify: `node tests/unit/check-bootstrap-min.js` exit 0, unit suite green on 'minified'.
- [ ] 1.8 implementer: one-line reasons on the empty `catch` blocks of the bootstrap, `scm_ecommerce.js`, `scm_friction.js`, `scm_engagement.js`, `scm_payment_wait.js` (D20), no behaviour change. Verify: `grep -nE "catch \([a-z0-9]*\) \{\}"` on those files returns nothing; unit suite green.
- [ ] 1.9 implementer: grep the front controllers of the 8.1.7, 9.1.5 and 9.2.1 e2e shops for `Tools::getValue|getIsset|getValue(` names and add missing sensitive names to the denylist and to U-A1's table. Verify: list of names and the controllers in the report.
- [ ] 1.10 tester: check whether the Clarity-step filter in `basic-mode-golden.test.js:16-22` hides a regression (remove the Clarity step call in a scratch copy, see if any test fails); report, do not fix (audit F-L12). Verify: report with the mutation result.
- [ ] 1.11 tester: Meta withdrawal and grant-after-load tests (audit F-M2) are U-M5 and U-M6. Verify: removing `fbq('consent','revoke')` in a scratch copy fails U-M5.

## 2. S2 consent register (F1, F2, F3, F4, authz L1, privacy L6, audit F-M3, F-M4, F-L4, F-L10) - files: `controllers/front/consentrecord.php`, `classes/ScmConsentRecord*.php`, `ScmRateLimiter.php`, `ScmClientAddress.php`, new `ScmConsentIdSigner.php`, `ScmNewIdBudget.php`, `ScmConsentRecordDecision.php`, `views/js/scm_cookieconsent.js`, `views/js/scm_cookieconsent.min.js`, S2 regions of `scm_cookieconsent.php` (design D27)

- [ ] 2.1 tester: PHPUnit `ScmConsentIdSignerTest`, `ScmNewIdBudgetTest`, `ScmConsentRecordDecisionTest`, additions to `ScmConsentRecordRequestTest`, `ScmConsentRecordStoreTest` (dedup, `hasRecordsFor`, batched export, purge 2 batches), `ScmRateLimiterTest` (new API, no DELETE per call, `purgeStale`), `ScmClientAddressTest` (list format). Verify: `cd tests/php && vendor/bin/phpunit` red on the new ones only.
- [ ] 2.2 tester: unit `tests/unit/consent-record.test.js` additions (retry, signed id, display part) and e2e `tests/e2e/specs/20-consent-register-integrity.spec.js` (E-R1..E-R8). Verify: red on HEAD.
- [ ] 2.3 implementer: `ScmConsentIdSigner`, request pattern, controller identity resolution, secret creation in `installConfig()`, lazy creation, removal in `uninstallConfig()` (D5). Verify: signer and request tests green.
- [ ] 2.4 implementer: limiter split (`allowKnownVisitor`, `allowNewVisitor`), `ScmNewIdBudget`, de-duplication, action/granted agreement, `ScmConsentRecordDecision` (D6, D8, D19). Verify: PHPUnit green, E-R1..E-R5 green on the Docker shop.
- [ ] 2.5 implementer: rate cleanup out of the request, bounded purge with `GET_LOCK`, continue interval (D9, D11). Verify: store and limiter tests green; E-R6.
- [ ] 2.6 implementer: banner JS: patterns, display part, retry (D7), reasons on empty catches; rebuild `scm_cookieconsent.min.js` with the pinned terser (`npx terser@5.51.4 views/js/scm_cookieconsent.js -c -m --comments false -o views/js/scm_cookieconsent.min.js`). Verify: consent-record unit tests green, min file byte-equal to a fresh build.
- [ ] 2.7 implementer: Cloudflare list re-verified (unchanged), date comment, format test (D10). Verify: `ScmClientAddressTest` green; fetch result in the report.
- [ ] 2.8 implementer: export in keyset batches and the over-guard message (D18); `Throwable` in the consent controller and purge (D20). Verify: store/CSV tests green.
- [ ] 2.9 implementer: guard-to-test mapping rows of `contract-tests.md` for the consent controller are all killed under mutation. Verify: auditor mutation run (task 6.1).

## 3. S3 PHP lows, ledger, upgrade (injection L1 and info, privacy L4, L5, abuse F5, audit F-H1, F-M1, F-L3, F-L7, F-L8) - files: other regions of `scm_cookieconsent.php`, `classes/ScmPurchaseLedger.php`, `controllers/front/paymentstatus.php`, `upgrade/upgrade-2.4.2.php`, `views/templates/hook/cookie_banner.tpl`, new `ScmPrivacyUrl.php`, `ScmPurchaseEmission.php`, `ScmPaymentStatusDecision.php`

- [ ] 3.1 tester then implementer, first of S3: F-H1. `tests/php/ScmModuleConfigTest.php:48-50` asserts a semver version and `version_compare(version, highest upgrade-X.Y.Z) >= 0` instead of the literal `2.4.1`, renamed without a version. Verify: `phpunit` green on the whole PHP suite (it is red today); this is a `test-change(pending):` commit.
- [ ] 3.2 tester: PHPUnit `ScmPrivacyUrlTest`, `ScmPurchaseEmissionTest`, `ScmPaymentStatusDecisionTest`, `ScmPurchaseLedgerTest` additions (purge, delete by orders, re-arm statement), source pins for the GDPR hooks, upgrade script and `jsonForScript` template. Verify: red.
- [ ] 3.3 tester: e2e `tests/e2e/specs/21-hardening-lows.spec.js` (E-H1..E-H6): `javascript:` URL refused in the admin form, hooks present in `hook_module`, ledger purge and customer deletion, upgrade 2.4.1 -> 2.4.2 creates the secret and hooks and is idempotent. Verify: red on HEAD.
- [ ] 3.4 implementer: `ScmPrivacyUrl` and its use in save and render (D14); `cookie_banner.tpl` via `jsonForScript` (D15). Verify: unit tests, E-H1.
- [ ] 3.5 implementer: coupon is the redacted code (D16). Verify: PHP source pin tests and e2e 03/15 unchanged green.
- [ ] 3.6 implementer: ledger: `purgeOlderThan`, `deleteForOrders`, re-arm in `recordView` (D12, D13), `ScmPurchaseEmission` in `claimPurchase`, `renderPaymentWait`, `paymentstatus.php`, hooks `actionDeleteGDPRCustomer`, `actionObjectCustomerDeleteAfter`, one ledger batch in the purge job. Verify: ledger tests green; integration test on MariaDB (`tests/php/integration`) proves the left-to-right SET.
- [ ] 3.7 implementer: `install()` hooks, `upgrade/upgrade-2.4.2.php` (D17), `uninstall()` that continues (D20), `saveConversions` validate-first, `INVALID_TOKEN_MESSAGE`, `Throwable` sites, `recordView` result logged. Verify: PHPUnit green; `php -l` on every touched file.
- [ ] 3.8 implementer: e2e hook check on 8.1.7, 9.1.5, 9.2.1 (the row in `hook_module` exists after install and after upgrade). Verify: E-H2.
- [ ] 3.9 implementer: `ScmPurchaseEmission`, `ScmPaymentStatusDecision`, token and POST pins per the mapping table. Verify: auditor mutation run (6.1).

## 4. S4 dependencies and docs - files: `tests/e2e/package.json`, `package-lock.json`, `tests/unit/check-bootstrap-min.js`, `build.ps1`, `.gitignore`, `graphify-out/` (untrack), `README.md`, `tests/php/composer.json`/`composer.lock`

- [ ] 4.1 phase A, first: terser 5.51.2 -> 5.51.4 (`package.json`, lock, `TERSER` pin and header of `check-bootstrap-min.js`, `build.ps1`), regenerate the two minified artefacts. Verify: `node tests/unit/check-bootstrap-min.js` exit 0; `git diff --stat` shows whether the artefacts changed; full unit suite green; the pin edit is a `test-change(pending):` commit.
- [ ] 4.2 untrack `graphify-out/.graphify_python` and `.graphify_root`, add them and `build/reports/` to `.gitignore` (D22). Verify: `git ls-files graphify-out | grep -E "graphify_(python|root)"` empty; `graphify query "banner"` still answers.
- [ ] 4.3 `check-bootstrap-min.js` also compares `scm_cookieconsent.min.js`; `build.ps1` calls it and throws (D21). Verify: edit the banner source in a scratch copy, the check exits 1.
- [ ] 4.4 README (D23, D10): EOL statement, recommended versions, new behaviours, proxy guidance, Cloudflare refresh, GDPR note, IE 11. Verify: `ScmDocumentationTest` green; headings listed in the report.
- [ ] 4.5 after Q-6: `ps_versions_compliancy` min (S3 region, coordinate), README table, `tests/php/composer.json` platform and `composer.lock` content-hash (`composer update --lock`). Verify: `composer validate`, phpunit green.
- [ ] 4.6 version stays 2.4.2: `build.ps1` zip name and `01-upgrade.spec.js` read it from the module file (check, no pin to change). Verify: zip lists 2.4.2 and `upgrade/upgrade-2.4.2.php`.

## 5. Verification

- [ ] 5.1 `verifier` on a fresh clone under a leader `GATE GO`: full PHPUnit, unit, e2e on PrestaShop 8.1.7, 9.1.5, 9.2.1. Verify: all green, raw summary lines.

## 6. Audit and red team

- [ ] 6.1 `auditor`: re-run mutants M13-M22 and the new guards (each must be killed), hollow-test scan of the new tests (break the signed-id check, the cookieless policy, the Meta `ad_user_data` condition, the sanitiser in a scratch copy: `ScmConsentIdSignerTest::testWrongTagIsRejected`, U-C1, U-M1, U-A1 must fail). Verify: report without open findings.
- [ ] 6.2 `red-team-privacy`, `red-team-abuse`, `red-team-authz`, `red-team-injection` on the diff (leader runs). Verify: no open high or critical.

## 7. Audit items (added later)

Reserved for findings that arrive after this plan; each gets a stream, a test and a verify line before it is worked.

- [ ] 7.1 (open placeholder) items from `auditor-*` still arriving.
- [ ] 7.2 S1: `strict-origin` referrer policy on URL-secret pages (reviewer F1 follow-up, GTM tags read the raw referrer). Tester: unit test that the bootstrap adds the meta tag on a URL-secret page and not on a product page; e2e assertion in spec 19 that the next page's `document.referrer` has no query. Implementer: add the meta element from the bootstrap on those pages. Verify: unit + spec 19 green.
- [ ] 7.3 S4: `tests/e2e/stack.sh` stops at once with a clear message when `git` inside WSL cannot resolve the checkout (Windows worktree gitdir), before any test runs. Verify: from a worktree, `./stack.sh sync HEAD` exits non-zero with the message; from a clone, unchanged.
- [ ] 7.4 S2: D28-D31. Tester: red tests for the per-id day cap and the known-visitor ceiling (ScmConsentRecordDecisionTest facts, limiter/budget tests), legacy id accepted only with a pre-cutoff row, the per-client new-id cap, signer tag with id_shop (test change), source pin for getValue(..., false); e2e 20 cases for H1 and M1. Implementer: make them green; reviewer re-check of H1. Verify: PHPUnit S2 filter green on 7.4 and 8.3; reviewer verdict H1 fixed.
- [x] 7.6 S2 (red team 2026-12-12): D35 rate purge drains a backlog and no nid: row after the budget is spent (test-vuln first); D36 banner retry honours Retry-After, jitter, no retry above 300 s; D37 export streams batches; README notes abuse F2. Verify: PHPUnit 7.4/8.3, npm test, e2e 13 and 20.
- [x] 7.7 S1: D38 utm/click value check in cookieless mode and @-value drop in granted mode (test-vuln first). Verify: unit source+minified, e2e 14 and 19.
- [x] 7.8 S3: D39 GDPR hook unknown shape returns an error. Verify: PHPUnit, e2e 21.
- [x] 7.9 S2: D40 secret re-read; D41 export POST-only (with 7.6). Verify: PHPUnit, e2e 13.
- [x] 7.10 S4: README notes for privacy I3, I4 and abuse F2.
- [x] 7.11 S1: D42 decode failure, double encoding and fullwidth @ drop the pair; D43 path segments with an address sign become `redacted` (test-vuln first). Verify: unit source+minified, e2e 19.
- [x] 7.12 S2: D44 flood pre-check before the client bucket; D45 export spool open failure (test-vuln first for D44). Verify: PHPUnit 7.4/8.3, e2e 13 and 20.
- [x] 7.13 S1: D46 the whole pair is tested and U+FE6B counts (test-vuln first). Verify: unit source+minified, e2e 19.
- [ ] 7.14 Audit D47: strengthened pins and missing rows (S1 JS rows F10/F11; S2 F1 export+executor pins, F2, F5, F9, F13, K9/K16; S3 F1 hardening+emission pins, F3, F6, F7, F8). Each kills its mutant.
- [ ] 7.15 Audit D48: ScmConsentRecordFlow extraction (S2) with fake-based tests for S1-S3, L1-L4, B1-B9, M18-M21; paymentstatus real facts and M22e (S3). Reviewer check (security-sensitive refactor). Auditor re-runs the surviving mutants.
- [ ] 7.16 Audit re-check D49: EX6, CW2-CW4, S3b/S3c (S2); paymentstatus fact pins (S3); C9, PA7 (S1). Each kills its mutant.

## 8. Release

- [ ] 8.1 `graphify update .`; zip 2.4.2 in `dist` (one zip for both OpenSpec changes), previous zip to `dist-superseded`. Verify: zip lists version 2.4.2 and `upgrade-2.4.2.php`.
- [ ] 8.2 Owner after install: password-reset URL absent in GA4 DebugView; Meta Pixel Helper shows no load without user data consent.
