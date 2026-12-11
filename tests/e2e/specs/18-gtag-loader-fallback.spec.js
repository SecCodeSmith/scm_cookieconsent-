// gtag.js loader fallback (OpenSpec change fix-gtag-loader-fallback; spec google-tag-integration; contract-tests.md E1, E2).
// The GA4 library request is answered with a 404 by the local stand-in (google-stub.js, option failLibraryFor); the Ads id queued
// on the same page must still get a library, so the purchase conversion reaches the Ads host. Nothing reaches Google.
//
// Red on 2.4.1: E1 (only the GA4 library is requested, the conversion never leaves the page). E2 is a guard (healthy load).
const {
  test, expect, configValue, setConfigRow, restoreConfigRow, addToCartAfterChoice, checkoutBankWireOrder,
} = require('./helpers');
const { installGoogleStub } = require('./google-stub');

test.setTimeout(240_000);

const GA4 = 'G-E2ETEST123';
const ADS = 'AW-123456789';
const PURCHASE_LABEL = 'PuRcHaSe_1';
const SETTLE_MS = 1500;
const CONVERSION_TIMEOUT_MS = 30_000;

const RESTORED_KEYS = [
  'SCM_COOKIE_GCM_COOKIELESS', 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_FORCE_DIRECT',
  'SCM_COOKIE_ADS_CONVERSION_LABEL', 'SCM_COOKIE_ADS_CHECKOUT_LABEL', 'SCM_COOKIE_ADS_PAID_LABEL', 'SCM_COOKIE_META_PIXEL_ID',
  'SCM_COOKIE_CLARITY_ID',
];
const savedConfig = {};

test.beforeAll(() => {
  RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); });
  setConfigRow('SCM_COOKIE_GCM_COOKIELESS', '0');
  setConfigRow('SCM_COOKIE_GTM_ID', '');
  setConfigRow('SCM_COOKIE_GA4_ID', GA4);
  setConfigRow('SCM_COOKIE_ADS_ID', ADS);
  setConfigRow('SCM_COOKIE_ADS_FORCE_DIRECT', '0');
  setConfigRow('SCM_COOKIE_ADS_CONVERSION_LABEL', PURCHASE_LABEL);
  setConfigRow('SCM_COOKIE_ADS_CHECKOUT_LABEL', '');
  setConfigRow('SCM_COOKIE_ADS_PAID_LABEL', '');
  setConfigRow('SCM_COOKIE_META_PIXEL_ID', '');
  setConfigRow('SCM_COOKIE_CLARITY_ID', '');
});
test.afterAll(() => { Object.entries(savedConfig).forEach(([name, original]) => restoreConfigRow(name, original)); });

// The checkout spans several page loads, each requesting the library again: the ids are compared in order of first request.
const libraryIds = (google) => Array.from(new Set(google.gtagLibraries().map((l) => l.id)));
const conversionsFor = (ga, label) => ga.events('conversion').filter((e) => String(e.params.send_to).endsWith(`/${label}`));

async function orderAfterAcceptAll(page, tag) {
  await addToCartAfterChoice(page, 'accept');
  return checkoutBankWireOrder(page, tag);
}

test.describe('gtag.js loader fallback', () => {
  test('E1 GA4 library 404, Ads library stub: the purchase conversion is still delivered', async ({ page, ga }) => {
    const google = await installGoogleStub(page, { failLibraryFor: [GA4] });
    const order = await orderAfterAcceptAll(page, 'gtag-fallback');

    await expect.poll(() => conversionsFor(ga, PURCHASE_LABEL).length, { timeout: CONVERSION_TIMEOUT_MS, message: 'purchase conversion' }).toBe(1);
    await page.waitForTimeout(SETTLE_MS);

    expect(libraryIds(google), 'GA4 first, then the Ads id').toEqual([GA4, ADS]);
    expect(new Set(google.failedLibraries().map((l) => l.id))).toEqual(new Set([GA4]));
    const conversions = conversionsFor(ga, PURCHASE_LABEL);
    expect(conversions).toHaveLength(1);
    expect(conversions[0].params.transaction_id).toBe(order.reference);
    const pings = google.pingsTo('googleadservices.com', 'conversion');
    expect(pings).toHaveLength(1);
    expect(pings[0].params.oid).toBe(order.reference);
  });

  test('E2 Healthy ids (guard): one library request and the same single purchase conversion', async ({ page, ga }) => {
    const google = await installGoogleStub(page);
    const order = await orderAfterAcceptAll(page, 'gtag-healthy');

    await expect.poll(() => conversionsFor(ga, PURCHASE_LABEL).length, { timeout: CONVERSION_TIMEOUT_MS, message: 'purchase conversion' }).toBe(1);
    await page.waitForTimeout(SETTLE_MS);

    expect(libraryIds(google), 'only the GA4 library is ever requested').toEqual([GA4]);
    expect(google.failedLibraries()).toEqual([]);
    expect(conversionsFor(ga, PURCHASE_LABEL)).toHaveLength(1);
    expect(conversionsFor(ga, PURCHASE_LABEL)[0].params.transaction_id).toBe(order.reference);
    const pings = google.pingsTo('googleadservices.com', 'conversion');
    expect(pings).toHaveLength(1);
    expect(pings[0].params.oid).toBe(order.reference);
  });
});
