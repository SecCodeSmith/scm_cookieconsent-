# Test contract: payment guard slice (team leader, binding)

Scope of this slice: spec `conversion-tracking`, requirement **Purchase gated on order state**, without the ledger. The purchase is not rendered unless the order's current state is in the configured list. Recording the order as *held* and once-per-order emission come with the ledger slice. Until then, the existing `sessionStorage` guard stays untouched. Specs and design.md decide behaviour. This file fixes names, shapes and seams. Any change to it goes through the team leader.

## 1. Configuration

| Key | Value | Install | Upgrade 2.0.0 | Uninstall |
|---|---|---|---|---|
| `SCM_COOKIE_PURCHASE_STATES` | comma-separated positive `id_order_state`, unique, ascending, no spaces; `''` = empty list | seeded by `defaultStateIds()` | seeded only when `Configuration::hasKey()` is false | deleted |
| `SCM_COOKIE_PURCHASE_STATES_SAVED` | `'0'` / `'1'` | `'0'` | `'0'` only when missing | deleted |

- Both keys go into `installConfig()`, `uninstallConfig()` and `getAllConfig()` as `PURCHASE_STATES` and `PURCHASE_STATES_SAVED`.
- Module version `2.0.0`. `upgrade/upgrade-2.0.0.php` defines `upgrade_module_2_0_0($module)` and returns `true` on success. It only adds missing keys: no hook changes, no table changes, nothing else read or written.

## 2. Gate class (pure PHP, no PrestaShop calls)

