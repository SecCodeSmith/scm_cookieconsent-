## Why

The merchant wants Google Ads to count visitors who start checkout ("Rozpoczęcie realizacji zakupu"), not only finished orders. Purchases are few (about 10 a day, about a quarter to a half attributed to Ads), so Smart Bidding gets a weak signal. Today the module sends exactly one Ads conversion, the purchase label on the order-confirmation page; `begin_checkout` reaches GA4 or the GTM container but never Ads as a conversion.

## What Changes

- New Integrations setting *conversion label (checkout start)* (`SCM_COOKIE_ADS_CHECKOUT_LABEL`), validated like the purchase label and requiring an Ads ID.
- When the module is the Ads sender (`mode.ads === 'gtag'`) and that label is set, the storefront sends a Google Ads `conversion` with `send_to: <Ads ID>/<checkout label>`, the cart value and currency, once per cart, when `begin_checkout` is delivered. It needs the same advertising consent as the purchase conversion.
- The purchase conversion stays unchanged. Whether the checkout conversion is primary or secondary is set by the merchant in Google Ads; the admin help text recommends secondary.
- The admin status row shows the checkout conversion state next to the purchase one.
- Version 2.1.0; `upgrade-2.1.0.php` seeds the new key empty, so nothing changes until a label is entered.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `google-ads-conversion-tracking`: adds a checkout-start conversion, its setting, its admin status and its upgrade seeding.

## Impact

- `scm_cookieconsent.php` (config key, validation, tag variable, version), `views/js/src/gcm_bootstrap.src.js` and the minified copy in `views/templates/hook/gcm_bootstrap.tpl`, `views/templates/admin/configure.tpl`, new `upgrade/upgrade-2.1.0.php`, README.
- Tests: JS unit (bootstrap harness), e2e spec `11-ads-checkout-conversion`, the upgrade chain in `01-upgrade`.
- No new hooks, endpoints, tables or third-party hosts; the Ads host is the one already used by the purchase conversion.
