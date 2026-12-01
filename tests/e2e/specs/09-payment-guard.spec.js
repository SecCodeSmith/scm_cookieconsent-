// Payment guard, 2.0.1 (spec conversion-tracking: "Purchase gated on order state", "Back-office access control").
// The guard is a BLOCK list: a purchase is held only while the order's current state is blocked (default: error,
// cancelled, refund). An order still awaiting payment (Tpay redirects back before its notification, bank wire and
// cash on delivery are always unpaid at that moment) sends its purchase on the first confirmation render.
//
// One bank-wire order is placed once (state PS_OS_BANKWIRE, unpaid) and its confirmation page is
// reopened with different current states, written straight into ps_orders.
const { test, expect, stack, sql, setMode, go, addToCart, fillGuest, chooseCarrier, adminPath, headVersion } = require('./helpers');

test.describe.configure({ mode: 'default' });
test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 240_000));

const ADMIN = adminPath();
const BASE_URL = 'http://localhost:' + (process.env.SCM_E2E_PORT || '8088');
const PRE_GUARD_VERSION_REF = '94d97a6'; // 1.9.0, the last version without the payment guard

const BLOCKED = 'SCM_COOKIE_PURCHASE_BLOCKED_STATES';
const SAVED = 'SCM_COOKIE_PURCHASE_BLOCKED_SAVED';
const OLD_ALLOW_KEYS = ['SCM_COOKIE_PURCHASE_STATES', 'SCM_COOKIE_PURCHASE_STATES_SAVED'];
const LEDGER_TABLE = 'ps_scm_cookie_purchase';

const SQL_NULL_MARKER = '<NULL>';

/**
 * Value of a configuration row: null when the row is missing, SQL_NULL_MARKER for a NULL value, else the text.
 * The value is wrapped in brackets because sql() drops blank lines, which would hide an empty string.
 */
const configValue = (name) => {
  const rows = sql(`SELECT CONCAT('[', IFNULL(value, '${SQL_NULL_MARKER}'), ']') FROM ps_configuration WHERE name='${name}'`);
  return rows.length ? rows[0][0].slice(1, -1) : null;
};

/** What stack('config') must be given to put a value read by configValue() back. */
const configRestoreValue = (value) => (value === null || value === SQL_NULL_MARKER ? '' : value);

const stateIdOf = (name) => Number(configValue(name));

const setOrderState = (idOrder, idState) => {
  sql(`UPDATE ps_orders SET current_state=${Number(idState)} WHERE id_order=${Number(idOrder)}`);
};

/** The defaults a fresh install seeds: error, cancelled and refund, canonical (ascending, unique). */
const defaultBlockedIds = () => [...new Set(['PS_OS_ERROR', 'PS_OS_CANCELED', 'PS_OS_REFUND'].map(stateIdOf))].sort((a, b) => a - b);

/** The ledger row of an order, or null: emitted flag and the state at first view. */
const ledgerRow = (idOrder) => {
  const rows = sql(
    `SELECT first_view_state, emitted_at IS NOT NULL FROM ${LEDGER_TABLE} WHERE id_order=${Number(idOrder)}`
  );
  return rows.length ? { firstViewState: Number(rows[0][0]), emitted: rows[0][1] === '1' } : null;
};

const forgetInLedger = (idOrder) => {
  sql(`DELETE FROM ${LEDGER_TABLE} WHERE id_order=${Number(idOrder)}`);
};

const moduleVersion = () => {
  const rows = sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'");
  return rows.length ? rows[0][0] : null;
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
  await fillGuest(page, `guard-${Date.now()}@example.com`);
  await page.locator('#delivery-address').waitFor({ state: 'visible' });
  await fillPolishAddress(page);
  await page.locator('#checkout-delivery-step.-current').waitFor();
  await chooseCarrier(page, 'My carrier');
  await page.locator('input[name="payment-option"][data-module-name="ps_wirepayment"]').check();
  await page.locator('input[id="conditions_to_approve[terms-and-conditions]"]').check();
  await page.locator('#payment-confirmation button[type="submit"]:not([disabled]):not(.disabled)').click();
  await page.waitForURL(/order-confirmation/);
  const [order] = sql('SELECT id_order, reference, current_state FROM ps_orders ORDER BY id_order DESC LIMIT 1');
  return { confirmationUrl: page.url(), idOrder: Number(order[0]), reference: order[1], state: Number(order[2]) };
}

