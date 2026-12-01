## Context

The banner script (`views/js/scm_cookieconsent.js`) writes the choice to the `scm_consent` cookie and localStorage. It pushes the Consent Mode update and the head bootstrap reacts. Categories and their texts per language live in `ps_scm_cookie_categories(_lang)`. The privacy URL and the controller details are already settings. Nothing about a choice reaches the server.

This change ships as 2.3.0, after `add-ads-payment-complete-conversion` (2.2.0). It reuses that change's front-controller pattern: POST only, generic errors, `no-store`.

## Goals / Non-Goals

**Goals:**
- Demonstrable consent (RODO art. 7(1)) with minimal data.
- A public write endpoint that cannot be used to fill the database.

**Non-Goals:**
- Linking records to customers.
- Asking for consent again when texts change.
- The privacy-policy text itself.
- A consent API for other modules.

## Decisions

### D1: The server issues the consent ID
The first record request has no ID. The server answers with a new ID, `bin2hex(random_bytes(16))`, and the browser stores it in `scm_consent` next to the choice. Later records send it back and must match `^[0-9a-f]{32}$`.

*Why:* only `random_bytes` IDs exist.

*Rejected:* a browser-generated ID (weaker randomness on old browsers, and any string could be planted).

### D2: No personal data in the record
The record table `ps_scm_cookie_consent_record` has these columns:
- `id_record`;
- `consent_id CHAR(32)`, indexed;
- `recorded_at DATETIME`, indexed;
- `action` (enum `accept_all`, `reject_optional`, `save_selection`);
- `granted VARCHAR(255)` (sorted, comma-separated granted keys);
- `banner_version CHAR(16)`;
- `id_shop`.

*Why:* the consent ID plus the browser's copy is enough to show which choice a browser made. Storing an IP or user agent would make the register itself personal data with its own retention and access duties.

*Rejected:* a truncated IP (still personal data under CJEU Breyer, and it adds little proof).

### D3: Banner version = first 16 hex characters of SHA-256 over a canonical JSON
The JSON covers the category keys, required flags, and the names and descriptions in the visitor's language, plus the banner texts. The texts of each fingerprint are stored once, in `ps_scm_cookie_banner_version (banner_version, id_lang, texts_json, first_seen_at)`, so the admin can show what the visitor saw.

The fingerprint is computed server-side when the banner renders and is rendered as a data attribute. The endpoint checks it against `ps_scm_cookie_banner_version` and does not trust the browser.

### D4: Rate limits without storing IPs
The client key is `HMAC-SHA256(daily key, REMOTE_ADDR)`, cut to 16 bytes. The daily key is random, kept in configuration and replaced each day, so yesterday's keys cannot be linked. Counts live in `ps_scm_cookie_rate (bucket_key, window_start, hits)`. The rows are deleted when their window ends. A global row (key `*`) enforces 600 records per minute.

*Rejected:* no limit (the database can be filled) and a CAPTCHA (friction on every visit).

### D5: Same-origin and schema checks before any write
- `Origin`, or `Referer` when `Origin` is missing, must match the shop domain. A request with neither header is rejected.
- `Content-Type: application/json`, body ≤ 2 KB.
- Fields: exactly `consent_id?`, `action`, `granted[]` and `banner_version`.
- Keys whitelisted against the categories table.

The request is sent with `fetch(url, {method: 'POST', keepalive: true, credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body})`, falling back to an asynchronous `XMLHttpRequest` when `fetch` is missing. It is not `navigator.sendBeacon`, because D1 needs the response to carry the issued consent ID. The banner never waits for it. If the page unloads before the answer arrives, no ID is stored and the next choice gets a new one.

*Correction (leader, 2026-11-20):* the first draft of D5 named `sendBeacon` with a `fetch` fallback.

### D6: Retention purge piggybacks on storefront traffic
`displayHeader` runs the purge at most once an hour, using a timestamp in configuration. It deletes in batches of 1000 by `recorded_at`. No cron is needed, matching the 2.0.0 ledger purge pattern.

### D7: Admin register
A new tab in `configure.tpl` offers:
- a lookup form (GET is fine; it only reads);
- CSV export with `'` prefixed to cells that start with `=+-@` and with tab and CR stripped;
- a POST delete with the admin token and `confirm()`.

It needs configure rights on the module.

### D8: Default category descriptions name providers (new installs only)
On a fresh install:
- the analytics description names Google Analytics 4 and Microsoft Clarity;
- the advertising description names Google Ads;
- both mention the transfer to the USA under the EU-US Data Privacy Framework.

The upgrade does not touch existing texts. The README checklist asks the merchant to check them.

## Risks / Trade-offs

- **[The browser blocks `sendBeacon` or the request fails]** → that choice has no record. Mitigation: the next change records again. The register is evidence, not the source of truth for tags.
- **[Fake records posted with valid fields]** → they prove nothing about real visitors and are capped by the limits. Accepted.
- **[A daily key rotation in the middle of a minute]** → a client can get up to 2× the per-minute limit once a day. Accepted.
- **[The register grows]** → about 1 record per new visitor plus changes. At 24 months that is well under 1 GB for this shop's traffic, and indexes keep the purge cheap.
- **[New public endpoint]** → reviewer escalation in implementation, then a full red team.

## Migration Plan

Install 2.3.0 over 2.2.0. Records start with the first choices made after the upgrade; choices made before it have no record. Rollback: reinstall 2.2.0. The extra tables are harmless and are dropped on uninstall.

## Open Questions

- Should 24 months stay the default retention, or should it follow the merchant's privacy policy? It is a setting, so this can be decided at deploy time.

## Test contract (fixed by the team leader, 2026-11-21)

Tests and code both follow these names. Changing one needs the leader's approval. Where the spec and the code disagreed, the line says so. Facts are cited as file:line of the 2.2.0 code; everything else is a decision.

### C0. Ground rules

- **PHP syntax: 7.1.** The README declares "PHP 7.1+" (`README.md:59`) and the ledger test header says production is PHP 7.1 (`tests/php/ScmPurchaseLedgerTest.php:4`). So no typed properties, no arrow functions, no trailing comma in calls, no `JSON_THROW_ON_ERROR`, no `str_contains`. Nullable and `void` return types are allowed but not used: the contract uses docblocks like `ScmPurchaseLedger`.
- **JS: ES5 IIFE**, like `views/js/scm_cookieconsent.js:12`. The front loads `views/js/scm_cookieconsent.min.js` (`scm_cookieconsent.php` `hookDisplayHeader`), so the implementer rebuilds it with the command in `build.ps1:95` and keeps the existing `/*! ... */` first line. A unit test guards the drift (see the map).
- **Line endings:** new `classes/*.php` files are LF like the existing classes; `upgrade/upgrade-2.3.0.php` is CRLF like the other upgrade files. Check with `git ls-files --eol` (corrected by the leader, 2026-11-21: `grep -c $''` misreports in Git Bash). Templates and JS keep the line ending of the file they edit.
- **Fail loudly:** the new classes throw `InvalidArgumentException` for bad input (before any SQL) and `RuntimeException` when `execute()` returns false. The older `ScmPurchaseLedger` returns bool; the new classes do not copy that.
- **No new SQL seam break:** `ScmSqlExecutor` has no "fetch all rows" method and `FakeSqlExecutor` (declared inside `ScmPurchaseLedgerTest.php:19`, `implements ScmSqlExecutor`) would fatal if the interface grew. So a new interface extends it (C2). Rejected: adding `fetchAll` to `ScmSqlExecutor` (breaks the existing frozen test).
- **Clock:** `callable $clock` returning Unix seconds, as in `ScmPaymentStatusToken`. Tests that format dates call `date_default_timezone_set('UTC')` first. Production formats with `date('Y-m-d H:i:s', ...)` like `Scm_Cookieconsent::DATE_TIME_FORMAT` (`scm_cookieconsent.php:33`).
- **Category key = `id_category` as a positive integer.** Fact: the store is `{"<id_category>": bool, "__ts": "<iso>"}` (`scm_cookieconsent.js:120-124,414-420`) and `buildJsCategories()` has no other key (`scm_cookieconsent.php:1258-1290`). The spec's "category key" therefore means that id.

### C1. Names and decisions at a glance

