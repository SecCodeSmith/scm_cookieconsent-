// Hardening lows (OpenSpec change harden-privacy-and-consent-register, S3, tasks 3.3, 3.8; test contract E-H1..E-H6).
//
//   E-H1  privacy-policy address: javascript: and scheme-relative values are refused in the admin form, a site path is saved,
//         a value forced into the database renders no link (D14).
//   E-H2  both GDPR hooks have their hook_module row after an install and after an upgrade from 2.4.1 (D12, D17).
//   E-H3  actionDeleteGDPRCustomer and the core customer delete remove the ledger rows of that customer's orders only (D12).
//   E-H4  ledger retention: a row aged 91 days is purged by a storefront request and a revisit of that order emits nothing (D12).
//   E-H5  the 2.4.1 -> 2.4.2 upgrade creates the consent-id secret once and a second run changes nothing (D17).
//   E-H6  a voucher whose code is an e-mail address reaches GA4 as [redacted]; a voucher without a code sends no coupon (D16).
//
// Red on 2.4.2 HEAD before S3: the admin form accepts javascript: (Validate::isUrl), no hook rows, no purge, no upgrade-2.4.2.php,
// the coupon falls back to the free-text voucher name.
//
// Assumptions where the design does not spell the interface out:
//  - the privacy field is named SCM_COOKIE_PRIVACY_URL and its error text starts with "Nieprawidłowy adres URL";
//  - the consent-id secret is the configuration row SCM_COOKIE_CONSENT_ID_SECRET (design D5);
//  - the GDPR hook is fired as psgdpr does (D33): data ['email' => ...] or a customer id string, answers JSON true;
//  - the hook shim runs PHP inside the shop container through docker compose, like stack.sh does (no stack.sh change).
const { execFileSync } = require('child_process');
const path = require('path');
const {
  test, expect, sql, stack, esc, setMode, goRaw, headVersion, configValue, setConfigRow, restoreConfigRow,
  openAdminConfig, addToCartAfterChoice, checkoutBankWireOrder, createVoucher, applyVoucherInCart,
} = require('./helpers');
const { openTabWithField, formSnapshot, postForm } = require('./admin-form');

test.describe.configure({ mode: 'serial' });
test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 240_000));

const PRIVACY_KEY = 'SCM_COOKIE_PRIVACY_URL';
const SECRET_KEY = 'SCM_COOKIE_CONSENT_ID_SECRET';
const EMIT_FROM_KEY = 'SCM_COOKIE_EMIT_FROM';
const LAST_PURGE_KEY = 'SCM_COOKIE_CONSENT_LAST_PURGE';
const LEDGER = 'ps_scm_cookie_purchase';
const GDPR_HOOKS = ['actionDeleteGDPRCustomer', 'actionObjectCustomerDeleteAfter'];
const PRIVACY_ERROR = /Nieprawidłowy adres URL/;
const CONFIRMATION = '.alert-success, .module_confirmation';
const LONG_AGO = '2000-01-01 00:00:00';
const RETENTION_DAYS = 90;
const SAFE_ARGUMENT = /^[A-Za-z0-9@.+_-]+$/;
const SETTLE_MS = 1500;
const NAMED_DISCOUNT = 'Named discount e2e';
const NAME_ONLY_MARK = 'e2e-name-only';

const RESTORED_KEYS = [PRIVACY_KEY, EMIT_FROM_KEY, LAST_PURGE_KEY, 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID'];
const savedConfig = {};
const createdVouchers = [];

test.beforeAll(() => { RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); }); });
test.afterAll(() => {
  RESTORED_KEYS.forEach((name) => restoreConfigRow(name, savedConfig[name]));
  createdVouchers.forEach((code) => {
    sql(`DELETE l FROM ps_cart_rule_lang l JOIN ps_cart_rule r ON r.id_cart_rule=l.id_cart_rule WHERE r.code='${esc(code)}'`);
    sql(`DELETE FROM ps_cart_rule WHERE code='${esc(code)}'`);
  });
  sql(`DELETE l FROM ps_cart_rule_lang l JOIN ps_cart_rule r ON r.id_cart_rule=l.id_cart_rule WHERE r.description='${NAME_ONLY_MARK}'`);
  sql(`DELETE FROM ps_cart_rule WHERE description='${NAME_ONLY_MARK}'`);
});

