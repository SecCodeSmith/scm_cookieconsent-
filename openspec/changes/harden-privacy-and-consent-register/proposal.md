## Why

After the full red-team scan and the full audit of 2.4.2 (reports in `build/red-team/` and `build/reports/2026-12-11-full-audit-2.4.2.md`, both local) the owner decided (Q-2 of `fix-gtag-loader-fallback`) that every medium finding and the lows go into the same release 2.4.2. This change is that second part of 2.4.2; it adds no version bump.

Observed in the code (scan copy `C:\tmp\scan-2.4.2` equals this tree):

- Privacy. With analytics or advertising consent the GA4 and Ads `config` is `gtag('config', id)` with no page address override (`views/js/src/gcm_bootstrap.src.js:575`), so the full URL, including PrestaShop password-reset `token`, `reset_token`, `id_customer` and order-confirmation `key`, `id_order`, `id_cart`, reaches Google; the Meta PageView (`:158-164`) and Clarity (`:237-249`) send or record the same URL. After a reject with cookieless measurement on, events with typed text (`search_term`, `error_message`, `filter_query`, `coupon`) are still delivered (`deliver`, `:429-438`). The Meta Pixel loads on `ad_storage` alone (`:169-171`) with automatic advanced matching left on. Voucher names are sent as `coupon` (`scm_cookieconsent.php:2529-2542`, `2978-2997`). The purchase ledger is never purged and has no customer-deletion path.
- Abuse. `controllers/front/consentrecord.php` lets any script create register rows up to the global cap for ever (rows are kept 13 months or more), keeps the global bucket of 600 a minute full so real visitors get 429, and trusts a client-chosen `consent_id`. The banner drops a refused record (`views/js/scm_cookieconsent.js:197-232`). The purge runs 20 batches in a storefront request (`scm_cookieconsent.php:2012-2029`), the lifetime cap of 60 payment checks can starve a late payment.
- Lows and audit items: `javascript:` accepted as the privacy-policy URL (`scm_cookieconsent.php:1240`), `|json_encode nofilter` in `cookie_banner.tpl:23,26,27`, local paths tracked in `graphify-out/`, terser 5.51.2 advisory GHSA-6jpm-p5cq-9q44, PHP 7.4 to 8.1 end of life, a red PHPUnit on the version pin (F-H1), unguarded decisions that survive mutation (F-M1), silent export truncation (F-M3) and more.

## What Changes

- Every Google `config` the module sends carries a sanitised `page_location` and `page_referrer`: denylisted query parameters are removed, and on password, order-confirmation and guest-tracking pages the whole query goes except click ids and campaign tags. The Meta Pixel and Clarity are not started on those pages.
- While measurement runs only because of cookieless measurement, events with free text or customer-entered values are dropped or stripped (table in design D3).
- The Meta Pixel loads only with `ad_storage` and `ad_user_data` granted, with automatic advanced matching switched off.
- Consent ids become server-issued and signed. First records are limited globally and by a daily budget, follow-up records only per client; identical records within 10 minutes are stored once; the banner retries a refused record twice and never blocks the choice. Server checks that `action` and `granted` agree. Cleanup of the rate table moves out of every request.
- Purge: at most 2 batches per request, MySQL lock, backlog drains on later requests. Cloudflare range list re-verified (unchanged) and its refresh documented.
- Purchase ledger: rows older than 90 days are purged, orders older than 90 days no longer emit, rows of a deleted customer go via the PrestaShop GDPR hooks, a later confirmation view re-arms the payment-check cap.
- Privacy URL validation, script data via `jsonForScript`, coupon is the redacted voucher code only.
- Audit items: guards get tests, export without silent cap, `Throwable`, uninstall continues, validate before write, one token-error constant, comments on empty catches, terser 5.51.4, `.gitignore`, README (PHP and PrestaShop support, new behaviour).
- Upgrade script `upgrade/upgrade-2.4.2.php` (new secret, new hooks). Version stays 2.4.2.

## Capabilities

### New Capabilities
- `consent-record-integrity`: signed ids, limits, de-duplication, retry, bounded purge, client address list.
- `purchase-ledger-privacy`: ledger retention, customer deletion, payment-check cap.
- `module-hardening`: privacy URL, script data, export, uninstall, tested guards, dependency pin.

### Modified Capabilities
All as ADDED requirements, because the base requirements they touch are rewritten by unarchived changes (`fix-consent-gaps-and-cookieless-measurement`, `add-consent-records`); each new requirement says which sentence it supersedes (design D26).
- `google-tag-integration`: sanitised page address.
- `consent-gated-tag-loading`: Meta consent, sensitive pages, cookieless-only delivery.
- `ga4-ecommerce-events`: coupon is the redacted voucher code.

## Impact

- S1: `views/js/src/gcm_bootstrap.src.js`, `views/templates/hook/gcm_bootstrap.tpl`, comment-only edits in `scm_ecommerce.js`, `scm_friction.js`, `scm_engagement.js`, `scm_payment_wait.js`.
- S2: `controllers/front/consentrecord.php`, `classes/ScmConsentRecord*.php`, `ScmRateLimiter.php`, `ScmClientAddress.php`, new classes, `views/js/scm_cookieconsent.js` and `.min.js`, consent regions of `scm_cookieconsent.php`.
- S3: other regions of `scm_cookieconsent.php`, `classes/ScmPurchaseLedger.php`, `controllers/front/paymentstatus.php`, `upgrade/upgrade-2.4.2.php`, `views/templates/hook/cookie_banner.tpl`, new pure classes.
- S4: `tests/e2e/package*.json`, `tests/unit/check-bootstrap-min.js`, `.gitignore`, `graphify-out/`, `README.md`, `build.ps1`, `tests/php/composer.*`.
- Tests: see `contract-tests.md`; 13 existing tests change (leader approval, listed there).
- No database schema change (design D5, D12).
