// Payment-complete Google Ads conversion (OpenSpec change add-ads-payment-complete-conversion, spec google-ads-conversion-tracking).
// Scenario names are the spec scenario names. Red until 2.2.0 (SCM_COOKIE_ADS_PAID_LABEL, the paymentstatus front controller,
// #scm-payment-wait with scm_payment_wait.js, the bootstrap members, the admin field and status, the ledger columns) exists.
//
// Binding names: design.md, section "Test contract (fixed by the team leader, 2026-11-20)".
// Assumptions taken from that contract, recorded here because the contract does not spell them out:
//  - the endpoint URL and the token are read from #scm-payment-wait (data-url, data-token) of the confirmation page;
//  - the HMAC key is the secret string as stored (64 hex characters, not decoded);
//  - the currency is the order's own ISO code (the e2e shop runs in EUR; the contract's literal "PLN" is the production shop);
//  - both admin error texts (malformed label, label without Ads ID) carry "Etykieta konwersji (płatność zakończona)".
//
// One bank-wire order is placed in beforeAll (state PS_OS_BANKWIRE, unpaid). Its ledger row is deleted and its state
// rewritten before every test, which is exactly "an order the ledger has not seen yet". "Paid" is made the way the
// contract says: a ps_order_history row with a state whose paid flag is 1, plus ps_orders.current_state.
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  test, expect, stack, sql, esc, configValue, go, goRaw, openAdminConfig, placeBankWireOrder, expectedPurchaseValue, headVersion,
} = require('./helpers');

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 180_000));

const BASE_URL = 'http://localhost:' + (process.env.SCM_E2E_PORT || '8088');
const ADS_ID = 'AW-123456789';
const PAID_LABEL = 'PaId_done-1';
const PURCHASE_LABEL = 'AbCdEfGh_123';
const LABEL_KEY = 'SCM_COOKIE_ADS_PAID_LABEL';
const SECRET_KEY = 'SCM_COOKIE_PAYMENT_STATUS_SECRET';
const EMIT_FROM = 'SCM_COOKIE_EMIT_FROM';
const BLOCKED = 'SCM_COOKIE_PURCHASE_BLOCKED_STATES';
const LONG_AGO = '2000-01-01 00:00:00';
const FIELD = 'input[name="SCM_COOKIE_ADS_PAID_LABEL"]';
const LEDGER = 'ps_scm_cookie_purchase';
const TRACKING_REQUESTS = /googletagmanager\.com|google-analytics\.com|doubleclick\.net|googleadservices\.com|facebook\.net/;
const STATUS_REQUEST = /paymentstatus/;

const CHECK_INTERVAL_MS = 5000;
const WAIT_WINDOW_MS = 180_000;
const MAX_CHECKS_IN_A_WAIT = WAIT_WINDOW_MS / CHECK_INTERVAL_MS + 1;
const MAX_PAID_CHECKS = 60;
const TOKEN_FORGED_AGE_SECONDS = 3600;
const TOKEN_FORGED_LIFETIME_SECONDS = 600;

const RESTORED_KEYS = [
  'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_CONVERSION_LABEL',
  'SCM_COOKIE_ADS_CHECKOUT_LABEL', LABEL_KEY, 'SCM_COOKIE_ADS_FORCE_DIRECT', EMIT_FROM, BLOCKED,
];
const savedConfig = {};

/** Writes a configuration row, creating it when the installed module does not know the key yet (red phase). */
const setConfig = (name, value) => {
  if (configValue(name) === null) {
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${esc(name)}', '${esc(value)}', NOW(), NOW())`);
    return;
  }
  sql(`UPDATE ps_configuration SET value='${esc(value)}', date_upd=NOW() WHERE name='${esc(name)}'`);
};

/** Direct mode: no GTM container, GA4 and the Ads tag configured by the module. */
const setDirectMode = ({ paidLabel = PAID_LABEL, purchaseLabel = PURCHASE_LABEL, gtmId = '' } = {}) => {
  setConfig('SCM_COOKIE_GTM_ID', gtmId);
  setConfig('SCM_COOKIE_GA4_ID', gtmId ? '' : 'G-E2ETEST123');
  setConfig('SCM_COOKIE_ADS_ID', ADS_ID);
  setConfig('SCM_COOKIE_ADS_FORCE_DIRECT', '0');
  setConfig('SCM_COOKIE_ADS_CONVERSION_LABEL', purchaseLabel);
  setConfig('SCM_COOKIE_ADS_CHECKOUT_LABEL', '');
  setConfig(LABEL_KEY, paidLabel);
};

