## Context

PrestaShop 9.1.5 source (`classes/Tools.php`):

```php
public static function getAdminToken($string)
{
    $container = SymfonyContainer::getInstance();
    if (null !== $container) {
        $userTokenManager = $container->get(UserTokenManager::class);
        return $userTokenManager->getSymfonyToken();
    }
    return !empty($string) ? Tools::hash($string) : false;
}
```

`UserTokenManager::getSymfonyToken()` returns `CsrfTokenManager::getToken($userIdentifier)->getValue()`, cached for the request. The Symfony CSRF manager randomises the value on each `getToken()` call (BREACH protection), so a token printed on one request never equals the token generated on the next. `UserTokenManager::isTokenValid()` validates the main request's `_token` query parameter or its `token` parameter (query or POST) with `CsrfTokenManager::isTokenValid()`. The core's `AdminController::checkToken()` uses it.

PrestaShop 8.1.7: `getAdminToken()` is `Tools::hash($string)`, no `UserTokenManager` class.

## Decisions

- **D1. `ScmAdminToken`** (`classes/ScmAdminToken.php`), constructed at the edge:
  - `__construct(callable $legacyToken, ?callable $backOfficeCheck)`: `$legacyToken(): string` is the 1.7/8.x expected token; `$backOfficeCheck(string $posted): bool` is set only on 9.x.
  - `accepts($posted): bool`: `false` unless `$posted` is a non-empty string; with `$backOfficeCheck` it returns `$backOfficeCheck($posted)`; otherwise `hash_equals($legacyToken(), $posted)`.
  - `static forBackOffice(): self` picks the 9.x path when `PrestaShopBundle\Security\Admin\UserTokenManager` exists, has `isTokenValid`, and `SymfonyContainer::getInstance()` returns a container that has the service. The 9.x check is: the posted value equals the request's `token` parameter (`hash_equals`) **and** `UserTokenManager::isTokenValid()` is true. The equality covers `scm_records_token`, which the page prints from the same per-request token as the action URL, so a records action whose field differs from the validated request token is rejected.
- **D2.** `adminPageTokenIsValid()` passes `Tools::getValue('token')`; `recordsTokenIsValid()` passes `Tools::getValue('scm_records_token')`. Messages, routing and POST-only rules are unchanged.
- **D3.** No home-made crypto, no relaxing: if the 9.x service is present but the container is missing, the legacy comparison runs and fails closed on 9.x (the user sees the token error, as now).
- **D4.** Feature detection, not a version compare, so a 8.x patch that backports the manager is handled too.
- **D5.** e2e: `docker-compose.yml` takes `SCM_E2E_PS_TAG` (default `8.1.7-apache`) and `SCM_E2E_ADMIN_DIR` (default `admin-e2e`; the 9.x installer only works with `admin-dev`). Specs read the admin folder from `SCM_E2E_ADMIN_DIR`. On 9.x `stack.sh reset` switches the shop to the bundled `classic` theme so the storefront specs keep their selectors (the live shop uses its own theme either way).
- **D6.** Version 2.4.1, patch: a compatibility fix, no new behaviour, no schema change.

## Decisions added after implementation and review (2026-11-30)

