## Context

`hookDisplayOrderConfirmation` runs `claimPurchase()`. It records the order view in the purchase ledger (`ps_scm_cookie_purchase`, one row per order) and applies the emission start time and the failed-state block list (`ScmPurchaseStateGate`). It then claims the order once and renders `ecommerce_purchase.tpl`. That template hands the payload to `SCM_GCM.purchase()` in the head bootstrap.

The bootstrap sends the purchase Ads conversion only when `adsConversionAllowed()` is true: `mode.ads === 'gtag'` and `ad_storage` and `ad_user_data` currently granted. On a reload the claim fails and nothing is rendered.

PrestaShop shows the confirmation page only after checking `id_cart`, `id_order` and the order's `secure_key`. The module has no front controller today.

With Tpay, the buyer usually comes back before the server-to-server notification moves the order to a paid state (see proposal.md).

## Goals / Non-Goals

**Goals:**
- A third, optional Ads conversion that is sent only for paid orders.
- It is claimed once per order on the server.
- It is consent-gated like the other two.
- It catches a payment recorded within a few minutes of the buyer's return.

**Non-Goals:**
- Changing the purchase or checkout-start conversions, GA4 events or the GTM dataLayer.
- Server-side or offline conversion upload (Measurement Protocol, Ads API, server-side GTM).
- Counting orders paid after the buyer left the confirmation page.
- A dataLayer event for a GTM container to send this conversion itself.

## Decisions

### D1: One path, always through the status endpoint
The confirmation page never carries the paid conversion data. It carries only a token, and the browser asks the endpoint for the status. This is the same even when the order is already paid at page load.

*Why:* the once-per-order claim is consumed only by a page that has advertising consent. A visitor who refuses advertising never uses up the claim, so a later visit with consent can still report the order.

*Rejected:* rendering the paid conversion in the hook like the purchase (a page without consent would spend the claim); and two paths, rendering if already paid and polling otherwise (twice the code and tests for a few seconds saved).

### D2: "Paid" means PrestaShop's paid order history
"Paid" is `Order::hasBeenPaid()`: the order history contains a state with the *paid* flag (for example `PS_OS_PAYMENT`, shipped, delivered). Failed or cancelled means the current state is in the existing 2.0.1 block list. The endpoint then answers `stop`.

*Why:* this is the platform's own definition, it needs no new setting, and a payment module that records payment correctly uses a paid state.

*Rejected:* a configurable allow list of paid states. It adds a setting the merchant must keep in sync, and PrestaShop already marks states as paid.

### D3: Signed, expiring token bound to the order
The token is `<id_order>.<expires>.<hex HMAC-SHA256(secret, "scm_paid|<id_order>|<expires>")>`. It is valid for 15 minutes and issued by the confirmation hook. The secret is `SCM_COOKIE_PAYMENT_STATUS_SECRET`, `bin2hex(random_bytes(32))`, created at install or upgrade and never rendered.

Checks:
- comparison with `hash_equals`;
- integers and an expiry checked before any database access;
- the logic lives in a small `ScmPaymentStatusToken` value class with an injected clock, so it can be unit tested.

*Why:* order ids are sequential, so an endpoint without a token would let anyone ask about other customers' orders.

*Rejected:*
- putting the order's `secure_key` in the page's JavaScript. It does not expire and also opens guest order tracking.
- tying the check to the customer session. It breaks for guests and for a page reopened later.

### D4: Server-side once and a per-order check cap in the ledger
The ledger gets two new columns:
- `paid_emitted_at DATETIME NULL`;
- `paid_checks INT UNSIGNED NOT NULL DEFAULT 0`.

Each check runs `UPDATE … SET paid_checks = paid_checks + 1 WHERE id_order = ? AND paid_checks < 60` and goes on only if one row was affected. The paid claim is `UPDATE … SET paid_emitted_at = ? WHERE id_order = ? AND paid_emitted_at IS NULL` with one affected row. Both are atomic, as `claim()` is.

The cap of 60 covers one full wait of 36 checks plus a reload. The endpoint answers only for orders that have a ledger row, that is, whose confirmation page was viewed. Orders before the emission start time get `stop`.

*Rejected:* an IP-based rate limit (needs new storage, and shared mobile IPs make it unfair) and browser-side de-duplication (the 2.0.0 lesson: it does not survive another browser).

### D5: The status endpoint
The endpoint is `controllers/front/paymentstatus.php` (`ModuleFrontController`, `$ajax = true`), available at `/module/scm_cookieconsent/paymentstatus`.

- **Method:** POST only; otherwise it answers 405.
- **Token:** read from the form body; a bad token gets 403 with a generic JSON body.
- **Headers:** `Cache-Control: no-store`, `X-Robots-Tag: noindex`.
- **Response:** `{"status": "pending" | "paid" | "done" | "stop"}`. Only `paid` adds `conversion: {value, currency, transaction_id}`.
- **Values:** `value` is `total_paid_tax_incl`, like the purchase; `transaction_id` is the order reference, because Ads de-duplicates per conversion action.
- **Failures:** a database error is logged without personal data and answers `stop`.