const stateIdOf = (name) => Number(configValue(name));

const CONSENT_COOKIE = 'scm_consent';

let order;
let guestCookies;
let historyBaseline;

const orderTotals = () => {
  const [[currency]] = sql(
    `SELECT c.iso_code FROM ps_orders o JOIN ps_currency c ON c.id_currency=o.id_currency WHERE o.id_order=${order.idOrder}`
  );
  return { value: expectedPurchaseValue(order.idOrder), currency };
};

/** The order is paid the way a payment module records it: a history row with a paid state, then current_state. */
const markOrderPaid = () => {
  const paid = stateIdOf('PS_OS_PAYMENT');
  sql(`INSERT INTO ps_order_history (id_employee, id_order, id_order_state, date_add) VALUES (0, ${order.idOrder}, ${paid}, NOW())`);
  sql(`UPDATE ps_orders SET current_state=${paid} WHERE id_order=${order.idOrder}`);
};

const markOrderFailed = () => {
  const failed = stateIdOf('PS_OS_ERROR');
  sql(`INSERT INTO ps_order_history (id_employee, id_order, id_order_state, date_add) VALUES (0, ${order.idOrder}, ${failed}, NOW())`);
  sql(`UPDATE ps_orders SET current_state=${failed} WHERE id_order=${order.idOrder}`);
};

const resetOrderToAwaitingPayment = () => {
  sql(`DELETE FROM ps_order_history WHERE id_order=${order.idOrder} AND id_order_history > ${historyBaseline}`);
  sql(`UPDATE ps_orders SET current_state=${order.state} WHERE id_order=${order.idOrder}`);
};

const forgetInLedger = () => {
  if (sql(`SHOW TABLES LIKE '${LEDGER}'`).length) { sql(`DELETE FROM ${LEDGER} WHERE id_order=${order.idOrder}`); }
};

/** Paid-claim time and the number of status checks of the order, from the ledger row. */
const paidLedger = () => {
  const rows = sql(`SELECT IFNULL(paid_emitted_at, 'NULL'), paid_checks FROM ${LEDGER} WHERE id_order=${order.idOrder}`);
  expect(rows, 'the order has a ledger row').toHaveLength(1);
  return { paidEmittedAt: rows[0][0] === 'NULL' ? null : rows[0][0], paidChecks: Number(rows[0][1]) };
};

const setPaidChecks = (count) => {
  sql(`UPDATE ${LEDGER} SET paid_checks=${Number(count)} WHERE id_order=${order.idOrder}`);
};

const arrange = async (context) => {
  setDirectMode();
  setConfig(EMIT_FROM, LONG_AGO);
  setConfig(BLOCKED, String(stateIdOf('PS_OS_ERROR')));
  forgetInLedger();
  resetOrderToAwaitingPayment();
  await context.addCookies(guestCookies);
};

const ORDER_CACHE = path.join(os.tmpdir(), `scm-e2e-12-order-${process.env.SCM_E2E_PORT || '8088'}.json`);
const ORDER_PLACING_ATTEMPTS = 3;
const ORDER_PLACING_TIMEOUT_MS = 60_000;

/** A failing test restarts the worker and with it beforeAll: the order (and its guest cookies) is placed once and reused while it still exists. */
async function reuseOrPlaceOrder(browser) {
  if (fs.existsSync(ORDER_CACHE)) {
    const cached = JSON.parse(fs.readFileSync(ORDER_CACHE, 'utf8'));
    const rows = sql(`SELECT reference FROM ps_orders WHERE id_order=${Number(cached.order.idOrder)}`);
    if (rows.length && rows[0][0] === cached.order.reference) { return cached; }
  }
  for (let attempt = 1; ; attempt += 1) {
    const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US' });
    context.setDefaultTimeout(ORDER_PLACING_TIMEOUT_MS);
    context.setDefaultNavigationTimeout(ORDER_PLACING_TIMEOUT_MS);
    try {
      const page = await context.newPage();
      await page.route(TRACKING_REQUESTS, (r) => r.abort());
      const placed = { order: await placeBankWireOrder(page, 'e2e-paid-conversion'), guestCookies: await context.cookies() };
      fs.writeFileSync(ORDER_CACHE, JSON.stringify(placed));
      return placed;
    } catch (err) {
      if (attempt >= ORDER_PLACING_ATTEMPTS) { throw err; }
    } finally {
      await context.close();
    }
  }
}

