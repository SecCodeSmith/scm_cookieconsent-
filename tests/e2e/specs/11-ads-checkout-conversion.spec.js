// Checkout-start Google Ads conversion (OpenSpec change add-ads-checkout-conversion, spec google-ads-conversion-tracking).
// Scenario names are the spec scenario names. Red until 2.1.0 (SCM_COOKIE_ADS_CHECKOUT_LABEL, bootstrap, admin field and status) exists.
//
// Admin part: the Integrations form on a real back office. Storefront part: direct mode (no GTM, GA4 + Ads),
// the gtag command log of the `ga` fixture, and the request log of the `requests` fixture.
const {
  test, expect, stack, sql, configValue, goRaw, addToCart, fillGuest, chooseCarrier, openAdminConfig,
} = require('./helpers');

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 180_000));

const ADS_ID = 'AW-123456789';
const CHECKOUT_LABEL = 'ChEcK_out-1';
const PURCHASE_LABEL = 'AbCdEfGh_123';
const KEY = 'SCM_COOKIE_ADS_CHECKOUT_LABEL';
const FIELD = 'input[name="SCM_COOKIE_ADS_CHECKOUT_LABEL"]';
const ADVERTISING_HOSTS = ['googleadservices.com', 'doubleclick.net'];
const RESTORED_KEYS = [
  'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_CONVERSION_LABEL',
  KEY, 'SCM_COOKIE_ADS_FORCE_DIRECT',
];

const savedConfig = {};

const setConfig = (name, value) => {
  stack('config', name.replace(/^SCM_COOKIE_/, ''), value);
};

/** Direct mode: no GTM container, GA4 and the Ads tag configured by the module. */
const setDirectMode = ({ checkoutLabel = CHECKOUT_LABEL, purchaseLabel = '' } = {}) => {
  setConfig('SCM_COOKIE_GTM_ID', '');
  setConfig('SCM_COOKIE_GA4_ID', 'G-E2ETEST123');
  setConfig('SCM_COOKIE_ADS_ID', ADS_ID);
  setConfig('SCM_COOKIE_ADS_FORCE_DIRECT', '0');
  setConfig('SCM_COOKIE_ADS_CONVERSION_LABEL', purchaseLabel);
  setConfig(KEY, checkoutLabel);
};

test.beforeAll(() => {
  expect(configValue(KEY), `configuration row ${KEY} exists (module 2.1.0)`).not.toBeNull();
  for (const name of RESTORED_KEYS) { savedConfig[name] = configValue(name); }
});

test.afterAll(() => {
  for (const [name, original] of Object.entries(savedConfig)) {
    if (original !== null) { setConfig(name, original); }
  }
});