*Why POST:* a check changes state (the counter and the claim). GET would let caches, prefetchers or crawlers spend the claim.

### D6: The wait runs in a small script loaded only on the confirmation page
A new template `ads_payment_wait.tpl` carries the endpoint URL and the token in data attributes and loads `views/js/scm_payment_wait.js` (ES5). The head bootstrap gains two small members:
- `SCM_GCM.adsAllowed()`, which exposes `adsConversionAllowed()`;
- `SCM_GCM.paidConversion(c)`, which sends `conversion` with `send_to: <Ads ID>/<paid label>` and returns whether it was sent.

The waiter:
- runs a tick every 5 s until 3 minutes after page load (named constants);
- skips the request on any tick where `adsAllowed()` is false, so it starts on a grant made on the page and pauses after a withdrawal;
- uses `XMLHttpRequest` POST;
- stops on `paid`, `done`, `stop`, a non-200 response or a parse error.

The hook renders the template only when all of these hold:
- the module is the Ads sender (`adsId && adsPaidLabel && (!gtmId || adsForceDirect)`, the checkout rule);
- the order has a ledger row;
- the order is not after its emission start.

*Why:* the bootstrap is inline on every page. The waiter only matters on one page and can be unit tested as its own file.

*Rejected:* putting the waiter in the bootstrap (bytes on every page view).

### D7: Version 2.2.0
`upgrade-2.2.0.php` makes these changes, each only when missing:
- seeds `SCM_COOKIE_ADS_PAID_LABEL` empty;
- creates the secret;
- adds the two ledger columns, checked with `SHOW COLUMNS`.

Keys are checked with `Configuration::getIdByName()`, not `hasKey()`, because of the 2.1.0 cache lesson: an earlier step's `deleteByName()` empties the configuration cache. Install creates the table with the columns and creates the secret. Uninstall deletes both keys.

## Risks / Trade-offs

- **[The Tpay notification arrives after the 3-minute wait, or the buyer closes the page first]** → the order is not counted unless the buyer reopens the confirmation URL, which starts a new wait. This under-counts, which is accepted. Server-side upload is a separate future change.
- **[Bank wire paid days later, or COD]** → never counted as payment-complete. Documented in the README: the purchase action still records the order.
- **[A payment module records payment in a state without the *paid* flag]** → never counted. The README tells the merchant to check that the paid state has "Consider the associated order as validated" set. See also Open Questions.
- **[The merchant leaves purchase and payment-complete both Primary]** → one order counts twice for bidding. Mitigation: help text and status row text; the README explains the setup.
- **[The claim is spent but the Ads request is blocked (ad blocker, network)]** → that order is lost for this action. Same as the purchase today; accepted.
- **[The token secret leaks]** → an attacker could forge tokens and read value, currency and reference for viewed orders. Mitigation: the secret is never rendered, logged or exported, and is regenerated by reinstall. The red-team secrets dimension checks this.
- **[Endpoint flooding]** → an invalid token costs one HMAC and no database work. A valid token is capped at 60 checks per order and expires in 15 minutes.
- **[New public endpoint]** → security-sensitive. The implementer runs the reviewer escalation, and a full red team runs on the release.

## Migration Plan

Install the 2.2.0 zip over 2.1.0. Nothing changes on the storefront until a paid label is entered. Then, in Google Ads, create a "Purchase" conversion action with transaction-specific values, mark it Primary, and set the purchase and checkout-start actions to Secondary.

Rollback: clear the label, or reinstall the 2.1.0 zip. The two extra ledger columns are harmless to 2.1.0.

## Open Questions

- Which order state does the live Tpay module set on a successful payment, and does that state have the *paid* flag? Check it in the live back office before enabling the label. It does not change the design: D2 relies only on the flag.

## Test contract (fixed by the team leader, 2026-11-20)

Tests and code both follow these names. Changing one needs the leader's approval.

**PHP**
- `classes/ScmPaymentStatusToken.php`, `final class ScmPaymentStatusToken`:
  - `const LIFETIME_SECONDS = 900;`
  - `__construct($secret, callable $clock)`: `$clock()` returns Unix seconds. An empty secret throws `InvalidArgumentException`.
  - `issue($idOrder)` returns `"<id>.<expires>.<64 lowercase hex>"`, where `expires = clock() + 900` and the HMAC-SHA256 message is `"scm_paid|<id>|<expires>"`.
  - `verify($token)` returns `int` id_order, or `0` when the token is malformed, not a string, tampered, signed with another secret, or expired (`clock() > expires`). It uses `hash_equals`.