| Item | Name |
|---|---|
| Tables | `ps_scm_cookie_consent_record`, `ps_scm_cookie_banner_version`, `ps_scm_cookie_rate` |
| Module constants | `TABLE_CONSENT_RECORD = 'scm_cookie_consent_record'`, `TABLE_BANNER_VERSION = 'scm_cookie_banner_version'`, `TABLE_RATE = 'scm_cookie_rate'` |
| Config: retention | `SCM_COOKIE_CONSENT_RETENTION_MONTHS` (const `CONSENT_RETENTION_MONTHS_KEY`), default `24`, range 13-72, per shop, listed in `configKeys()` |
| Config: last purge | `SCM_COOKIE_CONSENT_LAST_PURGE` (const `CONSENT_LAST_PURGE_KEY`), `Y-m-d H:i:s` server time, absent = purge due; not seeded, not in `configKeys()` |
| Config: daily key | `SCM_COOKIE_RATE_KEY` (const `RATE_DAILY_KEY`), 64 lowercase hex, global (`updateGlobalValue`); created lazily by `ScmDailyRateKey`, not seeded |
| Config: its day | `SCM_COOKIE_RATE_KEY_DAY` (const `RATE_DAILY_KEY_DAY`), `Y-m-d`, global |
| Endpoint | `controllers/front/consentrecord.php`, class `Scm_CookieconsentConsentrecordModuleFrontController` |
| Banner element | `#scm-cookie-banner`, attributes `data-record-url`, `data-banner-version` |
| Stored ID | key `__id` inside the `scm_consent` value |

Why the three secrets-like keys are outside `configKeys()`: `getAllConfig()` feeds `scm_config` to the admin Smarty (`scm_cookieconsent.php:1186-1203`, `getContent()` assigns it). The payment secret is excluded for the same reason (`scm_cookieconsent.php:561-570`, `uninstallConfig()` at 631). `uninstallConfig()` deletes the three keys explicitly, like `PAYMENT_STATUS_SECRET_KEY` (`scm_cookieconsent.php:642`).

### C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others)

**`interface ScmSqlRowsExecutor extends ScmSqlExecutor`** (`classes/ScmSqlRowsExecutor.php`): `fetchAll($sql)` returns `array[]` (associative rows, `[]` when none). `ScmPrestaShopSqlExecutor` now `implements ScmSqlRowsExecutor`; `fetchAll` = `Db::getInstance()->executeS($sql)` with `false` mapped to `[]`.

**`interface ScmSettings`** (`classes/ScmSettings.php`): `get($name)` returns string (`''` when missing), `set($name, $value)` void. `ScmPrestaShopSettings` implements it with `Configuration::getGlobalValue` / `Configuration::updateGlobalValue`.

**`ScmConsentRecordStore`** (`classes/ScmConsentRecordStore.php`)
- Constants: `ACTION_ACCEPT_ALL = 'accept_all'`, `ACTION_REJECT_OPTIONAL = 'reject_optional'`, `ACTION_SAVE_SELECTION = 'save_selection'`, `ACTIONS` (those three, in that order), `CONSENT_ID_PATTERN = '/^[0-9a-f]{32}\z/'`, `BANNER_VERSION_PATTERN = '/^[0-9a-f]{16}\z/'`, `PURGE_BATCH_SIZE = 1000`, `MAX_PURGE_BATCHES_PER_RUN = 20`, `PURGE_INTERVAL_SECONDS = 3600`, `MIN_RETENTION_MONTHS = 13`, `MAX_RETENTION_MONTHS = 72`, `DEFAULT_RETENTION_MONTHS = 24`, `MAX_EXPORT_DAYS = 366`, `MAX_EXPORT_ROWS = 100000`.
- `__construct(ScmSqlRowsExecutor $sql, $table, callable $clock)`.
- `static newConsentId()`: `bin2hex(random_bytes(16))`, matches `CONSENT_ID_PATTERN`.
- `static isValidRetention($months)`: true for an int, or a string of digits only, from 13 to 72. False for `''`, `'6'`, `'73'`, `'24.5'`, `' 24'`, `'-24'`, `null`, `24.0`.
- `static purgeIsDue($lastPurge, $now)`: true when `$lastPurge` is `''`, not a `Y-m-d H:i:s` string, or `$now - strtotime($lastPurge) >= 3600`.
- `insert($idShop, $consentId, $action, array $grantedKeys, $bannerVersion)`: validates first (consent ID pattern, action in `ACTIONS`, version pattern, `$grantedKeys` positive ints, no duplicates; else `InvalidArgumentException` and no SQL). `recorded_at` = `date('Y-m-d H:i:s', $clock())`. `granted` = ascending numeric sort, joined by `,` (`[]` -> `''`). One statement: ``INSERT INTO `<table>` (`id_shop`, `consent_id`, `recorded_at`, `action`, `granted`, `banner_version`) VALUES (<int>, <quoted>, <quoted>, <quoted>, <quoted>, <quoted>)``. Every string goes through `quote()`. No other column is written (the "no personal data" scenario). Returns nothing; `RuntimeException` when `execute()` is false.
- `findByConsentId($consentId, $idShop)`: array of rows with exactly the keys `id_record`, `consent_id`, `recorded_at`, `action`, `granted`, `banner_version`, ordered `recorded_at ASC, id_record ASC`; `[]` when none. Invalid ID: `InvalidArgumentException`.
- `listBetween($idShop, $fromDate, $toDate)`: dates are `Y-m-d`. Rows as above, `recorded_at >= '<from> 00:00:00' AND recorded_at <= '<to> 23:59:59'`, same order, `LIMIT 100000`. `InvalidArgumentException` when a date is malformed (`checkdate`), `from > to`, or `to` is more than 365 days after `from` (inclusive length above 366 days). `2025-11-21`..`2026-11-21` is allowed (366 days inclusive); `..2026-11-22` is not.
- `deleteByConsentId($consentId, $idShop)`: returns the int number of rows deleted (`affectedRows()`), `0` when none. Invalid ID: `InvalidArgumentException` and no SQL (leader, 2026-11-21).
- `purgeExpired($idShop, $retentionMonths)`: `InvalidArgumentException` when `isValidRetention` fails. Cutoff = `date('Y-m-d H:i:s', strtotime('-<n> months', $clock()))`. Runs ``DELETE FROM `<table>` WHERE `id_shop` = <int> AND `recorded_at` < <quoted cutoff> LIMIT 1000`` repeatedly until a batch deletes fewer than 1000 rows or 20 batches ran. Returns the int total deleted.

**`ScmBannerFingerprint`** (`classes/ScmBannerFingerprint.php`, static only)
- `LENGTH = 16`.
- `canonicalJson(array $texts, array $categories)`: `$texts` is `['TITLE' => string, ...]` (the 17 `getTextKeys()` suffixes, no `TXT_` prefix; a non-string or null becomes `''`); `$categories` is a list of `['id' => int, 'required' => bool, 'name' => string, 'description' => string]`. Texts are sorted by key with `ksort` (byte order), categories by `id` ascending; category field order is exactly `id`, `required`, `name`, `description`. Result is `json_encode(['texts' => $texts, 'categories' => $categories], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)`. Example: `{"texts":{"BTN_ACCEPT":"A","TITLE":"T"},"categories":[{"id":1,"required":true,"name":"N","description":"D"}]}`.
- `of(array $texts, array $categories)`: `substr(hash('sha256', canonicalJson(...)), 0, 16)`, lowercase hex.
- Stable for the same input whatever the input order (texts and categories); changes on any change of a text, a category name or description, the required flag, or when a category is added or removed.
- Not covered by the fingerprint: colours, position, privacy URL, company data, GA ids (not "banner texts"; D3 lists texts and categories).

**`ScmBannerVersionStore`** (`classes/ScmBannerVersionStore.php`)
- `__construct(ScmSqlRowsExecutor $sql, $table, callable $clock)`.
- `remember($bannerVersion, $idShop, $idLang, $textsJson)`: one `SELECT` for `(banner_version, id_shop, id_lang)`; only when no row exists, ``INSERT IGNORE INTO `<table>` (`banner_version`, `id_shop`, `id_lang`, `texts_json`, `first_seen_at`) VALUES (...)``. So the texts are stored once per fingerprint, shop and language and a page view without a change costs one SELECT.
- `exists($bannerVersion, $idShop)`: bool (any language).
- `textsFor($bannerVersion, $idShop)`: list of `['id_lang' => int, 'texts_json' => string, 'first_seen_at' => string]`, `[]` when none.
- Bad version pattern: `InvalidArgumentException`.

