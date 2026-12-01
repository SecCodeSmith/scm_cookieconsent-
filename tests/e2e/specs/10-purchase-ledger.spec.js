// Purchase ledger (spec conversion-tracking: "Purchase emitted once per order", "Purchase gated on order state",
// "No purchase for orders before the emission start time", "Ads conversion follows the purchase claim").
// Contract: openspec/changes/fix-purchase-conversions-and-mobile-product-page/contract-purchase-ledger.md section 6.
//
// One bank-wire order is placed in beforeAll. Its ledger row is deleted and its state rewritten before
// every test, which is exactly "an order the ledger has not seen yet". The browser's sessionStorage is
// cleared (or a new context is used) wherever the test must prove that the server, not the browser,
// holds the once-per-order guard.
const { test, expect, stack, sql, esc, setMode, go, addToCart, fillGuest, chooseCarrier, adminPath, headVersion } = require('./helpers');

test.describe.configure({ mode: 'default' });
test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 240_000));

const ADMIN = adminPath();
const BASE_URL = 'http://localhost:' + (process.env.SCM_E2E_PORT || '8088');
const PRE_LEDGER_VERSION_REF = '94d97a6'; // 1.9.0, the last version without the payment guard and the ledger

const TABLE = 'ps_scm_cookie_purchase';
const LEDGER_COLUMNS = [
  'id_order', 'order_reference', 'first_view_at', 'first_view_state', 'last_view_at',
  'emitted_at', 'emitted_state', 'value_basis', 'value', 'diagnostic_at',
  'paid_emitted_at', 'paid_checks',
];
const BLOCKED = 'SCM_COOKIE_PURCHASE_BLOCKED_STATES';
const SAVED = 'SCM_COOKIE_PURCHASE_BLOCKED_SAVED';
const EMIT_FROM = 'SCM_COOKIE_EMIT_FROM';
const LONG_AGO = '2000-01-01 00:00:00';
const SHOP_DATETIME = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const INVALID_DATE_MESSAGE = 'Nieprawidłowa data';

const ADS_ID = 'AW-123456789';
const ADS_LABEL = 'AbCdEfGh_123';

const SQL_NULL_MARKER = '<NULL>';
const GOOGLE_AND_META_REQUESTS = /googletagmanager\.com|google-analytics\.com|doubleclick\.net|facebook\.net|connect\.facebook/;

/** Value of a configuration row: null when the row is missing, SQL_NULL_MARKER for a NULL value, else the text. */
const configValue = (name) => {
  const rows = sql(`SELECT CONCAT('[', IFNULL(value, '${SQL_NULL_MARKER}'), ']') FROM ps_configuration WHERE name='${name}'`);
  return rows.length ? rows[0][0].slice(1, -1) : null;
};

/** Writes a configuration row, creating it when the installed module does not know the key yet. */
const setConfigRow = (name, value) => {
  if (configValue(name) === null) {
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${name}', '${esc(value)}', NOW(), NOW())`);
    return;
  }
  sql(`UPDATE ps_configuration SET value='${esc(value)}', date_upd=NOW() WHERE name='${name}'`);
};

/** Puts a value read by configValue() back: a missing row is deleted again, a NULL value is restored as NULL. */
const restoreConfigRow = (name, original) => {
  if (original === null) {
    sql(`DELETE FROM ps_configuration WHERE name='${name}'`);
  } else if (original === SQL_NULL_MARKER) {
    sql(`UPDATE ps_configuration SET value=NULL WHERE name='${name}'`);
  } else {
    sql(`UPDATE ps_configuration SET value='${esc(original)}' WHERE name='${name}'`);
  }
};

/** What stack('config') must be given to put a value read by configValue() back. */
const configRestoreValue = (value) => (value === null || value === SQL_NULL_MARKER ? '' : value);

const stateIdOf = (name) => Number(configValue(name));

const setOrderState = (idOrder, idState) => {
  sql(`UPDATE ps_orders SET current_state=${Number(idState)} WHERE id_order=${Number(idOrder)}`);
};

const moduleVersion = () => {
  const rows = sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'");
  return rows.length ? rows[0][0] : null;
};

