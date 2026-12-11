// Page address and typed text never reach Google, Meta or Clarity (OpenSpec change harden-privacy-and-consent-register, design D1-D3,
// tasks 1.2; test contract E-A1..E-A4).
//
// Google hosts are answered by the local stand-in (google-stub.js); the page_location of every config is read from the page's own
// dataLayer (fixture `ga`), because the stand-in's pings carry no address. Meta requests are recorded by the fixture `requests`, Clarity
// by the page (window.clarity and the script tags).
//
// Red on 2.4.2 HEAD: the granted config has no page_location (token and order key travel in the browser's address, E-A1, E-A2), Meta
// starts on the confirmation page (E-A2), a typed search term is delivered after a cookieless reject (E-A4). E-A3 is a guard.
const {
  test: base, expect, configValue, setConfigRow, restoreConfigRow, goRaw, addToCartAfterChoice, checkoutBankWireOrder,
} = require('./helpers');
const { installGoogleStub } = require('./google-stub');

// Every test needs the Clarity stand-in: the module is configured with a Clarity id here.
const test = base.extend({
  clarityStandIn: [async ({ clarity }, use) => { await use(clarity); }, { auto: true }],
});

test.setTimeout(240_000);

const GA4 = 'G-E2ETEST123';
const META_PIXEL = '123456789012345';
const CLARITY_PROJECT = 'e2eclarity1';
const PASSWORD_PAGE = '/index.php?controller=password&token=TOKSECRET1&id_customer=1&reset_token=RESETSECRET1';
const TYPED_TERM = 'jan@example.com';
const SETTLE_MS = 1500;

const RESTORED_KEYS = [
  'SCM_COOKIE_GCM_COOKIELESS', 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_FORCE_DIRECT',
  'SCM_COOKIE_ADS_CONVERSION_LABEL', 'SCM_COOKIE_ADS_CHECKOUT_LABEL', 'SCM_COOKIE_ADS_PAID_LABEL', 'SCM_COOKIE_META_PIXEL_ID',
  'SCM_COOKIE_CLARITY_ID',
];
const savedConfig = {};

function configure({ cookieless }) {
  setConfigRow('SCM_COOKIE_GCM_COOKIELESS', cookieless ? '1' : '0');
  setConfigRow('SCM_COOKIE_GTM_ID', '');
  setConfigRow('SCM_COOKIE_GA4_ID', GA4);
  setConfigRow('SCM_COOKIE_ADS_ID', '');
  setConfigRow('SCM_COOKIE_ADS_FORCE_DIRECT', '0');
  setConfigRow('SCM_COOKIE_ADS_CONVERSION_LABEL', '');
  setConfigRow('SCM_COOKIE_ADS_CHECKOUT_LABEL', '');
  setConfigRow('SCM_COOKIE_ADS_PAID_LABEL', '');
  setConfigRow('SCM_COOKIE_META_PIXEL_ID', META_PIXEL);
  setConfigRow('SCM_COOKIE_CLARITY_ID', CLARITY_PROJECT);
}

test.beforeAll(() => { RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); }); });
test.afterAll(() => { Object.entries(savedConfig).forEach(([name, original]) => restoreConfigRow(name, original)); });

const configLocations = (ga) => ga.entries()
  .filter((e) => e && e.gtag && e.gtag[0] === 'config' && e.gtag[2] && e.gtag[2].page_location)
  .map((e) => e.gtag[2].page_location);
const everythingSeen = (ga, google) => JSON.stringify(ga.entries()) + JSON.stringify(google.libraries()) + JSON.stringify(google.pings());
const clarityStarted = (page) => page.evaluate(() => typeof window.clarity !== 'undefined'
  || !!document.querySelector('script[src*="clarity.ms"]'));

