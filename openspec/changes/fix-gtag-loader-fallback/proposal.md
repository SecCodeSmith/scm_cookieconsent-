## Why

Since 2026-12-02 the live Google Ads account records 0 conversions of every action while about 90 clicks a day continue. The GA4 measurement id configured in the module (placeholder here: `G-DEAD000`) now answers HTTP 404 on `https://www.googletagmanager.com/gtag/js?id=G-DEAD000` (Chrome: `net::ERR_BLOCKED_BY_ORB`), while `gtag/js?id=AW-1000000` answers 200.

The bootstrap requests the gtag.js library once, with the first directly configured id (GA4 when analytics is granted), and queues `config AW-1000000` and every event into the same `dataLayer` (`views/js/src/gcm_bootstrap.src.js` `loadTags()` / `directTag`, L575-584; `loadScript`, L493-499). When that one request fails nothing ever reads the queue: the Ads config, the purchase and checkout conversions and Google's codeless page-load conversions all die, silently. One dead GA4 id takes the Ads measurement down with it.

## What Changes

- The module's own gtag.js request gets an error handler. When the request fails, the module requests gtag.js once more with the next directly configured id of the page that has not been tried yet. The commands already in the `dataLayer` are not pushed again: the library replays the queue when it loads.
- A late grant (analytics first, advertising later) after a failed library requests the library with the newly configured id. Each id is requested at most once per page; no loop, no retry of the same id, no timer.
- One `console.warn` per failed id names the module and the tag id. No new `dataLayer` event, beacon or server call.
- Unchanged: the order of the first attempt (first configured id), an external gtag.js printed by another module, GTM (`gtm.js`), every healthy shop.
- README troubleshooting entry: how to check that each configured id answers 200 and what a 404 means.
- Version 2.4.2. No database or configuration change, no upgrade script (design D6).

## Capabilities

### New Capabilities
(none)

### Modified Capabilities
- `google-tag-integration`: new requirement "The module's own gtag.js request falls back to another configured id".

## Impact

- `views/js/src/gcm_bootstrap.src.js` (`loadScript`, `loadTags`/`directTag`), regenerated minified copy in `views/templates/hook/gcm_bootstrap.tpl`, `scm_cookieconsent.php` (version).
- Tests: `tests/unit/gtag-loader-fallback.test.js` (+ helper in `tests/unit/support/load.js`), e2e `tests/e2e/specs/18-gtag-loader-fallback.spec.js` (+ stub option in `google-stub.js`).
- README: troubleshooting entry, 2.4.2 note.
