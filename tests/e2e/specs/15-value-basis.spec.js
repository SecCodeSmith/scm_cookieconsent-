// Configurable value basis (OpenSpec change fix-consent-gaps-and-cookieless-measurement; specs google-ads-conversion-tracking
// "Configurable value basis", ga4-ecommerce-events "Purchase payload completeness"; design D5 and the D11 row "Value").
// Scenario names are the spec scenario names where one exists.
//
// One order under each basis; the value must be the same in the GA4 `purchase`, the purchase conversion, the payment-complete
// conversion (page event and the status endpoint's answer) and the checkout-start conversion, and under gross_total identical
// to what 2.3.0 reported (the recorded fixture tests/php/fixtures/purchase-gross-2.3.0.json).
//
// The e2e shop has no VAT and charges 7.00 shipping, so net and gross differ by the shipping: demo product 1 is 19.12, a
// 10 percent voucher takes 1.91, a free-shipping voucher takes the 7.00. The VAT split is proved by the PHPUnit value cases.
//
// Red until 2.4.0 (SCM_COOKIE_VALUE_BASIS, ScmPurchaseValue, checkoutValue in the page data, the admin field). The gross_total
// cases are guards: on 2.3.0 the row is created by SQL and ignored, and the 2.3.0 behaviour is exactly what gross_total must keep.
//
// Assumptions recorded here because the contracts do not spell them out:
//  - the value-basis field is named SCM_COOKIE_VALUE_BASIS; the tab that holds it is not fixed, so the form is found by the field name;
//  - a rejected value shows an alert (.alert-danger / .module_error) in the page the POST answers;
//  - the data island is window.SCM_ECOM and carries checkoutValue (a finite number) under net_products only.
const fs = require('fs');
const path = require('path');
const {
  test, expect, stack, sql, esc, configValue, setConfigRow, restoreConfigRow, createVoucher, createFreeShippingVoucher,
  applyVoucherInCart, addToCartAfterChoice, checkoutBankWireOrder, markOrderPaid, openAdminConfig,
} = require('./helpers');
const { openTabWithField, formSnapshot, postForm, getForm, actionWithToken } = require('./admin-form');

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 300_000));

const BASIS_KEY = 'SCM_COOKIE_VALUE_BASIS';
const COOKIELESS_KEY = 'SCM_COOKIE_GCM_COOKIELESS';
const NET = 'net_products';
const GROSS = 'gross_total';
const ADS = 'AW-123456789';
const GA4 = 'G-E2ETEST123';
const LABELS = { purchase: 'PuRcHaSe_1', checkout: 'ChEcK_out-1', paid: 'PaId_done-1' };
const VOUCHER = 'E2E10';
const FREE_SHIPPING_VOUCHER = 'E2EFREESHIP';
const LONG_AGO = '2000-01-01 00:00:00';
const PAID_WAIT_MS = 60_000;
const FIXTURE = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../php/fixtures/purchase-gross-2.3.0.json'), 'utf8')).orders;

/** What the e2e shop reports under the net basis (19.12 net products, 1.91 voucher, 7.00 shipping). */
const NET_EXPECTED = {
  plain: { value: 19.12, shipping: 7 },
  voucher: { value: 17.21, shipping: 7 },
  free_shipping: { value: 19.12, shipping: 0 },
};

const RESTORED_KEYS = [
  BASIS_KEY, COOKIELESS_KEY, 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_FORCE_DIRECT',
  'SCM_COOKIE_ADS_CONVERSION_LABEL', 'SCM_COOKIE_ADS_CHECKOUT_LABEL', 'SCM_COOKIE_ADS_PAID_LABEL', 'SCM_COOKIE_META_PIXEL_ID',
  'SCM_COOKIE_CLARITY_ID', 'SCM_COOKIE_EMIT_FROM',
];
const savedConfig = {};