const ledgerTableExists = () => sql(`SHOW TABLES LIKE '${TABLE}'`).length > 0;

const requireLedgerTable = () => {
  expect(ledgerTableExists(), `the ledger table ${TABLE} exists`).toBe(true);
};

const ledgerRowCount = (idOrder) => {
  requireLedgerTable();
  return Number(sql(`SELECT COUNT(*) FROM ${TABLE} WHERE id_order=${Number(idOrder)}`)[0][0]);
};

/** The ledger row of an order, or null when there is none. */
const ledgerRow = (idOrder) => {
  requireLedgerTable();
  const rows = sql(
    `SELECT order_reference, first_view_state, IFNULL(emitted_at, '${SQL_NULL_MARKER}'), IFNULL(emitted_state, '${SQL_NULL_MARKER}'), IFNULL(value_basis, '${SQL_NULL_MARKER}') ` +
    `FROM ${TABLE} WHERE id_order=${Number(idOrder)}`
  );
  if (!rows.length) { return null; }
  const [reference, firstViewState, emittedAt, emittedState, valueBasis] = rows[0];
  return {
    reference,
    firstViewState: Number(firstViewState),
    emitted: emittedAt !== SQL_NULL_MARKER,
    emittedState: emittedState === SQL_NULL_MARKER ? null : Number(emittedState),
    valueBasis: valueBasis === SQL_NULL_MARKER ? null : valueBasis,
  };
};

/** Makes the ledger forget an order (a no-op while the table does not exist). */
const forgetInLedger = (idOrder) => {
  if (ledgerTableExists()) { sql(`DELETE FROM ${TABLE} WHERE id_order=${Number(idOrder)}`); }
};

/**
 * Address step for Poland. The country switch re-renders the form by AJAX; with the Google requests
 * blocked the page is interactive before the theme bound its change handler, so the selection is
 * repeated until the form no longer offers states.
 */
async function fillPolishAddress(page) {
  const form = page.locator('.js-address-form');
  await expect(async () => {
    await form.locator('select[name="id_country"]').selectOption({ label: 'Poland' });
    await expect(form.locator('select[name="id_state"]')).toHaveCount(0, { timeout: 3000 });
  }).toPass({ timeout: 30_000 });
  await form.locator('input[name="address1"]').fill('Testowa 1');
  await form.locator('input[name="postcode"]').fill('00-001');
  await form.locator('input[name="city"]').fill('Warszawa');
  await page.locator('button[name="confirm-addresses"]').click();
}

/** Guest journey with the bank-wire payment module; returns the confirmation URL and the order. */
async function placeBankWireOrder(page) {
  await addToCart(page, 1);
  await page.goto('/cart?action=show');
  await page.locator('.cart-detailed-actions a.btn-primary, .checkout a.btn-primary').first().click();
  await page.waitForURL(/order/);
  await fillGuest(page, `ledger-${Date.now()}@example.com`);
  await page.locator('#delivery-address').waitFor({ state: 'visible' });
  await fillPolishAddress(page);
  await page.locator('#checkout-delivery-step.-current').waitFor();
  await chooseCarrier(page, 'My carrier');
  await page.locator('input[name="payment-option"][data-module-name="ps_wirepayment"]').check();
  await page.locator('input[id="conditions_to_approve[terms-and-conditions]"]').check();
  await page.locator('#payment-confirmation button[type="submit"]:not([disabled]):not(.disabled)').click();
  await page.waitForURL(/order-confirmation/);
  const [row] = sql('SELECT id_order, reference, current_state FROM ps_orders ORDER BY id_order DESC LIMIT 1');
  return { confirmationUrl: page.url(), idOrder: Number(row[0]), reference: row[1], state: Number(row[2]) };
}

/** Open the confirmation page and wait until the page scripts ran (the consent default is pushed). */
async function openConfirmation(page, ga, url) {
  ga.clear();
  await go(page, url);
  await page.waitForLoadState('load');
  await expect.poll(() => ga.entries().length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);
}

async function reloadConfirmation(page, ga, { clearBrowserStorage }) {
  if (clearBrowserStorage) { await page.evaluate(() => window.sessionStorage.clear()); }
  ga.clear();
  await page.reload();
  await page.waitForLoadState('load');
  await expect.poll(() => ga.entries().length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);
}

