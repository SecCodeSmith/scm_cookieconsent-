## Why

Google Ads gets two conversions from the module today. One is sent when checkout starts (2.1.0). The other is the purchase on the order-confirmation page. The purchase is blocked only for failed or cancelled states (2.0.1, D17), so it also counts orders that may never be paid:

- bank-wire and COD orders;
- Tpay orders where the buyer is back on the confirmation page before Tpay notifies the shop.

The merchant wants a conversion that means "the order is placed and paid", which Smart Bidding can optimise for.

## What Changes

- **New Integrations setting** *conversion label (payment complete)*, `SCM_COOKIE_ADS_PAID_LABEL`. It is validated like the other two labels and requires an Ads ID.
- **The conversion is sent at most once per order, and only once the order is paid** (PrestaShop's paid order history):
  - It is sent only when the module is the Ads sender and both advertising signals are granted.
  - It uses `send_to: <Ads ID>/<paid label>`, the order total, the currency and the order reference as `transaction_id`.
- **The confirmation page waits for the payment.** When advertising is allowed, it asks a new module front endpoint for the order's payment status every 5 s for up to 3 minutes. The endpoint answers "paid" once, which covers a Tpay notification that arrives after the buyer returns.
  - The endpoint is POST-only and takes a signed, expiring token (HMAC) bound to the order.
  - The token is issued only on the confirmation page that PrestaShop already checked with the order's secure key.
  - Each order has a cap on how many times the endpoint can be asked.
  - The once-per-order rule is enforced server-side in the purchase ledger.
- **Unchanged:** the purchase and checkout-start conversions, GA4 events and the GTM dataLayer.
  - The admin help recommends marking the payment-complete action Primary and the other two Secondary.
  - The admin status row shows the new conversion's state.
- **Version 2.2.0.** `upgrade-2.2.0.php`:
  - seeds the label empty;
  - creates the token secret;
  - adds two ledger columns, `paid_emitted_at` and `paid_checks`.

  Nothing is sent until a label is entered.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `google-ads-conversion-tracking`: adds the payment-complete conversion, covering:
  - its setting;
  - the wait for payment on the confirmation page;
  - the payment-status endpoint;
  - its admin status;
  - its upgrade seeding.

## Impact

- **Code:**
  - `scm_cookieconsent.php`: config keys, validation, tag variable, token issuing, ledger columns, version.
  - New `controllers/front/paymentstatus.php`.
  - `classes/ScmPurchaseLedger.php`: paid claim and check counter.
  - New `classes/ScmPaymentStatusToken.php`.
  - `views/js/src/gcm_bootstrap.src.js` and its minified copy in `gcm_bootstrap.tpl`.
  - `views/templates/hook/ecommerce_purchase.tpl`.
  - `views/templates/admin/configure.tpl`.
  - New `upgrade/upgrade-2.2.0.php`.
  - README.
- **New public endpoint:** `/module/scm_cookieconsent/paymentstatus` (POST). This is security-sensitive, so the change gets a reviewer escalation and a red team.
- **Tests:**
  - PHPUnit for the token and the ledger;
  - JS unit for the bootstrap wait and send;
  - new e2e spec `12-ads-payment-complete-conversion`;
  - the upgrade chain in `01-upgrade`.
- **Limitation:** orders paid after the buyer has left the confirmation page are not counted, for example a bank transfer the next day. Counting them needs a server-side upload, which is out of scope.