- `ScmPurchaseLedger`:
  - `const MAX_PAID_CHECKS = 60;`
  - `countPaidCheck($idOrder, $max)`: `bool`, atomic increment only while `paid_checks < $max`.
  - `claimPaid($idOrder, $now)`: `bool`, true for exactly one caller.
  - `Scm_Cookieconsent::purchaseTableSql()` adds `paid_emitted_at DATETIME NULL DEFAULT NULL` and `paid_checks INT UNSIGNED NOT NULL DEFAULT 0`.
- **Config keys:** `SCM_COOKIE_ADS_PAID_LABEL` (default `''`) and `SCM_COOKIE_PAYMENT_STATUS_SECRET` (64 hex, created at install and by the upgrade).
- **Tag variable:** `adsPaidLabel`.
- **Endpoint:** `controllers/front/paymentstatus.php`, class `Scm_CookieconsentPaymentstatusModuleFrontController`, URL from `getModuleLink('scm_cookieconsent', 'paymentstatus')`.
  - **Body:** form field `token`.
  - **Responses:** JSON `{"status":"pending"|"paid"|"done"|"stop"}` with HTTP 200. `paid` adds `"conversion":{"value":<number>,"currency":"PLN","transaction_id":"<reference>"}`.
  - **Errors:** 405 with `Allow: POST` and 403 for a bad token, both with the body `{"status":"error"}`. Every response carries `Cache-Control: no-store`.
  - **Order of checks:**
    1. method;
    2. token;
    3. order loaded and ledger row present (else 403);
    4. emission start (`stop`);
    5. `countPaidCheck` (`stop` when it fails);
    6. `paid_emitted_at` set (`done`);
    7. current state blocked by `ScmPurchaseStateGate` (`stop`);
    8. `Order::hasBeenPaid()` and `claimPaid` give `paid`; a lost claim gives `done`; otherwise `pending`.
- **Paid in e2e:** insert a `ps_order_history` row with a state whose `ps_order_state.paid = 1` (e.g. `PS_OS_PAYMENT`) and set `ps_orders.current_state` to it. `hasBeenPaid()` reads the history.

**Storefront**
- `views/templates/hook/ads_payment_wait.tpl` renders `<div id="scm-payment-wait" hidden data-url="…" data-token="…"></div>` and `<script src="…/views/js/scm_payment_wait.js?v=<version>" defer></script>`. It is rendered by `hookDisplayOrderConfirmation` independently of the purchase claim, when the D6 conditions hold.
- **Bootstrap additions:**
  - `SCM_GCM.adsAllowed()` returns a `boolean` (`adsConversionAllowed()`);
  - `SCM_GCM.paidConversion(c)` returns a `boolean`. It sends `gtag('event','conversion',{send_to: adsId + '/' + adsPaidLabel, value: c.value, currency: c.currency, transaction_id: c.transaction_id})` only when `adsId && adsPaidLabel && (!gtmId || adsForceDirect) && adsConversionAllowed()`.
- **`views/js/scm_payment_wait.js` (ES5 IIFE):**
  - `CHECK_INTERVAL_MS = 5000` and `WAIT_WINDOW_MS = 180000`. It starts when the script runs: a tick at once, then every 5000 ms.
  - A tick is skipped while `SCM_GCM.adsAllowed()` is false or a request is in flight. There is no tick after `WAIT_WINDOW_MS` from start.
  - Requests are `XMLHttpRequest` POST to `data-url` with `Content-Type: application/x-www-form-urlencoded` and body `token=<encodeURIComponent(data-token)>`.
  - It stops for good on `paid` (calling `SCM_GCM.paidConversion(conversion)` once), `done`, `stop`, a non-200 response, a network error or bad JSON.
  - It does nothing when `#scm-payment-wait` or `window.SCM_GCM` is missing.

**Admin**
- Input `name="SCM_COOKIE_ADS_PAID_LABEL"`, `id="scm-ads-paid-label"`, with the same pattern attribute as the other labels.
- Status `#scm-status-ads-paid`: text "Płatność zakończona:" followed by one of *wysyłane przez moduł* / *wymaga wysyłki bezpośredniej* / *wyłączone*.
- Error messages contain "Etykieta konwersji (płatność zakończona)".
- **Version:** `2.2.0`. The e2e asserts that pin `'2.1.0'` in 01, 09 and 10 move to `'2.2.0'` in a separate test commit that says why.

## Red-team decisions (team leader, 2026-11-21)

- **Finding 1, token source:** the endpoint reads the token from the POST body only (`$_POST['token']`). A token in the query string is ignored, so it is never accepted from a URL that ends up in access logs or a Referer. Guarded by the e2e test "a token in the query string only is not read".
- **Finding 2, no log per request:** with the signing secret missing, the endpoint answers 403 and writes no `ps_log` row. The misconfiguration is still logged, once per confirmation page render, where the token is issued (`renderPaymentWait`). So an anonymous client can't fill the log.
- **Findings 3–6** (shared check cap, claim before send, bearer token, secret in configuration) are accepted as low and documented in the README limits. **Finding 7** (ledger retention) is a follow-up task.