test.beforeAll(async ({ browser }) => {
  for (const name of RESTORED_KEYS) { savedConfig[name] = configValue(name); }
  setDirectMode();
  setConfig(EMIT_FROM, LONG_AGO);
  const placed = await reuseOrPlaceOrder(browser);
  order = placed.order;
  // The guest's identity is its session cookies; the banner choice made while placing the order is not
  // carried over, so each test starts without stored consent (go() accepts the banner when it shows).
  guestCookies = placed.guestCookies.filter((cookie) => cookie.name !== CONSENT_COOKIE);
  historyBaseline = Number(sql(`SELECT IFNULL(MAX(id_order_history), 0) FROM ps_order_history WHERE id_order=${order.idOrder}`)[0][0]);
});

test.afterAll(() => {
  forgetInLedger();
  resetOrderToAwaitingPayment();
  for (const [name, original] of Object.entries(savedConfig)) {
    if (original === null) {
      sql(`DELETE FROM ps_configuration WHERE name='${esc(name)}'`);
    } else {
      sql(`UPDATE ps_configuration SET value='${esc(original)}' WHERE name='${esc(name)}'`);
    }
  }
});

test('the module is at the head version with the paid label and the token secret', () => {
  expect(sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'")).toEqual([[headVersion()]]);
  expect(savedConfig[LABEL_KEY], `configuration row ${LABEL_KEY} exists (module 2.2.0)`).not.toBeNull();
  expect(configValue(SECRET_KEY), `configuration row ${SECRET_KEY} exists`).toMatch(/^[0-9a-f]{64}$/);
});

test.describe('Payment-complete conversion setting (admin)', () => {
  // Default mode on purpose: a failing case must not hide the others while the feature is missing.
  let admin;
  let configureUrl;

  test.beforeAll(async ({ browser }) => {
    setDirectMode({ paidLabel: '' });
    ({ page: admin, configureUrl } = await openAdminConfig(browser));
  });
  test.afterAll(async () => { await admin.close(); });

  async function openIntegrations() {
    await admin.goto(configureUrl);
    await admin.locator('a[href*="scm_tab=integrations"]').first().click();
    await admin.waitForLoadState('load');
  }

  async function saveIntegrations({ adsId, label }) {
    await openIntegrations();
    await admin.locator('input[name="SCM_COOKIE_ADS_ID"]').fill(adsId);
    const field = admin.locator(FIELD);
    await field.fill(label);
    // The field has an HTML pattern; the server-side validation is what is under test, so skip the browser check.
    await field.evaluate((el) => { el.form.noValidate = true; });
    await admin.locator('button[name="submitScmIntegrations"]').click();
    await admin.waitForLoadState('load');
  }

  test('the setting sits next to the other labels with the documented id and pattern', async () => {
    await openIntegrations();
    await expect(admin.locator('#scm-ads-paid-label')).toHaveCount(1);
    await expect(admin.locator('#scm-ads-paid-label')).toHaveAttribute('name', 'SCM_COOKIE_ADS_PAID_LABEL');
    await expect(admin.locator('#scm-ads-paid-label')).toHaveAttribute('pattern', await admin.locator('#scm-ads-checkout-label').getAttribute('pattern'));
    await expect(admin.locator('input[name="SCM_COOKIE_ADS_CONVERSION_LABEL"]')).toHaveCount(1);
  });

  test('Valid paid label saved', async () => {
    await saveIntegrations({ adsId: ADS_ID, label: ` ${PAID_LABEL} ` });
    expect(configValue(LABEL_KEY)).toBe(PAID_LABEL);
    await expect(admin.locator('.alert-success, .module_confirmation').first()).toBeVisible();
    await expect(admin.locator(FIELD)).toHaveValue(PAID_LABEL);
  });

  for (const malformed of ['abc/def', 'Paid out1', 'AW-1234/abcd', 'abc', 'x'.repeat(41), 'bad"><b>label']) {
    test(`Malformed paid label rejected: ${JSON.stringify(malformed)}`, async () => {
      setConfig(LABEL_KEY, 'KeptLabel_9');
      await saveIntegrations({ adsId: ADS_ID, label: malformed });
      expect(configValue(LABEL_KEY), 'nothing saved').toBe('KeptLabel_9');
      const error = admin.locator('.alert-danger, .module_error').first();
      await expect(error).toBeVisible();
      await expect(error).toContainText('Etykieta konwersji (płatność zakończona)');
    });
  }

  test('Paid label without Ads ID rejected', async () => {
    setConfig(LABEL_KEY, '');
    setConfig('SCM_COOKIE_ADS_ID', ADS_ID);
    await saveIntegrations({ adsId: '', label: PAID_LABEL });
    expect(configValue(LABEL_KEY), 'nothing saved').toBe('');
    expect(configValue('SCM_COOKIE_ADS_ID'), 'the Ads ID was not saved either').toBe(ADS_ID);
    const error = admin.locator('.alert-danger, .module_error').first();
    await expect(error).toContainText('Etykieta konwersji (płatność zakończona)');
    await expect(error).toContainText('wymaga podania identyfikatora konwersji');
  });

  test('Module is the sender', async () => {
    setDirectMode({ paidLabel: PAID_LABEL });
    await openIntegrations();
    const row = admin.locator('#scm-status-ads-paid');
    await expect(row).toContainText('Płatność zakończona:');
    await expect(row).toContainText('wysyłane przez moduł');
  });

  test('Container without direct send', async () => {
    setDirectMode({ paidLabel: PAID_LABEL, gtmId: 'GTM-E2ETEST' });
    await openIntegrations();
    const row = admin.locator('#scm-status-ads-paid');
    await expect(row).toContainText('Płatność zakończona:');
    await expect(row).toContainText('wymaga wysyłki bezpośredniej');
  });

  test('No label', async () => {
    setDirectMode({ paidLabel: '' });
    await openIntegrations();
    const row = admin.locator('#scm-status-ads-paid');
    await expect(row).toContainText('Płatność zakończona:');
    await expect(row).toContainText('wyłączone');
  });
});

const paidConversions = (ga) => ga.events('conversion').filter((e) => e.params.send_to === `${ADS_ID}/${PAID_LABEL}`);
const purchaseConversions = (ga) => ga.events('conversion').filter((e) => e.params.send_to === `${ADS_ID}/${PURCHASE_LABEL}`);
const statusRequests = (requests) => requests.urls.filter((u) => STATUS_REQUEST.test(u));

/** Opens the confirmation page, accepting the banner, and waits until the page scripts ran. */
async function openConfirmation(page, ga) {
  ga.clear();
  await go(page, order.confirmationUrl);
  await page.waitForLoadState('load');
  await expect.poll(() => ga.entries().length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);
}

/** A visitor in a fresh browser context (new storage, same guest cookies) with its own dataLayer and status request log. */
async function openVisitor(browser) {
  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US' });
  await context.addCookies(guestCookies);
  const page = await context.newPage();
  await page.route(TRACKING_REQUESTS, (r) => r.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  await page.addInitScript(() => {
    window.__events = [];
    const dl = (window.dataLayer = window.dataLayer || []);
    const orig = dl.push;
    dl.push = function () {
      for (let i = 0; i < arguments.length; i++) {
        window.__events.push(JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments[i]))));
      }
      return orig.apply(this, arguments);
    };
  });
  const answers = [];
  page.on('response', async (res) => {
    if (STATUS_REQUEST.test(res.url()) && res.request().method() === 'POST') {
      answers.push(await res.json().catch(() => ({ status: 'unreadable' })));
    }
  });
  const conversions = async (label) => (await page.evaluate(() => window.__events))
    .filter((e) => e[0] === 'event' && e[1] === 'conversion' && String(e[2].send_to).endsWith(`/${label}`));
  return { context, page, answers, conversions };
}