/** dataLayer recorder of the `ga` fixture, for the extra contexts of the multi-context tests. */
const RECORD_PUSHES = () => {
  const dl = (window.dataLayer = window.dataLayer || []);
  const orig = dl.push;
  dl.push = function () {
    for (let i = 0; i < arguments.length; i++) {
      const e = arguments[i];
      let norm;
      try {
        norm = Object.prototype.toString.call(e) === '[object Arguments]'
          ? { gtag: JSON.parse(JSON.stringify(Array.prototype.slice.call(e))) }
          : JSON.parse(JSON.stringify(e));
      } catch (err) { norm = { unserialisable: String(e) }; }
      try { window.__scmRecord(norm); } catch (err) {}
    }
    return orig.apply(this, arguments);
  };
};

/** A fresh browser context (new storage) carrying the guest cookies, with its dataLayer recorded. */
async function openRecordedContext(browser, cookies) {
  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US' });
  await context.addCookies(cookies);
  const page = await context.newPage();
  const entries = [];
  await page.exposeFunction('__scmRecord', (entry) => { entries.push(entry); });
  await page.addInitScript(RECORD_PUSHES);
  await page.route(GOOGLE_AND_META_REQUESTS, (r) => r.abort());
  const purchases = () => entries.filter((e) => (e.event === 'purchase') || (e.gtag && e.gtag[0] === 'event' && e.gtag[1] === 'purchase'));
  return { context, page, entries, purchases };
}

const savedConfig = {};
let order;
let guestCookies;
let bankWireState;
let paidState;
let errorState;

