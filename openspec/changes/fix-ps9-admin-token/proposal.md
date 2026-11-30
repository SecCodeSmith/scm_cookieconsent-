## Why

On the live shop (PrestaShop 9.x) every module save that checks the back-office token fails with "Nieprawidłowy token. Odśwież stronę i spróbuj ponownie.", also after a reload. Reproduced on a PrestaShop 9.1.5 test shop: the Konwersje tab cannot be saved, so the 2.4.0 value basis and the blocked order states cannot be changed, and neither can the Consent Mode tab (cookieless setting) or the consent-records actions.

Cause: since PrestaShop 9, `Tools::getAdminToken()` returns the Symfony CSRF token of the employee (`UserTokenManager::getSymfonyToken()`), and Symfony randomises the token value on every request. The module compares the posted token with a freshly generated `Tools::getAdminTokenLite('AdminModules')` using `hash_equals` (`scm_cookieconsent.php` `adminPageTokenIsValid()`, `recordsTokenIsValid()`), so on 9.x the two values never match. PrestaShop 1.7 and 8.x return a fixed hash, which is why the 8.1.7 test suite passed.

All tests so far ran on PrestaShop 8.1.7 only; the live shop runs 9.x.

## What Changes

- One back-office token check for all module admin actions (`ScmAdminToken`): on PrestaShop 9 it validates the posted token through PrestaShop's `UserTokenManager` (the same check the core uses); on 1.7 and 8.x it keeps the `hash_equals` comparison with `getAdminTokenLite('AdminModules')`. A wrong, missing or foreign token is still rejected on every version.
- `adminPageTokenIsValid()` and `recordsTokenIsValid()` use it; no other behaviour changes.
- The e2e stack can run PrestaShop 9.1.5 (`SCM_E2E_PS_TAG`, `SCM_E2E_ADMIN_DIR`, classic theme switched on) and the full suite runs on 8.1.7 and 9.1.5.
- Version 2.4.1. No database change, no upgrade script.

## Capabilities

### New Capabilities
- `admin-request-protection`: module admin saves and record actions accept the back-office token of the running PrestaShop version and reject anything else.

### Modified Capabilities
(none)

## Impact

- `scm_cookieconsent.php` (two token checks, version), new `classes/ScmAdminToken.php`.
- Tests: PHPUnit for `ScmAdminToken`; e2e admin specs run with a configurable admin folder; a PrestaShop 9 negative-token case.
- `tests/e2e/docker-compose.yml`, `tests/e2e/stack.sh`, `tests/e2e/specs/*` (admin folder from the environment).
- README: supported versions line and the 2.4.1 note.