test.describe('Payment-complete conversion on the storefront', () => {
  test.describe.configure({ mode: 'default' });
  test.beforeEach(async ({ context }) => { await arrange(context); });
  test.afterEach(() => { resetOrderToAwaitingPayment(); });

  test('Order already paid when the page loads', async ({ page, ga, requests }) => {
    markOrderPaid();
    const { value, currency } = orderTotals();

    await openConfirmation(page, ga);

    await expect.poll(() => paidConversions(ga).length, { message: 'payment-complete conversion sent' }).toBe(1);
    const [conversion] = paidConversions(ga);
    expect(conversion.params.send_to).toBe(`${ADS_ID}/${PAID_LABEL}`);
    expect(conversion.params.value).toBeCloseTo(value, 2);
    expect(conversion.params.currency).toBe(currency);
    expect(conversion.params.transaction_id).toBe(order.reference);
    await expect.poll(() => purchaseConversions(ga).length, { message: 'purchase conversion unchanged' }).toBe(1);

    await page.waitForTimeout(2 * CHECK_INTERVAL_MS);
    expect(paidConversions(ga)).toHaveLength(1);
    expect(purchaseConversions(ga)).toHaveLength(1);
    expect(statusRequests(requests)).toHaveLength(1);
    expect(paidLedger().paidEmittedAt).not.toBeNull();
  });

  test('Tpay notification arrives after the buyer returns', async ({ page, ga, requests }) => {
    await openConfirmation(page, ga);
    await expect.poll(() => statusRequests(requests).length, { message: 'the page asks for the payment status' }).toBeGreaterThan(0);
    expect(paidConversions(ga)).toHaveLength(0);

    await page.waitForTimeout(20_000);
    expect(paidConversions(ga), 'still unpaid after 20 seconds').toHaveLength(0);
    markOrderPaid();
    const askedBeforePayment = statusRequests(requests).length;

    await expect.poll(() => paidConversions(ga).length, { timeout: 3 * CHECK_INTERVAL_MS, message: 'conversion within about 5 s of the payment' }).toBe(1);
    const [conversion] = paidConversions(ga);
    expect(conversion.params.transaction_id).toBe(order.reference);
    expect(conversion.params.value).toBeCloseTo(orderTotals().value, 2);

    const askedAtConversion = statusRequests(requests).length;
    expect(askedAtConversion).toBeGreaterThan(askedBeforePayment);
    await page.waitForTimeout(2 * CHECK_INTERVAL_MS + 2000);
    expect(statusRequests(requests), 'the page asks no further').toHaveLength(askedAtConversion);
    expect(paidConversions(ga)).toHaveLength(1);
    await expect.poll(() => purchaseConversions(ga).length, { message: 'purchase conversion unchanged' }).toBe(1);
  });

  test('Unpaid order', async ({ page, ga, requests }) => {
    test.setTimeout(WAIT_WINDOW_MS + 150_000);
    const startedAt = Date.now();
    await openConfirmation(page, ga);
    await expect.poll(() => statusRequests(requests).length, { message: 'the page asks for the payment status' }).toBeGreaterThan(0);

    await page.waitForTimeout(Math.max(0, startedAt + WAIT_WINDOW_MS + 2 * CHECK_INTERVAL_MS - Date.now()));
    const askedInWindow = statusRequests(requests).length;
    expect(askedInWindow).toBeGreaterThanOrEqual(30);
    expect(askedInWindow).toBeLessThanOrEqual(MAX_CHECKS_IN_A_WAIT);

    await page.waitForTimeout(2 * CHECK_INTERVAL_MS);
    expect(statusRequests(requests), 'the page stopped asking after the wait period').toHaveLength(askedInWindow);
    expect(paidConversions(ga)).toHaveLength(0);
    expect(purchaseConversions(ga)).toHaveLength(1);
    expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: askedInWindow });

    await page.reload();
    await page.waitForLoadState('load');
    await expect.poll(() => statusRequests(requests).length, { message: 'reloading starts a new wait' }).toBeGreaterThan(askedInWindow);
  });

  test('Page reloaded after the conversion was sent', async ({ page, ga, requests }) => {
    markOrderPaid();
    await openConfirmation(page, ga);
    await expect.poll(() => paidConversions(ga).length).toBe(1);

    const askedBeforeReload = statusRequests(requests).length;
    ga.clear();
    await page.reload();
    await page.waitForLoadState('load');
    await expect.poll(() => ga.entries().length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);
    await expect.poll(() => statusRequests(requests).length, { message: 'the reloaded page asks once' }).toBeGreaterThan(askedBeforeReload);
    await page.waitForTimeout(2 * CHECK_INTERVAL_MS);

    expect(paidConversions(ga)).toHaveLength(0);
    expect(statusRequests(requests)).toHaveLength(askedBeforeReload + 1);
  });

  test('Page reloaded after the conversion was sent: a second browser context sends nothing', async ({ page, ga, browser }) => {
    markOrderPaid();
    await openConfirmation(page, ga);
    await expect.poll(() => paidConversions(ga).length).toBe(1);

    const second = await openVisitor(browser);
    try {
      await go(second.page, order.confirmationUrl);
      await expect.poll(() => second.answers.length, { message: 'the second context asks for the payment status' }).toBeGreaterThan(0);
      expect(second.answers[0]).toEqual({ status: 'done' });
      expect(await second.conversions(PAID_LABEL)).toHaveLength(0);
    } finally {
      await second.context.close();
    }
    expect(paidConversions(ga)).toHaveLength(1);
  });

  test('Advertising not granted', async ({ page, ga, requests, browser }) => {
    markOrderPaid();
    ga.clear();
    await goRaw(page, order.confirmationUrl);
    await page.locator('#scm-btn-reject-all').click();
    await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
    await page.waitForTimeout(3 * CHECK_INTERVAL_MS);

    expect(statusRequests(requests), 'the payment status is never asked').toEqual([]);
    expect(paidConversions(ga)).toHaveLength(0);
    expect(paidLedger().paidEmittedAt).toBeNull();
    expect(paidLedger().paidChecks).toBe(0);

    const later = await openVisitor(browser);
    try {
      await go(later.page, order.confirmationUrl);
      await expect.poll(async () => (await later.conversions(PAID_LABEL)).length, { message: 'a later visit with consent reports the order' }).toBe(1);
    } finally {
      await later.context.close();
    }
  });

  test('Consent granted on the confirmation page', async ({ page, ga, requests }) => {
    markOrderPaid();
    ga.clear();
    await goRaw(page, order.confirmationUrl);
    await page.waitForTimeout(2 * CHECK_INTERVAL_MS);
    expect(statusRequests(requests), 'nothing is asked before the grant').toEqual([]);

    await page.locator('#scm-btn-accept-all').click();

    await expect.poll(() => paidConversions(ga).length, { message: 'conversion after the grant' }).toBe(1);
    expect(statusRequests(requests)).toHaveLength(1);
    await page.waitForTimeout(2 * CHECK_INTERVAL_MS);
    expect(paidConversions(ga)).toHaveLength(1);
  });

  test('Container is the sender', async ({ page, ga, requests }) => {
    setDirectMode({ gtmId: 'GTM-E2ETEST' });
    markOrderPaid();
    await openConfirmation(page, ga);
    await page.waitForTimeout(2 * CHECK_INTERVAL_MS);

    await expect(page.locator('#scm-payment-wait')).toHaveCount(0);
    expect(statusRequests(requests)).toEqual([]);
    expect(paidConversions(ga)).toHaveLength(0);
    expect(paidLedger().paidEmittedAt).toBeNull();
  });

  test('No paid label: the page does not wait for payment', async ({ page, ga, requests }) => {
    setDirectMode({ paidLabel: '' });
    markOrderPaid();
    await openConfirmation(page, ga);
    await page.waitForTimeout(2 * CHECK_INTERVAL_MS);

    await expect(page.locator('#scm-payment-wait')).toHaveCount(0);
    expect(statusRequests(requests)).toEqual([]);
    expect(paidConversions(ga)).toHaveLength(0);
    await expect.poll(() => purchaseConversions(ga).length, { message: 'purchase conversion unchanged' }).toBe(1);
  });
});