File `classes/ScmPurchaseStateGate.php`, loaded by `require_once` from `scm_cookieconsent.php`. PHP 7.1 syntax (the module's minimum: no typed properties, no arrow functions, no union types). It declares `final class ScmPurchaseStateGate`:

| Member | Contract |
|---|---|
| `public static function parse($raw)` | `string` → `int[]`: split on `,`, trim, keep tokens matching `^[1-9][0-9]{0,9}$`, cast to int, unique, sort ascending. `''`, `null` or garbage → `[]`. |
| `public static function serialize(array $ids)` | `int[]` → canonical string, e.g. `[5,2,2]` → `'2,5'`. Non-positive and non-integer values are dropped. |
| `public static function defaultStateIds(array $orderStates, array $excludedIds)` | `$orderStates` are rows with `id_order_state` and `paid` (as returned by `OrderState::getOrderStates()`). Returns the ascending ids with `paid == 1` that are not in `$excludedIds`. |
| `public function __construct(array $purchaseStateIds)` | Stores `parse(serialize(...))` of the input. |
| `public function allows($currentStateId)` | `true` iff `(int) $currentStateId > 0` and it is in the list. An empty list never allows. |

The excluded ids at install and upgrade are `PS_OS_REFUND`, `PS_OS_CANCELED` and `PS_OS_ERROR` (via `Configuration::get`).

## 3. Hook behaviour

`hookDisplayOrderConfirmation()` returns `''` (nothing rendered: no purchase script, no Ads conversion) when the loaded order's `current_state` is not allowed by a gate built from `SCM_COOKIE_PURCHASE_STATES`. The decision is taken before any payload is built. Allowed orders render exactly as today.

## 4. Admin: Conversions tab

- **Tab link.** `<li>` in `ul.scm-tabs` with `<a href="{$scm_form_action}&scm_tab=conversions" data-scm-tab="conversions">`, label `Konwersje`. Placed after `Integracje`.
- **Form.** `<form method="post" id="scm-conversions-form" action="{$scm_form_action}&scm_tab=conversions">` with one checkbox per order state of the employee's language:
  - `<input type="checkbox" name="SCM_COOKIE_PURCHASE_STATES[]" value="{id}" id="scm-purchase-state-{id}">`;
  - its `<label for>` holds the escaped state name;
  - checked when the id is in the list.
- **Submit.** `<button type="submit" name="submitScmConversions">`.
- **Save.** `saveConversions()` runs only when `Tools::isSubmit('submitScmConversions')` **and** `$_SERVER['REQUEST_METHOD'] === 'POST'`.
  - Submitted ids are intersected with the ids of existing order states, then serialized and stored. `PURCHASE_STATES_SAVED` is set to `'1'`.
  - Unknown ids are dropped silently. Saving with no box checked stores `''`.
  - Confirmation text: `Ustawienia konwersji zostały zapisane.`
- **Warnings** inside the tab, both escaped:
  - `#scm-warning-no-purchase-states`: shown when the list is empty. Text contains `Żaden zakup nie zostanie wysłany`.
  - `#scm-warning-states-unreviewed`: shown when `PURCHASE_STATES_SAVED` is `'0'`. Text contains `Sprawdź listę statusów`.
- **Help text** (Polish): purchase is sent only for orders whose current status is checked. Payment-module statuses such as Tpay must be checked explicitly, and awaiting-payment statuses must stay unchecked.
- **Token.** The existing `AdminModules` token in `scm_form_action` protects the page. A request without a valid token never reaches `getContent()` (core behaviour), and the e2e asserts the stored value is unchanged.

## 5. Tests

- **PHPUnit.**
  - All PHP test tooling lives in `tests/php/`: `composer.json` (`require-dev phpunit/phpunit` exactly `9.6.33`, `config.platform.php` `7.3.0`), `composer.lock`, `phpunit.xml.dist`, the tests and `bootstrap.php`, which loads no PrestaShop. `tests/php/vendor/` is git-ignored.
  - Leader decision, 2026-11-18: the pin moved from `9.6.22` to `9.6.33` because of CVE-2026-24765. The tooling moved from the repository root into `tests/php/` so that `stack.sh sync` and `build.ps1`, which both exclude `tests/`, never copy PHPUnit into the module.
  - Run in Docker, from WSL, inside `tests/php`: `docker run --rm -v "$PWD":/app -w /app composer:2 install`, then from the repository root `docker run --rm -v "$PWD":/app -w /app/tests/php php:8.3-cli vendor/bin/phpunit`.
- **e2e.** A new file `tests/e2e/specs/09-payment-guard.spec.js`. It does not edit `helpers.js` or `stack.sh` (another agent has uncommitted edits there); any helper it needs is local to the spec file.
- **Isolated stack only.** Every Docker or stack command runs with `COMPOSE_PROJECT_NAME=scmcc-guard` and `SCM_E2E_PORT=8097`, forwarded into WSL with `WSLENV=COMPOSE_PROJECT_NAME/u:SCM_E2E_PORT/u`. **Never** touch project `scmcc-e2e` or port 8088: that stack belongs to another agent.
- **Approved setup change in `03-checkout.spec.js`.** Before the order is placed, add the `PS_OS_BANKWIRE` state id to `SCM_COOKIE_PURCHASE_STATES` (via `stack config` and `sql`). No assertion changes. Reason: the bank-wire order is unpaid, and the guard intentionally suppresses it. The test's subject is the funnel, not the state policy. This goes in its own commit naming the reason.
- **Known race in `helpers.fillAddress()` (shared file, owned by the 1.9.0 work).** On a freshly started stack, the country `<select>` can be changed before the theme binds its change handler, so the form never re-renders. `09` uses its own retrying helper. The same retry goes into `helpers.js` in a separate commit right after the 1.9.0 `helpers.js` changes land on this branch, not before: editing it now would conflict with that agent's uncommitted rewrite of the same function.

## 6. Amendments (team leader, 2026-11-18, after the first implementation round)

- **Empty list storage.** An empty list is stored with `Configuration::updateValue(key, '')`, which PrestaShop saves as `NULL`. Readers treat `NULL` and `''` alike (`parse()` returns `[]` for both). No hand-written SQL writes to `ps_configuration`. Reason: storing `''` instead of `NULL` changes no behaviour, and the raw update needed a hand-built multistore restriction that no test covers. This supersedes the "Saving with no box checked stores `''`" line in §4.
- **Test observation of config values.** e2e helpers that read `ps_configuration` select `CONCAT('[', IFNULL(value, '<NULL>'), ']')`, so a missing row (`null`), `NULL` (`'[<NULL>]'`) and `''` (`'[]'`) are distinguishable despite `sql()` dropping blank lines. After an empty save the row must exist and be `'[]'` or `'[<NULL>]'`.
- **Configure right.** Every save action on the configuration page requires `getPermission('configure')`. PrestaShop 9 does not enforce it on `AdminModules`. A negative e2e test is required: an employee whose profile has view but not configure on the module POSTs `submitScmConversions` with a valid token, and the stored list does not change.
- **`hasKey()` caveat (from the security review).** `Configuration::hasKey()` uses `isset`, so a key whose stored value is `NULL` (an emptied list) reports as missing. `upgrade-2.0.0.php` may still seed on `!hasKey()`, because it runs exactly once from 1.9.x, before the list can have been emptied. Any later upgrade script that must not overwrite an emptied list MUST test for the row with a query on `ps_configuration`, not with `hasKey()`.
- **Unescaped `{$scm_form_action}` (review info I1).** This is a pre-existing pattern on every tab and is not exploitable: the value is the routed controller, `configure` and the token. Escaping every occurrence goes in its own commit after the 1.9.0 `configure.tpl` changes are merged, to avoid a conflict with that work.
- **2.0.1: block list (2026-11-20, design.md D17).** This supersedes §1, §2 and §4 wherever they speak of a list of purchase states:
  - Keys: `SCM_COOKIE_PURCHASE_BLOCKED_STATES` (default: the ids of `PS_OS_ERROR`, `PS_OS_CANCELED`, `PS_OS_REFUND`) and `SCM_COOKIE_PURCHASE_BLOCKED_SAVED` (`'0'` until saved). The old keys are deleted by `upgrade-2.0.1.php`.
  - Gate: `new ScmPurchaseStateGate(array $blockedStateIds)`; `allows($id)` is true when `$id > 0` and `$id` is not blocked; `defaultBlockedIds(array $configuredIds)` replaces `defaultStateIds()`. The module's `defaultBlockedPurchaseStates()` replaces `defaultPurchaseStates()`.
  - Admin: checkboxes `SCM_COOKIE_PURCHASE_BLOCKED_STATES[]` with ids `scm-blocked-state-<id>`; `#scm-warning-states-unreviewed` stays; `#scm-warning-no-purchase-states` is removed, because an empty list is valid.
  - `upgrade-2.0.1.php` may seed on `!hasKey()`: it runs once, from 2.0.0, before the new key can exist.
- **Upgrade 2.0.0 also carries the friction 1.9.0 steps (2026-11-19, design.md D16).** The live shop runs the consent-mode-basic 1.9.0, so the friction branch's former 1.9.0 steps (register `actionNewsletterRegistrationAfter`, add an empty `SCM_COOKIE_CLARITY_ID`) run from `upgrade-2.0.0.php`. This supersedes "no hook changes" in §1 for that one hook. Both steps are idempotent.
