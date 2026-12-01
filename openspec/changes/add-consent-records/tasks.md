## 0. Sequencing

- [x] 0.1 Branch `feat/consent-records` from the 2.2.0 branch head 994badd (2.2.0 is built but not merged, so this branch stacks on it, as 2.2.0 stacked on 2.1.0). Verify: `git log` shows the 2.2.0 version bump as an ancestor.

## 1. Tests first (red, committed separately)

- [x] 1.1 PHPUnit, verified by the new tests failing:
  - record store (insert, lookup, delete by ID, purge in batches);
  - banner fingerprint (stable for the same texts, changes on any text or category edit);
  - rate limiter (10 per client per minute, 600 global, daily key rotation, expired rows deleted);
  - CSV cell guard.
- [x] 1.2 JS unit for `scm_cookieconsent.js`, verified red:
  - each save sends one record with the right action and granted keys;
  - the issued ID is stored and sent back;
  - a failed send does not block or change the choice;
  - the ID is shown on the settings screen only after a choice.
- [x] 1.3 e2e `13-consent-records.spec.js`, verified red:
  - accept, reject, selection and footer change each store a row with no IP or user agent;
  - endpoint returns 405 for GET, 403 for a foreign origin, 400 for an unknown key, 429 for the 11th request in a minute;
  - admin lookup, CSV export (formula guard) and delete (a GET with a token deletes nothing);
  - retention range validation;
  - the purge.
- [x] 1.4 e2e `01-upgrade`: the chain ends at 2.3.0, tables and settings are created only when missing, and existing category texts are unchanged. Verify: red.

## 2. Implementation

- [x] 2.1 Classes for the record store, the fingerprint and the rate limiter (injected SQL executor and clock). Install and uninstall the three tables. Verify: 1.1 green.
- [x] 2.2 `controllers/front/consentrecord.php` per D1, D4 and D5. Verify: the endpoint cases of 1.3 green. Then the implementer's single security reviewer escalation, with its verdict recorded.
- [x] 2.3 `scm_cookieconsent.js` and `cookie_banner.tpl`: fingerprint data attribute, sending, the ID in the store, the ID line on the settings screen. Verify: 1.2 green.
- [x] 2.4 Admin tab "Rejestr zgód", the retention setting and the hourly purge in `displayHeader`. Verify: the admin and purge cases of 1.3 green.
- [x] 2.5 Default category texts naming providers and the US transfer, on new installs only (D8). Verify: a fresh-install e2e shows the texts and an upgraded store keeps its own.
- [x] 2.6 `upgrade/upgrade-2.3.0.php` (`getIdByName`, `CREATE TABLE IF NOT EXISTS`, CRLF) and version 2.3.0. Verify: 1.4 green and `php -l` clean on 7.4, 8.1 and 8.4.
- [x] 2.7 README, verified against the spec by a docs review:
  - what is recorded and why no IP is stored;
  - retention;
  - how to answer a visitor's request using the consent ID;
  - the RODO checklist for the merchant (privacy policy names Google and Microsoft, purposes, retention, US transfer).

## 3. Verification

- [x] 3.1 All suites green on a fresh `scmcc-guard` stack (port 8097), from my own run with raw summary lines. Suites:
  - PHPUnit;
  - JS unit;
  - bootstrap drift check;
  - e2e 01–13.
- [x] 3.2 Red team on the release (injection, authz, secrets, privacy, abuse, deps), focused on the record endpoint and the export. The report goes to `build/red-team/<date>-2.3.0.md`. Done when no high or critical finding is open.
- [x] 3.3 Build the 2.3.0 zip into the main `dist`. Verify the contents: no tests, openspec or secrets. Move the previous zip to `dist-superseded/`.
- [x] 3.4 `graphify update .` and `openspec validate add-consent-records --strict` clean.


## 4. Cloudflare client address (owner: the live shop is behind Cloudflare, 2026-11-22; design C14)

- [x] 4.1 Tests first (red, own commit): `tests/php/ScmClientAddressTest.php` and the spec 13 forged-header case from C14. Verify: red.
- [x] 4.2 `ScmClientAddress`, `clientAddress()` and check 6 of the endpoint per C14. Verify: 4.1 green. Then the implementer's single security reviewer escalation.
- [x] 4.3 README: Cloudflare is detected automatically; other proxies need `mod_remoteip` / `real_ip`; the ranges source. Reference tables list the class.
- [x] 4.4 Red team re-run on the touched dimensions (abuse, authz). Done when no high or critical finding is open.
- [x] 4.5 All suites green from my own run (PHPUnit, JS, bootstrap check, e2e 01-13); rebuild the 2.3.0 zip into the main `dist`; `graphify update .`; `openspec validate add-consent-records --strict` clean.

## Workflow follow-up

- Merchant: update the privacy policy (providers, purposes, retention, US transfer under DPF) and check the category texts on the live store.
- Archive the change after deployment.

## Red-team follow-ups (2026-11-21, accepted for 2.3.0, each its own change)

- **Refused records are visible.** Keep one integer counter of records refused with 429 or 503 (no per-request log) and show it in the *Rejestr zgód* tab, with a warning when the per-client limit is hit often (a sign of a proxy). Red team: privacy F1, abuse F1/F2.
- **Trusted proxy setting.** Add a list of proxy CIDRs for proxies other than Cloudflare (Cloudflare is handled by section 4); read a forwarded address only when `REMOTE_ADDR` is in that list. Red team: abuse F2.
- **Secret origin header (optional).** Behind Cloudflare, believe `CF-Connecting-IP` only when a secret header set by a Cloudflare Transform Rule matches (`hash_equals`); needs a merchant setting. Closes the other-account Worker gap noted in C14. Reviewer, 2026-11-22.
- **Cloudflare range list stays current.** Add a release check (build script, not a unit test) that compares `ScmClientAddress::CLOUDFLARE_RANGES` with https://www.cloudflare.com/ips-v4 and /ips-v6 and fails the build on a difference. A range missing from the list puts that edge's visitors back in one shared bucket. Red team 2026-11-22: abuse F1 (low).
- **Purge keeps up.** Loop within a time budget, offer a "purge now" admin action and an optional cron controller, and purge every shop. Log once when a run hits the batch cap. Red team: privacy F2, abuse F4.
- **A dismissed banner is not a refusal.** Closing with ✕, the overlay or Escape records a distinct action (for example `dismiss_default_deny`) instead of `reject_optional`. Needs a spec change and an ENUM migration. Red team: privacy F6.
- **Multistore admin actions.** In the all-shops context, look up and delete across shops or ask for a shop. Show a warning, not a confirmation, when a delete removes 0 rows. Red team: privacy F3.
- **Lookup by POST.** Move the lookup form to POST so the consent ID stays out of admin access logs. Red team: privacy F5, secrets F3.
- **Limiter clean-up under load.** Load-test 50 parallel posts for lock waits caused by the per-request `DELETE` of ended windows, and throttle that delete if they appear. Red team: abuse F5 (unconfirmed).
- **Storage round-trip test.** Add a regression test that a banner text containing `'`, `\`, `"` and `</script>` survives `texts_json` unchanged. Red team: injection info 1.