/** Runs PHP inside the shop container with PrestaShop loaded; returns what the script printed. */
function shopPhp(body) {
  const project = process.env.SCM_E2E_PROJECT || 'scmcc-e2e';
  const port = process.env.SCM_E2E_PORT || '8088';
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(project) || !/^\d{2,5}$/.test(port)) { throw new Error('unsafe SCM_E2E_PROJECT or SCM_E2E_PORT'); }
  const e2eDir = path.resolve(__dirname, '..').replace(/^([A-Za-z]):\\/, (_, d) => `/mnt/${d.toLowerCase()}/`).replace(/\\/g, '/');
  const command = `cd '${e2eDir}' && SCM_E2E_PORT=${port} docker compose -p ${project} -f docker-compose.yml exec -T shop su -s /bin/sh www-data -c php`;
  const script = `<?php\nrequire '/var/www/html/config/config.inc.php';\n${body}\n`;
  return execFileSync('wsl', ['-d', process.env.SCM_E2E_WSL_DISTRO || 'Debian', '-e', 'bash', '-lc', command], {
    encoding: 'utf8', input: script, stdio: ['pipe', 'pipe', 'pipe'],
  }).replace(/\0/g, '').trim();
}

/** The GDPR hook as psgdpr fires it: Hook::exec('actionDeleteGDPRCustomer', [$data], $id_module), so the hook_module row matters (design D33). */
function fireGdprHook(phpData) {
  return shopPhp(
    `$module = Module::getInstanceByName('scm_cookieconsent');
` +
    `echo json_encode(Hook::exec('actionDeleteGDPRCustomer', [${phpData}], (int) $module->id));`
  );
}

/** BackResponderByEmail: the data is ['email' => ...]. */
function fireGdprHookWithEmail(email) {
  if (!SAFE_ARGUMENT.test(email)) { throw new Error('unsafe hook argument'); }
  return fireGdprHook(`['email' => '${email}']`);
}

/** BackResponderByCustomerId: the data is the customer id as a string. */
function fireGdprHookWithId(idCustomer) {
  return fireGdprHook(`'${Number(idCustomer)}'`);
}

const ledgerIds = () => sql(`SELECT id_order FROM ${LEDGER} ORDER BY id_order`).map((r) => Number(r[0]));
const hookRows = () => sql(
  "SELECT h.name FROM ps_hook_module hm JOIN ps_module m ON m.id_module=hm.id_module JOIN ps_hook h ON h.id_hook=hm.id_hook " +
  "WHERE m.name='scm_cookieconsent' ORDER BY h.name"
).map((r) => r[0]);
const secretRows = () => sql(`SELECT value FROM ps_configuration WHERE name='${SECRET_KEY}'`).map((r) => r[0]);
const moduleVersion = () => sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'")[0][0];

/** Puts the shop where a 2.4.1 install is: version row, no GDPR hooks, no consent-id secret. */
function makeShopLookLike241() {
  GDPR_HOOKS.forEach((name) => sql(
    `DELETE hm FROM ps_hook_module hm JOIN ps_hook h ON h.id_hook=hm.id_hook JOIN ps_module m ON m.id_module=hm.id_module WHERE h.name='${name}' AND m.name='scm_cookieconsent'`
  ));
  sql(`DELETE FROM ps_configuration WHERE name='${SECRET_KEY}'`);
  sql("UPDATE ps_module SET version='2.4.1' WHERE name='scm_cookieconsent'");
}

