// Task 2.6 - Microsoft Clarity integration (spec clarity-integration), proven on a real storefront.
// The Clarity tag is replaced by a local stub (see the `clarity` fixture in helpers.js): the tests prove what the
// page requests and which window.clarity calls it makes, never what Clarity does with them.
// Scenario names are the spec scenario names. Red until 1.9.0 (SCM_COOKIE_CLARITY_ID, bootstrap, admin field) exists.
const {
  test, expect, setMode, setClarity, configValue, go, goRaw, chooseConsent, addToCart, registerCustomer, openAdminConfig,
  sql, snapshotRows, checkoutBankWireOrder, setConfigRow, restoreConfigRow,
} = require('./helpers');

test.setTimeout(120_000);

const CLARITY_ID = 'e2eclarity1';
const KEY = 'SCM_COOKIE_CLARITY_ID';

test.afterAll(() => { setMode('gtag'); setClarity(''); });

test.describe('Clarity project ID setting (admin)', () => {
  test.describe.configure({ mode: 'serial' }); // the steps share one back-office session and one stored value
  let admin;
  let configureUrl;
  test.beforeAll(async ({ browser }) => {
    setMode('gtag');
    setClarity('');
    ({ page: admin, configureUrl } = await openAdminConfig(browser));
  });
  test.afterAll(async () => { await admin.close(); });

  async function saveOnIntegrationsTab(value) {
    await admin.goto(configureUrl);
    await admin.locator('a[href*="scm_tab=integrations"]').first().click();
    await admin.waitForLoadState('load');
    const field = admin.locator(`input[name="${KEY}"]`);
    await field.fill(value);
    // The field has an HTML pattern; the server-side validation is what is under test, so skip the browser check.
    await field.evaluate((el) => { el.form.noValidate = true; });
    await admin.locator('button[name="submitScmIntegrations"]').click();
    await admin.waitForLoadState('load');
  }

  test('Valid ID', async () => {
    await saveOnIntegrationsTab(' 3T0WLOGVDZ ');
    expect(configValue(KEY)).toBe('3t0wlogvdz');
    await expect(admin.locator('.alert-success, .module_confirmation').first()).toBeVisible();
  });

  test('ID saved', async () => {
    await saveOnIntegrationsTab(CLARITY_ID);
    expect(configValue(KEY)).toBe(CLARITY_ID);
    const text = await admin.locator('body').innerText();
    expect(text).toContain('_clck');
    expect(text).toContain('_clsk');
    expect(text).toMatch(/strict/i);
    await expect(admin.locator('.alert-info, .module_info').first()).toBeVisible();
  });

  test('Script injection attempt', async () => {
    await saveOnIntegrationsTab('abc"></script><script>alert(1)</script>');
    expect(configValue(KEY)).toBe(CLARITY_ID);
    await expect(admin.locator('.alert-danger, .module_error').first()).toBeVisible();
  });

  test('Save without a valid admin token', async () => {
    expect(configValue(KEY)).toBe(CLARITY_ID);
    const wrongTokenUrl = configureUrl.replace(/([?&]_?token=)[^&]+/, '$1not-a-valid-token');
    expect(wrongTokenUrl).not.toBe(configureUrl);
    const response = await admin.request.post(`${wrongTokenUrl}&scm_tab=integrations`, {
      form: { [KEY]: 'attacker0001', submitScmIntegrations: '1' },
    });
    expect(response.status()).toBeLessThan(500);
    expect(configValue(KEY)).toBe(CLARITY_ID);
  });

  test('Empty ID', async ({ page, ga, clarity }) => {
    await saveOnIntegrationsTab('');
    expect(['', 'NULL']).toContain(configValue(KEY));
    await go(page, '/');
    await go(page, '/3-clothes');
    await page.waitForTimeout(1500);
    expect(clarity.allRequests()).toEqual([]);
    expect(clarity.calls()).toEqual([]);
    expect(await page.locator('script[src*="clarity.ms"]').count()).toBe(0);
  });
});