**`ScmClientKey`** (`classes/ScmClientKey.php`)
- `__construct($dailyKeyHex)`: empty string throws `InvalidArgumentException`.
- `of($remoteAddr)`: `bin2hex(substr(hash_hmac('sha256', (string) $remoteAddr, $dailyKeyHex, true), 0, 16))`. The key is used as the stored string, not decoded (same as the payment token, `ScmPaymentStatusToken`). 32 lowercase hex characters; the same address and key give the same result; another key or address another result.

**`ScmDailyRateKey`** (`classes/ScmDailyRateKey.php`)
- `__construct(ScmSettings $settings, callable $clock)`.
- `current()`: returns the 64-hex key. When `SCM_COOKIE_RATE_KEY_DAY` is not `date('Y-m-d', $clock())`, or the key is not 64 lowercase hex, it creates `bin2hex(random_bytes(32))`, writes the key first and the day second, and returns the new key. Same day: returns the stored key and writes nothing.

**`ScmRateLimiter`** (`classes/ScmRateLimiter.php`)
- Constants: `PER_CLIENT_LIMIT = 10`, `GLOBAL_LIMIT = 600`, `WINDOW_SECONDS = 60`, `GLOBAL_KEY = '*'`.
- `__construct(ScmSqlExecutor $sql, $table, callable $clock)`.
- `allow($clientKey)`: bool; `InvalidArgumentException` unless the key is 32 lowercase hex. Window start = `$now - ($now % 60)` (fixed windows). Steps, in this order: (1) ``DELETE FROM `<table>` WHERE `window_start` < <start>``; (2) ``INSERT INTO `<table>` (`bucket_key`, `window_start`, `hits`) VALUES (<key>, <start>, 1) ON DUPLICATE KEY UPDATE `hits` = `hits` + 1`` then ``SELECT `hits` ...`` through `fetchRow`; more than 10 -> return false and stop (the global row is not touched); (3) the same for `'*'` with limit 600. Every attempt counts, so the 11th and later attempts in a window stay refused. Rejected: counting only allowed hits (needs a read-then-write race). `RuntimeException` when a statement fails.
- Rotation: the key changes in the middle of a minute only through `ScmDailyRateKey`; the limiter does not know about it (D4 accepts the 2x burst once a day).

**`ScmConsentCsv`** (`classes/ScmConsentCsv.php`, static only)
- `COLUMNS = ['consent_id', 'recorded_at', 'action', 'granted', 'banner_version']`, `LINE_BREAK = "\r\n"`.
- `cell($value)`: cast to string; remove every `"\t"` and `"\r"`; when the first character is `=`, `+`, `-` or `@`, prefix `'` (one apostrophe). The strip comes first, so `"\t=1"` gives `'=1`. `cell('')` is `''`; `cell('a=b')` is unchanged; `cell("a\nb")` keeps the line feed.
- `render(array $rows)`: the header line `consent_id,recorded_at,action,granted,banner_version`, then one line per row with the cells in `COLUMNS` order (a missing key is `''`), each passed through `cell()`; a cell containing `,`, `"` or a line feed is wrapped in `"` with inner `"` doubled; lines end with `"\r\n"`, including the last. No BOM. Example: row `{consent_id: 'abc', recorded_at: '2026-11-01 10:00:00', action: 'save_selection', granted: '3,4', banner_version: '=1+1'}` gives `consent_id,recorded_at,action,granted,banner_version\r\nabc,2026-11-01 10:00:00,save_selection,"3,4",'=1+1\r\n`.

**`ScmSameOriginPolicy`** (`classes/ScmSameOriginPolicy.php`)
- `__construct(array $allowedHosts)`: `host[:port]` strings, compared in lower case, empty entries ignored.
- `isAllowed($originHeader, $refererHeader)`: both `string|null`. When `$originHeader` is a non-empty string only it counts (a foreign `Origin` is never rescued by a good `Referer`); else `$refererHeader` if non-empty; else false. The value must parse with `parse_url` to scheme `http` or `https`, a host, no user or password; for `Origin` there must be no path other than `''`. The literal `null`, `''`, `javascript:...`, `ftp://...` are false. True when `host[:port]` (port only when present in the header) is in the allowed list. The scheme is not compared (`localhost:8097` e2e, http/https mixes behind a proxy).
- The controller builds the list from `$this->context->shop->domain` and `->domain_ssl` (e2e: `PS_DOMAIN=localhost:8097`, `tests/e2e/docker-compose.yml:34`; the implementer confirms `SELECT domain, domain_ssl FROM ps_shop_url` on the stack).

**`ScmConsentRecordRequest`** (`classes/ScmConsentRecordRequest.php`, immutable)
- `MAX_BODY_BYTES = 2048`, `MAX_GRANTED = 20`.
- `static isJsonContentType($header)`: true for `application/json` and `application/json; charset=utf-8`, case-insensitive, nothing else (`text/plain`, `application/jsonx`, `''`, `null` are false).
- `static parse($rawBody)`: shape checks only, no database. Returns the object or throws `InvalidArgumentException`. Rules: body is a string of at most 2048 bytes; `json_decode($raw, true, 8)` gives an array; the key set is exactly `action`, `granted`, `banner_version`, plus optionally `consent_id` (so an extra key, a missing key and `consent_id: null` all fail); `action` in `ScmConsentRecordStore::ACTIONS`; `banner_version` matches the 16-hex pattern; `consent_id`, when present, matches the 32-hex pattern; `granted` is a JSON list (sequential keys) of at most 20 PHP integers each between 1 and 2147483647 (strings, floats, booleans and an object fail) without duplicates.
- Getters: `consentId()` string or null, `action()`, `grantedKeys()` ints sorted ascending, `bannerVersion()`.
- Which category ids are valid is NOT decided here (the rate limit must run before any database read, see C5).

### C3. Table DDL (public static `Scm_Cookieconsent::consentTablesSql()` returns the three statements as a list, used by `install()` and by the upgrade; like `purchaseTableSql()` at `scm_cookieconsent.php:310`, `ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4'`)

```sql
CREATE TABLE IF NOT EXISTS `<prefix>scm_cookie_consent_record` (
  `id_record`      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `id_shop`        INT UNSIGNED NOT NULL DEFAULT 1,
  `consent_id`     CHAR(32) NOT NULL,
  `recorded_at`    DATETIME NOT NULL,
  `action`         ENUM('accept_all','reject_optional','save_selection') NOT NULL,
  `granted`        VARCHAR(255) NOT NULL DEFAULT '',
  `banner_version` CHAR(16) NOT NULL,
  PRIMARY KEY (`id_record`),
  KEY `idx_consent` (`id_shop`, `consent_id`),
  KEY `idx_recorded` (`id_shop`, `recorded_at`)
) ENGINE=<engine> DEFAULT CHARSET=utf8mb4

CREATE TABLE IF NOT EXISTS `<prefix>scm_cookie_banner_version` (
  `banner_version` CHAR(16) NOT NULL,
  `id_shop`        INT UNSIGNED NOT NULL DEFAULT 1,
  `id_lang`        INT UNSIGNED NOT NULL,
  `texts_json`     MEDIUMTEXT NOT NULL,
  `first_seen_at`  DATETIME NOT NULL,
  PRIMARY KEY (`banner_version`, `id_shop`, `id_lang`)
) ENGINE=<engine> DEFAULT CHARSET=utf8mb4

CREATE TABLE IF NOT EXISTS `<prefix>scm_cookie_rate` (
  `bucket_key`   VARCHAR(32) NOT NULL,
  `window_start` INT UNSIGNED NOT NULL,
  `hits`         INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`bucket_key`, `window_start`),
  KEY `idx_window` (`window_start`)
) ENGINE=<engine> DEFAULT CHARSET=utf8mb4
```

- `id_shop` is `(int) $this->context->shop->id` in the controller and the admin. `window_start` is Unix seconds (matches the injected clock).
- `uninstall()` drops all three (`dropTable()`, `scm_cookieconsent.php:334`) and `uninstallConfig()` deletes the four config keys.
- Banner-version rows are not purged with the records (a few KB per text edit and language). Accepted.
- Max sizes: `granted` holds at most 20 ids of up to 10 digits plus commas, so at most 219 characters, below 255.

### C4. Module wiring (all on `Scm_Cookieconsent`)