test.describe('Page address privacy', () => {
  test('E-A1 password page with analytics granted: no token anywhere, the address has no query', async ({ page, ga }) => {
    configure({ cookieless: false });
    const google = await installGoogleStub(page);
    await goRaw(page, PASSWORD_PAGE);
    await page.locator('#scm-btn-accept-all').click();
    await page.waitForFunction(() => window.SCM_GCM && window.SCM_GCM.ready === true);
    await page.waitForTimeout(SETTLE_MS);

    const locations = configLocations(ga);
    expect(locations.length, 'the GA4 config carries an address').toBeGreaterThan(0);
    for (const location of locations) { expect(new URL(location).search, location).toBe(''); }
    const seen = everythingSeen(ga, google);
    expect(seen).not.toContain('TOKSECRET1');
    expect(seen).not.toContain('RESETSECRET1');
  });

  test('E-A2 order confirmation: configs without the order key, no Meta, no Clarity', async ({ page, ga, requests }) => {
    configure({ cookieless: false });
    const google = await installGoogleStub(page);
    await addToCartAfterChoice(page, 'accept');
    let mark = 0;
    const order = await checkoutBankWireOrder(page, 'address-privacy', { beforePlacing: async () => { mark = requests.mark(); } });
    await page.waitForTimeout(SETTLE_MS);

    expect(order.confirmationUrl, 'precondition: the confirmation address holds the secrets').toMatch(/key=/);
    const locations = configLocations(ga).filter((location) => location.includes('order-confirmation'));
    expect(locations.length, 'a config on the confirmation page carries its address').toBeGreaterThan(0);
    for (const location of locations) {
      expect(location).not.toMatch(/[?&](key|id_order|id_cart|id_module|secure_key)=/);
    }
    expect(JSON.stringify(google.pings())).not.toMatch(/key=|id_order/);
    expect(requests.toHosts(mark), 'no Meta request on the confirmation page').not.toContain('connect.facebook.net');
    expect(await clarityStarted(page), 'no Clarity on the confirmation page').toBe(false);
  });

  test('E-A3 reload of the confirmation page: it renders and purchase is not sent twice (guard)', async ({ page, ga }) => {
    configure({ cookieless: false });
    await installGoogleStub(page);
    await addToCartAfterChoice(page, 'accept');
    const order = await checkoutBankWireOrder(page, 'address-reload');
    await expect.poll(() => ga.events('purchase').length, { timeout: 30_000, message: 'purchase delivered' }).toBe(1);

    const response = await page.reload();
    await page.waitForTimeout(SETTLE_MS);

    expect(response.status()).toBe(200);
    expect(page.url(), 'the address was not rewritten').toBe(order.confirmationUrl);
    await expect(page.locator('#content-hook_order_confirmation, #order-confirmation, .page-order-confirmation, body')).toContainText(order.reference);
    expect(ga.events('purchase')).toHaveLength(1);
  });

  test('E-A4 reject with the cookieless setting on: the typed search term reaches nobody', async ({ page, ga }) => {
    configure({ cookieless: true });
    const google = await installGoogleStub(page);
    await goRaw(page, '/index.php?controller=index');
    await page.locator('#scm-btn-reject-all').click();
    await page.waitForFunction(() => window.SCM_GCM && window.SCM_GCM.ready === true);

    await page.goto('/index.php?controller=search&s=' + encodeURIComponent(TYPED_TERM));
    await page.waitForFunction(() => window.SCM_GCM && window.SCM_GCM.ready === true);
    await page.waitForTimeout(SETTLE_MS);

    expect(google.pings().length, 'control: the cookieless measurement runs').toBeGreaterThan(0);
    expect(ga.events('search'), 'no search event').toHaveLength(0);
    const seen = everythingSeen(ga, google);
    expect(seen).not.toContain(TYPED_TERM);
    expect(seen).not.toContain(encodeURIComponent(TYPED_TERM));
  });

  test('E-A5 the page after a URL-secret page sees a referrer without a query (strict-origin policy)', async ({ page }) => {
    configure({ cookieless: false });
    await installGoogleStub(page);
    await goRaw(page, PASSWORD_PAGE);
    await page.locator('#scm-btn-accept-all').click();
    await page.waitForFunction(() => window.SCM_GCM && window.SCM_GCM.ready === true);

    await Promise.all([
      page.waitForNavigation(),
      page.locator('#_desktop_logo a, header a.logo, a.logo').first().click(),
    ]);

    const referrer = await page.evaluate(() => document.referrer);
    expect(referrer, 'control: the next page has a referrer').toContain(new URL(page.url()).host);
    expect(new URL(referrer).search).toBe('');
    expect(referrer).not.toContain('TOKSECRET1');
  });
});