/** Open the confirmation page and wait until the page scripts ran (the consent default is pushed). */
async function openConfirmation(page, ga, url) {
  ga.clear();
  await go(page, url);
  await page.waitForLoadState('load');
  await expect.poll(() => ga.entries().length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);
}

async function expectNoPurchase(page, ga) {
  expect(ga.events('purchase')).toHaveLength(0);
  await expect(page.locator('script[data-scm-gcm="purchase"]')).toHaveCount(0);
}

let order;
let guestCookies;
let blockedBefore;
let savedFlagBefore;

test.beforeAll(async ({ browser }) => {
  setMode('gtag');
  blockedBefore = configValue(BLOCKED);
  savedFlagBefore = configValue(SAVED);

  const context = await browser.newContext({ baseURL: BASE_URL, locale: 'en-US' });
  const page = await context.newPage();
  await page.route(/googletagmanager\.com|google-analytics\.com|doubleclick\.net|facebook\.net|connect\.facebook/, (r) => r.abort());
  order = await placeBankWireOrder(page);
  guestCookies = await context.cookies();
  await context.close();
});

test.afterAll(() => {
  if (blockedBefore !== null) { stack('config', 'PURCHASE_BLOCKED_STATES', configRestoreValue(blockedBefore)); }
  if (savedFlagBefore !== null) { stack('config', 'PURCHASE_BLOCKED_SAVED', configRestoreValue(savedFlagBefore)); }
});

test.describe('order confirmation page', () => {
  test.beforeEach(async ({ context }) => {
    stack('config', 'PURCHASE_BLOCKED_STATES', defaultBlockedIds().join(','));
    forgetInLedger(order.idOrder);
    setOrderState(order.idOrder, order.state);
    await context.addCookies(guestCookies);
  });

  test.afterEach(() => {
    setOrderState(order.idOrder, order.state);
    stack('config', 'PURCHASE_BLOCKED_STATES', configRestoreValue(blockedBefore));
  });

  test('Tpay-like order confirmed while awaiting payment: one purchase on the first render, none after it is paid', async ({ page, ga }) => {
    expect(order.state).toBe(stateIdOf('PS_OS_BANKWIRE'));
    expect(defaultBlockedIds()).not.toContain(order.state);
    await openConfirmation(page, ga, order.confirmationUrl);
    const [purchase] = await ga.waitFor('purchase');
    expect(ga.events('purchase')).toHaveLength(1);
    expect(purchase.params.transaction_id).toBe(order.reference);
    await expect(page.locator('script[data-scm-gcm="purchase"]')).toHaveCount(1);
    expect(ledgerRow(order.idOrder)).toEqual({ firstViewState: order.state, emitted: true });

    setOrderState(order.idOrder, stateIdOf('PS_OS_PAYMENT'));
    ga.clear();
    await page.reload();
    await page.waitForLoadState('load');
    await expect.poll(() => ga.entries().length).toBeGreaterThan(0);
    await expectNoPurchase(page, ga);
  });

  for (const stateName of ['PS_OS_ERROR', 'PS_OS_CANCELED']) {
    test(`Blocked state ${stateName}: no purchase and a held ledger row; paid and reloaded: exactly one purchase`, async ({ page, ga }) => {
      const blocked = stateIdOf(stateName);
      setOrderState(order.idOrder, blocked);
      await openConfirmation(page, ga, order.confirmationUrl);
      await expectNoPurchase(page, ga);
      expect(ledgerRow(order.idOrder)).toEqual({ firstViewState: blocked, emitted: false });

      ga.clear();
      await page.reload();
      await page.waitForLoadState('load');
      await expect.poll(() => ga.entries().length).toBeGreaterThan(0);
      await expectNoPurchase(page, ga);

      setOrderState(order.idOrder, stateIdOf('PS_OS_PAYMENT'));
      ga.clear();
      await page.reload();
      await page.waitForLoadState('load');
      const [purchase] = await ga.waitFor('purchase');
      expect(ga.events('purchase')).toHaveLength(1);
      expect(purchase.params.transaction_id).toBe(order.reference);
      await expect(page.locator('script[data-scm-gcm="purchase"]')).toHaveCount(1);
      expect(ledgerRow(order.idOrder)).toEqual({ firstViewState: blocked, emitted: true });
    });
  }

  test('Empty block list: an order in the error state still sends its purchase', async ({ page, ga }) => {
    stack('config', 'PURCHASE_BLOCKED_STATES', '');
    setOrderState(order.idOrder, stateIdOf('PS_OS_ERROR'));
    await openConfirmation(page, ga, order.confirmationUrl);
    const [purchase] = await ga.waitFor('purchase');
    expect(ga.events('purchase')).toHaveLength(1);
    expect(purchase.params.transaction_id).toBe(order.reference);
  });
});

