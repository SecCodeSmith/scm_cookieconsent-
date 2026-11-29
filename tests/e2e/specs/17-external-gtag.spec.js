// Reuse of a gtag.js that another module or the theme already printed (OpenSpec change fix-consent-gaps-and-cookieless-measurement;
// spec google-tag-integration "Runtime de-duplication against external containers", "Ads-only direct tag alongside a container",
// "Tag mode resolution"; design D3).
//
// The shop has no such theme, so a test page is made: every storefront document gets a `gtag/js?id=G-EXTERNAL1` script tag (and,
// for the container cases, a `gtm.js?id=GTM-EXTERNAL` tag) injected at the start of <head>, the way another module prints them.
// Google hosts are answered by the local stand-in of google-stub.js; the library requests are counted on the network.
//
// Red: the module skips an external gtag.js (no config, GTM-shaped events, ecommerce target "none") and, with the direct-send
// setting, requests a second gtag/js. Green now: an external container is respected (guards).
const {
  test, expect, configValue, setConfigRow, restoreConfigRow, goRaw,
} = require('./helpers');
const { installGoogleStub, configCommands } = require('./google-stub');

test.setTimeout(120_000);

const PRODUCT = '/index.php?id_product=1&controller=product';
const MODULE_GA4 = 'G-E2ETEST123';
const EXTERNAL_GA4 = 'G-EXTERNAL1';
const ADS = 'AW-123456789';
const OWN_GTM = 'GTM-E2ETEST';
const EXTERNAL_GTM = 'GTM-EXTERNAL';
const PURCHASE_LABEL = 'PuRcHaSe_1';
const SETTLE_MS = 1500;
const EXTERNAL_GTAG_TAG = `<script async src="https://www.googletagmanager.com/gtag/js?id=${EXTERNAL_GA4}"></script>`;
const EXTERNAL_GTM_TAG = `<script async src="https://www.googletagmanager.com/gtm.js?id=${EXTERNAL_GTM}"></script>`;
const HEAD_OPEN = /<head[^>]*>/i;

const RESTORED_KEYS = [
  'SCM_COOKIE_GCM_COOKIELESS', 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_FORCE_DIRECT',
  'SCM_COOKIE_ADS_CONVERSION_LABEL', 'SCM_COOKIE_ADS_CHECKOUT_LABEL', 'SCM_COOKIE_ADS_PAID_LABEL', 'SCM_COOKIE_META_PIXEL_ID',
  'SCM_COOKIE_CLARITY_ID',
];
const savedConfig = {};

test.beforeAll(() => { RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); }); });
test.afterAll(() => { Object.entries(savedConfig).forEach(([name, original]) => restoreConfigRow(name, original)); });

function configure({ gtmId = '', ga4Id = '', adsId = '', directSend = false }) {
  setConfigRow('SCM_COOKIE_GCM_COOKIELESS', '0');
  setConfigRow('SCM_COOKIE_GTM_ID', gtmId);
  setConfigRow('SCM_COOKIE_GA4_ID', ga4Id);
  setConfigRow('SCM_COOKIE_ADS_ID', adsId);
  setConfigRow('SCM_COOKIE_ADS_FORCE_DIRECT', directSend ? '1' : '0');
  setConfigRow('SCM_COOKIE_ADS_CONVERSION_LABEL', adsId ? PURCHASE_LABEL : '');
  setConfigRow('SCM_COOKIE_ADS_CHECKOUT_LABEL', '');
  setConfigRow('SCM_COOKIE_ADS_PAID_LABEL', '');
  setConfigRow('SCM_COOKIE_META_PIXEL_ID', '');
  setConfigRow('SCM_COOKIE_CLARITY_ID', '');
}

/** Every shop document gets the external script tags at the start of <head>. Registered before the Google stand-in, so that one still wins for Google hosts. */
async function printExternalTags(page, tags) {
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') { return route.fallback(); }
    const response = await route.fetch();
    if (!/text\/html/i.test(response.headers()['content-type'] || '')) { return route.fulfill({ response }); }
    const html = await response.text();
    return route.fulfill({ response, body: html.replace(HEAD_OPEN, (head) => head + tags.join('')) });
  });
}

async function acceptAllOnTheProductPage(page) {
  await goRaw(page, PRODUCT);
  await page.locator('#scm-btn-accept-all').click();
  await page.waitForFunction(() => window.SCM_GCM && window.SCM_GCM.ready === true);
  await page.waitForTimeout(SETTLE_MS);
}

