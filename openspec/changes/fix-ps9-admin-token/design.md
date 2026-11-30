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

## Risks / Trade-offs

- [Other 9.x incompatibilities] Only the token was seen live. → The full e2e suite runs on 9.1.5; every failure there is fixed in this change.
- [PHP 8.5 in the 9.1.5 image] → `php -l` also on 8.5.