test.beforeAll(async ({ browser }) => {
  for (const name of [BLOCKED, SAVED, EMIT_FROM, 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_CONVERSION_LABEL', 'SCM_COOKIE_ADS_FORCE_DIRECT']) {
    savedConfig[name] = configValue(name);
  }
  paidState = stateIdOf('PS_OS_PAYMENT');
  bankWireState = stateIdOf('PS_OS_BANKWIRE');
  errorState = stateIdOf('PS_OS_ERROR');
  setMode('gtag');
  setConfigRow(BLOCKED, String(errorState));
  setConfigRow(EMIT_FROM, LONG_AGO);

  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US' });
  const page = await context.newPage();
  await page.route(GOOGLE_AND_META_REQUESTS, (r) => r.abort());
  order = await placeBankWireOrder(page);
  guestCookies = await context.cookies();
  await context.close();
});

test.afterAll(() => {
  for (const [name, original] of Object.entries(savedConfig)) {
    restoreConfigRow(name, original);
  }
});

test.describe('order confirmation page', () => {
  test.beforeEach(async ({ context }) => {
    setMode('gtag');
    setConfigRow(BLOCKED, String(errorState));
    setConfigRow(EMIT_FROM, LONG_AGO);
    forgetInLedger(order.idOrder);
    setOrderState(order.idOrder, paidState);
    await context.addCookies(guestCookies);
  });

  test.afterEach(() => {
    setOrderState(order.idOrder, order.state);
  });

  test('Paid order, first view: exactly one purchase and the ledger row has emitted_at set', async ({ page, ga }) => {
    await openConfirmation(page, ga, order.confirmationUrl);

    const [purchase] = await ga.waitFor('purchase');
    expect(ga.events('purchase')).toHaveLength(1);
    expect(purchase.params.transaction_id).toBe(order.reference);
    expect(ledgerRowCount(order.idOrder)).toBe(1);
    const row = ledgerRow(order.idOrder);
    expect(row.emitted).toBe(true);
    expect(row.emittedState).toBe(paidState);
    expect(row.valueBasis).toBe(configValue('SCM_COOKIE_VALUE_BASIS'));
    expect(row.reference).toBe(order.reference);
  });

  test('A page that carries the purchase is never stored in the browser cache (no replay on back/forward)', async ({ page, ga }) => {
    const documentResponse = page.waitForResponse((r) => r.request().resourceType() === 'document'
      && r.url().includes('order-confirmation') && r.status() === 200);
    await openConfirmation(page, ga, order.confirmationUrl);
    await ga.waitFor('purchase');

    const cacheControl = (await documentResponse).headers()['cache-control'] || '';
    expect(cacheControl).toContain('no-store');
  });

  test('Reload: no second purchase, even when the browser storage is gone', async ({ page, ga }) => {
    await openConfirmation(page, ga, order.confirmationUrl);
    await ga.waitFor('purchase');

    await reloadConfirmation(page, ga, { clearBrowserStorage: true });

    expect(ga.events('purchase')).toHaveLength(0);
    await expect(page.locator('script[data-scm-gcm="purchase"]')).toHaveCount(0);
    expect(ledgerRowCount(order.idOrder)).toBe(1);
    expect(ledgerRow(order.idOrder).emitted).toBe(true);
  });

  test('A second browser context (new storage): no purchase', async ({ page, ga, browser }) => {
    await openConfirmation(page, ga, order.confirmationUrl);
    await ga.waitFor('purchase');

    const second = await openRecordedContext(browser, guestCookies);
    try {
      await second.page.goto(order.confirmationUrl);
      await second.page.waitForLoadState('load');
      await expect.poll(() => second.entries.length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);

      expect(second.purchases()).toHaveLength(0);
      await expect(second.page.locator('script[data-scm-gcm="purchase"]')).toHaveCount(0);
    } finally {
      await second.context.close();
    }
    expect(ledgerRowCount(order.idOrder)).toBe(1);
    expect(ledgerRow(order.idOrder).emitted).toBe(true);
  });

  test('Two contexts opening the confirmation URL concurrently: exactly one purchase across both, and one row', async ({ browser }) => {
    const first = await openRecordedContext(browser, guestCookies);
    const second = await openRecordedContext(browser, guestCookies);
    try {
      await Promise.all([first.page.goto(order.confirmationUrl), second.page.goto(order.confirmationUrl)]);
      await Promise.all([first.page.waitForLoadState('load'), second.page.waitForLoadState('load')]);
      await expect.poll(() => Math.min(first.entries.length, second.entries.length), { message: 'both pages ran their scripts' }).toBeGreaterThan(0);

      expect(first.purchases().length + second.purchases().length).toBe(1);
      expect(ledgerRowCount(order.idOrder)).toBe(1);
      expect(ledgerRow(order.idOrder).emitted).toBe(true);
    } finally {
      await first.context.close();
      await second.context.close();
    }
  });

  test('Order in a blocked state: no purchase and a held row; moved out of it and reloaded: one purchase; another reload: none', async ({ page, ga }) => {
    setOrderState(order.idOrder, errorState);
    await openConfirmation(page, ga, order.confirmationUrl);
    expect(ga.events('purchase')).toHaveLength(0);
    await expect(page.locator('script[data-scm-gcm="purchase"]')).toHaveCount(0);
    expect(ledgerRowCount(order.idOrder)).toBe(1);
    const held = ledgerRow(order.idOrder);
    expect(held.emitted).toBe(false);
    expect(held.firstViewState).toBe(errorState);

    setOrderState(order.idOrder, paidState);
    await reloadConfirmation(page, ga, { clearBrowserStorage: false });
    const [purchase] = await ga.waitFor('purchase');
    expect(ga.events('purchase')).toHaveLength(1);
    expect(purchase.params.transaction_id).toBe(order.reference);
    const emitted = ledgerRow(order.idOrder);
    expect(emitted.emitted).toBe(true);
    expect(emitted.emittedState).toBe(paidState);
    expect(emitted.firstViewState).toBe(errorState);

    await reloadConfirmation(page, ga, { clearBrowserStorage: true });
    expect(ga.events('purchase')).toHaveLength(0);
    expect(ledgerRowCount(order.idOrder)).toBe(1);
  });

  test('Order awaiting payment (bank wire, not blocked): one purchase on the first view, none after it is paid', async ({ page, ga }) => {
    setOrderState(order.idOrder, bankWireState);
    await openConfirmation(page, ga, order.confirmationUrl);
    const [purchase] = await ga.waitFor('purchase');
    expect(ga.events('purchase')).toHaveLength(1);
    expect(purchase.params.transaction_id).toBe(order.reference);
    const row = ledgerRow(order.idOrder);
    expect(row.emitted).toBe(true);
    expect(row.emittedState).toBe(bankWireState);

    setOrderState(order.idOrder, paidState);
    await reloadConfirmation(page, ga, { clearBrowserStorage: true });
    expect(ga.events('purchase')).toHaveLength(0);
    expect(ledgerRowCount(order.idOrder)).toBe(1);
  });

  test('EMIT_FROM one day in the future: a new paid order emits nothing and has no row', async ({ page, ga }) => {
    const tomorrow = sql("SELECT DATE_FORMAT(NOW() + INTERVAL 1 DAY, '%Y-%m-%d %H:%i:%s')")[0][0];
    setConfigRow(EMIT_FROM, tomorrow);
    const fresh = await placeBankWireOrder(page);
    setOrderState(fresh.idOrder, paidState);

    await openConfirmation(page, ga, fresh.confirmationUrl);
    expect(ga.events('purchase')).toHaveLength(0);
    await expect(page.locator('script[data-scm-gcm="purchase"]')).toHaveCount(0);
    expect(ledgerRowCount(fresh.idOrder)).toBe(0);

    await reloadConfirmation(page, ga, { clearBrowserStorage: true });
    expect(ga.events('purchase')).toHaveLength(0);
    expect(ledgerRowCount(fresh.idOrder)).toBe(0);
  });
});

test.describe('direct mode: Google Ads conversion follows the purchase claim', () => {
  test.beforeEach(async ({ context }) => {
    stack('config', 'GTM_ID', '');
    stack('config', 'GA4_ID', 'G-E2ETEST123');
    setConfigRow('SCM_COOKIE_ADS_ID', ADS_ID);
    setConfigRow('SCM_COOKIE_ADS_CONVERSION_LABEL', ADS_LABEL);
    setConfigRow('SCM_COOKIE_ADS_FORCE_DIRECT', '1');
    setConfigRow(BLOCKED, String(errorState));
    setConfigRow(EMIT_FROM, LONG_AGO);
    forgetInLedger(order.idOrder);
    setOrderState(order.idOrder, paidState);
    await context.addCookies(guestCookies);
  });

  test.afterEach(() => {
    setOrderState(order.idOrder, order.state);
  });

  test('first view: one conversion with the order reference', async ({ page, ga }) => {
    await openConfirmation(page, ga, order.confirmationUrl);

    const [conversion] = await ga.waitFor('conversion');
    expect(ga.events('conversion')).toHaveLength(1);
    expect(conversion.params.send_to).toBe(`${ADS_ID}/${ADS_LABEL}`);
    expect(conversion.params.transaction_id).toBe(order.reference);
    expect(ga.events('purchase')).toHaveLength(1);
    expect(ledgerRow(order.idOrder).emitted).toBe(true);
  });

  test('reload: no second conversion, even when the browser storage is gone', async ({ page, ga }) => {
    await openConfirmation(page, ga, order.confirmationUrl);
    await ga.waitFor('conversion');

    await reloadConfirmation(page, ga, { clearBrowserStorage: true });

    expect(ga.events('conversion')).toHaveLength(0);
    expect(ga.events('purchase')).toHaveLength(0);
    expect(ledgerRow(order.idOrder).emitted).toBe(true);
  });

  test('held order (blocked state): no conversion', async ({ page, ga }) => {
    setOrderState(order.idOrder, errorState);

    await openConfirmation(page, ga, order.confirmationUrl);

    expect(ga.events('conversion')).toHaveLength(0);
    expect(ga.events('purchase')).toHaveLength(0);
    expect(ledgerRow(order.idOrder).emitted).toBe(false);
  });

  test.afterAll(() => {
    stack('config', 'GTM_ID', configRestoreValue(savedConfig.SCM_COOKIE_GTM_ID));
    stack('config', 'GA4_ID', configRestoreValue(savedConfig.SCM_COOKIE_GA4_ID));
  });
});

test.describe('back office: emission start time field', () => {
  const STORED = '2026-01-02 03:04:05';
  let admin;
  let configureUrl;

  const openTab = async () => {
    const url = new URL(configureUrl);
    url.searchParams.set('scm_tab', 'conversions');
    await admin.goto(url.toString());
    await admin.locator('#scm-conversions-form').waitFor();
  };

  const submit = async () => {
    await admin.locator('button[name="submitScmConversions"]').click();
    await admin.locator('#scm-conversions-form').waitFor();
  };

  test.beforeAll(async ({ browser }) => {
    admin = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 1500, height: 1000 } });
    await admin.goto(ADMIN);
    await admin.locator('#email').fill('e2e@example.com');
    await admin.locator('#passwd').fill('e2e-Passw0rd');
    await admin.locator('#submit_login').click();
    await admin.waitForURL(/token=|_token=|dashboard|\/improve\/|\/sell\//);
    const href = await admin.locator('a[href*="/improve/modules/manage"]').first().getAttribute('href');
    await admin.goto(href);
    const configure = admin.locator('[data-tech-name="scm_cookieconsent"] a[href*="configure"], a[href*="configure/scm_cookieconsent"], a[href*="configure=scm_cookieconsent"]').first();
    await configure.waitFor({ state: 'attached', timeout: 30_000 });
    await admin.goto(await configure.getAttribute('href'));
    configureUrl = admin.url();
  });

  test.afterAll(async () => { await admin.close(); });

  test.beforeEach(() => {
    setConfigRow(EMIT_FROM, STORED);
    setConfigRow(BLOCKED, String(errorState));
    setConfigRow(SAVED, '0');
  });

  test.afterEach(() => {
    restoreConfigRow(BLOCKED, savedConfig[BLOCKED]);
    restoreConfigRow(SAVED, savedConfig[SAVED]);
    setConfigRow(EMIT_FROM, LONG_AGO);
  });

  test('the field shows the stored value', async () => {
    await openTab();

    await expect(admin.locator('input#scm-emit-from[name="SCM_COOKIE_EMIT_FROM"]')).toHaveCount(1);
    await expect(admin.locator('#scm-emit-from')).toHaveValue(STORED);
    await expect(admin.locator('#scm-conversions-form')).toContainText('Zakupy są wysyłane tylko dla zamówień złożonych od tej chwili.');
  });

  test('the stored value is escaped in the field', async () => {
    const hostile = 'x"><i id="scm-injected">y';
    setConfigRow(EMIT_FROM, hostile);

    await openTab();

    await expect(admin.locator('#scm-injected')).toHaveCount(0);
    await expect(admin.locator('#scm-emit-from')).toHaveValue(hostile);
  });

  test('a valid save stores the date together with the blocked states', async () => {
    const valid = '2031-05-06 07:08:09';
    const shipped = stateIdOf('PS_OS_SHIPPING');
    await openTab();

    await admin.locator('#scm-emit-from').fill(valid);
    await admin.locator(`#scm-blocked-state-${shipped}`).check();
    await submit();

    expect(configValue(EMIT_FROM)).toBe(valid);
    expect(configValue(BLOCKED)).toBe([errorState, shipped].sort((a, b) => a - b).join(','));
    await expect(admin.locator('body')).toContainText('Ustawienia konwersji zostały zapisane.');
    await expect(admin.locator('#scm-emit-from')).toHaveValue(valid);
  });

  const invalidInputs = {
    'empty': '',
    'whitespace only': '   ',
    'free text': 'tomorrow',
    'date without time': '2026-11-19',
    'time without seconds': '2026-11-19 10:00',
    'slashes instead of dashes': '2026/11/19 10:00:00',
    'month 13': '2026-13-01 10:00:00',
    'day that does not exist': '2026-02-30 10:00:00',
    'hour 25': '2026-11-19 25:00:00',
    'trailing text': '2026-11-19 10:00:00 and more',
    'quote injection': "2026-11-19 10:00:00' OR 1=1 --",
  };

  for (const [label, value] of Object.entries(invalidInputs)) {
    test(`an invalid save (${label}) shows the error and changes nothing`, async () => {
      const shipped = stateIdOf('PS_OS_SHIPPING');
      await openTab();
      await expect(admin.locator('#scm-emit-from')).toHaveCount(1);

      await admin.locator('#scm-emit-from').fill(value);
      await admin.locator(`#scm-blocked-state-${shipped}`).check();
      await submit();

      await expect(admin.locator('body')).toContainText(INVALID_DATE_MESSAGE);
      await expect(admin.locator('body')).not.toContainText('Ustawienia konwersji zostały zapisane.');
      expect(configValue(EMIT_FROM)).toBe(STORED);
      expect(configValue(BLOCKED)).toBe(String(errorState));
      expect(configValue(SAVED)).toBe('0');
    });
  }
});

