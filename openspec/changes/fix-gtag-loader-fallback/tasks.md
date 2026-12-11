## 1. Tests first (red) - tester

- [ ] 1.1 Helper `failScript` in `tests/unit/support/load.js` and `tests/unit/gtag-loader-fallback.test.js` scenarios U1-U9 (both 'source' and 'minified'), per `contract-tests.md`. Verify: `cd tests/unit && node --test gtag-loader-fallback.test.js` fails on U1, U3, U4-the-fallback part, U8 (fallback missing) and passes the guards U5, U6, U7, U9; the existing unit suite stays green.
- [ ] 1.2 e2e stub option `failLibraryFor` in `google-stub.js` and `tests/e2e/specs/18-gtag-loader-fallback.spec.js` E1-E2. Verify: E1 fails on 2.4.1 (no Ads purchase conversion), E2 passes (guard).

## 2. Implementation - implementer

- [x] 2.1 `gcm_bootstrap.src.js`: error handler in `loadScript` for the module's own gtag.js, library state and tried ids in `loadTags`/`directTag` per design D1, D2, D3, D5. Verify: unit suite green on 'source'.
- [x] 2.2 Regenerate the minified copy in `views/templates/hook/gcm_bootstrap.tpl`. Verify: `node tests/unit/check-bootstrap-min.js` exit 0, unit suite green on 'minified'.

## 3. Version and docs

- [ ] 3.1 `scm_cookieconsent.php` version 2.4.2 (no upgrade script, design D6); README troubleshooting entry and the 2.4.2 note (D7); `01-upgrade.spec.js` reads the head version from the module file, so no pin to change (check). Verify: `php -l`, README renders the entry.

## 4. Audit

- [ ] 4.1 `auditor` on the diff (hollow tests: break the fallback in a scratch copy, U1 and E1 must fail). Verify: report without open findings.

## 5. Verification

- [ ] 5.1 `verifier` on a fresh clone, full e2e on PrestaShop 8.1.7, 9.1.5 and 9.2.1, plus unit and PHPUnit. Verify: all green, raw summary lines.

## 6. Red team

- [ ] 6.1 `red-team-abuse` and `red-team-injection` on the diff (id is URL-encoded as today; a page-injected failing script cannot choose the fallback id because ids come from the module config only). Verify: no open high or critical finding.

## 7. Release

- [ ] 7.1 `graphify update .`, zip 2.4.2 in dist, 2.4.1 zip to dist-superseded. Verify: zip lists the version 2.4.2.
- [ ] 7.2 After install on the live shop (owner): the Ads conversion count returns; GA4 id still 404 until the owner fixes it in Google.