test.describe('Hardening lows', () => {
  test('E-H1 privacy address: javascript: and scheme-relative values are refused, a site path is saved', async ({ browser }) => {
    const { page: admin, configureUrl } = await openAdminConfig(browser);
    try {
      setConfigRow(PRIVACY_KEY, '/content/keep-me');
      const tab = await openTabWithField(admin, configureUrl, PRIVACY_KEY);
      expect(tab, `a settings tab has a field named ${PRIVACY_KEY}`).not.toBeNull();
      const snapshot = await formSnapshot(admin, PRIVACY_KEY);
      expect(snapshot.submitName, 'precondition: the form has a submit button').not.toBeNull();

      for (const refused of ['javascript:alert(1)', 'JaVaScRiPt:1', '//evil.example/p', 'data:text/html,x', '/\\evil.example']) {
        const response = await postForm(admin, snapshot, PRIVACY_KEY, refused);
        expect(await response.text(), `error for ${refused}`).toMatch(PRIVACY_ERROR);
        expect(configValue(PRIVACY_KEY), `${refused} was not stored`).toBe('/content/keep-me');
      }

      const accepted = await postForm(admin, snapshot, PRIVACY_KEY, '/content/2-privacy');
      expect(accepted.status()).toBeLessThan(400);
      expect(await accepted.text(), 'a site path raises no address error').not.toMatch(PRIVACY_ERROR);
      expect(configValue(PRIVACY_KEY), 'the site path is stored').toBe('/content/2-privacy');
    } finally {
      await admin.close();
    }
  });

  test('E-H1 a privacy address forced into the database as javascript: renders no link', async ({ page }) => {
    setConfigRow(PRIVACY_KEY, '/content/2-privacy');
    await goRaw(page, '/');
    await expect(page.locator('.scm-privacy-link'), 'control: an acceptable address renders the link').toHaveCount(1);
    await expect(page.locator('.scm-privacy-link')).toHaveAttribute('href', '/content/2-privacy');

    setConfigRow(PRIVACY_KEY, 'javascript:alert(1)');
    await goRaw(page, '/');
    await page.locator('#scm-cookie-banner').waitFor({ state: 'attached' });

    await expect(page.locator('.scm-privacy-link')).toHaveCount(0);
    expect(await page.content()).not.toContain('javascript:alert(1)');
  });

  test('E-H2 after an install both GDPR hooks have their hook_module row', () => {
    expect(hookRows()).toEqual(expect.arrayContaining(GDPR_HOOKS));
  });

  test('E-H2 after an upgrade from 2.4.1 both GDPR hooks have their hook_module row, once', () => {
    makeShopLookLike241();
    GDPR_HOOKS.forEach((name) => expect(hookRows(), `precondition: the 2.4.1 shop has no ${name}`).not.toContain(name));

    stack('upgrade');

    const rows = hookRows();
    GDPR_HOOKS.forEach((name) => expect(rows.filter((row) => row === name), `${name} registered once`).toHaveLength(1));
    expect(moduleVersion()).toBe(headVersion());
  });

  test('E-H5 upgrade 2.4.1 -> 2.4.2 twice: the secret is created once and the second run changes nothing', () => {
    makeShopLookLike241();
    expect(secretRows(), 'precondition: no secret').toHaveLength(0);

    stack('upgrade');
    const first = secretRows();
    expect(first, 'the secret exists once').toHaveLength(1);
    expect(first[0].length, 'a long random value').toBeGreaterThanOrEqual(32);
    expect(moduleVersion()).toBe(headVersion());

    sql("UPDATE ps_module SET version='2.4.1' WHERE name='scm_cookieconsent'");
    stack('upgrade');

    expect(secretRows(), 'a second run keeps the same secret').toEqual(first);
    expect(moduleVersion(), 'the second run reports success (version moved on)').toBe(headVersion());
    const hooks = hookRows();
    GDPR_HOOKS.forEach((name) => expect(hooks.filter((row) => row === name)).toHaveLength(1));
  });

  test('E-H3 the GDPR hook deletes the ledger rows of that customer only', async ({ page }) => {
    setConfigRow(EMIT_FROM_KEY, LONG_AGO);
    const customers = [];
    for (const prefix of ['gdpr-a', 'gdpr-b']) {
      await addToCartAfterChoice(page, 'reject');
      const order = await checkoutBankWireOrder(page, prefix);
      const [customer] = sql(`SELECT c.id_customer, c.email FROM ps_orders o JOIN ps_customer c ON c.id_customer=o.id_customer WHERE o.id_order=${order.idOrder}`);
      sql(`INSERT IGNORE INTO ${LEDGER} (id_order, order_reference, first_view_at, first_view_state, last_view_at) VALUES (${order.idOrder}, '${esc(order.reference)}', NOW(), ${order.state}, NOW())`);
      customers.push({ idOrder: order.idOrder, idCustomer: Number(customer[0]), email: customer[1] });
      // The banner choice is mirrored in localStorage, so cookies alone leave the banner hidden for the next customer.
      await page.context().clearCookies();
      await page.evaluate(() => { window.localStorage.clear(); window.sessionStorage.clear(); });
    }
    expect(ledgerIds(), 'precondition: both orders are in the ledger').toEqual(expect.arrayContaining(customers.map((c) => c.idOrder)));
    expect(customers[0].idCustomer, 'precondition: two different customers').not.toBe(customers[1].idCustomer);

    const answer = fireGdprHookWithEmail(customers[0].email);

    expect(answer, 'the hook answers JSON true').toContain('true');
    expect(ledgerIds(), "the customer's ledger row is gone").not.toContain(customers[0].idOrder);
    expect(ledgerIds(), "another customer's row stays").toContain(customers[1].idOrder);

    fireGdprHook(`['phone' => '+48000000000']`);
    fireGdprHook(`'${customers[1].email}'`);
    fireGdprHook(`['id' => ${customers[1].idCustomer}]`);
    expect(ledgerIds(), 'a phone lookup, a bare e-mail string and an id array delete nothing').toContain(customers[1].idOrder);

    const secondAnswer = fireGdprHookWithId(customers[1].idCustomer);
    expect(secondAnswer).toContain('true');
    expect(ledgerIds(), 'the customer id string deletes the second customer').not.toContain(customers[1].idOrder);
  });

  test('E-H3 deleting a customer through the core fires the second hook and removes the ledger rows', async ({ page }) => {
    setConfigRow(EMIT_FROM_KEY, LONG_AGO);
    await addToCartAfterChoice(page, 'reject');
    const order = await checkoutBankWireOrder(page, 'gdpr-core');
    const [customer] = sql(`SELECT id_customer FROM ps_orders WHERE id_order=${order.idOrder}`);
    sql(`INSERT IGNORE INTO ${LEDGER} (id_order, order_reference, first_view_at, first_view_state, last_view_at) VALUES (${order.idOrder}, '${esc(order.reference)}', NOW(), ${order.state}, NOW())`);
    expect(ledgerIds(), 'precondition: the order is in the ledger').toContain(order.idOrder);

    shopPhp(`$customer = new Customer(${Number(customer[0])});\n$customer->delete();`);

    expect(ledgerIds()).not.toContain(order.idOrder);
  });

  test('E-H4 a ledger row aged 91 days is purged by a storefront request and a revisit emits nothing', async ({ page, ga }) => {
    setMode('gtag');
    setConfigRow(EMIT_FROM_KEY, LONG_AGO);
    await addToCartAfterChoice(page, 'accept');
    const order = await checkoutBankWireOrder(page, 'retention');
    await ga.waitFor('purchase');
    expect(ga.events('purchase'), 'control: the first view emitted the purchase').toHaveLength(1);
    expect(sql(`SELECT emitted_at FROM ${LEDGER} WHERE id_order=${order.idOrder}`), 'precondition: the ledger row exists').toHaveLength(1);

    const aged = (days) => `NOW() - INTERVAL ${days} DAY`;
    sql(`UPDATE ${LEDGER} SET first_view_at=${aged(RETENTION_DAYS + 1)}, last_view_at=${aged(RETENTION_DAYS + 1)} WHERE id_order=${order.idOrder}`);
    sql(`UPDATE ps_orders SET date_add=${aged(RETENTION_DAYS + 1)} WHERE id_order=${order.idOrder}`);
    const OLD_ROW = 987001;
    const YOUNG_ROW = 987002;
    sql(`DELETE FROM ${LEDGER} WHERE id_order IN (${OLD_ROW}, ${YOUNG_ROW})`);
    sql(`INSERT INTO ${LEDGER} (id_order, order_reference, first_view_at, first_view_state, last_view_at) VALUES (${OLD_ROW}, 'OLDROW', ${aged(RETENTION_DAYS + 1)}, 2, ${aged(RETENTION_DAYS + 1)}), (${YOUNG_ROW}, 'YOUNGROW', ${aged(RETENTION_DAYS - 1)}, 2, ${aged(RETENTION_DAYS - 1)})`);
    setConfigRow(LAST_PURGE_KEY, LONG_AGO);

    await goRaw(page, '/');
    await expect.poll(() => ledgerIds().filter((id) => id === OLD_ROW || id === order.idOrder).length, {
      timeout: 30_000, message: 'the purge job removed the rows older than 90 days',
    }).toBe(0);
    expect(ledgerIds(), 'a row aged 89 days stays').toContain(YOUNG_ROW);

    ga.clear();
    await page.evaluate(() => window.sessionStorage.clear());
    await page.goto(order.confirmationUrl);
    await page.waitForTimeout(SETTLE_MS);

    expect(ga.events('purchase'), 'the server did not emit the purchase again').toHaveLength(0);
    const emitted = sql(`SELECT emitted_at FROM ${LEDGER} WHERE id_order=${order.idOrder} AND emitted_at IS NOT NULL`);
    expect(emitted, 'the old order was not claimed again').toHaveLength(0);
    sql(`DELETE FROM ${LEDGER} WHERE id_order IN (${OLD_ROW}, ${YOUNG_ROW})`);
  });

  test('E-H6 a voucher with an e-mail address as its code reaches GA4 as [redacted]', async ({ page, ga }) => {
    setMode('gtag');
    const code = 'jan@example.com';
    createVoucher(code, 10);
    createdVouchers.push(code);
    await addToCartAfterChoice(page, 'accept');
    await applyVoucherInCart(page, code);

    ga.clear();
    await page.locator('.cart-detailed-actions a.btn-primary, .checkout a.btn-primary').first().click();
    await page.waitForURL(/order/);
    const [beginCheckout] = await ga.waitFor('begin_checkout');

    expect(beginCheckout.params.coupon).toBe('[redacted]');
    expect(JSON.stringify(ga.entries())).not.toContain(code);
  });

  test('E-H6 a voucher without a code sends no coupon, not its name', async ({ page, ga }) => {
    setMode('gtag');
    const code = 'E2ENAMEONLY';
    createVoucher(code, 10);
    createdVouchers.push(code);
    sql(`UPDATE ps_cart_rule_lang l JOIN ps_cart_rule r ON r.id_cart_rule=l.id_cart_rule SET l.name='${NAMED_DISCOUNT}' WHERE r.code='${code}'`);
    sql(`UPDATE ps_cart_rule SET code='', description='${NAME_ONLY_MARK}' WHERE code='${code}'`);
    await addToCartAfterChoice(page, 'accept');
    await page.goto('/cart?action=show');
    await expect(page.locator('.cart-voucher, .js-discount, .promo-name').first(), 'control: the automatic discount is in the cart').toContainText(NAMED_DISCOUNT);

    ga.clear();
    await page.locator('.cart-detailed-actions a.btn-primary, .checkout a.btn-primary').first().click();
    await page.waitForURL(/order/);
    const [beginCheckout] = await ga.waitFor('begin_checkout');

    expect(beginCheckout.params.coupon, 'no coupon parameter').toBeUndefined();
    expect(JSON.stringify(ga.entries())).not.toContain(NAMED_DISCOUNT);
  });
});