test.describe('Clarity on the storefront', () => {
  test.beforeAll(() => {
    setMode('gtag');
    setClarity(CLARITY_ID);
  });

  const noClarityTraffic = async (page, clarity) => {
    await page.waitForTimeout(1500);
    expect(clarity.allRequests()).toEqual([]);
    expect(clarity.calls()).toEqual([]);
  };

  test('First visit, no choice yet', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await noClarityTraffic(page, clarity);
  });

  test('Only marketing granted', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await chooseConsent(page, ['marketing']);
    await noClarityTraffic(page, clarity);
    await page.reload();
    await noClarityTraffic(page, clarity);
  });

  test('Analytics granted in the banner', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    expect(clarity.tagRequests()[0]).toBe(`https://www.clarity.ms/tag/${CLARITY_ID}`);
    expect(clarity.calls()[0]).toEqual(['consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }]);
    expect(clarity.otherRequests()).toEqual([]);
    expect(await page.locator('script[src*="clarity.ms/tag/"]').count()).toBe(1);
  });

  test('Returning visitor', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await chooseConsent(page, ['analytics', 'marketing']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    clarity.clear();
    await page.goto('/3-clothes');
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    expect(clarity.calls()[0]).toEqual(['consentv2', { analytics_Storage: 'granted', ad_Storage: 'granted' }]);
  });

  test('Marketing changed later', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    await chooseConsent(page, ['analytics', 'marketing']);
    await expect.poll(() => clarity.callsNamed('consentv2').length).toBe(2);
    expect(clarity.callsNamed('consentv2')[1]).toEqual(['consentv2', { analytics_Storage: 'granted', ad_Storage: 'granted' }]);
    expect(clarity.tagRequests()).toHaveLength(1);
  });

  // Withdrawal contract (e4fbee9): exactly one ['stop'], never consent(false) / consentv2 denied (Clarity would restart
  // cookieless 250 ms later); the module removes _clck/_clsk itself.
  test('Withdrawal on the page', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    const cookieNames = async () => (await page.context().cookies()).map((c) => c.name);
    expect(await cookieNames()).toEqual(expect.arrayContaining(['_clck', '_clsk']));

    await chooseConsent(page, []);
    await expect.poll(() => clarity.callsNamed('stop').length).toBe(1);
    expect(clarity.callsNamed('stop')[0]).toEqual(['stop']);
    expect(clarity.callsNamed('consent')).toEqual([]);
    expect(clarity.callsNamed('consentv2').filter((c) => c[1].analytics_Storage === 'denied')).toEqual([]);
    const names = await cookieNames();
    expect(names).not.toContain('_clck');
    expect(names).not.toContain('_clsk');

    const before = clarity.calls().length;
    await page.evaluate(() => window.SCM_GCM.clarity('rage_click', true));
    expect(clarity.calls()).toHaveLength(before);
  });

  test('Withdrawal with a Google tag on the page', async ({ page, ga, clarity }) => {
    await goRaw(page, '/'); // suite tag mode is direct gtag.js
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    ga.clear();
    await chooseConsent(page, []);
    await expect.poll(() => clarity.callsNamed('stop').length).toBe(1);
    const sequence = ga.entries().map((e) => {
      if (e.clarityCall) { return e.clarityCall[0]; }
      return e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === 'update' && e.gtag[2].analytics_storage === 'denied' ? 'gtag-denied' : null;
    }).filter(Boolean);
    expect(sequence.indexOf('stop')).toBeGreaterThanOrEqual(0);
    expect(sequence.indexOf('gtag-denied')).toBeGreaterThan(sequence.indexOf('stop'));
  });

  test('Re-grant after withdrawal on the same page', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    await chooseConsent(page, []);
    await expect.poll(() => clarity.callsNamed('stop').length).toBe(1);
    clarity.clear();
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.calls().length).toBeGreaterThanOrEqual(3);
    const names = clarity.calls().map((c) => c[0]);
    expect(names.slice(0, 3)).toEqual(['start', 'consentv2', 'set']);
    expect(clarity.calls()[1][1]).toMatchObject({ analytics_Storage: 'granted' });
    expect(clarity.calls()[2]).toEqual(['set', 'page_type', expect.any(String)]);
    expect(clarity.tagRequests()).toEqual([]); // no second script
  });

  test('Next page after withdrawal', async ({ page, clarity }) => {
    await goRaw(page, '/');
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    await chooseConsent(page, []);
    await expect.poll(() => clarity.callsNamed('stop').length).toBe(1);
    clarity.clear();
    await page.goto('/3-clothes');
    await noClarityTraffic(page, clarity);
  });

  test('Checkout page', async ({ page, clarity }) => {
    await addToCart(page, 1);
    clarity.clear();
    await page.goto('/order');
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    expect(clarity.order()).toEqual(['mask', 'tag']);
    expect(await page.locator('html').getAttribute('data-clarity-mask')).toBe('true');
  });

  // Merchandise returns are disabled in the demo (PS_ORDER_RETURN=0); the arrangement enables them and is restored.
  test('Merchandise returns page (order-follow)', async ({ page, clarity }) => {
    const restore = snapshotRows('ps_configuration', 'id_configuration', ['value'], "name='PS_ORDER_RETURN'");
    try {
      sql("UPDATE ps_configuration SET value='1' WHERE name='PS_ORDER_RETURN'");
      await registerCustomer(page, { email: `follow-${Date.now()}@example.com` });
      clarity.clear();
      await page.goto('/index.php?controller=order-follow');
      await expect(page).toHaveURL(/order-follow/);
      await expect.poll(() => clarity.tagRequests().length).toBe(1);
      expect(clarity.order()).toEqual(['mask', 'tag']);
      expect(await page.locator('html').getAttribute('data-clarity-mask')).toBe('true');
    } finally { restore(); }
  });

  // Red team F4: contact and cart pages are masked like the other pages that can show personal data.
  for (const [title, url] of [['Contact page', '/contact-us'], ['Cart page', '/cart?action=show']]) {
    test(title, async ({ page, clarity }) => {
      if (url.startsWith('/cart')) { await addToCart(page, 1); clarity.clear(); }
      await go(page, url);
      await expect.poll(() => clarity.tagRequests().length).toBe(1);
      expect(clarity.order()).toEqual(['mask', 'tag']);
      expect(await page.locator('html').getAttribute('data-clarity-mask')).toBe('true');
    });
  }

  test('Category page', async ({ page, clarity }) => {
    await go(page, '/3-clothes');
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    expect(clarity.order()).toEqual(['tag']);
    expect(await page.locator('html').getAttribute('data-clarity-mask')).toBeNull();
  });

  test('Logged-in customer', async ({ page, clarity }) => {
    const email = `clarity-${Date.now()}@example.com`;
    await registerCustomer(page, { email });
    await go(page, '/my-account');
    await go(page, '/3-clothes');
    await expect.poll(() => clarity.callsNamed('set').length).toBeGreaterThan(0);
    expect(clarity.callsNamed('identify')).toEqual([]);
    clarity.callsNamed('set').forEach((c) => expect(c[1]).toBe('page_type'));
    expect(JSON.stringify(clarity.calls()).toLowerCase()).not.toContain(email);
  });

  test('Rage click with Clarity running', async ({ page, clarity }) => {
    await go(page, '/index.php?id_product=1&controller=product');
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    const box = await page.locator('button[data-button-action="add-to-cart"]').boundingBox();
    for (let i = 0; i < 4; i++) { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
    await expect.poll(() => clarity.callsNamed('event').filter((c) => c[1] === 'rage_click').length).toBe(1);
    expect(clarity.callsNamed('upgrade').filter((c) => c[1] === 'rage_click')).toHaveLength(1);
  });

  test('Clarity not loaded', async ({ page, ga, clarity }) => {
    await goRaw(page, '/registration');
    await chooseConsent(page, ['marketing']);
    await page.locator('#customer-form footer button[type="submit"]').click();
    await ga.waitFor('form_error');
    expect(clarity.calls()).toEqual([]);
    expect(clarity.allRequests()).toEqual([]);
  });

  test('Clarity in the GTM container (window.clarity already defined)', async ({ page, clarity }) => {
    await page.addInitScript(() => {
      window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    });
    await goRaw(page, '/');
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.callsNamed('consentv2').length).toBe(1);
    expect(clarity.callsNamed('consentv2')[0][1]).toMatchObject({ analytics_Storage: 'granted' });
    expect(clarity.tagRequests()).toEqual([]);
    expect(await page.locator('script[src*="clarity.ms/tag/"]').count()).toBe(0);
  });

  test('Clarity in the GTM container (tag script already in the page)', async ({ page, clarity }) => {
    await page.addInitScript(() => {
      document.addEventListener('DOMContentLoaded', () => {
        const other = document.createElement('script');
        other.async = true;
        other.src = 'https://www.clarity.ms/tag/othersource1';
        document.head.appendChild(other);
      });
    });
    await goRaw(page, '/');
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.callsNamed('consentv2').length).toBe(1);
    await page.waitForTimeout(1000);
    expect(clarity.tagRequests()).toHaveLength(1);
    expect(await page.locator('script[src*="clarity.ms/tag/"]').count()).toBe(1);
  });
});

