## 1. Tests first (red)

- [x] 1.1 JS unit: bootstrap harness scenarios for the checkout conversion (direct mode sent once with send_to/value/currency/transaction_id, cart id 0 without transaction_id, no label, consent denied, GTM container mode, purchase unaffected)
- [x] 1.2 e2e `11-ads-checkout-conversion.spec.js`: admin save/validation of the checkout label, storefront conversion in direct mode once per cart, none without consent, status row
- [x] 1.3 e2e `01-upgrade`: the chain ends at 2.1.0 and seeds `SCM_COOKIE_ADS_CHECKOUT_LABEL` empty

## 2. Implementation

- [x] 2.1 `scm_cookieconsent.php`: config key, default, validation, save, `adsCheckoutLabel` tag variable, version 2.1.0
- [x] 2.2 `gcm_bootstrap.src.js`: checkout conversion after `begin_checkout` delivery; regenerate the minified copy in `gcm_bootstrap.tpl`
- [x] 2.3 `configure.tpl`: field, help text, status row; double-counting warning mentions both conversions
- [x] 2.4 `upgrade/upgrade-2.1.0.php`
- [x] 2.5 README: setting, Ads setup (secondary action), upgrade note

## 3. Verification

- [x] 3.1 Full suites green: PHPUnit module and integration, JS unit, bootstrap drift check, all e2e specs
- [x] 3.2 Red team on the release (injection, authz, secrets, privacy, abuse, deps); no open high or critical
- [ ] 3.3 Build the 2.1.0 zip and copy it to the main `dist`

## 4. Follow-ups from the red team (2026-11-20)

- [ ] 4.1 Make every admin save, category delete and toggle POST-only (currently only the conversions save checks the method); e2e negative test with GET + valid token
