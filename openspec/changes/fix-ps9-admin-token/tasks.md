## 1. Tests first (red)

- [x] 1.1 e2e tooling: `SCM_E2E_PS_TAG` and `SCM_E2E_ADMIN_DIR` in `docker-compose.yml`; specs and helpers read the admin folder from `SCM_E2E_ADMIN_DIR` (default `admin-e2e`); `stack.sh reset` switches a 9.x shop to the `classic` theme. Verify: an 8.1.7 run of `05-admin.spec.js` still passes.
- [x] 1.2 PHPUnit `ScmAdminTokenTest`: legacy path accepts the matching token, rejects wrong, empty, `null`, array and a one-character change; 9.x path calls the check with the posted value and returns its answer, rejects non-strings without calling it. Verify: fails (class missing).
- [x] 1.3 e2e `16-admin-token.spec.js`: Konwersje save, Consent Mode save and records counts succeed through the UI; altered token and missing token rejected with the stored value unchanged; records field different from the URL token rejected. Verify on 9.1.5: the success cases fail with the token error (red); on 8.1.7 all pass.

## 2. Fix

- [ ] 2.1 `classes/ScmAdminToken.php` per design D1, wired into `adminPageTokenIsValid()` and `recordsTokenIsValid()`; version 2.4.1. Verify: 1.2 and 1.3 green on 9.1.5 and 8.1.7; reviewer verdict.

- [ ] 2.2 Tests (red) for D7 and D8: e2e GET and wrong-token negatives for every state-changing handler on 9.1.5 and 8.1.7, category buttons still work; PHPUnit for `ScmPrestaShop9TokenCheck` with fakes (accept, reject, `_token` restored on every path); M1 fix and 01-upgrade 2.4.1 pins in their own commit.
- [ ] 2.3 `fix-vuln:` POST plus token gate in `handleRequestActions()`, category links as POST forms; `ScmPrestaShop9TokenCheck` extracted. Verify: 2.2 green on both versions; reviewer re-check.

## 3. Verification and release

- [ ] 3.1 Full suites: unit, PHPUnit, drift, `php -l` on 7.4, 8.1, 8.4, 8.5; e2e on 8.1.7 and on 9.1.5, every failure on 9.1.5 fixed here.
- [ ] 3.2 Red team authz on the diff; verifier on a fresh clone (both PrestaShop versions).
- [ ] 3.3 README (supported versions, 2.4.1 note), `graphify update .`, zip 2.4.1 in dist, 2.4.0 zip to dist-superseded.
