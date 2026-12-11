# Test contract - fix-gtag-loader-fallback

Ids are placeholders: GA4 `G-DEAD000`, Ads `AW-1000000`. Unit tests never touch the network.

## Unit: `tests/unit/gtag-loader-fallback.test.js`

Loop `for (const bootstrap of ['source', 'minified'])` and the `pageWith(bootstrap, opts)` pattern of `external-gtag.test.js:27-47` (`loadStorefront` + `recordScriptRequestsInDataLayer`).

### Helper (decision: add one, in `tests/unit/support/load.js`)
jsdom (`runScripts: 'outside-only'`, `load.js:201`) never fetches an injected script, so a failure must be simulated. Add to the object returned by `loadStorefront` (next to `injectedScripts()`, `load.js:244`):

```js
failScript(srcSubstring) // dispatches new window.Event('error') on the first <script src> whose src includes srcSubstring; throws if none matches
warnings()               // console.warn messages the page emitted, in order (see below)
```

`warnings()` needs a console capture: in `loadStorefront` set `window.console.warn = (...a) => warned.push(a.join(' '))` before the bootstrap is evaluated (an additive option-free change; existing tests ignore it). Helpers in the test file: `gtagRequests(page)` = `requestedByModule(page).filter(src => src.includes('gtag/js'))` as in `external-gtag.test.js:50`; `idsOf(requests)` = the `id=` values.

### Scenarios
- U1 GA4 fails, both granted: `DIRECT_TAGS`, `page.ready(); page.grant({3:true,4:true})` -> one request `id=G-DEAD000`; `page.failScript('id=G-DEAD000')` -> requests are `[G-DEAD000, AW-1000000]`; `commands('js').length === 1`, `commands('config','G-DEAD000').length === 1`, `commands('config','AW-1000000').length === 1` (nothing pushed twice); `page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_REF1')` pushes `gtag('event','conversion', {send_to: 'AW-1000000/LABEL1', ...})` once.
- U2 Only GA4 configured fails: tags `{gtmId:'', ga4Id, adsId:''}`, analytics granted, fail -> one request in total; `warnings()` has exactly one entry containing `scm_cookieconsent` and `G-DEAD000`.
- U3 Analytics first, Ads later: both ids, `grant({3:true})`, `failScript('G-DEAD000')`, then `grant({3:true,4:true})` -> requests `[G-DEAD000, AW-1000000]`, `commands('js').length === 1`, config for AW pushed once.
- U4 Same id never twice: both ids, grant all, `failScript('G-DEAD000')`, `failScript('AW-1000000')`, grant all again, dispatch `error` on both elements again -> requests are exactly `[G-DEAD000, AW-1000000]`; `warnings()` has one entry per id (two in total).
- U5 Healthy load (guard, green on 2.4.1): both ids, grant all, no failure -> exactly one request `G-DEAD000`, `warnings()` empty, command order equals `basic-mode-golden` expectations.
- U6 External gtag.js (guard): `html: EXTERNAL_GTAG`, `DIRECT_TAGS`, grant all, `failScript('id=G-EXTERNAL1')` -> `requestedByModule(page)` is `[]` and no warning.
- U7 GTM configured (guard): `OWN_GTM_TAGS`, grant all, fail the gtm script -> requests are exactly one `gtm.js`, no `gtag/js`, no warning.
- U8 Ads-only direct (`ADS_ONLY_TAGS`) fails -> no second request, one warning with `AW-1000000`.
- U9 Failure handler is single-shot: dispatching `error` twice on the same failed element requests the next id once (covers U4's repeat for one element).

Red on 2.4.1: U1, U3, U4, U9 (second request missing), U2 and U8 (no warning). Green guards: U5, U6, U7.

## E2E: `tests/e2e/specs/18-gtag-loader-fallback.spec.js` (17 is taken twice; next free prefix 18)

Read `google-stub.js` (`installGoogleStub`, `GTAG_LIBRARY_STUB`, `route` at the `gtag/js` branch) and `14-cookieless-measurement.spec.js:631-657` (`checkoutBankWireOrder`, `conversionsFor`, `ga.events('conversion')`).

### Stub change (decision: one option on `installGoogleStub`)
`installGoogleStub(page, { failLibraryFor: ['G-E2ETEST123'] } = {})`: in the `gtag/js` branch, when `url.searchParams.get('id')` is in `failLibraryFor`, record `{ kind: 'gtag.js', url, id, status: 404 }` and `route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' })`; otherwise as today (add `status: 200` to the record). Default empty list keeps every existing spec unchanged. Add `failedLibraries: () => libraries.filter(l => l.status === 404)`.

### Scenarios
- E1 GA4 library 404, AW library stub: configure GA4 `G-E2ETEST123` and Ads `AW-123456789` with the purchase label (as `14` does), accept all in the banner, place a bank-wire order with `checkoutBankWireOrder`; expect `google.gtagLibraries()` ids to be `['G-E2ETEST123', 'AW-123456789']` in that order, and `conversionsFor(ga, LABELS.purchase)` to have length 1 with `params.transaction_id === order.reference`; `google.pingsTo('googleadservices.com','conversion')` has one ping with `oid === order.reference`.
- E2 Healthy ids (guard): no failure option -> exactly one `gtag.js` library request (`G-E2ETEST123`) and the same single purchase conversion.