// Shopping steps are marked in Clarity (OpenSpec change fix-consent-gaps-and-cookieless-measurement, spec clarity-integration,
// design D12). Scenario names are the spec scenario names. Red until 2.4.0 (the six names go to SCM_GCM.clarity from deliver()).
// purchase is sent on the order-confirmation page, where Clarity stays off (harden-privacy-and-consent-register D2).
const SHOPPING_STEPS = ['view_item', 'add_to_cart', 'begin_checkout', 'add_shipping_info', 'add_payment_info'];
const NOT_MARKED_IN_CLARITY = ['view_item_list', 'select_item', 'view_cart', 'remove_from_cart'];
const COOKIELESS_KEY = 'SCM_COOKIE_GCM_COOKIELESS';
const PRODUCT_URL = '/index.php?id_product=1&controller=product';

test.describe('Shopping steps are marked in Clarity', () => {
  test.setTimeout(240_000);
  test.beforeAll(() => {
    setMode('gtag');
    setClarity(CLARITY_ID);
  });

  const shoppingEvents = (clarity) => clarity.callsNamed('event').filter((call) => SHOPPING_STEPS.includes(call[1]));
  const indexOfClarityEvent = (ga, name) => ga.entries().findIndex((e) => e && e.clarityCall && e.clarityCall[0] === 'event' && e.clarityCall[1] === name);
  const indexOfAnalyticsGrant = (ga) => ga.entries().findIndex((e) => e && e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === 'update' && e.gtag[2].analytics_storage === 'granted');

  test('Add to cart with Clarity running', async ({ page, ga, clarity }) => {
    await goRaw(page, PRODUCT_URL);
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    clarity.clear();
    ga.clear();

    await page.locator('button[data-button-action="add-to-cart"]').click();
    await page.locator('#blockcart-modal').waitFor({ state: 'visible' });

    await expect.poll(() => clarity.callsNamed('event').filter((call) => call[1] === 'add_to_cart').length).toBe(1);
    expect(clarity.callsNamed('event').filter((call) => call[1] === 'add_to_cart')[0], 'exactly (event, add_to_cart): no value, currency, items, id').toEqual(['event', 'add_to_cart']);
    expect(clarity.callsNamed('upgrade')).toEqual([]);
  });

  test('Events queued before consent, and every step of an order with Clarity running', async ({ page, ga, clarity }) => {
    await goRaw(page, PRODUCT_URL);
    expect(clarity.calls(), 'nothing reaches Clarity before the grant').toEqual([]);
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    await page.locator('button[data-button-action="add-to-cart"]').click();
    await page.locator('#blockcart-modal').waitFor({ state: 'visible' });
    const order = await checkoutBankWireOrder(page, 'clarity-steps');
    await ga.waitFor('purchase');
    await expect.poll(() => shoppingEvents(clarity).length, { message: 'the five steps before the confirmation reached Clarity' }).toBeGreaterThanOrEqual(SHOPPING_STEPS.length);
    await page.waitForTimeout(1500);

    const names = shoppingEvents(clarity).map((call) => call[1]);
    SHOPPING_STEPS.forEach((name) => expect(names.filter((n) => n === name), `${name} reached Clarity once`).toHaveLength(1));
    shoppingEvents(clarity).forEach((call) => expect(call, 'name only').toEqual(['event', call[1]]));
    expect(clarity.callsNamed('upgrade'), 'no upgrade call').toEqual([]);
    clarity.callsNamed('set').forEach((call) => expect(call[1], 'the only tag ever set is page_type').toBe('page_type'));
    clarity.callsNamed('event').forEach((call) => expect(NOT_MARKED_IN_CLARITY, call[1]).not.toContain(call[1]));

    const [[total]] = sql(`SELECT total_paid_tax_incl FROM ps_orders WHERE id_order=${Number(order.idOrder)}`);
    const everythingSentToClarity = JSON.stringify(clarity.calls());
    expect(everythingSentToClarity, 'no order reference').not.toContain(order.reference);
    const orderValue = Number(total).toFixed(2).replace('.', '\\.');
    expect(everythingSentToClarity, 'no order value').not.toMatch(new RegExp(`(?<![0-9.])${orderValue}(?![0-9])`));
    expect(indexOfAnalyticsGrant(ga), 'the grant was pushed').toBeGreaterThanOrEqual(0);
    expect(indexOfClarityEvent(ga, 'view_item'), 'view_item reached Clarity after the grant, not before').toBeGreaterThan(indexOfAnalyticsGrant(ga));
  });

  test('Clarity stays off on the order-confirmation page', async ({ page, ga, clarity }) => {
    await goRaw(page, PRODUCT_URL);
    await chooseConsent(page, ['analytics']);
    await expect.poll(() => clarity.tagRequests().length).toBe(1);
    await page.locator('button[data-button-action="add-to-cart"]').click();
    await page.locator('#blockcart-modal').waitFor({ state: 'visible' });
    let tagRequestsBefore = 0;
    let callsBefore = 0;
    await checkoutBankWireOrder(page, 'clarity-off', {
      beforePlacing: async () => { tagRequestsBefore = clarity.tagRequests().length; callsBefore = clarity.calls().length; },
    });
    await ga.waitFor('purchase');

    await page.reload();
    await page.waitForLoadState('load');
    await page.waitForTimeout(2000);

    expect(ga.events('purchase'), 'GA4 still gets its purchase, once').toHaveLength(1);
    expect(clarity.tagRequests().length, 'no Clarity tag request on the confirmation page, also after a reload').toBe(tagRequestsBefore);
    expect(clarity.calls().slice(callsBefore).filter((call) => call[1] === 'purchase'), 'no purchase event reaches Clarity').toEqual([]);
  });

  test('Analytics denied, cookieless measurement on', async ({ page, ga, clarity }) => {
    const original = configValue(COOKIELESS_KEY);
    setConfigRow(COOKIELESS_KEY, '1');
    try {
      await addToCart(page, 1);
      await page.context().clearCookies({ name: 'scm_consent' });
      await page.evaluate(() => { try { localStorage.removeItem('scm_consent'); } catch (e) { /* storage unavailable */ } });
      await page.goto('/cart?action=show');
      // addToCart accepted the banner on the product page, so Clarity legitimately ran before this reject: judge only what follows it.
      const callsBeforeReject = clarity.calls().length;
      const requestsBeforeReject = clarity.allRequests().length;
      await page.locator('#scm-btn-reject-all').click();
      await page.locator('.cart-detailed-actions a.btn-primary, .checkout a.btn-primary').first().click();
      await page.waitForURL(/order/);

      await ga.waitFor('begin_checkout');
      await page.waitForTimeout(1500);
      expect(clarity.calls().slice(callsBeforeReject), 'no Clarity call after the reject').toEqual([]);
      expect(clarity.allRequests().slice(requestsBeforeReject), 'no Clarity script requested after the reject').toEqual([]);
    } finally {
      restoreConfigRow(COOKIELESS_KEY, original);
    }
  });
});
