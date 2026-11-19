# Test contract: purchase ledger slice (team leader, binding)

Scope: spec `conversion-tracking`, these requirements:
- **Purchase emitted once per order**: all four scenarios;
- **Purchase gated on order state**: the order is now recorded as held, and is emitted once after it becomes paid;
- **No purchase for orders before the emission start time**;
- **Ads conversion follows the purchase claim**: direct mode.

Builds on the payment guard slice (`contract-payment-guard.md`, which stays binding). Out of scope: value basis (the value stays today's `total_paid_tax_incl`, recorded as basis `gross_total`), `user_data`, diagnostic mode, reconciliation tab, `begin_checkout` claim. Version stays `2.0.0` (unreleased), so `upgrade-2.0.0.php` is extended, not replaced.

## 1. Table

`_DB_PREFIX_ . 'scm_cookie_purchase'`, created by `createTable()` (install) and by `upgrade-2.0.0.php` with `CREATE TABLE IF NOT EXISTS`, dropped by `dropTable()` (uninstall). `ENGINE=_MYSQL_ENGINE_ DEFAULT CHARSET=utf8mb4`, the module's convention.

| column | definition |
|---|---|
| `id_order` | `INT UNSIGNED NOT NULL`, `PRIMARY KEY` |
| `order_reference` | `VARCHAR(32) NOT NULL` |
| `first_view_at` | `DATETIME NOT NULL` |
| `first_view_state` | `INT UNSIGNED NOT NULL` |
| `last_view_at` | `DATETIME NOT NULL` |
| `emitted_at` | `DATETIME NULL DEFAULT NULL` |
| `emitted_state` | `INT UNSIGNED NULL DEFAULT NULL` |
| `value_basis` | `VARCHAR(16) NULL DEFAULT NULL` |
| `value` | `DECIMAL(20,6) NULL DEFAULT NULL` |
| `diagnostic_at` | `DATETIME NULL DEFAULT NULL` (unused in this slice; created now so later slices need no ALTER) |

## 2. Configuration

`SCM_COOKIE_EMIT_FROM` is a `Y-m-d H:i:s` string in shop time.

- Install sets it to the current time.
- `upgrade-2.0.0.php` sets it to the current time only when no row with a non-empty value exists. Test that with a query, not `hasKey()`; see the caveat in `contract-payment-guard.md` §6.
- It goes into `installConfig()`, `uninstallConfig()` and `getAllConfig()` as `EMIT_FROM`.

## 3. Ledger class (no PrestaShop calls inside)

`classes/ScmSqlExecutor.php`: `interface ScmSqlExecutor { public function execute($sql); public function affectedRows(); public function quote($value); }`
- `execute` returns `bool`.
- `affectedRows` returns the `int` count of the last statement.
- `quote` returns a quoted SQL string literal.

`classes/ScmPrestaShopSqlExecutor.php`: `final class ScmPrestaShopSqlExecutor implements ScmSqlExecutor` wraps `Db::getInstance()`.
- `quote($v)` returns `"'" . pSQL((string) $v) . "'"`.
- `affectedRows()` returns `Db::getInstance()->Affected_Rows()`.

`classes/ScmPurchaseLedger.php`: `final class ScmPurchaseLedger`, PHP 7.1 syntax.

| Member | Contract |
|---|---|
| `__construct(ScmSqlExecutor $sql, $table)` | `$table` is the full prefixed table name. |
| `recordView($idOrder, $reference, $stateId, $now)` | `INSERT IGNORE` the row (`first_view_at = last_view_at = $now`, `first_view_state = $stateId`), then `UPDATE last_view_at = $now`. All ids are cast with `(int)`; strings go through `quote()`. Returns `bool`. |
| `claim($idOrder, $stateId, $valueBasis, $value, $now)` | `UPDATE … SET emitted_at, emitted_state, value_basis, value WHERE id_order = ? AND emitted_at IS NULL`. Returns `true` iff `affectedRows() === 1`. `$value` is written as a number rounded to 6 decimals; `$valueBasis` must be `'net_products'` or `'gross_total'`, else it throws `InvalidArgumentException`. |
| `find($idOrder)` | Returns the row as an assoc array, or `null`. Used by tests and later by reconciliation. |

## 4. Hook flow (`hookDisplayOrderConfirmation`)

1. Load the order. Nothing, if it is not loaded.
2. If `$order->date_add < SCM_COOKIE_EMIT_FROM`, return `''` **without** writing a row.
3. `recordView(id_order, reference, current_state, now)`.
4. If the state gate does not allow `current_state`, return `''`. The row stays held: `emitted_at` NULL.
5. Build the payload exactly as today.
6. `claim(id_order, current_state, 'gross_total', payload value, now)`. If it returns `false`, return `''`.
7. Render `ecommerce_purchase.tpl`, with its `sessionStorage` guard **removed**. It still calls `SCM_GCM.purchase(p)` with the same fallback. The direct-mode Ads `conversion` therefore fires only for a won claim.

`now` is `date('Y-m-d H:i:s')`, computed once per call.

## 5. Admin (Konwersje tab, same form as the purchase states)

- Field `<input type="text" name="SCM_COOKIE_EMIT_FROM" id="scm-emit-from" value="…">` (escaped), with help: "Zakupy są wysyłane tylko dla zamówień złożonych od tej chwili."
- On save it must match `^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$` and be a real date (`DateTime::createFromFormat` round-trip).
- Invalid or empty input: show an error containing `Nieprawidłowa data`, and change **nothing** (neither the states nor `EMIT_FROM`).
- POST-only and the configure right, as in the guard slice.

## 6. Tests

**PHPUnit (unit)**, in `tests/php/`. `ScmPurchaseLedgerTest` uses a fake executor that records SQL and returns scripted affected rows. It covers:
- the SQL shape: `INSERT IGNORE`; `WHERE … AND emitted_at IS NULL`;
- int casting and quoting of a hostile reference (`a'b`);
- claim true or false by affected rows;
- an invalid basis throws.

**PHPUnit (integration)**, `tests/php/integration/`, in a separate testsuite named `integration`.
- It runs against `mariadb:11` in Docker, on a separate network and a container named `scmcc-guard-ledger-db`, never the e2e stacks. It uses a PDO executor defined in the test folder.
- Two separate PDO connections race `claim()` on the same order. Exactly one returns `true`, and the table holds one row.
- `recordView` twice keeps `first_view_at` and moves `last_view_at`.

**e2e**, a new `tests/e2e/specs/10-purchase-ledger.spec.js`:
- Paid order, first view: one `purchase`, and the row has `emitted_at` set.
- Reload: none.
- A second browser context (new storage): none.
- Two contexts opening the confirmation URL concurrently (`Promise.all`) for a not-yet-emitted paid order: exactly one `purchase` across both, and one row.
- Bank-wire order: none. The row is held, with `first_view_state` set to the bank-wire state. After the state is set to paid and the page reloaded: one. Another reload: none.
- `EMIT_FROM` set one day in the future: a new paid order emits nothing and has no row.
- Direct mode (no GTM, `GA4_ID`, `ADS_ID` and the label set): one `conversion` on the first view; none on reload; none for a held order.
- Admin `EMIT_FROM` field: shows the stored value. A valid save stores it. An invalid or empty save shows `Nieprawidłowa data` and changes nothing.
- Install creates the table and sets `EMIT_FROM`. An upgrade from 1.9.0 (`94d97a6`) creates the table and sets `EMIT_FROM`. Uninstall drops the table and the key.

**Existing specs.** `09` and `03` must stay green.
- `09` places one order in `beforeAll` and reuses it. Any test there that needs a *fresh* emission must now use its own order, because a second emission for the same order is now correctly impossible.
- That change is leader-approved, as a setup change only. The assertions stay the same.

**Isolated stack only**: `COMPOSE_PROJECT_NAME=scmcc-guard`, `SCM_E2E_PORT=8097`, `WSLENV`. Never touch `scmcc-e2e` or port 8088. The stack runs 2.0.0 from the guard slice. Re-install, or sync `94d97a6` then upgrade, so the new table exists.

## 7. Amendments (team leader, after the red round)

- **`ScmSqlExecutor` gains `public function fetchRow($sql)`.** It returns the first row as an assoc array, or `null` when there is none. In the PrestaShop executor it is `Db::getInstance()->getRow($sql)`, with `false` mapped to `null`. `ScmPurchaseLedger::find($idOrder)` uses it with an int-cast id. Reason: `find()` needs a read path that unit tests can fake, and the reconciliation slice will read through the same seam.
- **Accepted as written in the test docblock.** The table name may be backticked. `recordView()` returns `false` if either statement fails. `claim()` writes the value as an unquoted number.
- **Review finding 6 (HTTP-cache replay without the `sessionStorage` guard).** Not exploitable here: core sends `Cache-Control: no-store, no-cache, must-revalidate` on the order-confirmation response. A regression test in `10-purchase-ledger` pins it. The guard stays removed, per the spec rule "no storage for de-duplication".
- **Review finding 7 (state re-check between gate and claim).** Accepted as a residual risk and recorded in design.md. The window is one request: a state change from paid to error in that window is rare, and Ads de-duplicates on `transaction_id` as a second line.