function arrange(basis) {
  setConfigRow(BASIS_KEY, basis);
  setConfigRow(COOKIELESS_KEY, '0');
  setConfigRow('SCM_COOKIE_GTM_ID', '');
  setConfigRow('SCM_COOKIE_GA4_ID', GA4);
  setConfigRow('SCM_COOKIE_ADS_ID', ADS);
  setConfigRow('SCM_COOKIE_ADS_FORCE_DIRECT', '0');
  setConfigRow('SCM_COOKIE_ADS_CONVERSION_LABEL', LABELS.purchase);
  setConfigRow('SCM_COOKIE_ADS_CHECKOUT_LABEL', LABELS.checkout);
  setConfigRow('SCM_COOKIE_ADS_PAID_LABEL', LABELS.paid);
  setConfigRow('SCM_COOKIE_META_PIXEL_ID', '');
  setConfigRow('SCM_COOKIE_CLARITY_ID', '');
  setConfigRow('SCM_COOKIE_EMIT_FROM', LONG_AGO);
}

test.beforeAll(() => {
  RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); });
  createVoucher(VOUCHER, 10);
  createFreeShippingVoucher(FREE_SHIPPING_VOUCHER);
});

test.afterAll(() => {
  Object.entries(savedConfig).forEach(([name, original]) => restoreConfigRow(name, original));
  sql(`DELETE l FROM ps_cart_rule_lang l JOIN ps_cart_rule r ON r.id_cart_rule=l.id_cart_rule WHERE r.code='${esc(FREE_SHIPPING_VOUCHER)}'`);
  sql(`DELETE FROM ps_cart_rule WHERE code='${esc(FREE_SHIPPING_VOUCHER)}'`);
});

/* ---------- install and admin ---------- */

test.describe('Value basis setting', () => {
  test('New install', () => {
    stack('uninstall');
    stack('sync');
    stack('install');
    expect(configValue(BASIS_KEY), 'a fresh install seeds the net basis').toBe(NET);
    expect(configValue(COOKIELESS_KEY), 'and leaves cookieless measurement off').toBe('0');
  });

  test.describe('in the back office', () => {
    let admin;
    let configureUrl;

    test.beforeAll(async ({ browser }) => {
      setConfigRow(BASIS_KEY, GROSS);
      ({ page: admin, configureUrl } = await openAdminConfig(browser));
    });
    test.afterAll(async () => { await admin.close(); });
    test.beforeEach(() => { setConfigRow(BASIS_KEY, GROSS); });

    async function snapshotOfTheForm() {
      const tab = await openTabWithField(admin, configureUrl, BASIS_KEY);
      expect(tab, `a settings tab has a field named ${BASIS_KEY}`).not.toBeNull();
      const snapshot = await formSnapshot(admin, BASIS_KEY);
      expect(snapshot.submitName, 'the form has a submit button').toBeTruthy();
      return snapshot;
    }

    test('Switch to net', async () => {
      const snapshot = await snapshotOfTheForm();

      const response = await postForm(admin, snapshot, BASIS_KEY, NET);

      expect(response.status()).toBeLessThan(400);
      expect(configValue(BASIS_KEY)).toBe(NET);
      const back = await postForm(admin, snapshot, BASIS_KEY, GROSS);
      expect(back.status()).toBeLessThan(400);
      expect(configValue(BASIS_KEY), 'and back').toBe(GROSS);
    });

    test('the form offers exactly the two bases', async () => {
      await snapshotOfTheForm();
      const field = admin.locator(`[name="${BASIS_KEY}"]`);
      const values = await field.evaluateAll((els) => els.map((el) => (el.tagName === 'SELECT'
        ? Array.from(el.options).map((o) => o.value)
        : [el.value])).flat());
      expect(values.sort()).toEqual([GROSS, NET].sort());
    });

    test('Invalid basis', async () => {
      const snapshot = await snapshotOfTheForm();
      const control = await postForm(admin, snapshot, BASIS_KEY, NET);
      expect(control.status(), 'control: a valid POST is accepted').toBeLessThan(400);
      expect(configValue(BASIS_KEY)).toBe(NET);
      setConfigRow(BASIS_KEY, GROSS);

      for (const bad of ['margin', '', 'NET_PRODUCTS', 'net_products ', "net_products' OR '1'='1", '<b>net</b>']) {
        const response = await postForm(admin, snapshot, BASIS_KEY, bad);
        expect(configValue(BASIS_KEY), `${JSON.stringify(bad)} is not stored`).toBe(GROSS);
        expect(await response.text(), `an error is shown for ${JSON.stringify(bad)}`).toMatch(/alert-danger|module_error/);
      }

      const byGet = await getForm(admin, snapshot, BASIS_KEY, NET);
      expect(byGet.status()).toBeLessThan(500);
      expect(configValue(BASIS_KEY), 'a GET changes nothing').toBe(GROSS);

      await postForm(admin, snapshot, BASIS_KEY, NET, actionWithToken(snapshot, 'not-a-valid-token'));
      expect(configValue(BASIS_KEY), 'a wrong token changes nothing').toBe(GROSS);
      await postForm(admin, snapshot, BASIS_KEY, NET, actionWithToken(snapshot, null));
      expect(configValue(BASIS_KEY), 'a missing token changes nothing').toBe(GROSS);
    });
  });
});

