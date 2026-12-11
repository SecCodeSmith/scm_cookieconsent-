## Context

Observed (code, 2.4.1):

- `loadScript(src)` (`gcm_bootstrap.src.js:493-499`) inserts an async script before the first script of the page and attaches no handler.
- `loadTags()` (`:546-609`) keeps `loaded.gtagjs`. `directTag(id, ownSignal)` (`:575-584`) requests `gtag/js?id=<id>` only when `loaded.gtagjs` is false, sets it, pushes `gtag('js')` and then a `config` for that id. The GA4 branch runs before the Ads branch (`:592-593`), so with both granted GA4 is the library id. The Ads-only direct tag (`:600-604`) goes through the same function.
- `externalGtag` (`:556-557`) is true when a `gtag/js?` script is in the document and the module has not requested one itself.
- The tests load the bootstrap in jsdom with `runScripts: 'outside-only'`; an injected `<script src>` is never fetched (`tests/unit/support/load.js:201`), and `support/script-requests.js` records each insertion into `head` as `{ scriptRequested: src }`.
- Live fact (leader, 2026-12-11): the GA4 id returns 404 on `gtag/js`, the Ads id returns 200.

Assumption: the library loaded with `id=AW-1000000` replays the whole `dataLayer` queue, including `config` and events for other ids. gtag.js processes the `dataLayer` it finds at load time; the e2e stand-in models the same (`google-stub.js` replays `window.dataLayer`). The e2e scenario D-test below proves it against the stand-in; the live shop check is the owner's after release.

## Decisions

