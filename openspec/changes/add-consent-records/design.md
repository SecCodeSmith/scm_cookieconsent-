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

The request goes through `navigator.sendBeacon`, with a fallback to `fetch` with `keepalive`. The banner never waits for it.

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