- Factories, public: `consentRecordStore()`, `bannerVersionStore()`, `consentRateLimiter()` (builds the daily key, then `ScmClientKey` stays in the controller), `dailyRateKey()`. All use `new ScmPrestaShopSqlExecutor()` and `'time'` as the clock, like `purchaseLedger()` (`scm_cookieconsent.php:2227`).
- `renderBannerAndEcommerce()` (`scm_cookieconsent.php:1398`): after `$cfg` and `$categories` are known it builds `$texts` (`$cfg['TXT_' . $key]` for `getTextKeys()`) and the category list (`id_category`, `is_required`, `name`, `description`), calls `ScmBannerFingerprint::of`, then `bannerVersionStore()->remember(version, shopId, langId, canonicalJson)`, and assigns `scm_banner_version` and `scm_record_url = $this->context->link->getModuleLink($this->name, 'consentrecord')`. When anything throws it logs once (`PrestaShopLogger::addLog('scm_cookieconsent: banner version failed (<class>)', 3)`, the `claimPurchase` pattern at `scm_cookieconsent.php:2205`) and assigns an empty version: the banner then sends nothing.
- `hookDisplayHeader()` (`scm_cookieconsent.php:1290`) calls `purgeConsentRecordsWhenDue()` first thing:
  1. `ScmConsentRecordStore::purgeIsDue(Configuration::get(LAST_PURGE), time())` false -> return;
  2. write `LAST_PURGE = date(now)` BEFORE deleting, so a parallel request skips;
  3. `purgeExpired(shopId, retention)`, where an unreadable or out-of-range retention falls back to 24;
  4. catch `Exception`, log once (`consent purge failed (<class>)`, severity 3), never break the page.
- Admin and storefront rendering never depend on the purge result.

### C5. Endpoint `consentrecord`

Pattern: `controllers/front/paymentstatus.php` (`$ajax = true`, checks before `parent::init()`, `sendJson()` with `die`, `JSON_HEX_*` flags, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `Content-Type: application/json`). No `Access-Control-*` header is ever sent.

**Request:** `POST`, `Content-Type: application/json`, a body like `{"consent_id":"<32 hex, optional>","action":"accept_all|reject_optional|save_selection","granted":[3,4],"banner_version":"<16 hex>"}`.

**`granted` and the valid keys (decision):** an array of `id_category` integers of the categories the visitor switched on that are optional (`is_required = 0`). Required categories are never sent: they are always granted and the spec's "each category key with granted or denied" is met because the denied keys are the optional keys of the banner version minus `granted` (the version row lists every category with its required flag, so nothing is lost). Server whitelist = `SELECT id_category FROM ps_scm_cookie_categories WHERE active = 1 AND is_required = 0` (the live table, as the spec says "whitelisted against the categories table"). An id that is required, inactive, deleted or unknown gives 400. Rejected: also accepting required ids (the JS would have to filter nothing, but a forged "required denied" or a duplicate meaning would then need extra rules); rejected: checking against the version row only (the spec names the categories table).

**Check order, first failing check answers, nothing is stored on any rejection:**

| # | Check | Where | HTTP | Body | Extra header |
|---|---|---|---|---|---|
| 1 | method is POST | before `parent::init()` | 405 | `{"status":"error"}` | `Allow: POST` |
| 2 | `ScmSameOriginPolicy::isAllowed(HTTP_ORIGIN, HTTP_REFERER)` | before `parent::init()` | 403 | `{"status":"error"}` | |
| 3 | `ScmConsentRecordRequest::isJsonContentType($_SERVER['CONTENT_TYPE'])` | before `parent::init()` | 415 | `{"status":"error"}` | |
| 4 | body length at most 2048 bytes: `CONTENT_LENGTH` above 2048 is refused without reading, else read at most 2049 bytes of `php://input` | before `parent::init()` | 413 | `{"status":"error"}` | |
| 5 | `ScmConsentRecordRequest::parse()` | before `parent::init()` | 400 | `{"status":"error"}` | |
| 6 | rate limit: client key from `$_SERVER['REMOTE_ADDR']` only, then `allow()` | `postProcess()` | 429 | `{"status":"error"}` | `Retry-After: 60` |
| 7 | every `grantedKeys()` id is in the whitelist, and `bannerVersionStore()->exists(version, shopId)` | `postProcess()` | 400 | `{"status":"error"}` | |
| 8 | `insert()` with `consent_id` or a new `ScmConsentRecordStore::newConsentId()` | `postProcess()` | 200 | `{"status":"ok","consent_id":"<32 hex>"}` | |