/* ---------- orders ---------- */

const conversionsFor = (ga, label) => ga.events('conversion').filter((e) => String(e.params.send_to).endsWith(`/${label}`));
const hasAtMostTwoDecimals = (n) => typeof n === 'number' && Math.abs(n * 100 - Math.round(n * 100)) < 1e-9;
const withoutReference = ({ transaction_id: reference, ...rest }) => rest;

/**
 * A visitor who accepted everything buys product 1 (optionally with a voucher), the order is paid, and every value the page and
 * the status endpoint produced is collected.
 */
async function buyAndCollect(page, ga, { voucherCode = '', pay = true } = {}) {
  const paidAnswers = [];
  page.on('response', async (response) => {
    if (/paymentstatus/.test(response.url()) && response.request().method() === 'POST') {
      const answer = await response.json().catch(() => null);
      if (answer && answer.status === 'paid') { paidAnswers.push(answer.conversion); }
    }
  });

  await addToCartAfterChoice(page, 'accept');
  if (voucherCode) { await applyVoucherInCart(page, voucherCode); }
  let checkoutValue;
  const order = await checkoutBankWireOrder(page, 'value-basis', {
    beforePlacing: async () => { checkoutValue = await page.evaluate(() => (window.SCM_ECOM ? window.SCM_ECOM.checkoutValue : undefined)); },
  });

  const [purchase] = await ga.waitFor('purchase');
  await expect.poll(() => conversionsFor(ga, LABELS.purchase).length, { timeout: 30_000, message: 'purchase conversion sent' }).toBe(1);
  if (pay) {
    markOrderPaid(order.idOrder);
    await expect.poll(() => conversionsFor(ga, LABELS.paid).length, { timeout: PAID_WAIT_MS, message: 'payment-complete conversion sent' }).toBe(1);
  }
  const [begin] = ga.events('begin_checkout');
  const [checkoutConversion] = conversionsFor(ga, LABELS.checkout);
  return {
    order,
    purchase: purchase.params,
    purchaseConversion: conversionsFor(ga, LABELS.purchase)[0].params,
    paidConversion: pay ? conversionsFor(ga, LABELS.paid)[0].params : null,
    paidAnswer: paidAnswers[0] || null,
    beginCheckout: begin.params,
    checkoutConversion: checkoutConversion ? checkoutConversion.params : null,
    checkoutValue,
  };
}

