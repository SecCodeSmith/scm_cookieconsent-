## 0. Branch

- [x] 0.1 Create `feat/ads-payment-complete-conversion` from `feat/ads-checkout-conversion` (0603755) in the clone. Verify: `git log -1` shows 0603755 as the parent.

## 1. Tests first (red, committed separately)

- [x] 1.1 PHPUnit `ScmPaymentStatusTokenTest`, with an injected clock. Verify: the suite runs and the new tests fail. Cases:
  - issue and verify round-trip;
  - changed order id, changed expiry or changed signature rejected;
  - expired token rejected;
  - malformed and non-numeric parts rejected;
  - `hash_equals` used.
- [x] 1.2 PHPUnit integration `ScmPurchaseLedgerIntegrationTest`. Verify: red. Cases:
  - the paid claim succeeds once under concurrent callers;
  - the check counter stops at 60;
  - existing purchase claim columns are untouched.
- [x] 1.3 JS unit `tests/unit/payment-wait.test.js`, run against `scm_payment_wait.js` with fake timers and fake XHR. Verify: `npm test` shows only the new tests failing. Cases:
  - requests every 5 s and none after 3 min;
  - no request while `adsAllowed()` is false;
  - starts after a grant on the page;
  - stops on `paid`, `done`, `stop`, a non-200 response or bad JSON;
  - a `paid` answer calls `paidConversion` once with value, currency and transaction_id.
- [x] 1.4 JS unit bootstrap: `SCM_GCM.paidConversion` sends `conversion` with `send_to: <Ads ID>/<paid label>`, and sends nothing when there is no label, in GTM mode without direct send, or without `ad_user_data`. `SCM_GCM.adsAllowed` mirrors the current grants. Verify: red.
- [ ] 1.5 e2e `12-ads-payment-complete-conversion.spec.js`. Verify: the spec runs red on the 2.1.0 code. Cases:
  - admin save and validation of the paid label, and the status row in all three states;
  - an order already paid gives one conversion;
  - a bank-wire order paid 20 s after page load (state changed via the back office or DB) gives one conversion;
  - an unpaid order gives none after the wait;
  - a reload and a second browser give no second conversion;
  - with advertising denied, no request reaches the endpoint;
  - the endpoint rejects GET (405), a tampered token (403), an expired token (403) and the 61st check (`stop`).
- [ ] 1.6 e2e `01-upgrade`. Verify: red.
  - the chain ends at 2.2.0;
  - the paid label is seeded empty;
  - the secret exists;
  - the ledger columns exist and existing rows keep their values;
  - a repeated upgrade keeps a set label and the secret.

## 2. Implementation

- [ ] 2.1 `classes/ScmPaymentStatusToken.php` (immutable, injected clock and secret). Verify: 1.1 green.
- [ ] 2.2 `ScmPurchaseLedger`: `countPaidCheck($idOrder, $max)` and `claimPaid($idOrder, $now)`. Install table SQL with `paid_emitted_at` and `paid_checks`. Verify: 1.2 green.
- [ ] 2.3 `scm_cookieconsent.php`, verified by the PHPUnit module suite green:
  - keys `SCM_COOKIE_ADS_PAID_LABEL` and `SCM_COOKIE_PAYMENT_STATUS_SECRET` (the secret is created at install, deleted at uninstall and never rendered);
  - label validation and save;
  - the `adsPaidLabel` tag variable;
  - in `hookDisplayOrderConfirmation`, the paid-wait snippet when the module is the sender, the ledger row exists and the order is after the emission start;
  - version 2.2.0.
- [ ] 2.4 `controllers/front/paymentstatus.php` per D5 (POST only, token, cap, claim, generic errors, no-store headers). Verify: the endpoint cases of 1.5 green. Then the implementer's single security reviewer escalation, with its verdict recorded.
- [ ] 2.5 `views/js/scm_payment_wait.js` and `views/templates/hook/ads_payment_wait.tpl`. Verify: 1.3 green.
- [ ] 2.6 `gcm_bootstrap.src.js`: `adsAllowed` and `paidConversion`, then regenerate the minified copy. Verify: 1.4 green and `node tests/unit/check-bootstrap-min.js` reports IDENTICAL.
- [ ] 2.7 `configure.tpl`: paid label field with the Primary/Secondary help text and the status row "Płatność zakończona". The double-counting warning names all three conversions. Verify: the admin cases of 1.5 green.
- [ ] 2.8 `upgrade/upgrade-2.2.0.php` (CRLF like the others; `getIdByName`; `SHOW COLUMNS` guard). Verify: 1.6 green and `php -l` clean on 7.4, 8.1 and 8.4.
- [ ] 2.9 README, verified by a docs review against the spec. Sections:
  - the setting;
  - Ads setup (paid action Primary, the other two Secondary);
  - what counts as paid (the state's paid flag);
  - limits (3-minute wait, offline payments);
  - upgrade to 2.2.0.

## 3. Verification

- [ ] 3.1 Full suites green on a fresh `scmcc-guard` stack (port 8097), from my own run with raw summary lines. Suites:
  - PHPUnit module and integration;
  - JS unit;
  - bootstrap drift check;
  - every e2e spec, 01–12.
- [ ] 3.2 Red team on the release: injection, authz, secrets, privacy, abuse and deps, focused on the new endpoint and token. The report goes to `build/red-team/<date>-2.2.0.md`. Done when no high or critical finding is open; fixes go in as `fix-vuln` TDD commits.
- [ ] 3.3 Build the 2.2.0 zip and copy it to the main `dist`. Verify: the zip lists the controller, the new class, the JS and the upgrade file; it contains no tests, openspec or secrets, and only placeholder IDs. Move the 2.1.0 zip to `dist-superseded/`.
- [ ] 3.4 `graphify update .` and `openspec validate add-ads-payment-complete-conversion --strict` clean.

## Workflow follow-up

- Before enabling the label on the live store, confirm that the Tpay success state has the *paid* flag (design.md, Open Questions).
- After release: create the Ads conversion action and set Primary/Secondary as in design.md (Migration Plan).
- Archive the change after deployment is confirmed.
- Red team 2026-11-20, finding 7 (pre-existing since 2.0.0): rows in `scm_cookie_purchase` are never purged or erased. Plan a retention rule as its own change: delete rows older than N months in batches, and erase the row when the order or customer is deleted. Add tests for the purge and the delete path.
- Red team 2026-11-20, findings 3–6 (low, accepted): the shared 60-check cap, the claim spent before the send, the bearer token and the plaintext secret. They are documented in the README limits; nothing to build.