test.describe('back office: Conversions tab', () => {
  let admin;
  let configureUrl;

  const tabUrl = (token) => {
    const url = new URL(configureUrl);
    url.searchParams.set('scm_tab', 'conversions');
    if (token !== undefined) { url.searchParams.set('token', token); }
    return url.toString();
  };

  const openTab = async () => {
    await admin.goto(tabUrl());
    await admin.locator('#scm-conversions-form').waitFor();
  };

  const checkedStateIds = async () => admin.locator('input[name="SCM_COOKIE_PURCHASE_BLOCKED_STATES[]"]:checked')
    .evaluateAll((boxes) => boxes.map((b) => Number(b.value)).sort((a, b) => a - b));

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
    stack('config', 'PURCHASE_BLOCKED_STATES', '');
    stack('config', 'PURCHASE_BLOCKED_SAVED', '0');
  });

  test.afterEach(() => {
    stack('config', 'PURCHASE_BLOCKED_STATES', configRestoreValue(blockedBefore));
    stack('config', 'PURCHASE_BLOCKED_SAVED', savedFlagBefore === null ? '0' : configRestoreValue(savedFlagBefore));
  });

  test('Empty block list is valid: no "no purchase" warning exists, with an empty or a filled list', async () => {
    await openTab();
    await expect(admin.locator('#scm-warning-no-purchase-states')).toHaveCount(0);

    stack('config', 'PURCHASE_BLOCKED_STATES', String(stateIdOf('PS_OS_ERROR')));
    await openTab();
    await expect(admin.locator('#scm-warning-no-purchase-states')).toHaveCount(0);
  });

  test('checkboxes reflect the stored list', async () => {
    const paid = stateIdOf('PS_OS_PAYMENT');
    const bankWire = stateIdOf('PS_OS_BANKWIRE');
    const shipped = stateIdOf('PS_OS_SHIPPING');
    stack('config', 'PURCHASE_BLOCKED_STATES', [paid, shipped].sort((a, b) => a - b).join(','));
    await openTab();
    await expect(admin.locator(`#scm-blocked-state-${paid}`)).toBeChecked();
    await expect(admin.locator(`#scm-blocked-state-${shipped}`)).toBeChecked();
    await expect(admin.locator(`#scm-blocked-state-${bankWire}`)).not.toBeChecked();
    expect(await checkedStateIds()).toEqual([paid, shipped].sort((a, b) => a - b));
    await expect(admin.locator('a[data-scm-tab="conversions"]')).toBeVisible();
  });

  test('unreviewed warning shows before the first save and disappears after it', async () => {
    await openTab();
    await expect(admin.locator('#scm-warning-states-unreviewed')).toBeVisible();
    await expect(admin.locator('#scm-warning-states-unreviewed')).toContainText('Sprawdź listę statusów');

    await admin.locator(`#scm-blocked-state-${stateIdOf('PS_OS_PAYMENT')}`).check();
    await admin.locator('button[name="submitScmConversions"]').click();
    await admin.locator('#scm-conversions-form').waitFor();
    await expect(admin.locator('#scm-warning-states-unreviewed')).toBeHidden();
    expect(configValue(SAVED)).toBe('1');
  });

  test('saving stores the canonical comma list and sets the reviewed flag', async () => {
    const paid = stateIdOf('PS_OS_PAYMENT');
    const bankWire = stateIdOf('PS_OS_BANKWIRE');
    const shipped = stateIdOf('PS_OS_SHIPPING');
    stack('config', 'PURCHASE_BLOCKED_STATES', String(bankWire));
    await openTab();

    await admin.locator(`#scm-blocked-state-${bankWire}`).uncheck();
    await admin.locator(`#scm-blocked-state-${shipped}`).check();
    await admin.locator(`#scm-blocked-state-${paid}`).check();
    await admin.locator('button[name="submitScmConversions"]').click();
    await admin.locator('#scm-conversions-form').waitFor();

    expect(configValue(BLOCKED)).toBe([paid, shipped].sort((a, b) => a - b).join(','));
    expect(configValue(SAVED)).toBe('1');
    await expect(admin.locator('body')).toContainText('Ustawienia konwersji zostały zapisane.');
    expect(await checkedStateIds()).toEqual([paid, shipped].sort((a, b) => a - b));

    for (const id of await admin.locator('input[name="SCM_COOKIE_PURCHASE_BLOCKED_STATES[]"]:checked').evaluateAll((b) => b.map((x) => x.value))) {
      await admin.locator(`#scm-blocked-state-${id}`).uncheck();
    }
    await admin.locator('button[name="submitScmConversions"]').click();
    await admin.locator('#scm-conversions-form').waitFor();
    expect(['', SQL_NULL_MARKER]).toContain(configValue(BLOCKED)); // the row exists: an empty list is '' or NULL, never missing
    await expect(admin.locator('#scm-warning-no-purchase-states')).toHaveCount(0);
  });

  test('Settings change by GET: no setting is changed', async () => {
    stack('config', 'PURCHASE_BLOCKED_STATES', String(stateIdOf('PS_OS_PAYMENT')));
    const before = { states: configValue(BLOCKED), saved: configValue(SAVED) };
    expect(before.states).toBe(String(stateIdOf('PS_OS_PAYMENT'))); // the setting exists, so "unchanged" is meaningful
    const attacker = stateIdOf('PS_OS_BANKWIRE');

    await admin.goto(`${tabUrl()}&submitScmConversions=1&SCM_COOKIE_PURCHASE_BLOCKED_STATES%5B%5D=${attacker}`);
    await admin.locator('#scm-conversions-form').waitFor();

    expect(configValue(BLOCKED)).toBe(before.states);
    expect(configValue(SAVED)).toBe(before.saved);
  });

  test('Missing or wrong token: a POST with a wrong token changes nothing', async () => {
    stack('config', 'PURCHASE_BLOCKED_STATES', String(stateIdOf('PS_OS_PAYMENT')));
    const before = { states: configValue(BLOCKED), saved: configValue(SAVED) };
    expect(before.states).toBe(String(stateIdOf('PS_OS_PAYMENT'))); // the setting exists, so "unchanged" is meaningful
    const form = { submitScmConversions: '1', 'SCM_COOKIE_PURCHASE_BLOCKED_STATES[]': String(stateIdOf('PS_OS_BANKWIRE')) };

    await admin.request.post(tabUrl('wrong-token-value'), { form });
    const url = new URL(tabUrl());
    url.searchParams.delete('token');
    await admin.request.post(url.toString(), { form });

    expect(configValue(BLOCKED)).toBe(before.states);
    expect(configValue(SAVED)).toBe(before.saved);
  });
});