test.describe('Gross basis reports what 2.3.0 reported (guard)', () => {
  test.beforeEach(() => { arrange(GROSS); });

  for (const [scenario, voucherCode] of [['plain', ''], ['voucher', VOUCHER]]) {
    test(`Gross basis is unchanged: ${scenario} order`, async ({ page, ga }) => {
      const recorded = FIXTURE[scenario];
      const bought = await buyAndCollect(page, ga, { voucherCode });

      expect(withoutReference(bought.purchase), 'the purchase payload equals the 2.3.0 payload key for key').toEqual(withoutReference(recorded.purchase));
      expect(bought.purchaseConversion.value).toBe(recorded.purchase.value);
      expect(bought.paidConversion.value).toBe(recorded.purchase.value);
      expect(bought.paidAnswer.value, 'the status endpoint').toBe(recorded.purchase.value);
      expect(bought.checkoutConversion.value, 'the checkout label keeps the sum of the displayed item prices').toBe(bought.beginCheckout.value);
      expect(bought.checkoutValue, 'no checkoutValue in the page data under gross_total').toBeUndefined();
    });
  }
});

test.describe('Net basis', () => {
  test.beforeEach(() => { arrange(NET); });

  for (const [scenario, voucherCode] of [['plain', ''], ['voucher', VOUCHER]]) {
    test(`Switch to net: ${scenario} order reports the net products value everywhere`, async ({ page, ga }) => {
      const expected = NET_EXPECTED[scenario];
      const bought = await buyAndCollect(page, ga, { voucherCode });

      expect(bought.purchase.value).toBeCloseTo(expected.value, 2);
      expect(bought.purchaseConversion.value).toBe(bought.purchase.value);
      expect(bought.paidConversion.value).toBe(bought.purchase.value);
      expect(bought.paidAnswer.value, 'the status endpoint answers the same number').toBe(bought.purchase.value);
      expect(bought.checkoutValue, 'the page data carries the cart value').toBeCloseTo(expected.value, 2);
      expect(bought.checkoutConversion.value, 'the checkout conversion uses it').toBe(bought.checkoutValue);
      expect(bought.checkoutConversion.value).toBe(bought.purchase.value);
      expect(bought.beginCheckout.value, 'the GA4 begin_checkout event keeps the sum of item prices').toBeCloseTo(FIXTURE.plain.totals.total_products_tax_excl, 2);
      expect(bought.purchase.shipping).toBeCloseTo(expected.shipping, 2);
      [bought.purchase.value, bought.purchase.tax, bought.purchase.shipping, ...bought.purchase.items.map((i) => i.price)]
        .forEach((n) => expect(hasAtMostTwoDecimals(n), `${n} has at most 2 decimals`).toBe(true));
    });
  }

  test('Voucher: 10 percent off the products, the shipping stays out of the value', async ({ page, ga }) => {
    const bought = await buyAndCollect(page, ga, { voucherCode: VOUCHER, pay: false });
    const [[products, discounts]] = sql(`SELECT total_products, total_discounts_tax_excl FROM ps_orders WHERE id_order=${bought.order.idOrder}`);

    expect(Number(discounts)).toBeGreaterThan(0);
    expect(bought.purchase.value).toBeCloseTo(Number(products) - Number(discounts), 2);
    expect(bought.purchase.coupon).toBe(VOUCHER);
  });

  test('Free-shipping voucher: the products total and no shipping', async ({ page, ga }) => {
    const bought = await buyAndCollect(page, ga, { voucherCode: FREE_SHIPPING_VOUCHER, pay: false });
    const recorded = FIXTURE.free_shipping.totals;

    expect(bought.purchase.value).toBeCloseTo(NET_EXPECTED.free_shipping.value, 2);
    expect(bought.purchase.value).toBeCloseTo(recorded.total_products_tax_excl, 2);
    expect(bought.purchase.shipping, 'the shipping reported is 0').toBe(0);
    expect(bought.purchaseConversion.value).toBe(bought.purchase.value);
    expect(bought.checkoutValue).toBeCloseTo(NET_EXPECTED.free_shipping.value, 2);
    expect(bought.checkoutConversion.value).toBe(bought.purchase.value);
  });
});