const sign = (idOrder, expires, secret) => {
  const mac = crypto.createHmac('sha256', secret).update(`scm_paid|${idOrder}|${expires}`).digest('hex');
  return `${idOrder}.${expires}.${mac}`;
};
const nowSeconds = () => Math.floor(Date.now() / 1000);

test.describe('Payment status endpoint', () => {
  test.describe.configure({ mode: 'default' });
  let endpoint;
  let token;

  test.beforeEach(async ({ context }) => {
    await arrange(context);
    const html = await (await context.request.get(order.confirmationUrl)).text();
    const element = html.match(/<div[^>]*id="scm-payment-wait"[^>]*>/);
    expect(element, 'the confirmation page carries #scm-payment-wait').not.toBeNull();
    const attribute = (name) => {
      const found = element[0].match(new RegExp(`${name}="([^"]*)"`));
      expect(found, `#scm-payment-wait has ${name}`).not.toBeNull();
      return found[1].replace(/&amp;/g, '&');
    };
    endpoint = new URL(attribute('data-url'), BASE_URL).toString();
    token = attribute('data-token');
  });
  test.afterEach(() => { resetOrderToAwaitingPayment(); });

  const post = (request, value) => request.post(endpoint, { form: value === undefined ? {} : { token: value }, maxRedirects: 0 });

  test('the token has the documented shape and the forging helper matches the server', async ({ request }) => {
    expect(token).toMatch(new RegExp(`^${order.idOrder}\\.\\d{10}\\.[0-9a-f]{64}$`));
    const [, expires] = token.split('.');
    expect(Number(expires) - nowSeconds()).toBeLessThanOrEqual(900);
    expect(Number(expires) - nowSeconds()).toBeGreaterThan(800);
    const secret = configValue(SECRET_KEY);
    expect(secret).toMatch(/^[0-9a-f]{64}$/);
    expect(token).toBe(sign(order.idOrder, expires, secret));
    const response = await post(request, sign(order.idOrder, nowSeconds() + TOKEN_FORGED_LIFETIME_SECONDS, secret));
    expect(response.status(), 'a correctly forged token is accepted').toBe(200);
  });

  test('Unpaid order', async ({ request }) => {
    const response = await post(request, token);
    expect(response.status()).toBe(200);
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(await response.json()).toEqual({ status: 'pending' });
    expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: 1 });
  });

  test('Paid order first check', async ({ request }) => {
    markOrderPaid();
    const { value } = orderTotals();
    const response = await post(request, token);
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.status).toBe('paid');
    expect(Object.keys(body).sort()).toEqual(['conversion', 'status']);
    expect(Object.keys(body.conversion).sort()).toEqual(['currency', 'transaction_id', 'value']);
    expect(body.conversion.value).toBeCloseTo(value, 2);
    expect(body.conversion.currency).toBe(orderTotals().currency);
    expect(body.conversion.transaction_id).toBe(order.reference);
    expect(paidLedger().paidEmittedAt).not.toBeNull();
  });

  test('Already reported', async ({ request }) => {
    markOrderPaid();
    expect((await (await post(request, token)).json()).status).toBe('paid');
    const second = await post(request, token);
    expect(second.status()).toBe(200);
    expect(await second.json()).toEqual({ status: 'done' });
  });

  test('Failed order', async ({ request }) => {
    markOrderFailed();
    const response = await post(request, token);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'stop' });
    expect(paidLedger().paidEmittedAt).toBeNull();
  });

  const tamperings = [
    ['a changed order id', (t, secret) => t.replace(/^\d+/, String(order.idOrder + 1))],
    ['a wrong signature', (t) => t.replace(/.$/, (c) => (c === '0' ? '1' : '0'))],
    ['a token signed with another secret', () => sign(order.idOrder, nowSeconds() + TOKEN_FORGED_LIFETIME_SECONDS, 'f'.repeat(64))],
    ['an expired token', (t, secret) => sign(order.idOrder, nowSeconds() - TOKEN_FORGED_AGE_SECONDS, secret)],
    ['a validly signed token of an order the ledger never saw', (t, secret) => sign(99999999, nowSeconds() + TOKEN_FORGED_LIFETIME_SECONDS, secret)],
    ['a token with a negative order id', (t, secret) => sign(-1, nowSeconds() + TOKEN_FORGED_LIFETIME_SECONDS, secret)],
    ['a token with a sql fragment as order id', () => `${order.idOrder} OR 1=1.${nowSeconds() + 600}.${'a'.repeat(64)}`],
    ['two parts only', (t) => t.split('.').slice(0, 2).join('.')],
    ['an empty token', () => ''],
    ['garbage', () => 'not-a-token'],
  ];
  for (const [name, tamper] of tamperings) {
    test(`Tampered or foreign token: ${name}`, async ({ request }) => {
      markOrderPaid();
      const response = await post(request, tamper(token, configValue(SECRET_KEY)));
      expect(response.status()).toBe(403);
      expect(await response.json()).toEqual({ status: 'error' });
      expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: 0 });
    });
  }

  test('Tampered or foreign token: no token field at all', async ({ request }) => {
    markOrderPaid();
    const response = await post(request, undefined);
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual({ status: 'error' });
    expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: 0 });
  });

  test('Tampered or foreign token: a token in the query string only is not read', async ({ request }) => {
    markOrderPaid();
    const response = await request.post(`${endpoint}${endpoint.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`, { maxRedirects: 0 });
    expect(response.status()).toBe(403);
    expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: 0 });
  });

  for (const method of ['GET', 'PUT', 'DELETE']) {
    test(`Wrong method: ${method} with a valid token`, async ({ request }) => {
      markOrderPaid();
      const response = await request.fetch(`${endpoint}${endpoint.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`, {
        method, form: { token }, maxRedirects: 0,
      });
      expect(response.status()).toBe(405);
      expect(response.headers().allow).toContain('POST');
      expect(await response.json()).toEqual({ status: 'error' });
      expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: 0 });
    });
  }

  test('Missing token secret: any token is rejected with 403, not a server error', async ({ request }) => {
    markOrderPaid();
    const secret = configValue(SECRET_KEY);
    expect(secret, 'the secret exists before it is removed').toMatch(/^[0-9a-f]{64}$/);
    sql(`DELETE FROM ps_configuration WHERE name='${SECRET_KEY}'`);
    try {
      for (const value of [token, '', 'not-a-token']) {
        const response = await post(request, value);
        expect(response.status()).toBe(403);
        expect(await response.json()).toEqual({ status: 'error' });
      }
    } finally {
      setConfig(SECRET_KEY, secret);
    }
    expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: 0 });
  });

  test('Missing token secret: repeated requests write no log row', async ({ request }) => {
    markOrderPaid();
    const secret = configValue(SECRET_KEY);
    expect(secret, 'the secret exists before it is removed').toMatch(/^[0-9a-f]{64}$/);
    const logRowCount = () => Number(sql('SELECT COUNT(*) FROM ps_log')[0][0]);
    sql(`DELETE FROM ps_configuration WHERE name='${SECRET_KEY}'`);
    const rowsBefore = logRowCount();
    try {
      for (const value of [token, '', 'not-a-token', token, '', 'not-a-token']) {
        const response = await post(request, value);
        expect(response.status()).toBe(403);
        expect(await response.json()).toEqual({ status: 'error' });
      }
      expect(logRowCount(), 'an anonymous request must not add a ps_log row').toBe(rowsBefore);
    } finally {
      setConfig(SECRET_KEY, secret);
    }
    expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: 0 });
  });

  test('Paid label cleared after the token was issued: stop, and the order is not reported', async ({ request }) => {
    markOrderPaid();
    setConfig(LABEL_KEY, '');

    const response = await post(request, token);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'stop' });
    expect(paidLedger().paidEmittedAt).toBeNull();
  });

  test('Check limit reached', async ({ request }) => {
    expect((await (await post(request, token)).json()).status).toBe('pending');
    setPaidChecks(MAX_PAID_CHECKS - 1);

    const last = await post(request, token);
    expect(await last.json()).toEqual({ status: 'pending' });
    expect(paidLedger().paidChecks).toBe(MAX_PAID_CHECKS);

    markOrderPaid();
    const beyond = await post(request, token);
    expect(beyond.status()).toBe(200);
    expect(await beyond.json()).toEqual({ status: 'stop' });
    expect(paidLedger()).toEqual({ paidEmittedAt: null, paidChecks: MAX_PAID_CHECKS });
  });

  test('Order predates the emission start', async ({ request }) => {
    markOrderPaid();
    const tomorrow = new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 19).replace('T', ' ');
    setConfig(EMIT_FROM, tomorrow);

    const response = await post(request, token);
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'stop' });
    expect(paidLedger().paidEmittedAt).toBeNull();
  });
});