- **D1 amended.** On 9.1.5 the core answers a legacy module URL with a 308 redirect that adds a fresh, valid `_token`, also when `token` is wrong; `UserTokenManager::isTokenValid()` accepts `_token` first, so the D1 check accepted a wrong `token` (implementer's debug log; e2e "Altered token" and `15-value-basis` "Invalid basis" failed). The CSRF manager and `security.helper` are private services in the 9.1.5 admin container (only `request_stack` and `UserTokenManager` are reachable), so the module cannot validate a value directly. Accepted design: the posted value must `hash_equals` the request's `token`, and `isTokenValid()` runs with `_token` removed from the main request's query for that call and restored in `finally`. The 9.x check moves into its own class `ScmPrestaShop9TokenCheck` (constructed with the `UserTokenManager` and the `request_stack`, invoked with the posted value) so it is unit-tested with fakes (review M2).
- **D7. State changes are POST-only with the module token (review H1, high, reproduced by the leader).** On 9.1.5 a logged-in employee opening `…&configure=scm_cookieconsent&token=<wrong>&submitScmIntegrations=1&SCM_COOKIE_GTM_ID=GTM-…` gets the 308 with a valid `_token` and the module stored the GTM id (`ps_configuration` read back). The saves of settings, texts, appearance, integrations, categories (add, edit, delete, active toggle), reseed of defaults and bulk enable/disable had no module token check and most ran on GET. `handleRequestActions()` runs every state-changing handler only when the request is POST **and** `adminPageTokenIsValid()`; otherwise it shows the token error and changes nothing. The GET links in `configure.tpl` (bulk enable/disable, reseed, active toggle, delete) become small POST forms (buttons with the same labels and classes). Opening the edit form (`scm_edit_category`) stays a GET read. Read-only records actions (lookup, banner version, export) keep their GET form with `recordsTokenIsValid()`. Fixed as a `fix-vuln:` commit with the reproducing e2e test first.
- **D8.** Test fixes approved by the leader: `16-admin-token.spec.js` alters a token in a character that carries full data bits (9.x: a middle character of the third `.` segment; 8.x: the first character), since base64url's last character can decode to the same bytes (review M1, flaky about 1 in 4); `01-upgrade.spec.js` pins the head version 2.4.1.

- **D9. Full-suite triage on PrestaShop 9.1.5 (2.4.0 code: 15 failed, 493 passed; debugger report, leader-checked).**
  - Module bug: PS 9 `ProductLazyArray` removes `quantity` and `quantity_all_versions` from `#product-details[data-product]` when stock display is off (`show_quantities` empty), so `scm_friction.js` `cannotBeOrdered` never sees stock 0 and `view_out_of_stock` is not sent; `classifyCartError` returns `other` instead of `out_of_stock`. Fix: when `quantity` is absent, a product with `availability === 'unavailable'` cannot be ordered and counts as out of stock; the `quantity <= 0 && !allow_oosp` rule stays for PS 8 and for shops that show stock. Unit tests with a no-`quantity` fixture first.
  - Approved test and stack changes (each provably wrong on PS 9, own commits): the wrong-postcode case types `ZZ-ZZZ` (PS 9 prints `minlength` from the country's zip format, the browser blocks `ZZZZZ`); `stack.sh` enables `blockwishlist` (inactive in the 9.1.5 image); install and upgrade specs read the expected head version from `scm_cookieconsent.php` instead of a literal (09, 10, 12, 13); spec URLs that hand-build a records request add `&token=` like the module's own links (13:845, 975, 984, 1032); `fillAddress` retries the address confirm click until the delivery step is current (lost-click family of a531125), with an opt-out for the wrong-postcode case that must stay on the form.
- **D11. Review of the POST gate (opus reviewer, approve, no high or critical).** Fixed: L1 (PrestaShop says "unavailable" also when more than the stock is wanted, on 8.x too; on 9.x the missing `quantity` left only that signal, so `view_out_of_stock` now needs "unavailable" at the minimal quantity), L2 (negative test for a missing main request), I2 (comment), I5 (form action escaped). Accepted as is: I1 (the gate's key list and the handler list are two lists; a handler missing from the list cannot run because it only runs inside the gate), I3 (an array posted as a category id is cast to 1; only reachable with POST and a valid token; pre-existing), I4 (`ensureFirstOnHeaderHook()` writes the header hook position on every module page load; idempotent, no input).
- **D12. Red team authz on 53d84b3..HEAD (no critical, high or medium).** Not accepted: F1 (a `_token` in the POST body is not removed) — `UserTokenManager::isTokenValid()` reads `_token` only through `$request->query->has('_token')` (9.1.5 and 9.2.1 source, lines 59-69), so a body `_token` is never consulted. Accepted as is: F2 (read-only records actions lookup, banner version and export are GET with the token in the URL; PrestaShop's own admin URL pattern, pre-existing, needs the employee session; the export is `attachment`, `no-store`, `nosniff`, no CORS), F3 (= I4), F4 (an array `token` reaches the core's `UserTokenManager::isTokenValid()` through `Request::get`, which returns the array in Symfony 6.4, and the `string`-typed `isCsrfTokenValid()` then fails: a 500 instead of the token message; fails closed; the module's own check rejects non-strings first).
- **D13. Final run at 2a1e321 (verifier, fresh clone): 8.1.7 569 passed; 9.1.5 and 9.2.1 3 failed each; debugger root causes.** Module bug on 9.2: PrestaShop 9.2 adds the dispatcher rule `attachment/{id}-{rewrite}`, so data-sheet links are `/attachment/5-name` and `scm_engagement.js` `isAttachmentUrl()` missed them (no `document_download`); fixed 8718a34, unit test dfaa2b4. Test races (assertions unchanged, 5c64974): `checkoutBankWireOrder` ran `beforePlacing` before the end-of-body `SCM_EC` island and the page's own cookie-free ads config ping (15-value-basis net cases, 14 "Conversion before any choice"), now after network idle; `fillAddress` re-clicked a button the delivery step had replaced after a slow address POST, now clicks only while the step is not current.
- **D10.** 2.4.1 ships only when the full suite is green on 8.1.7, 9.1.5 and 9.2.1 (9.2.1 is the current PrestaShop release).

## Risks / Trade-offs

- [Other 9.x incompatibilities] Only the token was seen live. → The full e2e suite runs on 9.1.5; every failure there is fixed in this change.
- [PHP 8.5 in the 9.1.5 image] → `php -l` also on 8.5.
- [Removing `_token` for one call] Touches the shared request object. → Removed only for the duration of `isTokenValid()`, restored in `finally`; unit test proves restoration on success, failure and exception.
- [Live 2.4.0 on 9.x is exposed to H1 until 2.4.1 is installed] The attacker needs the secret admin folder name and a logged-in employee to open a link. → Owner told to stay logged out of the back office when not using it until 2.4.1 is in.