test.describe('back office: employee with view but without the configure right', () => {
  const VIEWER_EMAIL = 'e2e-viewer@example.com';
  const VIEWER_PASSWORD = 'e2e-Passw0rd'; // same hash as the stack admin, copied below
  const PROFILE_NAME = 'e2e-view-only';
  const TAB_ROLE_READ = ['ADMINDASHBOARD', 'ADMINMODULES', 'ADMINMODULESSF'].map((tab) => `ROLE_MOD_TAB_${tab}_READ`);
  const MODULE_ROLE_READ = 'ROLE_MOD_MODULE_SCM_COOKIECONSENT_READ';

  const removeViewer = () => {
    sql(`DELETE FROM ps_employee_shop WHERE id_employee IN (SELECT id_employee FROM ps_employee WHERE email='${VIEWER_EMAIL}')`);
    sql(`DELETE FROM ps_employee WHERE email='${VIEWER_EMAIL}'`);
    const profiles = `SELECT id_profile FROM ps_profile_lang WHERE name='${PROFILE_NAME}'`;
    sql(`DELETE FROM ps_access WHERE id_profile IN (${profiles})`);
    sql(`DELETE FROM ps_module_access WHERE id_profile IN (${profiles})`);
    sql(`DELETE FROM ps_profile WHERE id_profile IN (${profiles})`);
    sql(`DELETE FROM ps_profile_lang WHERE name='${PROFILE_NAME}'`);
  };

  const createViewer = () => {
    const [[idProfile]] = sql('INSERT INTO ps_profile () VALUES (); SELECT LAST_INSERT_ID()');
    sql(`INSERT INTO ps_profile_lang (id_lang, id_profile, name) SELECT id_lang, ${Number(idProfile)}, '${PROFILE_NAME}' FROM ps_lang`);
    const tabRoles = TAB_ROLE_READ.map((slug) => `'${slug}'`).join(',');
    sql(`INSERT INTO ps_access (id_profile, id_authorization_role) SELECT ${Number(idProfile)}, id_authorization_role FROM ps_authorization_role WHERE slug IN (${tabRoles})`);
    sql(`INSERT INTO ps_module_access (id_profile, id_authorization_role) SELECT ${Number(idProfile)}, id_authorization_role FROM ps_authorization_role WHERE slug='${MODULE_ROLE_READ}'`);
    sql(
      'INSERT INTO ps_employee (id_profile, id_lang, lastname, firstname, email, passwd, last_passwd_gen, active, bo_theme, default_tab, stats_date_from, stats_date_to, stats_compare_from, stats_compare_to, stats_compare_option, preselect_date_range) ' +
      `SELECT ${Number(idProfile)}, id_lang, 'Viewer', 'E2E', '${VIEWER_EMAIL}', passwd, last_passwd_gen, 1, bo_theme, default_tab, stats_date_from, stats_date_to, stats_compare_from, stats_compare_to, stats_compare_option, preselect_date_range FROM ps_employee WHERE id_employee=1`
    );
    sql(`INSERT INTO ps_employee_shop (id_employee, id_shop) SELECT id_employee, 1 FROM ps_employee WHERE email='${VIEWER_EMAIL}'`);
  };

  test.beforeAll(() => { removeViewer(); createViewer(); });
  test.afterAll(() => {
    removeViewer();
    stack('config', 'PURCHASE_BLOCKED_STATES', configRestoreValue(blockedBefore));
    stack('config', 'PURCHASE_BLOCKED_SAVED', savedFlagBefore === null ? '0' : configRestoreValue(savedFlagBefore));
  });

  test('Missing configure right: a POST with a valid token for that employee changes nothing', async ({ browser }) => {
    const paid = stateIdOf('PS_OS_PAYMENT');
    const bankWire = stateIdOf('PS_OS_BANKWIRE');
    stack('config', 'PURCHASE_BLOCKED_STATES', String(paid));
    stack('config', 'PURCHASE_BLOCKED_SAVED', '0');
    expect(configValue(BLOCKED)).toBe(String(paid)); // the setting exists, so "unchanged" is meaningful

    const viewer = await browser.newPage({ baseURL: BASE_URL, viewport: { width: 1500, height: 1000 } });
    try {
      await viewer.goto(ADMIN);
      await viewer.locator('#email').fill(VIEWER_EMAIL);
      await viewer.locator('#passwd').fill(VIEWER_PASSWORD);
      await viewer.locator('#submit_login').click();
      await viewer.locator('#email').waitFor({ state: 'detached' }); // the login form is gone once the session exists

      // The employee's own valid token comes from the core "invalid token" page that offers to proceed.
      await viewer.goto(`${ADMIN}index.php?controller=AdminModules&configure=scm_cookieconsent&scm_tab=conversions`);
      const proceed = viewer.locator('a[href*="token="]').filter({ hasText: /understand the risks/i }).first();
      if (await proceed.count()) { await viewer.goto(await proceed.getAttribute('href')); }
      expect(viewer.url()).toContain('token=');

      // Posted by hand: depending on the PrestaShop version the form is or is not rendered for this employee.
      const response = await viewer.request.post(viewer.url(), {
        form: { submitScmConversions: '1', 'SCM_COOKIE_PURCHASE_BLOCKED_STATES[]': String(bankWire) },
      });
      const body = await response.text();
      expect(body).not.toContain('INVALID SECURITY TOKEN'); // the token was valid: only the missing right can be the reason
      expect(body).not.toContain('Ustawienia konwersji zostały zapisane.');

      expect(configValue(BLOCKED)).toBe(String(paid));
      expect(configValue(SAVED)).toBe('0');
    } finally {
      await viewer.close();
    }
  });
});