- **D1. Fallback on error.** The module's own gtag.js script element gets an `error` handler. On error the module requests gtag.js once more with the next directly configured id of this page that has not been tried yet ("directly configured" = an id that `directTag` already received on this page). Already-pushed `js`, `config` and event commands are not pushed again: gtag.js replays the `dataLayer` queue once it loads.
- **D2. Late grant.** The loader keeps a library state: `requested` (an own request is in flight or done), `failed`, and the set of tried ids. If the library failed and a later grant configures a new id (analytics first, advertising later), `directTag` requests the library with that id; the `js` command is pushed for it only when no `js` was pushed yet on this page (the failed request's `js` is already in the queue and is not repeated). Each id is requested at most once per page; no loop, no retry of the same id, no timer. A grant after a successful library behaves as today (one request).
- **D3. Scope.** Only the module's own gtag.js request. An external gtag.js printed by another module keeps `externalGtag` behaviour; GTM (`gtm.js`) keeps today's behaviour. Neither gets an error handler or a fallback.
- **D4. Order unchanged.** The first attempt uses the first configured id as today, so healthy shops see exactly one request and the same command order; `basic-mode-golden.test.js` and the other existing tests stay green unchanged.
- **D5. Diagnostics.** One `console.warn` per failed id, naming the module and the tag id (`scm_cookieconsent: gtag.js failed for <id>`). Tag ids are public, no personal data. No new `dataLayer` event, beacon or server call. If no id is left to try, only the warn is emitted.
- **D6. Version 2.4.2, no upgrade script.** Evidence: `upgrade/` ends at `upgrade-2.4.0.php`; 2.4.1 (also no database change) shipped without an `upgrade-2.4.1.php` (`ls upgrade/`, `fix-ps9-admin-token/proposal.md` "no upgrade script"). `scm_cookieconsent.php:117` is the only place the version is set. No schema or configuration key is added.
- **D7. Docs.** README troubleshooting entry: open `https://www.googletagmanager.com/gtag/js?id=<id>` for each configured id (GA4 `G-...`, Ads `AW-...`); 200 is healthy; 404 means Google does not serve that id (deleted or wrong stream or account), fix or remove the id in the module; with 2.4.2 a failing id no longer stops the others, but its own tag still does nothing. 2.4.2 note under the upgrade headings.
- **D8. Test seam.** Tests make the injected script fail by dispatching an `error` event on its element (`page.failScript(srcSubstring)` in `tests/unit/support/load.js`), so the production code needs no test hook. The handler must therefore be reachable through the element's `error` event (`onerror` or `addEventListener`).

Alternatives rejected:

- Request gtag.js with the Ads id first. Changes the order for every shop and the golden tests; the first id is not the problem, a dead id is.
- Request both ids up front. Two library loads on every page, against the one-library rule in `google-tag-integration` and `external-gtag` behaviour.
- Push `js`/`config` again after the fallback. gtag.js replays the queue; pushing again would double-send.
- A timer or retry of the same id. Adds nondeterminism for a 404 that is permanent.
- Fall back for external gtag.js or GTM. Not the module's request; an error handler on someone else's element is out of scope.
- **D9. Root cause seen live (2026-12-11).** With the module's GA4 id cleared, the tag loaded with the Ads id sent GA4 hits for the same G- id: that G- id is combined into the Ads Google tag, and Google serves 404 when a combined G- id is used as the loader id. D7's docs add: a 404 G- id may still be live inside a combined tag; leave the module's GA4 field empty in that case, or GA4 is configured twice.
- **D10. E2E library assertion (Q-1).** A checkout spans several page loads and each one requests gtag.js, so E1/E2 compare the library ids de-duplicated by first request (`libraryIds()`): E1 `[GA4, ADS]`, E2 `[GA4]`. The red proof of E1 on 2.4.1 is the missing Ads library and the Ads conversion ping (`googleadservices` with `oid` = order reference); the `conversionsFor` dataLayer check alone is not proof, because the push happens even when no library runs.
- **D11. Fallback respects each id's own consent (red team privacy R-1, medium, confirmed by the leader 2026-12-11).** The fallback picks the next untried configured id only if that id's own signal is still allowed now: `analytics_storage` for the GA4 id, `ad_storage` for the Ads id, or cookieless measurement with a choice made. Reproduced before the fix: grant analytics and advertising, withdraw advertising (analytics kept), GA4 library 404 -> `gtag/js?id=AW-...` requested without advertising consent. A full reject was already safe (reviewer L1 guard). Regression: unit U11 (test-vuln), fix as a separate fix-vuln commit.
- **D12. Two ids only (audit 2026-12-11).** The loader relies on at most two directly configured ids (GA4, Ads), each configured once. The retry path therefore has no tried-id check and a new request does not reset `failed` (refactor 582e37c removed both as unobservable). Adding a third directly configured id (e.g. a GT- tag) must bring both back, with tests.

## Test contract

See `contract-tests.md` (unit scenarios U1-U9 in `tests/unit/gtag-loader-fallback.test.js`, e2e E1-E2 in `tests/e2e/specs/18-gtag-loader-fallback.spec.js`).

## Risks / Trade-offs

- [`error` fires for network failure and for a blocked response, not for a 200 with a broken body] Fine: that is the observed failure (ORB block of a 404).
- [Ad blockers also trigger `error`] The module would then request the next id, which is blocked as well; two failed requests, two warns, no harm.
- [Assumption on replay, see Context] Verified in the stand-in; live check by the owner after release (Ads conversion count returns).
- [Minified copy drift] `check-bootstrap-min.js` and the dual 'source'/'minified' tests guard it.

## Questions

| Id | Question | Asked by | Status | Answer | Date |
|---|---|---|---|---|---|
| Q-1 | E2E: exact gtag.js request list vs de-duplicated ids over a multi-page checkout | tester-gtag-fallback | answered (leader) | De-duplicate; the Ads conversion ping is the proof (D10) | 2026-12-11 |
| Q-2 | 2.4.2 scope after the full scan (5 pre-existing mediums) | leader (full scan) | answered (owner) | All mediums go into 2.4.2 (new change harden-privacy-and-consent-register) | 2026-12-11 |
| Q-3 | Ads customer id in public git history | red-team-secrets | answered (owner) | Accept; owner enables 2-step verification on the Ads account; no history rewrite | 2026-12-11 |
| Q-4 | Live PrestaShop version | security-researcher-deps | answered (owner) | Older 9.x; owner to upgrade to 9.2.1 (2.4.2 verified on 9.2.1) | 2026-12-11 |
| Q-5 | C:	mp writable by all authenticated users | red-team-local | answered (owner) | Accept: single-user PC | 2026-12-11 |

Test-change approvals: 004e671 (friction-errors F8 setup drops the bootstrap's DOMContentLoaded registration before deleting SCM_GCM, so jsdom prints no TypeError; assertions unchanged) approved by the leader 2026-12-11. 0c32c77 (same F8 setup, now drops only DOMContentLoaded registrations made while the bootstrap is evaluated; load.js forwards unexpected console.warn; assertions unchanged) approved by the leader 2026-12-11.