test.describe('install, upgrade and uninstall', () => {
  const secondsBetweenValueAndWrite = () => Number(sql(
    `SELECT ABS(TIMESTAMPDIFF(SECOND, value, date_upd)) FROM ps_configuration WHERE name='${EMIT_FROM}'`
  )[0][0]);
  const WRITTEN_JUST_NOW_SECONDS = 5;

  const ledgerColumns = () => sql(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='${TABLE}' ORDER BY ORDINAL_POSITION`
  ).map((r) => r[0]);

  const expectLedgerTableAsContracted = () => {
    expect(ledgerTableExists(), `${TABLE} exists`).toBe(true);
    expect(ledgerColumns()).toEqual(LEDGER_COLUMNS);
    const [[primary]] = sql(
      `SELECT GROUP_CONCAT(COLUMN_NAME) FROM information_schema.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='${TABLE}' AND CONSTRAINT_NAME='PRIMARY'`
    );
    expect(primary).toBe('id_order');
  };

  const expectEmitFromSetToNow = () => {
    expect(configValue(EMIT_FROM)).toMatch(SHOP_DATETIME);
    expect(secondsBetweenValueAndWrite()).toBeLessThanOrEqual(WRITTEN_JUST_NOW_SECONDS);
  };

  // The file-level setup wrote an EMIT_FROM row for the other tests. An uninstall that predates the ledger
  // leaves it behind, so the pre-ledger starting points below drop it explicitly; the last test proves
  // that the real uninstall removes the key on its own.
  const installPreLedgerVersion = () => {
    stack('uninstall');
    stack('sync', PRE_LEDGER_VERSION_REF);
    sql(`DELETE FROM ps_configuration WHERE name='${EMIT_FROM}'`);
    stack('install');
  };

  test.afterAll(() => {
    stack('sync');
    if (moduleVersion() === null) { stack('install'); } else { stack('upgrade'); }
  });

  test('install creates the table and sets EMIT_FROM to the install time', () => {
    stack('uninstall');
    stack('sync');
    stack('install');

    expectLedgerTableAsContracted();
    expectEmitFromSetToNow();
  });

  test('upgrade from 1.9.0 creates the table and sets EMIT_FROM; an existing non-empty value is kept, an empty one is replaced', () => {
    installPreLedgerVersion();
    expect(moduleVersion()).toBe('1.9.0');
    expect(ledgerTableExists()).toBe(false);
    expect(configValue(EMIT_FROM)).toBeNull();

    stack('sync');
    stack('upgrade');
    expect(moduleVersion()).toBe(headVersion());
    expectLedgerTableAsContracted();
    expectEmitFromSetToNow();

    installPreLedgerVersion();
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${EMIT_FROM}', '2020-01-01 00:00:00', NOW(), NOW())`);
    stack('sync');
    stack('upgrade');
    expect(configValue(EMIT_FROM)).toBe('2020-01-01 00:00:00');

    installPreLedgerVersion();
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${EMIT_FROM}', '', '2000-01-01 00:00:00', '2000-01-01 00:00:00')`);
    stack('sync');
    stack('upgrade');
    expectEmitFromSetToNow();
  });

  test('uninstall drops the table and the key', () => {
    stack('uninstall');
    stack('sync');
    stack('install');
    expect(ledgerTableExists()).toBe(true);
    expect(configValue(EMIT_FROM)).not.toBeNull();

    stack('uninstall');

    expect(ledgerTableExists()).toBe(false);
    expect(configValue(EMIT_FROM)).toBeNull();
  });
});
