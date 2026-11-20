## Context

The module already sends a Google Ads purchase conversion from the head bootstrap (`dispatchPurchase` in `views/js/src/gcm_bootstrap.src.js`) when `mode.ads === 'gtag'`. `begin_checkout` is raised by `views/js/scm_ecommerce.js` on the checkout page through `SCM_GCM.track('begin_checkout', payload, 'scm_begin_<cartId>')`; the bootstrap queues it until consent and records the once-guard at delivery. The live shop runs GTM with `adsForceDirect` on, so the module is the Ads sender there.

## Goals / Non-Goals

**Goals:** an optional second Ads conversion on checkout start, sent once per cart, consent-gated like the purchase conversion, off by default.

**Non-Goals:** changing the purchase conversion, GA4 events or the GTM dataLayer shape; deciding in code whether the action is primary (that is a Google Ads setting); server-side de-duplication of checkout starts.

## Decisions

### D1: Send from the bootstrap at `begin_checkout` delivery
The checkout conversion is sent in the bootstrap's track dispatch, right after `begin_checkout` is dispatched, guarded by the same once-key. *Why:* it inherits the consent queue, the delivery-time once-guard and the sender rule (`mode.ads`) without a second code path. *Rejected:* sending from `scm_ecommerce.js` (it does not know the Ads mode or consent) and a server-decided event (no server-side need: a repeated checkout start is not money, and Ads de-duplicates by `transaction_id`).

### D2: `transaction_id: checkout-<cart id>`
Google Ads de-duplicates conversions with the same transaction ID within one conversion action, so a checkout reopened in another tab or after the session ends is still counted once per cart. The cart id is taken from the once-key `scm_begin_<id>`; `0` means unknown and then no conversion is sent at all (red team 2026-11-20: without an id each new tab would count again). The id is a PrestaShop cart number, not personal data. The prefix keeps it apart from order references.

### D3: Value is the `begin_checkout` value
Same basis as the cart events the merchant already sees in GA4. It is not money received; with the action marked secondary it does not enter bidding value.

### D4: Separate key `SCM_COOKIE_ADS_CHECKOUT_LABEL`, version 2.1.0
A minor version because it adds a setting. `upgrade-2.1.0.php` seeds it empty only when missing. 2.1.0 also carries the 2.0.1 block-list change (its upgrade file runs first in the chain).

### D5: Conversion consent is checked at send time
Both Ads conversions (purchase and checkout) need `ad_storage` and `ad_user_data` granted in the current consent state, not only the Ads tag mode, because `mode.ads` stays `gtag` after a partial withdrawal on the same page (red team 2026-11-20). Checkouts delivered before the advertising grant wait in a memory list capped at 100 and are sent on that grant on the same page.

## Risks / Trade-offs

- [Merchant sets the action primary] → Smart Bidding optimises for checkout starts and cost per real order becomes invisible. Mitigation: help text recommends secondary; the purchase conversion keeps reporting.
- [GTM container also has a checkout conversion tag while direct-send is on] → double counting. Mitigation: the existing double-counting warning names both conversions.
- [Since 2.0.1 only failed states block the purchase] → a bank-wire or COD order that is never paid still counts as a purchase conversion. Accepted in D17 of `fix-purchase-conversions-and-mobile-product-page` (the merchant chose counting unpaid-at-return orders over losing them); unchanged here.
- [Admin settings forms accept GET with a valid admin token] → pre-existing, low (needs a leaked admin URL). Out of scope of this change; tracked as task 4.1.
- [Bootstrap size grows] → a few hundred bytes in the inline head script; the drift check keeps the minified copy in sync.

## Migration Plan

Install the 2.1.0 zip over 2.0.x; nothing changes until a checkout label is entered. Rollback: clear the label, or reinstall the previous zip.