const modeOf = (page) => page.evaluate(() => window.SCM_GCM.mode);
const isGtmShaped = (entry) => !!(entry && entry.event && Object.prototype.hasOwnProperty.call(entry, 'ecommerce'));

test.describe('External gtag.js present without GTM', () => {
  test('External gtag.js present without GTM', async ({ page, ga }) => {
    configure({ ga4Id: MODULE_GA4 });
    await printExternalTags(page, [EXTERNAL_GTAG_TAG]);
    const google = await installGoogleStub(page);

    await acceptAllOnTheProductPage(page);

    expect(google.gtagLibraries().map((l) => l.id), 'only the external gtag/js is requested').toEqual([EXTERNAL_GA4]);
    expect((await modeOf(page)).ecommerce, 'the ecommerce target is gtag').toBe('gtag');
    expect(configCommands(ga), 'a config for the module GA4 id').toContain(MODULE_GA4);
    const [viewItem] = await ga.waitFor('view_item');
    expect(viewItem.raw.gtag, 'view_item is a gtag command').toBeTruthy();
    expect(viewItem.raw.gtag.slice(0, 2)).toEqual(['event', 'view_item']);
    expect(ga.entries().filter(isGtmShaped), 'no { event, ecommerce } object').toEqual([]);
    expect(await page.evaluate(() => window.__scmGtagStub.loads), 'the library ran once').toBe(1);
  });

  test('External gtag.js present and the direct-send setting on', async ({ page, ga }) => {
    configure({ ga4Id: '', adsId: ADS, directSend: true });
    await printExternalTags(page, [EXTERNAL_GTAG_TAG]);
    const google = await installGoogleStub(page);

    await acceptAllOnTheProductPage(page);

    expect(google.gtagLibraries().map((l) => l.id), 'exactly one gtag/js request, the external one').toEqual([EXTERNAL_GA4]);
    expect((await modeOf(page)).ads, 'the Ads conversion target is gtag').toBe('gtag');
    expect(configCommands(ga).filter((id) => id === ADS), 'config for the Ads id once').toHaveLength(1);
  });

  test('Direct Ads tag with an external gtag.js', async ({ page, ga }) => {
    configure({ gtmId: OWN_GTM, adsId: ADS, directSend: true });
    await printExternalTags(page, [EXTERNAL_GTAG_TAG]);
    const google = await installGoogleStub(page);

    await acceptAllOnTheProductPage(page);

    expect(google.gtagLibraries().map((l) => l.id), 'no further gtag/js request').toEqual([EXTERNAL_GA4]);
    expect(configCommands(ga), 'a config for the Ads id only').toEqual([ADS]);
    expect(google.gtmContainers(), 'the own container is requested once').toHaveLength(1);
  });
});

test.describe('Two Google script tags never', () => {
  test('External GTM present: the module does not load its own container (guard)', async ({ page }) => {
    configure({ gtmId: OWN_GTM });
    await printExternalTags(page, [EXTERNAL_GTM_TAG]);
    const google = await installGoogleStub(page);

    await acceptAllOnTheProductPage(page);

    expect(google.gtmContainers().map((c) => c.id), 'only the external container').toEqual([EXTERNAL_GTM]);
    expect(google.gtagLibraries()).toEqual([]);
  });

  test('Own GTM id, external GTM, external gtag.js and the direct-send setting: at most one of each', async ({ page }) => {
    configure({ gtmId: OWN_GTM, adsId: ADS, directSend: true });
    await printExternalTags(page, [EXTERNAL_GTM_TAG, EXTERNAL_GTAG_TAG]);
    const google = await installGoogleStub(page);

    await acceptAllOnTheProductPage(page);

    expect(google.gtmContainers().length, 'at most one gtm.js').toBeLessThanOrEqual(1);
    expect(google.gtagLibraries().length, 'at most one gtag/js').toBeLessThanOrEqual(1);
  });

  test('Own GTM id and the direct-send setting, no external tag: gtm.js and gtag/js once each (guard)', async ({ page, ga }) => {
    configure({ gtmId: OWN_GTM, adsId: ADS, directSend: true });
    const google = await installGoogleStub(page);

    await acceptAllOnTheProductPage(page);

    expect(google.gtmContainers()).toHaveLength(1);
    expect(google.gtagLibraries().map((l) => l.id)).toEqual([ADS]);
    expect(configCommands(ga), 'config for the Ads id only, none for a GA4 id').toEqual([ADS]);
  });
});