test.describe('Checkout-start conversion setting (admin)', () => {
  test.describe.configure({ mode: 'serial' });
  let admin;
  let configureUrl;

  test.beforeAll(async ({ browser }) => {
    setDirectMode({ checkoutLabel: '' });
    setConfig('SCM_COOKIE_ADS_ID', '');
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

  test('the setting sits next to the purchase label with the documented id', async () => {
    await openIntegrations();
    await expect(admin.locator('#scm-ads-checkout-label')).toHaveCount(1);
    await expect(admin.locator('#scm-ads-checkout-label')).toHaveAttribute('name', 'SCM_COOKIE_ADS_CHECKOUT_LABEL');
    await expect(admin.locator('input[name="SCM_COOKIE_ADS_CONVERSION_LABEL"]')).toHaveCount(1);
  });

  test('Valid checkout label saved', async () => {
    await saveIntegrations({ adsId: ADS_ID, label: ` ${CHECKOUT_LABEL} ` });
    expect(configValue(KEY)).toBe(CHECKOUT_LABEL);
    await expect(admin.locator('.alert-success, .module_confirmation').first()).toBeVisible();
    await expect(admin.locator(FIELD)).toHaveValue(CHECKOUT_LABEL);
  });

  for (const malformed of ['abc/def', 'Chk out1', 'abc', 'x'.repeat(41), 'bad"><b>label']) {
    test(`Malformed checkout label rejected: ${JSON.stringify(malformed)}`, async () => {
      setConfig(KEY, 'KeptLabel_9');
      await saveIntegrations({ adsId: ADS_ID, label: malformed });
      expect(configValue(KEY), 'nothing saved').toBe('KeptLabel_9');
      await expect(admin.locator('.alert-danger, .module_error').first()).toBeVisible();
      await expect(admin.locator('.alert-danger, .module_error').first()).toContainText('Etykieta konwersji');
    });
  }

  test('Checkout label without Ads ID rejected', async () => {
    setConfig(KEY, '');
    setConfig('SCM_COOKIE_ADS_ID', ADS_ID);
    await saveIntegrations({ adsId: '', label: CHECKOUT_LABEL });
    expect(configValue(KEY), 'nothing saved').toBe('');
    expect(configValue('SCM_COOKIE_ADS_ID'), 'the Ads ID was not saved either').toBe(ADS_ID);
    await expect(admin.locator('.alert-danger, .module_error').first()).toContainText('wymaga podania identyfikatora konwersji');
  });

  test('Checkout conversion sent by the module: the status shows the ID and label', async () => {
    setDirectMode({ checkoutLabel: CHECKOUT_LABEL });
    await openIntegrations();
    const row = admin.locator('#scm-status-ads-checkout');
    await expect(row).toContainText('Rozpoczęcie zakupu');
    await expect(row).toContainText('wysyłane przez moduł');
    await expect(row.locator('code')).toContainText(`${ADS_ID}/${CHECKOUT_LABEL}`);
  });

  test('Checkout conversion expected from the GTM container', async () => {
    setDirectMode({ checkoutLabel: CHECKOUT_LABEL });
    setConfig('SCM_COOKIE_GTM_ID', 'GTM-E2ETEST');
    await openIntegrations();
    await expect(admin.locator('#scm-status-ads-checkout')).toContainText('oczekiwane z kontenera GTM');
  });

  test('Checkout conversion off: the status shows it as off without a warning badge', async () => {
    setDirectMode({ checkoutLabel: '' });
    await openIntegrations();
    const row = admin.locator('#scm-status-ads-checkout');
    await expect(row).toContainText('Rozpoczęcie zakupu');
    await expect(row).toContainText('wyłączone');
    await expect(row.locator('.scm-badge-warning')).toHaveCount(0);
  });
});

/** A visitor makes the banner choice on a product page, then adds the product to the cart. */
async function addToCartAfterChoice(page, choice) {
  await goRaw(page, '/index.php?id_product=1&controller=product');
  await page.locator(choice === 'accept' ? '#scm-btn-accept-all' : '#scm-btn-reject-all').click();
  await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
  const button = page.locator('button[data-button-action="add-to-cart"]');
  await expect(button).toBeEnabled();
  await button.click();
  await page.locator('#blockcart-modal').waitFor({ state: 'visible' });
}

async function openCheckout(page) {
  await page.goto('/cart?action=show');
  await page.locator('.cart-detailed-actions a.btn-primary, .checkout a.btn-primary').first().click();
  await page.waitForURL(/order/);
}

const checkoutConversions = (ga) => ga.events('conversion').filter((e) => String(e.params.send_to).endsWith(`/${CHECKOUT_LABEL}`));
const purchaseConversions = (ga) => ga.events('conversion').filter((e) => e.params.send_to === `${ADS_ID}/${PURCHASE_LABEL}`);
const advertisingRequests = (trackingUrls) => trackingUrls.filter((u) => ADVERTISING_HOSTS.some((h) => new URL(u).hostname.endsWith(h)));

/** Address step for Poland (the country switch re-renders the form by AJAX, so the selection is repeated until it took). */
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

/** From the open checkout to the order confirmation page, guest with the bank-wire payment module. */
async function placeBankWireOrderFromCheckout(page) {
  await fillGuest(page, `checkout-conv-${Date.now()}@example.com`);
  await page.locator('#delivery-address').waitFor({ state: 'visible' });
  await fillPolishAddress(page);
  await page.locator('#checkout-delivery-step.-current').waitFor();
  await chooseCarrier(page, 'My carrier');
  await page.locator('input[name="payment-option"][data-module-name="ps_wirepayment"]').check();
  await page.locator('input[id="conditions_to_approve[terms-and-conditions]"]').check();
  await page.locator('#payment-confirmation button[type="submit"]:not([disabled]):not(.disabled)').click();
  await page.waitForURL(/order-confirmation/);
}

test.describe('Checkout-start conversion on the storefront', () => {
  test.describe.configure({ mode: 'default' });

  test.beforeEach(() => { setDirectMode({ checkoutLabel: CHECKOUT_LABEL }); });

  test('Checkout conversion sent in direct mode', async ({ page, ga }) => {
    await addToCart(page, 1);
    const [cartId] = sql("SELECT MAX(id_cart) FROM ps_cart")[0];
    ga.clear();

    await openCheckout(page);

    const [conversion] = await ga.waitFor('conversion');
    const [begin] = await ga.waitFor('begin_checkout');
    expect(checkoutConversions(ga)).toHaveLength(1);
    expect(conversion.params.send_to).toBe(`${ADS_ID}/${CHECKOUT_LABEL}`);
    expect(conversion.params.currency).toBe(begin.params.currency);
    expect(conversion.params.value).toBe(begin.params.value);
    expect(conversion.params.value).toBeGreaterThan(0);
    expect(conversion.params.transaction_id).toBe(`checkout-${cartId}`);
  });

  test('Checkout reloaded', async ({ page, ga }) => {
    await addToCart(page, 1);
    await openCheckout(page);
    await ga.waitFor('conversion');

    ga.clear();
    await page.reload();
    await page.waitForLoadState('load');
    await expect.poll(() => ga.entries().length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);

    expect(ga.events('conversion')).toHaveLength(0);
    expect(ga.events('begin_checkout')).toHaveLength(0);
  });

  test('No checkout label', async ({ page, ga }) => {
    setDirectMode({ checkoutLabel: '' });
    await addToCart(page, 1);
    ga.clear();

    await openCheckout(page);

    await ga.waitFor('begin_checkout');
    expect(ga.events('conversion')).toHaveLength(0);
  });

  test('Advertising consent denied', async ({ page, ga, requests }) => {
    await addToCartAfterChoice(page, 'reject');
    ga.clear();
    const mark = requests.mark();

    await openCheckout(page);
    await page.waitForLoadState('load');
    await expect.poll(() => ga.entries().length, { message: 'page scripts pushed to the dataLayer' }).toBeGreaterThan(0);

    expect(ga.events('conversion')).toHaveLength(0);
    expect(advertisingRequests(requests.tracking(mark))).toEqual([]);
  });

  test('Container owns the conversion', async ({ page, ga }) => {
    setConfig('SCM_COOKIE_GTM_ID', 'GTM-E2ETEST');
    setConfig('SCM_COOKIE_GA4_ID', '');
    await addToCart(page, 1);
    ga.clear();

    await openCheckout(page);

    const [begin] = await ga.waitFor('begin_checkout');
    expect(begin.raw.event).toBe('begin_checkout');
    expect(ga.events('conversion')).toHaveLength(0);
  });

  test('Purchase still counted', async ({ page, ga }) => {
    setDirectMode({ checkoutLabel: CHECKOUT_LABEL, purchaseLabel: PURCHASE_LABEL });
    await addToCart(page, 1);
    await openCheckout(page);
    await ga.waitFor('conversion');

    await placeBankWireOrderFromCheckout(page);
    await ga.waitFor('purchase');
    await expect.poll(() => purchaseConversions(ga).length, { message: 'purchase conversion sent' }).toBe(1);

    expect(checkoutConversions(ga)).toHaveLength(1);
    expect(purchaseConversions(ga)).toHaveLength(1);
  });
});