- Checks 1-5 run before `parent::init()` and touch no table (a bad request costs no query and creates no rate row). The rate row is created at check 6, so a 400 from check 7 does count against the limit; that is intended (it stops probing).
- `REMOTE_ADDR` only, never `X-Forwarded-For` (spoofable; with it a client could dodge the per-client limit). Behind a proxy all visitors would share one bucket: see "Questions".
- A well-formed `consent_id` that the server never issued is accepted and recorded. Rejected: requiring an earlier record (an admin deletion or the purge would leave a visitor's browser with an ID the server refuses forever).
- A database failure in steps 6-8 answers 503 `{"status":"error"}` and logs nothing per request (a public endpoint must not fill `ps_log`, the 2.2.0 red-team decision 2 in the payment-status design).
- 200 always carries `consent_id`: the echoed one, or the new one.
- Wrong HTTP method includes HEAD, PUT, OPTIONS: all 405.

### C6. Banner front end

**Template** (`cookie_banner.tpl`): `#scm-cookie-banner` gets `data-record-url="{$scm_record_url|escape:'html':'UTF-8'}"` and `data-banner-version="{$scm_banner_version|escape:'html':'UTF-8'}"` (an empty version means "do not send"). Inside `#scm-screen-settings`, after `#scm-settings-desc`:

```html
<div id="scm-consent-id-block" class="scm-consent-id-block" hidden>
  <p id="scm-consent-id" class="scm-consent-id" data-label="{l s='Identyfikator zgody:' mod='scm_cookieconsent'}"></p>
  <p id="scm-consent-id-note" class="scm-consent-id-note">{l s='Podaj ten identyfikator, jeśli chcesz zapytać o swoją zgodę.' mod='scm_cookieconsent'}</p>
</div>
```

The label and note are `{l s=}` strings with Polish source text, like the existing `{l s='Kategorie plików cookie'}` (`cookie_banner.tpl:87`). Rejected: new `TXT_*` text settings (17 keys today, `getTextKeys()` at `scm_cookieconsent.php:212`; new ones would need admin fields, an upgrade and would change every fingerprint).

**`scm_cookieconsent.js` behaviour (contract for the JS unit tests):**
- Constants: `CONSENT_ID_KEY = '__id'`, `ID_PATTERN = /^[0-9a-f]{32}$/`, `VERSION_PATTERN = /^[0-9a-f]{16}$/`.
- `finalizeConsent(store, action)` (`scm_cookieconsent.js:449`) gets the action. Callers: accept all (both buttons) `accept_all`; reject (both buttons) `reject_optional`; "Zapisz wybór" `save_selection`; closing the banner with no stored choice (`dismissBanner`, line 474) `reject_optional`; the footer link, the round button and `SCM_Consent.reopen` only open the banner, so a change made there is saved through one of the buttons above (the spec's "later change" is `save_selection`).
- Order inside `finalizeConsent`: copy a valid stored `__id` onto the new store, `writeConsentStore`, `pushConsentUpdate`, `purgeRejectedCookies`, `hideBanner(true)`, and only then queue the record. Nothing in the record path can throw into the caller (the whole send is in a `try/catch` that swallows by design: a failed record is not an error for the visitor).
- The body: `{"action": <action>, "granted": [<id>, ...], "banner_version": <data attribute>}` with `consent_id` added only when the store has a valid `__id`. `granted` = ids of the non-required categories whose value in the saved store is true, ascending, numbers not strings. No record is sent when `data-record-url` is missing or `data-banner-version` does not match the pattern.
- Transport: `fetch(url, {method: 'POST', keepalive: true, credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)})`; when `window.fetch` is not a function, `XMLHttpRequest` `open('POST', url, true)`, header `Content-Type: application/json`, `send(JSON.stringify(body))`, `withCredentials` left at its default.
- At most one request in flight. Records saved meanwhile wait in a FIFO queue (at most 10; the oldest is dropped when it is full) and each is sent once the previous one settles, with the ID known by then. Reason: two rapid choices must not obtain two different IDs.
- Answer: HTTP 200 and JSON `{"status":"ok","consent_id":"<32 hex>"}` -> `storeConsentId(id)`: re-read the store, set `__id`, write cookie and localStorage with the same `__ts` (a new function; `writeConsentStore` restamps `__ts` at line 122 and must not be used here). Any other answer (429, 403, 400, 5xx, network error, bad JSON, wrong `consent_id` format) is ignored: no UI, no console output, no change to the choice, the banner already closed. The failed item is dropped, not retried.
- Settings screen: `#scm-consent-id-block` is shown, and `#scm-consent-id` text is `data-label + ' ' + id` (so exactly `Identyfikator zgody: <32 hex>`), only when the stored value has a valid `__id`; otherwise the block has the `hidden` attribute. It is refreshed in `showBanner`, `setScreen` and after `storeConsentId`.
- Backward compatible: a stored value without `__id` is valid (`isStoreComplete` only checks category ids, `scm_cookieconsent.js:110-118`) and sends no `consent_id`. The head bootstrap reads only category ids (`gcm_bootstrap.src.js:22-30` parses the value, nothing reads `__id`).
- `SCM_Consent.status()` gains `consentId`: the valid `__id` or `null` (lets tests and support read it without parsing the cookie).

### C7. Admin tab "Rejestr zgód"

Tab link: `<a href="{$scm_form_action}&scm_tab=records" data-scm-tab="records">` with the text "Rejestr zgód" (same markup pattern as the conversions tab, `configure.tpl:49`); the active panel is `<div id="scm-records-tab">`. Routing in `getContent()`: `Tools::getValue('scm_tab', 'settings')` equal to `records`.

**Token:** a hidden field `scm_records_token` with `Tools::getAdminTokenLite('AdminModules')` in every records form and in the export link. The module checks it itself with `hash_equals` (decision: the page `token` is checked by the core only on some PrestaShop versions, so the module does not rely on it). All records actions also need `canConfigure()` (`scm_cookieconsent.php:748`).

**Retention** (POST form `#scm-retention-form`): input `name="SCM_COOKIE_CONSENT_RETENTION_MONTHS"` `id="scm-consent-retention"` `type="number"` (the server still validates), submit `name="submitScmConsentRetention"`. Runs only when `requestIsPost()` (same guard as `saveConversions`, `scm_cookieconsent.php:726`; a GET with the parameters changes nothing). Valid: `ScmConsentRecordStore::isValidRetention`. Errors, exact text, nothing saved:
`Okres przechowywania zgód musi być liczbą całkowitą od 13 do 72 miesięcy. Nic nie zostało zapisane.`
Success: `Okres przechowywania zgód został zapisany.`

**Lookup** (GET form `#scm-records-lookup-form`, hidden inputs `controller=AdminModules`, `configure=scm_cookieconsent`, `token=<admin token>`, `scm_tab=records`, `scm_records_token`): `name="scm_record_lookup"` `id="scm-records-lookup-id"`, submit `#scm-records-lookup-submit`. An ID that does not match 32 lowercase hex shows the error `Identyfikator zgody to 32 znaki szesnastkowe (0-9, a-f).`. A valid ID with no rows shows `<p id="scm-records-empty">Brak zapisów dla tego identyfikatora.</p>`. Rows: `<table id="scm-records-result">`, one `tr.scm-record-row` per record in `findByConsentId` order, cells `td.scm-record-time` (`recorded_at`), `td.scm-record-action` (the enum value), `td.scm-record-categories`, `td.scm-record-version` (a link `a.scm-banner-version-link` with the 16 hex and `href` `...&scm_tab=records&scm_banner_version=<hex>&scm_records_token=<token>`). Categories cell text: `Zgoda: 3, 4 | Odmowa: 2, 5`, where Odmowa = the optional ids of that banner version (from its `texts_json`, `required = false`) minus `granted`; an empty list is `—`; when the version row is missing only `Zgoda: ...` is shown.

**Texts of a fingerprint:** `scm_banner_version=<16 hex>` (GET, token required) renders `<section id="scm-banner-texts">` with, per stored language, the language name, the banner texts and each category's name and description, all HTML-escaped plain text (never raw `texts_json`). An unknown version shows `Nie znaleziono tej wersji baneru.`.

**Export** (GET form `#scm-records-export-form`): `name="scm_export_from"` `id="scm-export-from"` and `name="scm_export_to"` `id="scm-export-to"` (`type="date"`, `Y-m-d`), hidden `scm_records_export=1` and `scm_records_token`, plus the same hidden controller/token inputs as the lookup, submit `#scm-records-export-submit`. Success: the module clears every output buffer, sends and exits:
- `Content-Type: text/csv; charset=utf-8`
- `Content-Disposition: attachment; filename="scm-consent-records-<from>-<to>.csv"` (for example `scm-consent-records-2026-11-01-2026-11-30.csv`)
- `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`
- body `ScmConsentCsv::render(listBetween(...))`.

Failure (bad format, `from > to`, more than 366 days inclusive, missing or wrong token) renders the admin page with the error and no CSV. Error texts: `Zakres eksportu musi mieć format RRRR-MM-DD i obejmować najwyżej 366 dni.` and `Nieprawidłowy token. Odśwież stronę i spróbuj ponownie.`

**Delete** (POST form `#scm-records-delete-form`): `name="scm_record_delete_id"` `id="scm-records-delete-id"`, hidden `scm_records_token`, submit `name="submitScmDeleteConsentRecords"` `id="scm-records-delete-submit"`, and `onsubmit="return confirm(...)"` with exactly:
`Usunąć wszystkie zapisy tego identyfikatora zgody? Tej operacji nie można cofnąć.`
It deletes only when `requestIsPost()` AND `Tools::isSubmit('submitScmDeleteConsentRecords')` AND `canConfigure()` AND the token is valid AND the ID matches 32 lowercase hex. A GET with the same parameters and a valid token deletes nothing (this is the pre-existing GET-save weakness of task 4.1 of `add-ads-checkout-conversion`: `Tools::isSubmit` also reads GET, `scm_cookieconsent.php:721-731`, so the POST guard is explicit). Messages: `Usunięto zapisy zgody: <n>.` (`displayConfirmation`), and for a bad ID the lookup error above. The deletion is not logged with the ID.

### C8. Default category texts (D8, new installs only)

Only the `description` strings of the analytics (position 3) and marketing (position 4) entries of `getDefaultCategoryData()` change (`scm_cookieconsent.php:350`). Names stay, so `reseedDefaults()` (matches by name in any language, `scm_cookieconsent.php:469`) still sees them as present. No existing spec or test asserts these strings (searched `tests/`).

| Category | lang | description |
|---|---|---|
| analytics | pl | Pomagają zrozumieć, jak użytkownicy korzystają ze sklepu, abyśmy mogli go ulepszać. Dostawcy: Google Analytics 4 i Microsoft Clarity. Dane mogą być przekazywane do USA na podstawie unijno-amerykańskich ram ochrony danych osobowych (EU-US Data Privacy Framework). |
| analytics | en | Help us understand how visitors use the store so we can improve it. Providers: Google Analytics 4 and Microsoft Clarity. Data may be transferred to the USA under the EU-US Data Privacy Framework. |
| analytics | de | Helfen uns zu verstehen, wie Besucher den Shop nutzen, damit wir ihn verbessern können. Anbieter: Google Analytics 4 und Microsoft Clarity. Daten können auf Grundlage des EU-US Data Privacy Framework in die USA übermittelt werden. |
| analytics | fr | Nous aident à comprendre comment les visiteurs utilisent la boutique afin de l'améliorer. Prestataires : Google Analytics 4 et Microsoft Clarity. Les données peuvent être transférées vers les États-Unis au titre du cadre de protection des données UE-États-Unis (EU-US Data Privacy Framework). |
| marketing | pl | Służą do wyświetlania spersonalizowanych reklam i mierzenia ich skuteczności. Dostawcy: Google Ads i Meta Pixel. Dane mogą być przekazywane do USA na podstawie unijno-amerykańskich ram ochrony danych osobowych (EU-US Data Privacy Framework). |
| marketing | en | Used to display personalised ads and measure their effectiveness. Providers: Google Ads and Meta Pixel. Data may be transferred to the USA under the EU-US Data Privacy Framework. |
| marketing | de | Dienen der Anzeige personalisierter Werbung und der Messung ihrer Wirksamkeit. Anbieter: Google Ads und Meta Pixel. Daten können auf Grundlage des EU-US Data Privacy Framework in die USA übermittelt werden. |
| marketing | fr | Servent à afficher des publicités personnalisées et à mesurer leur efficacité. Prestataires : Google Ads et Meta Pixel. Les données peuvent être transférées vers les États-Unis au titre du cadre de protection des données UE-États-Unis (EU-US Data Privacy Framework). |

The marketing provider list is cut to the integrations this module has (Google Ads, Meta Pixel; `configKeys()` at `scm_cookieconsent.php:561`) instead of the old "Meta, TikTok, Pinterest, Microsoft Ads", so the Data Privacy Framework sentence is not claimed for providers the shop does not run. See "Questions" (a legal wording the owner must confirm). The upgrade does not touch `ps_scm_cookie_categories(_lang)`.

### C9. Upgrade 2.3.0 and version pins

- `upgrade/upgrade-2.3.0.php`, CRLF, function `upgrade_module_2_3_0($module)`, header like `upgrade-2.2.0.php` (the same `defined('_PS_VERSION_')` guard):
  1. execute each statement of `Scm_Cookieconsent::consentTablesSql()` (all `IF NOT EXISTS`; existing rows stay);
  2. `if (!Configuration::getIdByName(Scm_Cookieconsent::CONSENT_RETENTION_MONTHS_KEY)) { Configuration::updateValue(key, 24); }` (not `hasKey()`, same reason as `upgrade-2.2.0.php:21-23`);
  3. nothing else: no hook (`displayHeader` is registered since 1.x), no change to categories or texts, no `LAST_PURGE` or daily key (both are created on first use);
  4. returns true only when all three tables exist.
- `install()` adds `createConsentTables()` and the retention default (`installConfig()` `defaults` entry `'CONSENT_RETENTION_MONTHS' => 24`); `seedDefaults()` uses the C8 texts.
- `$this->version = '2.3.0'` (`scm_cookieconsent.php:89`).
- Version pins that move from `2.2.0` to `2.3.0`, in a separate test commit that says why (contract section "Admin" of the 2.2.0 design did the same):
  - `tests/e2e/specs/01-upgrade.spec.js`: line 22 `HEAD_VERSION`; line 5-7 header comment (add the 2.3.0 step); titles at 139, 185, 223, 271 that say "(2.2.0)" or "ends at 2.2.0"; the literals `'2.2.0'` at 231, 261, 279. The list `SETTINGS_ADDED_BY_2_2_0` (line 183) is used by the "changes no other setting" tests at 185-197 and 271-290: add `SETTINGS_ADDED_BY_2_3_0 = ['SCM_COOKIE_CONSENT_RETENTION_MONTHS']` to the excluded keys there, because the 2.3.0 step also creates that key on older stores.
  - `tests/e2e/specs/09-payment-guard.spec.js`: lines 425 and 443.
  - `tests/e2e/specs/10-purchase-ledger.spec.js`: line 595.
  - `tests/e2e/specs/12-ads-payment-complete-conversion.spec.js`: line 183 (the test title at 182 says "2.2.0" too).
  - The commented "Red until 2.1.0" lines in 11 and 12 are history, no change.
  - JS `SCM_Consent.version` (`scm_cookieconsent.js` `version: '1.9.0'`) is not the module version and stays.

### C10. e2e rules (stack `scmcc-guard`, port 8097)

- `tests/e2e/specs/helpers.js` gets two helpers (a tester change, in the tests commit): `clearConsentRateLimits()` = `sql('DELETE FROM ps_scm_cookie_rate')`, and `clearConsentRecords()` = `sql('DELETE FROM ps_scm_cookie_consent_record')`.
- `13-consent-records.spec.js` calls both in `beforeEach`, and in `beforeAll` runs the fresh install used by `09-payment-guard.spec.js:422-424` (`stack('uninstall'); stack('sync'); stack('install')`), so the tables, the category ids 1-5 and the D8 texts are the fresh-install ones whatever ran before.
- Every raw request goes through `page.request` (Playwright sends no `Origin` or `Referer` there, so a valid call adds `Origin: <baseURL>` itself; the "missing" case sends neither). The endpoint URL and the version are read from `#scm-cookie-banner` (`data-record-url`, `data-banner-version`), never hard-coded.
- Records are asserted per consent ID read with `SCM_Consent.status().consentId` or the stored cookie, polled with `expect.poll` (the send is asynchronous). Row counts of the whole table are only asserted after `clearConsentRecords()` in the same test.
- Window-sensitive tests (the 10/min, 600/min and rotation tests) first wait until the database clock's second is below 50 (`SELECT SECOND(NOW())`), so a minute boundary cannot split the burst.
- The global-limit test inserts `('*', <current window start>, 600)` with SQL, where the window start is `UNIX_TIMESTAMP() - UNIX_TIMESTAMP() % 60` from the database, then posts once and expects 429.
- Rotation: record `bucket_key` after one post; `UPDATE ps_configuration SET value='2000-01-01' WHERE name='SCM_COOKIE_RATE_KEY_DAY'`; post again; the new client `bucket_key` differs, the day is today again, and the key differs from the old one.
- **Existing specs and the limiter:** every spec that makes a banner choice now sends one record. Any spec that makes more than 10 choices in one minute from this IP (all use the same address) can receive 429 on the 11th. That is harmless: the banner never waits and shows nothing (spec "Saving a choice never waits for the record"). No test may depend on a record being stored or on a 429 not happening outside spec 13. Spec 13 clears the limiter before each test, so earlier specs cannot affect it.
- Tracking assertions in older specs match tracking hosts only (`helpers.js:117`), so a same-origin POST to `consentrecord` does not trip them. If any spec asserts "no request at all" after a choice, the tester reports it to the leader rather than editing that spec.
- Time: a purge test that inserts old rows uses `DATE_SUB(NOW(), INTERVAL 25 MONTH)` and a fresh row `NOW()`.
- Purge trigger (deterministic): insert 2500 rows 25 months old (three batches) and 5 new ones, `UPDATE`/insert `SCM_COOKIE_CONSENT_LAST_PURGE` to `2000-01-01 00:00:00` (the helper pattern `setConfig` of spec 12 creates the row when missing), load one storefront page, then poll: the old rows are gone, the new ones stay, `LAST_PURGE` is within one minute of now. A second part inserts another old row, loads another page, and the row stays (the hourly guard).

### C11. Test map

PHPUnit files are in `tests/php/`, new classes are `require_once`d in `tests/php/bootstrap.php`, and the new fakes (`FakeRowsSqlExecutor implements ScmSqlRowsExecutor`, `FakeSettings implements ScmSettings`) live in `tests/php/support/` (not named `FakeSqlExecutor`, that class is declared inside `ScmPurchaseLedgerTest.php`).

| Source | Covered by |
|---|---|
| Task 1.1 record store: insert | `ScmConsentRecordStoreTest::testInsertWritesOnlyTheSixContractedColumns`, `...SortsGrantedNumericallyAndJoinsWithCommas`, `...InsertRejectsBadInputBeforeAnySql` (bad ID, action, version, duplicate or non-positive key), `...InsertThrowsWhenTheStatementFails` |
| 1.1 lookup | `ScmConsentRecordStoreTest::testFindByConsentIdFiltersByIdAndShopAndOrdersByTime`, `...ReturnsAnEmptyListWhenNoneMatch` |
| 1.1 list by date range | `ScmConsentRecordStoreTest::testListBetweenUsesInclusiveDayBounds`, `...RejectsMoreThan366DaysAndReversedOrMalformedDates`, `...Allows366DaysInclusive` |
| 1.1 delete | `ScmConsentRecordStoreTest::testDeleteByConsentIdReturnsTheAffectedRowCount`, `...DeleteOnlyTouchesTheGivenShopAndId` |
| 1.1 purge in batches | `ScmConsentRecordStoreTest::testPurgeExpiredDeletesInBatchesOf1000UntilAShortBatch`, `...StopsAfter20Batches`, `...UsesTheCutoffOfNMonthsBeforeTheClock`, `...RejectsRetentionOutsideThe13To72Range`; `testPurgeIsDueOnlyAfterAnHour`, `testIsValidRetentionTable`; `testNewConsentIdIs32HexAndDiffersEachTime` |
| 1.1 fingerprint | `ScmBannerFingerprintTest::testCanonicalJsonHasTheContractedShapeAndFieldOrder` (the literal string of C2), `...IsStableWhateverTheInputOrder`, `...IsSixteenLowercaseHexOfTheSha256`, `...ChangesOnAnyTextOrCategoryEdit` (data provider: a text, a name, a description, the required flag, a added and a removed category) |
| 1.1 texts stored once | `ScmBannerVersionStoreTest::testRememberInsertsOnlyWhenTheFingerprintIsNewForTheShopAndLanguage`, `...ExistsAndTextsForReadByVersionAndShop`, `...RejectsABadVersion` |
| 1.1 rate limiter | `ScmRateLimiterTest::testTheTenthHitInAWindowIsAllowedAndTheEleventhRefused`, `...TheGlobalRowAllows600AndRefuses601`, `...AClientOverTheLimitDoesNotTouchTheGlobalRow`, `...AWindowEndsAfterSixtySeconds` (fake clock moves 59 s then 60 s), `...DeletesRowsOfEndedWindowsFirst`, `...RejectsAMalformedClientKey`, `...ThrowsWhenAStatementFails` |
| 1.1 client key and daily rotation | `ScmClientKeyTest::testKeyIs32HexAndDependsOnAddressAndDailyKey`, `...EmptyDailyKeyThrows`; `ScmDailyRateKeyTest::testCreatesAKeyAndTheDayWhenMissing`, `...KeepsTheKeyOnTheSameDay`, `...ReplacesTheKeyWhenTheDayChanges`, `...ReplacesAMalformedKey`, `...WritesTheKeyBeforeTheDay` |
| 1.1 CSV guard | `ScmConsentCsvTest::testCellPrefixesAnApostropheForEqualsPlusMinusAt`, `...StripsTabAndCarriageReturnBeforeTheCheck`, `...LeavesOtherCellsUnchanged`, `...RenderHasTheHeaderRowAndCrLfLines`, `...RenderQuotesCommasQuotesAndLineFeeds` |
| 1.1 (security, new) | `ScmSameOriginPolicyTest::testAllowsOwnOriginAndOwnRefererOnly` (data provider: own host, other host, `null`, empty, `javascript:`, userinfo, port mismatch, Origin present and foreign with a good Referer, no header at all); `ScmConsentRecordRequestTest::testParseAcceptsTheContractedShape`, `...RejectsExtraMissingOrNullFields`, `...RejectsBadTypesActionsAndPatterns`, `...RejectsGrantedThatIsNotAnIntegerList`, `...RejectsMoreThan20OrDuplicateKeys`, `...RejectsABodyOver2048Bytes`, `...IsJsonContentType` |
| 1.2 JS unit (`tests/unit/consent-record.test.js`, loads `scm_cookieconsent.js` through `loadStorefront({files: [...]})` with a banner DOM and fake `fetch`) | |
| - each save sends one record with the right action and granted keys | `accept all sends accept_all with every optional id`, `reject optional sends reject_optional with an empty list`, `save selection sends only the switched-on ids ascending`, `closing the banner without a choice sends reject_optional`, `required categories are never in granted` |
| - the issued ID is stored and sent back | `the first record has no consent_id and the answer's ID is stored in __id without changing __ts`, `the second record sends the stored ID`, `a store without __id keeps working`, `a malformed consent_id in the answer is ignored`, `two quick choices are sent one after the other with the ID of the first answer` |
| - a failed send does not block or change the choice | `a network error`, `HTTP 429`, `HTTP 403`, `a throwing fetch`, `a missing fetch falls back to XMLHttpRequest with the same body` each: banner hidden, store written, consent update pushed, no throw, nothing in the DOM; `no request when data-banner-version is empty or data-record-url is missing`; `fetch is called with POST, keepalive, same-origin and the JSON content type` |
| - the ID is shown only after a choice | `the settings screen hides the ID block before a choice`, `shows "Identyfikator zgody: <ID>" after the answer arrives`, `shows the stored ID for a returning visitor`, `status().consentId` |
| - drift of the minified build | `the minified build contains data-record-url and __id` (reads `views/js/scm_cookieconsent.min.js`) |
| 1.3 e2e `13-consent-records.spec.js` | |
| - accept, reject, selection, footer change each store a row, no IP or user agent | `accept all stores an accept_all row`, `reject optional stores reject_optional with every optional category denied`, `save selection stores the chosen ids`, `a later change from the footer adds a second row under the same ID and leaves the first`, `the stored row has only the six contracted columns and no address, agent or URL` (checks `SHOW COLUMNS` and that the row text has no `127.`, `172.`, `Mozilla`, `Chrome`, `localhost`) |
| - endpoint codes | `GET gives 405 with Allow: POST`, `a foreign Origin gives 403`, `no Origin and no Referer gives 403`, `a foreign Origin with an own Referer gives 403`, `a text/plain body gives 415`, `a 3000-byte body gives 413`, `bad JSON, an extra key and a missing key give 400`, `an unknown category key gives 400`, `a required or inactive category key gives 400`, `an unknown action gives 400`, `an unknown banner_version gives 400`, `the 11th valid post in a minute gives 429 with Retry-After`, `the global row at 600 gives 429`, `each rejection stores nothing`, `the checks before the rate limit create no rate row`, `the 200 body is {status:ok, consent_id} and the headers are no-store and noindex` |
| - daily key | `the client key changes after the daily rotation` |
| - banner version and fingerprint | `the banner carries a 16-hex data-banner-version and the record URL`, `editing a category description changes the fingerprint and both versions are stored` (SQL edit of `ps_scm_cookie_categories_lang`, restored after), `the admin shows the texts of both fingerprints` |
| - settings screen | `the settings screen shows no ID before the first choice`, `shows Identyfikator zgody: <ID> and the note after a choice and after a reload` |
| - never waits | `a refused record (route aborted, then 429) still closes the banner, stores the choice and shows no error` (no `pageerror`) |
| - admin | `lookup by consent ID lists every record with time, action, categories and version`, `an unknown or malformed ID shows the message`, `export returns text/csv with the filename pattern and one row per record of the range`, `export neutralises = + - @ cells and strips tab and CR` (rows inserted by SQL with such values in `granted` and `banner_version`), `export refuses more than 366 days and a bad or missing token`, `the 366-day inclusive range is allowed`, `delete asks confirm() with the contracted text and removes only that ID`, `a GET with a valid token deletes nothing`, `a POST with a wrong token deletes nothing`, `the retention form saves 36`, `retention 6, 73, 24.5 and empty show the Polish range message and keep the value`, `a GET with the retention parameters changes nothing` |
| - purge | `the purge removes expired records in batches and keeps newer ones`, `the purge runs at most once an hour` |
| - install and default texts (D8) | `a fresh install creates the three tables, the retention 24 and the new analytics and marketing texts in every seeded language`, `uninstall drops the tables and deletes the four keys` (run last in the file, then reinstall) |
| 1.4 e2e `01-upgrade.spec.js` (new tests at the end, after the version-pin commit) | |
| - chain ends at 2.3.0 | `Store upgraded from 2.2.0: the chain ends at 2.3.0, the three tables exist and retention is 24` (the arrange step drops the three tables and the retention key, sets `ps_module.version` to 2.2.0) |
| - created only when missing | `Upgrade from 2.2.0 keeps existing records, banner versions, rate rows and a retention of 36` (rows inserted before, version reset to 2.2.0, upgrade, rows and `36` unchanged); `the 2.3.0 step is idempotent` |
| - texts unchanged | `Upgrade to 2.3.0 leaves categories, category texts and banner texts identical` (the `consentSettingsDump()` of `01-upgrade.spec.js:45` before and after; the dump already holds the categories and their `_lang` rows) and the old `Upgrade from 1.9.0 through 2.0.0 ...` test keeps passing |
| 2.2 endpoint review | not a test: the reviewer verdict is recorded in the tasks |
| Spec scenarios | one line each: First choice, Later change, No personal data, Text edited, Foreign origin, Unknown category or action, Flood from one client, Wrong method, Old record purged, Retention out of range, Lookup by consent ID, Export, Delete on request, Returning visitor opens settings, First visit, Record endpoint unavailable: all are the e2e rows above with the same names; the JS unit rows add the first-choice, first-visit and endpoint-unavailable scenarios at unit level |

### C12. Decisions recorded (one line each)

1. D5 is corrected (fetch with keepalive, XHR fallback, not sendBeacon): the response carries the ID.
2. Fixed 60-second windows, every attempt counts, global row only touched by allowed clients: simplest atomic form with one upsert and one read.
3. Rate check after the cheap shape checks, before any database read: garbage is cheap to refuse, valid-looking floods are counted before they cost queries.
4. Content type 415, size 413, shape 400: distinct codes help the tests and support, the body stays generic.
5. Required categories are not sent: denied keys are derived from the banner version, so the record stays small and cannot claim a required category was denied.
6. Category whitelist = live `ps_scm_cookie_categories` (active, optional), per the spec text.
7. Unissued but well-formed consent IDs are accepted: no registry means no stranded browsers.
8. `REMOTE_ADDR` only for the client key.
9. A separate interface `ScmSqlRowsExecutor` instead of growing `ScmSqlExecutor`: the frozen 2.2.0 test fake keeps working.
10. The token for records actions is checked by the module with `hash_equals`; export and lookup are GET and need it too (they expose consent IDs).
11. Label and note use `{l s=}`, not new text settings: no admin fields, no upgrade, no fingerprint churn.
12. `LAST_PURGE`, daily key and its day are created on first use, not by install or upgrade: fewer rows in the upgrade, and "missing" has one meaning (due, rotate).
13. e2e starts spec 13 from a fresh install: the D8 texts and category ids 1-5 are then known (a store upgraded by spec 01 or 09 has the old texts).

### C13. Questions for the leader (not decided here)

1. **Behind a proxy or CDN?** The limiter uses `REMOTE_ADDR` only. If the live shop sits behind a reverse proxy or Cloudflare, every visitor would share one client bucket (10 records a minute for the whole shop) unless the proxy forwards the real address into `REMOTE_ADDR` (for example Apache `mod_remoteip`, nginx `real_ip`). Is that the case? If it is, the owner must set that up before deploy; the code stays as is.
2. **Marketing default text (legal wording, the owner's call).** I cut the provider list to "Google Ads i Meta Pixel" and attached the Data Privacy Framework sentence to it. D8 only says Google Ads. The old list also named TikTok, Pinterest and Microsoft Ads, which this module does not integrate (`configKeys()`), and the DPF sentence may not be true for every provider. The category names still say "(Google Ads, Meta, TikTok)" and are not changed (they would break `reseedDefaults()` matching). Should the names be left alone, and does the owner accept the wording?
3. **PHP minimum.** Your brief said 7.2+; the README says 7.1+. I used 7.1 syntax. Tell me if you want 7.2 features.
4. **Clock and time zone.** Records use PHP `date()` like the rest of the module; the purge test uses MySQL `NOW()` for old rows. They agree on the e2e stack only if PHP and MySQL share a time zone. The implementer checks `SELECT NOW()` against `date()` on the stack; if they differ, the contract needs one of them as the reference.

**Leader answers (2026-11-21):**
1. **Proxy:** `REMOTE_ADDR` stays the only client key, because forwarded headers can be spoofed. The README tells the merchant to forward the real address (`mod_remoteip` / nginx `real_ip`) when the shop is behind a proxy or CDN. The owner has been asked about the live setup; the answer does not change the code. **Superseded 2026-11-22 by C14:** the owner confirmed the live shop is behind Cloudflare.
2. **Marketing text:** accepted as written in C8. New installs only; category names stay unchanged.
3. **PHP:** 7.1 syntax, as in the README.
4. **Clock:** the implementer compares `date()` with `SELECT NOW()` on the stack and reports the result. If they differ, the e2e purge test computes `recorded_at` from the PHP clock (a SQL value written by the test from `SELECT NOW()` offsets is not used).

**Amendments from the class review (leader, 2026-11-21):**
- `ScmClientKey::of()` cuts an IPv6 address to its /64 prefix before the HMAC. One IPv6 host owns a whole /64, so without the cut it could get unlimited client keys. IPv4 is used whole.
- `ScmPrestaShopSqlExecutor`:
  - `fetchRow` bypasses the PrestaShop query cache (`getRow($sql, false)`) and returns null for no row;
  - `fetchAll` uses `executeS($sql, true, false)` and throws `RuntimeException` when the query fails;
  - `quote()` uses `pSQL($value, true)`, so text containing `<` survives in `texts_json`.

  These also apply to the purchase ledger, so the full e2e run (specs 09, 10 and 12) covers them.
- `ScmPrestaShopSettings::set()` throws `RuntimeException` when the write fails, so the limiter never fails open on a silent write error.
- `ScmBannerFingerprint::canonicalJson()` throws `RuntimeException` when `json_encode` fails (for example invalid UTF-8).
- `ScmBannerVersionStore::exists()` sends no `LIMIT` of its own; `Db::getRow` adds one.

### C14. Cloudflare client address (leader, 2026-11-22)

The owner confirmed the live shop runs behind Cloudflare. Without a change, `REMOTE_ADDR` is a Cloudflare edge address, so many visitors share one client bucket and real records get 429. The hosting may or may not restore the visitor address (`mod_remoteip`); the module must work either way, with no merchant setting.

**Class** `classes/ScmClientAddress.php`: `final`, PHP 7.1 syntax, LF, the same file header as the other classes, `require_once` in `scm_cookieconsent.php` next to `ScmClientKey`.
- `const CLOUDFLARE_RANGES`: the 15 IPv4 and 7 IPv6 ranges published at `https://www.cloudflare.com/ips-v4` and `https://www.cloudflare.com/ips-v6` (fetched 2026-11-22), as `'addr/prefix'` strings, with a comment naming the source and the date.
- `__construct(array $trustedRanges)`: every item must be a string `addr/prefix` with a valid IPv4 (prefix 0-32) or IPv6 (prefix 0-128) address; otherwise `InvalidArgumentException`.
- `static cloudflare()`: `new self(self::CLOUDFLARE_RANGES)`.
- `isTrusted($remoteAddr)`: bool. True only when `$remoteAddr` is a string valid IP inside one trusted range of the same family. An IPv4-mapped IPv6 address (`::ffff:a.b.c.d`) is matched as its IPv4 address. Anything else (null, `''`, garbage, an address with a port) is false.
- `resolve($remoteAddr, $connectingIp)`: string. Returns `$connectingIp` exactly as given when `isTrusted($remoteAddr)` and `$connectingIp` is a string that passes `filter_var(..., FILTER_VALIDATE_IP)` unchanged (no trimming, so `'1.2.3.4, 5.6.7.8'`, `' 1.2.3.4'` and `''` fail). Otherwise returns `(string) $remoteAddr` (null gives `''`).

**Module:** `Scm_Cookieconsent::clientAddress()` returns `ScmClientAddress::cloudflare()`.

**Endpoint (C5 check 6):** the client key is `ScmClientKey::of($module->clientAddress()->resolve($_SERVER['REMOTE_ADDR'], $_SERVER['HTTP_CF_CONNECTING_IP']))`, both read through `serverValue()` (non-strings are null). `X-Forwarded-For` is still never read.

**Why this is safe:** the header is believed only from a Cloudflare edge address, and Cloudflare overwrites any `CF-Connecting-IP` a visitor sends through the shop's own zone. One gap remains (reviewer, 2026-11-22): a Cloudflare Worker on another account can set the header when it fetches the origin by its IP, so someone who knows the origin IP can reach it from a Cloudflare address with any value. The README tells the merchant to keep the origin IP private or lock the origin (Authenticated Origin Pulls, Cloudflare Tunnel, or a firewall that admits only Cloudflare). A direct request to the origin from any other address with a forged header is keyed by its own `REMOTE_ADDR`. A forged header that still got through could only spread one attacker over several client buckets; the 600-per-minute global cap still holds. When the hosting already restores the visitor address, `REMOTE_ADDR` is not a Cloudflare address and is used as before.

**Upkeep:** Cloudflare rarely changes its ranges. The README names the source pages; a change needs a module update. Other proxies still need `mod_remoteip` / nginx `real_ip` (the generic trusted-proxy list stays a follow-up).

**Tests:**
- PHPUnit `tests/php/ScmClientAddressTest.php`: an IPv4 and an IPv6 Cloudflare edge with a valid header give the header; the first (`104.16.0.0`) and last (`104.23.255.255`) address of `104.16.0.0/13` are trusted and `104.15.255.255` is not; a non-Cloudflare `REMOTE_ADDR` with a header gives `REMOTE_ADDR`; a Cloudflare edge with `null`, `''`, `'not-an-ip'`, `'1.2.3.4, 5.6.7.8'`, `' 1.2.3.4'` gives `REMOTE_ADDR`; `::ffff:162.158.0.1` is trusted; null `REMOTE_ADDR` gives `''`; a bad range (`'10.0.0.0/33'`, `'nope/8'`, `'10.0.0.0'`, a non-string) throws; `cloudflare()` builds and holds 22 ranges.
- e2e spec 13: from the stack (not a Cloudflare address), 11 valid posts in a minute, each with a different `CF-Connecting-IP`, still give 429 on the 11th.