test.describe('install and upgrade seed the configuration', () => {
  const expectedDefaults = () => defaultBlockedIds().join(',');
  const expectOldAllowKeysGone = () => OLD_ALLOW_KEYS.forEach((key) => expect(configValue(key), key).toBeNull());

  test.afterAll(() => {
    // leave the module installed at the working-tree version for the other specs
    stack('sync');
    if (moduleVersion() === null) { stack('install'); } else { stack('upgrade'); }
  });

  test('fresh install seeds error, cancelled and refund as blocked and marks the list unreviewed', () => {
    stack('uninstall');
    stack('sync');
    stack('install');
    expect(moduleVersion()).toBe(headVersion());
    expect(configValue(BLOCKED)).toBe(expectedDefaults());
    expect(configValue(BLOCKED)).not.toBe('');
    expect(configValue(SAVED)).toBe('0');
    const seeded = configValue(BLOCKED).split(',').map(Number);
    ['PS_OS_BANKWIRE', 'PS_OS_PAYMENT'].forEach((name) => expect(seeded).not.toContain(stateIdOf(name)));
    expectOldAllowKeysGone();
  });

  test('upgrade from 1.9.0 seeds a missing list and keeps an existing one untouched', () => {
    stack('uninstall');
    stack('sync', PRE_GUARD_VERSION_REF);
    stack('install');
    expect(moduleVersion()).toBe('1.9.0');
    expect(configValue(BLOCKED)).toBeNull();

    stack('sync');
    stack('upgrade');
    expect(moduleVersion()).toBe(headVersion());
    expect(configValue(BLOCKED)).toBe(expectedDefaults());
    expect(configValue(SAVED)).toBe('0');
    expectOldAllowKeysGone();

    // second leg: an existing, customised list survives the upgrade
    stack('uninstall');
    stack('sync', PRE_GUARD_VERSION_REF);
    stack('install');
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${BLOCKED}', '${stateIdOf('PS_OS_BANKWIRE')}', NOW(), NOW())`);
    stack('sync');
    stack('upgrade');
    expect(configValue(BLOCKED)).toBe(String(stateIdOf('PS_OS_BANKWIRE')));
  });
});
