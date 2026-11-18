// N1 (red-team re-run): a secret in the query of a page (order key, reset token, gateway return) must not
// reach Google or Meta through the referrer of the NEXT page. Tracking hosts are stubbed by the `requests`
// fixture; what a real tag would send is what the page exposes: document.referrer and the dataLayer.
const { test, expect, setMode, sql, go, addToCart, fillGuest, fillAddress, chooseCarrier } = require('./helpers');

test.describe.configure({ mode: 'default' });
test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 240_000));
test.beforeAll(() => { setMode('gtag'); });

const referrerPolicy = (page) => page.locator('meta[name="referrer"]').getAttribute('content');

async function expectNothingSecretLeft(page, requests, ga, secrets) {
  const referrer = await page.evaluate(() => document.referrer);
  const seen = JSON.stringify([referrer, requests.tracking(), ga.entries()]);
  for (const secret of secrets) { expect(seen, `secret ${secret.slice(0, 4)}... leaked`).not.toContain(secret); }
  expect(referrer, 'the next page gets the origin only').not.toContain('?');
}

test('order confirmation: after consent the next page tells Google and Meta no order key', async ({ page, requests, ga }) => {
  await addToCart(page, 1, { size: 'M' });
  await go(page, '/cart?action=show');
  await page.locator('.cart-detailed-actions a.btn-primary, .checkout a.btn-primary').first().click();
  await page.waitForURL(/order/);
  await fillGuest(page, `ref-${Date.now()}@example.com`);
  await page.locator('#delivery-address').waitFor({ state: 'visible' });
  await fillAddress(page);
  await page.locator('#checkout-delivery-step.-current').waitFor();
  await chooseCarrier(page, 'My carrier');
  await page.locator('input[name="payment-option"][data-module-name="ps_wirepayment"]').check();
  await page.locator('input[id="conditions_to_approve[terms-and-conditions]"]').check();
  await page.locator('#payment-confirmation button[type="submit"]:not([disabled])').click();
  await page.waitForURL(/order-confirmation/);
  const [[secureKey]] = sql('SELECT secure_key FROM ps_orders ORDER BY id_order DESC LIMIT 1');
  expect(page.url()).toContain(secureKey);
  expect(await referrerPolicy(page)).toBe('origin');

  await page.locator('a[href="/"], a[href$="localhost:8088/"]').first().click();
  await page.waitForLoadState('load');
  await page.waitForTimeout(1500);
  await expectNothingSecretLeft(page, requests, ga, [secureKey]);
});

test('password reset: the login page gets no reset token as referrer', async ({ page, requests, ga }) => {
  await go(page, '/password-recovery?token=SECRETRESETTOKEN&id_customer=1&reset_token=SECRETRESET2');
  expect(await referrerPolicy(page)).toBe('origin');
  await page.locator('a[href*="login"]').first().click();
  await page.waitForLoadState('load');
  await page.waitForTimeout(1500);
  await expectNothingSecretLeft(page, requests, ga, ['SECRETRESETTOKEN', 'SECRETRESET2']);
});

test('a payment gateway return page (any page whose query holds key / secure_key / token) is treated the same', async ({ page, requests, ga }) => {
  await go(page, '/contact-us?id_cart=1&id_order=1&secure_key=GATEWAYSECRET99');
  expect(await referrerPolicy(page)).toBe('origin');
  const set = ga.entries().find((e) => e && e.gtag && e.gtag[0] === 'set' && e.gtag[1] && e.gtag[1].page_location);
  expect(set && set.gtag[1].page_location).toMatch(/\/contact-us$/);
  await page.locator('a[href="/"], a[href$="localhost:8088/"]').first().click();
  await page.waitForLoadState('load');
  await page.waitForTimeout(1500);
  await expectNothingSecretLeft(page, requests, ga, ['GATEWAYSECRET99']);
});

test('a page whose query holds an e-mail address is a secret page', async ({ page }) => {
  await page.goto('/contact-us?id_cart=5&email=jan%40example.com');
  expect(await referrerPolicy(page)).toBe('origin');
});

test('a POST carrying a token field (contact form) does not make the answer a secret page', async ({ page }) => {
  const response = await page.request.post('/contact-us', { form: { token: 'abc', id_contact: '2', message: 'x' } });
  expect(await response.text()).not.toContain('name="referrer"');
});

test('an ordinary page sets no referrer policy', async ({ page }) => {
  await page.goto('/contact-us');
  expect(await page.locator('meta[name="referrer"]').count()).toBe(0);
});
