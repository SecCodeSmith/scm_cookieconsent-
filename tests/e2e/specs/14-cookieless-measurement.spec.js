// Cookieless measurement after a choice, one Consent Mode default, a valid stored choice, and the personal-data guard
// (OpenSpec change fix-consent-gaps-and-cookieless-measurement; specs consent-gated-tag-loading, google-tag-integration,
// google-ads-conversion-tracking; design D1, D4, D6, D7 and the D11 row "Cookieless e2e").
// Scenario names are the spec scenario names where one exists.
//
// Google hosts are answered by a local stand-in (google-stub.js) and recorded; nothing reaches Google. The stand-in is the
// reference for what a conforming gtag.js would send, so the assertions are about what the MODULE caused: which library
// was requested and how often, which commands it pushed in which order, which Consent Mode state the pings carried
// (gcs=G100 is "everything denied") and which cookies are in the jar.
//
// Red until 2.4.0 (SCM_COOKIE_GCM_COOKIELESS, the bootstrap gate, the stale-store rule, the single default, the redaction rule).
// The tests marked "guard" must pass on 2.3.0 as well and stay green: before a choice nothing is requested whatever the setting,
// a refusal with the setting off requests nothing, the conversion key set, no hash of an e-mail or phone in the page.
//
// Setting rows that the installed module does not know yet are created by SQL (setConfigRow), so on 2.3.0 the shop behaves as if
// the setting were off and the guards can run; every row is restored in afterAll.
//
// Assumptions recorded here because the contracts do not spell them out:
//  - the setting is a radio pair named SCM_COOKIE_GCM_COOKIELESS (values 1 and 0) on the Consent Mode tab (a[href*="scm_tab=gcm"]),
//    saved by the existing "submitScmGcm" button; its Polish hint is the text of the spec scenario "Shipped Polish texts";
//  - the note about the redaction sits in the same form group as the redaction radios and names "pomiar bez plików cookie";
//  - a conversion event carries exactly the keys send_to, value, currency and transaction_id (design D7);
//  - the front configuration is window.SCM_GCM.config (the existing name); design text says SCM_GCM_DATA.gcm, so both the data
//    object and the config are searched for a region entry;
//  - with a stored store that is older than the lifetime or incomplete, window.SCM_GCM.stored is null.
// Not covered here: "an employee without configure rights" (needs a restricted back-office profile; the token and method cases are).
const crypto = require('crypto');
const {
  test: base, expect, sql, configValue, setConfigRow, restoreConfigRow, goRaw, chooseConsent, addToCartAfterChoice,
  checkoutBankWireOrder, markOrderPaid, openAdminConfig,
} = require('./helpers');
const {
  GOOGLE_URL, installGoogleStub, googleCookies, consentCommands, configCommands, allSignalsDenied,
} = require('./google-stub');
const { openTabWithField, formSnapshot, postForm, getForm, actionWithToken } = require('./admin-form');

// Every test needs the Clarity stand-in: the module is configured with a Clarity id here, and a granted analytics choice
// would otherwise reach the real host.
const test = base.extend({
  clarityStandIn: [async ({ clarity }, use) => { await use(clarity); }, { auto: true }],
});

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 240_000));

const BASE_URL = 'http://localhost:' + (process.env.SCM_E2E_PORT || '8088');
const PRODUCT = '/index.php?id_product=1&controller=product';
const SECOND_PAGE = '/3-clothes';
const GA4 = 'G-E2ETEST123';
const ADS = 'AW-123456789';
const GTM = 'GTM-E2ETEST';
const META_PIXEL = '123456789012345';
const CLARITY_PROJECT = 'e2eclarity1';
const LABELS = { purchase: 'PuRcHaSe_1', checkout: 'ChEcK_out-1', paid: 'PaId_done-1' };
const COOKIELESS_KEY = 'SCM_COOKIE_GCM_COOKIELESS';
const ALL_DENIED_GCS = 'G100';
const ANALYTICS_ONLY_GCS = 'G101';
const ALL_GRANTED_GCS = 'G111';
const SETTLE_MS = 1500;
const LONG_AGO = '2000-01-01 00:00:00';
const CONVERSION_KEYS = ['currency', 'send_to', 'transaction_id', 'value'];
const DAY_MS = 86_400_000;
const OPTIONAL_CATEGORY_IDS = [2, 3, 4, 5];
const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1366, height: 768 } };
const DESKTOP = VIEWPORTS.desktop;

const COOKIE_FREE_SENTENCE = 'Odmowa nadal wysyła do Google pomiar bez plików cookie.';
const MSG_COOKIELESS_HINT = 'Po wyborze odwiedzającego (także po odmowie) strona wysyła do Google anonimowe pomiary bez plików cookie. Przed wyborem nic nie jest wysyłane. Włącz tylko po konsultacji z prawnikiem: stosowanie art. 399 Prawa komunikacji elektronicznej do takich pomiarów nie jest rozstrzygnięte. Ochrona danych reklamowych (ads_data_redaction) nie jest wtedy stosowana.';

const RESTORED_KEYS = [
  COOKIELESS_KEY, 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID', 'SCM_COOKIE_ADS_ID', 'SCM_COOKIE_ADS_FORCE_DIRECT',
  'SCM_COOKIE_ADS_CONVERSION_LABEL', 'SCM_COOKIE_ADS_CHECKOUT_LABEL', 'SCM_COOKIE_ADS_PAID_LABEL', 'SCM_COOKIE_META_PIXEL_ID',
  'SCM_COOKIE_CLARITY_ID', 'SCM_COOKIE_EXPIRY_DAYS', 'SCM_COOKIE_GCM_ADS_REDACTION', 'SCM_COOKIE_GCM_URL_PASSTHROUGH',
  'SCM_COOKIE_EMIT_FROM', 'SCM_COOKIE_PURCHASE_BLOCKED_STATES', 'SCM_COOKIE_VALUE_BASIS',
];
const savedConfig = {};
const applied = {};

test.beforeAll(() => {
  RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); });
});

test.afterAll(() => {
  Object.entries(savedConfig).forEach(([name, original]) => restoreConfigRow(name, original));
});

/** Writes only the rows that differ from the last call: every write is a round trip into the database container. */
function configure({ cookieless, mode = 'gtag', labels = false, redaction = '1', urlPassthrough = '1', basis = 'gross_total' }) {
  const wanted = {
    [COOKIELESS_KEY]: cookieless ? '1' : '0',
    SCM_COOKIE_GTM_ID: mode === 'gtm' ? GTM : '',
    SCM_COOKIE_GA4_ID: mode === 'gtm' ? '' : GA4,
    SCM_COOKIE_ADS_ID: ADS,
    SCM_COOKIE_ADS_FORCE_DIRECT: '0',
    SCM_COOKIE_ADS_CONVERSION_LABEL: labels ? LABELS.purchase : '',
    SCM_COOKIE_ADS_CHECKOUT_LABEL: labels ? LABELS.checkout : '',
    SCM_COOKIE_ADS_PAID_LABEL: labels ? LABELS.paid : '',
    SCM_COOKIE_META_PIXEL_ID: META_PIXEL,
    SCM_COOKIE_CLARITY_ID: CLARITY_PROJECT,
    SCM_COOKIE_EXPIRY_DAYS: '365',
    SCM_COOKIE_GCM_ADS_REDACTION: redaction,
    SCM_COOKIE_GCM_URL_PASSTHROUGH: urlPassthrough,
    SCM_COOKIE_EMIT_FROM: LONG_AGO,
    SCM_COOKIE_VALUE_BASIS: basis,
  };
  Object.entries(wanted).forEach(([name, value]) => {
    if (name !== COOKIELESS_KEY && applied[name] === value) { return; }
    setConfigRow(name, value);
    applied[name] = value;
  });
}

/* ---------- storefront helpers ---------- */

async function openFirstVisit(page, url = PRODUCT) {
  await goRaw(page, url);
  await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
  await expect(page.locator('#scm-cookie-banner')).toHaveAttribute('data-state', 'open');
}

const rejectOptional = (page) => page.locator('#scm-btn-reject-all').click();
const acceptAll = (page) => page.locator('#scm-btn-accept-all').click();
const gcsOf = (pings) => Array.from(new Set(pings.map((p) => p.params.gcs)));
const conversionsFor = (ga, label) => ga.events('conversion').filter((e) => String(e.params.send_to).endsWith(`/${label}`));
const entryIndex = (ga, predicate) => ga.entries().findIndex(predicate);
const isDeniedUpdate = (e) => !!(e && e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === 'update' && allSignalsDenied(e.gtag[2]));
const isEvent = (name) => (e) => !!(e && ((e.event === name) || (e.gtag && e.gtag[0] === 'event' && e.gtag[1] === name)));
const defaultCommands = (ga) => consentCommands(ga).filter((c) => c.command === 'default');

/** Nothing reached a Google host, no Google cookie exists and the banner is still waiting: the state of a visitor who has not chosen. */
async function expectNothingBeforeAChoice({ page, requests, context, google }) {
  await page.waitForTimeout(SETTLE_MS);
  expect(requests.tracking(), `tracking requests: ${requests.tracking().join(' ')}`).toEqual([]);
  expect(google.libraries()).toEqual([]);
  expect(google.pings()).toEqual([]);
  expect(await googleCookies(context)).toEqual([]);
  expect((await context.cookies()).filter((c) => /^(_ga|_gid|_gcl|_fbp|_fbc|_clck|_clsk)/.test(c.name))).toEqual([]);
}

/* =====================================================================================================
   Before a valid choice (guards: green on 2.3.0 and after)
   ===================================================================================================== */

for (const [label, viewport] of Object.entries(VIEWPORTS)) {
  test.describe(`${label} ${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });

    for (const cookieless of [true, false]) {
      const setting = cookieless ? 'setting on' : 'setting off';

      test(`First visit, no choice [${setting}] (guard)`, async ({ page, ga, requests, context }) => {
        configure({ cookieless });
        const google = await installGoogleStub(page);
        await openFirstVisit(page);
        await expectNothingBeforeAChoice({ page, requests, context, google });
        const defaults = defaultCommands(ga);
        expect(defaults, 'one consent default').toHaveLength(1);
        expect(allSignalsDenied(defaults[0].state)).toBe(true);
        expect(consentCommands(ga).filter((c) => c.command === 'update')).toEqual([]);
      });
    }

    /** Opens the first screen, reads the visible intro, rejects, and returns the intro and the banner version the record carried. */
    async function rejectOnFirstScreen(page, context) {
      const bodies = [];
      const collect = (request) => { if (/consentrecord/.test(request.url())) { bodies.push(request.postData() || ''); } };
      page.on('request', collect);
      await context.clearCookies();
      await openFirstVisit(page);
      await page.evaluate(() => { try { localStorage.clear(); } catch (e) { /* storage unavailable */ } });
      await page.reload();
      await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
      const intro = await page.locator('#scm-banner-desc').innerText();
      await rejectOptional(page);
      await expect.poll(() => bodies.length, { message: 'the reject record was sent' }).toBeGreaterThan(0);
      page.off('request', collect);
      const version = /banner_version"?[=:]\s*"?([0-9a-f]+)/.exec(decodeURIComponent(bodies[0]));
      expect(version, `the record body carries a banner version: ${bodies[0]}`).not.toBeNull();
      return { intro, version: version[1] };
    }

    test('Reject on the first screen with the setting on states the cookie-free measurement (L35)', async ({ page, context }) => {
      configure({ cookieless: false });
      await installGoogleStub(page);
      const withoutSentence = await rejectOnFirstScreen(page, context);

      configure({ cookieless: true });
      const withSentence = await rejectOnFirstScreen(page, context);

      expect(withSentence.intro, 'the sentence is visible before any click').toContain(COOKIE_FREE_SENTENCE);
      expect(withSentence.version, 'the banner version is computed with the sentence').not.toBe(withoutSentence.version);
    });

    test('Setting off: the first screen shows the stored intro only (L35)', async ({ page, context }) => {
      configure({ cookieless: false });
      await installGoogleStub(page);
      const { intro } = await rejectOnFirstScreen(page, context);

      expect(intro).not.toContain(COOKIE_FREE_SENTENCE);
    });

    test('Banner closed without a choice, setting off (guard)', async ({ page, requests, context }) => {
      configure({ cookieless: false });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      await page.locator('#scm-btn-close').click();
      await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
      await page.waitForTimeout(SETTLE_MS);
      expect(requests.tracking()).toEqual([]);
      expect(google.pings()).toEqual([]);
      expect(await googleCookies(context)).toEqual([]);
    });

    test('Setting off after a reject (guard)', async ({ page, requests, context }) => {
      configure({ cookieless: false });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      await rejectOptional(page);
      for (const url of [SECOND_PAGE, '/', '/cart?action=show']) {
        await page.goto(url);
        await page.waitForTimeout(800);
      }
      expect(requests.tracking(), `tracking requests: ${requests.tracking().join(' ')}`).toEqual([]);
      expect(google.libraries()).toEqual([]);
      expect(await googleCookies(context)).toEqual([]);
    });

    test('Returning visitor who rejected, setting off (guard)', async ({ page, requests }) => {
      configure({ cookieless: false });
      await installGoogleStub(page);
      await openFirstVisit(page);
      await rejectOptional(page);
      await page.goto(SECOND_PAGE);
      await page.waitForTimeout(SETTLE_MS);
      expect(requests.tracking()).toEqual([]);
    });

    test('Events before a rejection, setting off: nothing is delivered later (guard)', async ({ page, ga }) => {
      configure({ cookieless: false });
      await installGoogleStub(page);
      await openFirstVisit(page);
      await rejectOptional(page);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('view_item')).toHaveLength(0);
    });

    /* ----- the setting on ----- */

    test('Reject on the choice page', async ({ page, ga, requests, context, clarity }) => {
      configure({ cookieless: true });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      expect(google.libraries(), 'nothing before the click').toEqual([]);

      await rejectOptional(page);

      await expect.poll(() => google.gtagLibraries().length, { message: 'gtag.js requested after the reject' }).toBe(1);
      await expect.poll(() => google.pingsTo('google-analytics.com').length, { message: 'a GA4 ping under the denied state' }).toBeGreaterThan(0);
      await expect.poll(() => google.pingsTo('doubleclick.net').length, { message: 'an Ads ping under the denied state' }).toBeGreaterThan(0);
      await page.waitForTimeout(SETTLE_MS);

      expect(google.gtagLibraries(), 'one library request').toHaveLength(1);
      expect(google.gtmContainers()).toEqual([]);
      const updates = consentCommands(ga).filter((c) => c.command === 'update');
      expect(updates.length).toBeGreaterThan(0);
      updates.forEach((u) => expect(allSignalsDenied(u.state), JSON.stringify(u.state)).toBe(true));
      expect(configCommands(ga).sort(), 'config once per configured id').toEqual([ADS, GA4].sort());
      expect(gcsOf(google.pings()), 'every ping carries the denied state').toEqual([ALL_DENIED_GCS]);
      expect(await googleCookies(context)).toEqual([]);
      expect(requests.toHosts()).not.toContain('connect.facebook.net');
      expect(clarity.allRequests()).toEqual([]);
      expect(clarity.calls()).toEqual([]);
      const inPage = await page.evaluate(() => ({ fbq: typeof window.fbq, loads: window.__scmGtagStub && window.__scmGtagStub.loads }));
      expect(inPage.fbq, 'no Meta Pixel').toBe('undefined');
      expect(inPage.loads, 'the page ran one library instance').toBe(1);
    });

    test('Partial choice', async ({ page, ga, context }) => {
      configure({ cookieless: true });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);

      await chooseConsent(page, ['analytics']);

      await expect.poll(() => google.gtagLibraries().length, { message: 'gtag.js requested' }).toBe(1);
      await expect.poll(() => google.pingsTo('doubleclick.net').length, { message: 'the Ads configuration loads under the denied advertising signals' }).toBeGreaterThan(0);
      await page.waitForTimeout(SETTLE_MS);
      const update = consentCommands(ga).filter((c) => c.command === 'update').pop();
      expect(update.state.analytics_storage).toBe('granted');
      ['ad_storage', 'ad_user_data', 'ad_personalization'].forEach((signal) => expect(update.state[signal], signal).toBe('denied'));
      expect(gcsOf(google.pings())).toEqual([ANALYTICS_ONLY_GCS]);
      const cookieNames = await googleCookies(context);
      expect(cookieNames.filter((name) => name.startsWith('_gcl'))).toEqual([]);
    });

    test('Accept all with the setting on loads and sets what 2.3.0 did (guard)', async ({ page, context }) => {
      configure({ cookieless: true });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);

      await acceptAll(page);

      await expect.poll(() => google.gtagLibraries().length).toBe(1);
      await expect.poll(() => google.pingsTo('google-analytics.com').length).toBeGreaterThan(0);
      await page.waitForTimeout(SETTLE_MS);
      expect(google.gtagLibraries()).toHaveLength(1);
      expect(gcsOf(google.pings())).toEqual([ALL_GRANTED_GCS]);
      expect(await googleCookies(context)).toEqual(expect.arrayContaining(['_ga', '_gcl_au']));
    });

    test('Later page from the stored choice', async ({ page, ga, context }) => {
      configure({ cookieless: true });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      await rejectOptional(page);
      await expect.poll(() => google.gtagLibraries().length).toBe(1);

      google.clear();
      ga.clear();
      await page.goto(SECOND_PAGE);

      await expect.poll(() => google.gtagLibraries().length, { message: 'the tag loads on the next page without a click' }).toBe(1);
      await expect.poll(() => google.pingsTo('google-analytics.com').length).toBeGreaterThan(0);
      await page.waitForTimeout(SETTLE_MS);
      expect(google.gtagLibraries()).toHaveLength(1);
      expect(await page.locator('#scm-cookie-banner').isVisible(), 'the banner is not shown again').toBe(false);
      expect(gcsOf(google.pings())).toEqual([ALL_DENIED_GCS]);
      expect(configCommands(ga).sort()).toEqual([ADS, GA4].sort());
      expect(await googleCookies(context)).toEqual([]);
    });

    test('Events before a rejection, setting on', async ({ page, ga }) => {
      configure({ cookieless: true });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      expect(ga.events('view_item'), 'queued, not pushed before the choice').toHaveLength(0);

      await rejectOptional(page);

      await expect.poll(() => ga.events('view_item').length, { message: 'view_item delivered after the reject' }).toBe(1);
      await expect.poll(() => google.pingsTo('google-analytics.com', 'view_item').length).toBe(1);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('view_item')).toHaveLength(1);
      expect(entryIndex(ga, isDeniedUpdate), 'a denied update exists').toBeGreaterThanOrEqual(0);
      expect(entryIndex(ga, isDeniedUpdate)).toBeLessThan(entryIndex(ga, isEvent('view_item')));
      expect(gcsOf(google.pingsTo('google-analytics.com', 'view_item'))).toEqual([ALL_DENIED_GCS]);
    });

    test('Withdrawal with the setting on', async ({ page, ga, context }) => {
      configure({ cookieless: true });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      await acceptAll(page);
      await expect.poll(() => googleCookies(context)).toEqual(expect.arrayContaining(['_ga', '_gcl_au']));
      await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
      ga.clear();
      google.clear();

      await chooseConsent(page, []);
      await page.locator('button[data-button-action="add-to-cart"]').click();

      await expect.poll(() => ga.events('add_to_cart').length, { message: 'an event raised after the withdrawal is delivered' }).toBe(1);
      await expect.poll(() => google.pingsTo('google-analytics.com', 'add_to_cart').length).toBe(1);
      expect(entryIndex(ga, isDeniedUpdate), 'a denied update exists').toBeGreaterThanOrEqual(0);
      expect(entryIndex(ga, isDeniedUpdate), 'the update precedes the event').toBeLessThan(entryIndex(ga, isEvent('add_to_cart')));
      expect(gcsOf(google.pingsTo('google-analytics.com', 'add_to_cart'))).toEqual([ALL_DENIED_GCS]);
      expect(await googleCookies(context), 'the cookies of the withdrawn categories are removed').toEqual([]);
    });

    /* ----- GTM container mode ----- */

    test('No choice in GTM mode, setting on (guard)', async ({ page, requests, context }) => {
      configure({ cookieless: true, mode: 'gtm' });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      await expectNothingBeforeAChoice({ page, requests, context, google });
    });

    test('Nothing granted in GTM mode, setting off (guard)', async ({ page, requests }) => {
      configure({ cookieless: false, mode: 'gtm' });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      await rejectOptional(page);
      await page.waitForTimeout(SETTLE_MS);
      expect(requests.tracking()).toEqual([]);
      expect(google.gtmContainers()).toEqual([]);
    });

    test('Reject in GTM mode, setting on', async ({ page, ga, context }) => {
      configure({ cookieless: true, mode: 'gtm' });
      const google = await installGoogleStub(page);
      await openFirstVisit(page);

      await rejectOptional(page);

      await expect.poll(() => google.gtmContainers().length, { message: 'gtm.js requested after the reject' }).toBe(1);
      await expect.poll(() => ga.events('view_item').length, { message: 'the first event is delivered' }).toBe(1);
      expect(google.gtagLibraries()).toEqual([]);
      expect(entryIndex(ga, isDeniedUpdate), 'a denied update exists').toBeGreaterThanOrEqual(0);
      expect(entryIndex(ga, isDeniedUpdate)).toBeLessThan(entryIndex(ga, isEvent('view_item')));
      expect(await googleCookies(context)).toEqual([]);
    });
  });
}

/* =====================================================================================================
   A stored choice must be valid (design D1)
   ===================================================================================================== */

const storeFor = ({ ageDays, omitCategory = null }) => {
  const store = {};
  OPTIONAL_CATEGORY_IDS.filter((id) => id !== omitCategory).forEach((id) => { store[id] = id === 3 || id === 4; });
  store.__ts = new Date(Date.now() - ageDays * DAY_MS).toISOString();
  return store;
};

const staleStores = {
  'Year-old store: older than the lifetime of 365 days': storeFor({ ageDays: 366 }),
  'A store that lacks a current optional category': storeFor({ ageDays: 10, omitCategory: 5 }),
};

for (const cookieless of [true, false]) {
  for (const [name, store] of Object.entries(staleStores)) {
    test(`Stale store loads nothing: ${name} [${cookieless ? 'setting on' : 'setting off'}]`, async ({ page, ga, requests, context }) => {
      configure({ cookieless });
      const google = await installGoogleStub(page);
      await context.addCookies([{ name: 'scm_consent', value: encodeURIComponent(JSON.stringify(store)), url: BASE_URL }]);

      await goRaw(page, PRODUCT);
      await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
      await page.waitForTimeout(SETTLE_MS);

      expect(await page.evaluate(() => window.SCM_GCM.stored), 'the bootstrap treats it as no choice').toBeNull();
      expect(requests.tracking(), `tracking requests: ${requests.tracking().join(' ')}`).toEqual([]);
      expect(google.libraries()).toEqual([]);
      expect(requests.toHosts()).not.toContain('connect.facebook.net');
      const defaults = defaultCommands(ga);
      expect(defaults).toHaveLength(1);
      expect(allSignalsDenied(defaults[0].state)).toBe(true);
      expect(consentCommands(ga).filter((c) => c.command === 'update'), 'no returning-visitor update').toEqual([]);
      expect(await googleCookies(context)).toEqual([]);
    });
  }

  test(`Complete store within its lifetime still starts the granted tags [${cookieless ? 'setting on' : 'setting off'}] (guard)`, async ({ page, ga, context }) => {
    configure({ cookieless });
    const google = await installGoogleStub(page);
    await context.addCookies([{ name: 'scm_consent', value: encodeURIComponent(JSON.stringify(storeFor({ ageDays: 10 }))), url: BASE_URL }]);

    await goRaw(page, PRODUCT);

    await expect.poll(() => google.gtagLibraries().length, { message: 'the granted analytics tag loads from the stored choice' }).toBe(1);
    const update = consentCommands(ga).filter((c) => c.command === 'update').pop();
    expect(update.state.analytics_storage).toBe('granted');
    expect(update.state.ad_storage).toBe('granted');
  });
}

/* =====================================================================================================
   One default, no region mode, redaction (design D4, D6)
   ===================================================================================================== */

test.describe('One Consent Mode default and no region mode', () => {
  test.use({ viewport: DESKTOP });

  test('Default on a page', async ({ page, ga }) => {
    configure({ cookieless: false });
    await installGoogleStub(page);
    await openFirstVisit(page);

    const defaults = defaultCommands(ga);
    expect(defaults, 'exactly one default').toHaveLength(1);
    expect(Object.keys(defaults[0].state)).not.toContain('region');
    const config = await page.evaluate(() => ({
      configRegion: Object.prototype.hasOwnProperty.call(window.SCM_GCM.config, 'region'),
      dataHasRegion: JSON.stringify(window.SCM_GCM_DATA).indexOf('"region"') !== -1,
    }));
    expect(config.configRegion, 'the front config has no region entry').toBe(false);
    expect(config.dataHasRegion, 'no region anywhere in the page data').toBe(false);
  });

  test('Stored region value is ignored: a row left by an older version does not change the default', async ({ page, ga }) => {
    configure({ cookieless: false });
    setConfigRow('SCM_COOKIE_GCM_REGION', 'PL,DE');
    try {
      await installGoogleStub(page);
      await openFirstVisit(page);

      const defaults = defaultCommands(ga);
      expect(defaults, 'one default for every visitor').toHaveLength(1);
      expect(Object.keys(defaults[0].state)).not.toContain('region');
    } finally {
      sql("DELETE FROM ps_configuration WHERE name='SCM_COOKIE_GCM_REGION'");
    }
  });
});

test.describe('Ads data redaction while cookieless measurement is on', () => {
  test.use({ viewport: DESKTOP });
  const redactionSet = (ga) => ga.entries().some((e) => e && e.gtag && e.gtag[0] === 'set' && e.gtag[1] === 'ads_data_redaction');
  const passthroughSet = (ga) => ga.entries().some((e) => e && e.gtag && e.gtag[0] === 'set' && e.gtag[1] === 'url_passthrough' && e.gtag[2] === true);

  test('Setting on, redaction stored on', async ({ page, ga }) => {
    configure({ cookieless: true, redaction: '1' });
    await installGoogleStub(page);
    await openFirstVisit(page);
    expect(redactionSet(ga), 'no ads_data_redaction command while cookieless measurement is on').toBe(false);
  });

  test('Setting off (guard)', async ({ page, ga }) => {
    configure({ cookieless: false, redaction: '1' });
    await installGoogleStub(page);
    await openFirstVisit(page);
    expect(redactionSet(ga), 'redaction is set as in 2.3.0').toBe(true);
  });

  for (const cookieless of [true, false]) {
    test(`URL passthrough [${cookieless ? 'setting on' : 'setting off'}] (guard)`, async ({ page, ga }) => {
      configure({ cookieless, urlPassthrough: '1' });
      await installGoogleStub(page);
      await openFirstVisit(page);
      expect(passthroughSet(ga)).toBe(true);
    });
  }
});

/* =====================================================================================================
   The setting in the back office
   ===================================================================================================== */

test.describe('Cookieless measurement setting (admin)', () => {
  const FIELD = 'input[name="SCM_COOKIE_GCM_COOKIELESS"]';
  let admin;
  let configureUrl;

  test.beforeAll(async ({ browser }) => {
    configure({ cookieless: false });
    ({ page: admin, configureUrl } = await openAdminConfig(browser));
  });
  test.afterAll(async () => { await admin.close(); });
  test.beforeEach(() => { setConfigRow(COOKIELESS_KEY, '0'); });

  async function openConsentModeTab() {
    await admin.goto(configureUrl);
    await admin.locator('a[href*="scm_tab=gcm"]').first().click();
    await admin.waitForLoadState('load');
  }

  test('the Consent Mode tab offers the setting, off, with the Polish label and hint', async () => {
    await openConsentModeTab();
    await expect(admin.locator(FIELD), 'a radio pair named like the key').toHaveCount(2);
    await expect(admin.locator(`${FIELD}[value="0"]`)).toBeChecked();
    const group = admin.locator('.form-group', { has: admin.locator(FIELD) });
    await expect(group).toContainText('Pomiar bez plików cookie po dokonaniu wyboru');
    await expect(group).toContainText(MSG_COOKIELESS_HINT);
  });

  test('the form shows a note next to the redaction setting while cookieless measurement is on', async () => {
    setConfigRow(COOKIELESS_KEY, '1');
    await openConsentModeTab();
    const redaction = admin.locator('.form-group', { has: admin.locator('input[name="SCM_COOKIE_GCM_ADS_REDACTION"]') });
    await expect(redaction).toContainText(/pomiar(u)? bez plików cookie/i);
  });

  test('Setting switched on by a wrong request', async () => {
    await openConsentModeTab();
    const snapshot = await formSnapshot(admin, 'SCM_COOKIE_GCM_COOKIELESS');
    expect(snapshot.submitName, 'the form has a submit button').toBeTruthy();

    const accepted = await postForm(admin, snapshot, 'SCM_COOKIE_GCM_COOKIELESS', '1');
    expect(accepted.status(), 'control: a POST with the form token is accepted').toBeLessThan(400);
    expect(configValue(COOKIELESS_KEY), 'control: the valid POST switched the setting on').toBe('1');
    setConfigRow(COOKIELESS_KEY, '0');

    const byGet = await getForm(admin, snapshot, 'SCM_COOKIE_GCM_COOKIELESS', '1');
    expect(byGet.status()).toBeLessThan(500);
    expect(configValue(COOKIELESS_KEY), 'a GET changes nothing').toBe('0');

    await postForm(admin, snapshot, 'SCM_COOKIE_GCM_COOKIELESS', '1', actionWithToken(snapshot, 'not-a-valid-token'));
    expect(configValue(COOKIELESS_KEY), 'a wrong token changes nothing').toBe('0');

    await postForm(admin, snapshot, 'SCM_COOKIE_GCM_COOKIELESS', '1', actionWithToken(snapshot, null));
    expect(configValue(COOKIELESS_KEY), 'a missing token changes nothing').toBe('0');
  });

  test('a value other than 0 or 1 is not stored', async () => {
    await openConsentModeTab();
    const snapshot = await formSnapshot(admin, 'SCM_COOKIE_GCM_COOKIELESS');
    expect(snapshot.submitName).toBeTruthy();

    await postForm(admin, snapshot, 'SCM_COOKIE_GCM_COOKIELESS', '1');
    expect(configValue(COOKIELESS_KEY), 'control: 1 is stored').toBe('1');
    setConfigRow(COOKIELESS_KEY, '0');

    for (const bad of ['2', 'yes', '', '1; DROP TABLE x', '<b>1</b>']) {
      await postForm(admin, snapshot, 'SCM_COOKIE_GCM_COOKIELESS', bad);
      expect(configValue(COOKIELESS_KEY), `${JSON.stringify(bad)} is not stored`).toBe('0');
    }
  });

  test('a POSTed SCM_COOKIE_GCM_REGION value is ignored and not stored', async () => {
    await openConsentModeTab();
    const snapshot = await formSnapshot(admin, 'SCM_COOKIE_GCM_COOKIELESS');
    expect(snapshot.submitName).toBeTruthy();
    await postForm(admin, snapshot, 'SCM_COOKIE_GCM_COOKIELESS', '1');
    expect(configValue(COOKIELESS_KEY), 'control: the form saves').toBe('1');

    await postForm(admin, { ...snapshot, pairs: [...snapshot.pairs, ['SCM_COOKIE_GCM_REGION', 'PL,DE']] }, 'SCM_COOKIE_GCM_COOKIELESS', '1');

    expect(configValue('SCM_COOKIE_GCM_REGION'), 'the key does not exist').toBeNull();
    await openConsentModeTab();
    await expect(admin.locator('[name="SCM_COOKIE_GCM_REGION"]'), 'the form has no region field').toHaveCount(0);
  });
});

/* =====================================================================================================
   Orders: conversions after a reject, before any choice, and the personal-data guard
   ===================================================================================================== */

test.describe('Orders with the setting on', () => {
  test.use({ viewport: DESKTOP });
  test.setTimeout(300_000);

  const PAID_POLL_MS = 45_000;

  const fullKeySet = (event) => Object.keys(event.params).sort();

  test('Purchase after a reject, setting on', async ({ page, ga, context }) => {
    configure({ cookieless: true, labels: true });
    const google = await installGoogleStub(page);
    await addToCartAfterChoice(page, 'reject');
    const order = await checkoutBankWireOrder(page, 'cookieless-reject');
    markOrderPaid(order.idOrder);

    await expect.poll(() => ga.events('purchase').length, { timeout: 30_000, message: 'GA4 purchase delivered after a reject' }).toBe(1);
    await expect.poll(() => conversionsFor(ga, LABELS.purchase).length, { timeout: 30_000, message: 'purchase conversion' }).toBe(1);
    await expect.poll(() => conversionsFor(ga, LABELS.paid).length, { timeout: PAID_POLL_MS, message: 'payment-complete conversion' }).toBe(1);
    await page.waitForTimeout(SETTLE_MS);

    const [purchase] = ga.events('purchase');
    const [purchaseConversion] = conversionsFor(ga, LABELS.purchase);
    const [paidConversion] = conversionsFor(ga, LABELS.paid);
    const checkoutConversions = conversionsFor(ga, LABELS.checkout);
    expect(ga.events('purchase')).toHaveLength(1);
    expect(conversionsFor(ga, LABELS.purchase)).toHaveLength(1);
    expect(conversionsFor(ga, LABELS.paid)).toHaveLength(1);
    expect(checkoutConversions, 'the checkout-start conversion is delivered once too').toHaveLength(1);
    expect(purchaseConversion.params.transaction_id).toBe(order.reference);
    expect(paidConversion.params.transaction_id).toBe(order.reference);
    expect(purchaseConversion.params.value).toBe(purchase.params.value);
    expect(paidConversion.params.value).toBe(purchase.params.value);
    [purchaseConversion, paidConversion, ...checkoutConversions].forEach((conversion) => {
      expect(fullKeySet(conversion), 'exactly send_to, value, currency and transaction_id: no user_data').toEqual(CONVERSION_KEYS);
    });

    expect(entryIndex(ga, isDeniedUpdate), 'a consent update with every signal denied').toBeGreaterThanOrEqual(0);
    expect(consentCommands(ga).some((c) => c.state.ad_storage === 'granted' || c.state.analytics_storage === 'granted')).toBe(false);
    const conversionPings = google.pingsTo('googleadservices.com', 'conversion');
    expect(conversionPings.map((p) => p.params.label).sort()).toEqual([LABELS.checkout, LABELS.paid, LABELS.purchase].sort());
    expect(gcsOf(conversionPings)).toEqual([ALL_DENIED_GCS]);
    expect(await googleCookies(context)).toEqual([]);
  });

  test('Conversion before any choice, then a reject on the confirmation page', async ({ page, ga, requests, context }) => {
    configure({ cookieless: true, labels: true });
    const google = await installGoogleStub(page);
    await addToCartAfterChoice(page, 'reject');

    let mark = 0;
    const order = await checkoutBankWireOrder(page, 'cookieless-nochoice', {
      beforePlacing: async () => {
        mark = requests.mark();
        await context.clearCookies({ name: 'scm_consent' });
        await page.evaluate(() => { try { localStorage.removeItem('scm_consent'); } catch (e) { /* storage unavailable */ } });
        ga.clear();
        google.clear();
      },
    });
    await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
    await page.waitForTimeout(SETTLE_MS);

    const advertisingHosts = (urls) => urls.filter((u) => /googleadservices\.com|doubleclick\.net/.test(new URL(u).hostname));
    expect(ga.events('conversion'), 'no conversion before a choice').toHaveLength(0);
    expect(ga.events('purchase'), 'no purchase before a choice').toHaveLength(0);
    expect(advertisingHosts(requests.tracking(mark))).toEqual([]);
    expect(google.pings()).toEqual([]);

    await rejectOptional(page);
    markOrderPaid(order.idOrder);

    await expect.poll(() => conversionsFor(ga, LABELS.purchase).length, { timeout: 30_000, message: 'purchase conversion after the reject' }).toBe(1);
    await expect.poll(() => conversionsFor(ga, LABELS.paid).length, { timeout: PAID_POLL_MS, message: 'payment-complete conversion after the reject' }).toBe(1);
    await page.waitForTimeout(SETTLE_MS);
    expect(conversionsFor(ga, LABELS.purchase)).toHaveLength(1);
    expect(conversionsFor(ga, LABELS.paid)).toHaveLength(1);
    expect(ga.events('purchase')).toHaveLength(1);
    expect(await googleCookies(context)).toEqual([]);
  });

  test('Order confirmation after a reject leaks no order key to Google (L26, L34)', async ({ page, ga }) => {
    configure({ cookieless: true, labels: true });
    const google = await installGoogleStub(page);
    const referers = [];
    page.on('request', (request) => {
      if (GOOGLE_URL.test(request.url())) { referers.push(request.headers().referer || ''); }
    });
    await addToCartAfterChoice(page, 'reject');
    const order = await checkoutBankWireOrder(page, 'cookieless-leak');
    const [[orderKey]] = sql(`SELECT c.secure_key FROM ps_orders o JOIN ps_customer c ON c.id_customer=o.id_customer WHERE o.id_order=${order.idOrder}`);
    expect(order.confirmationUrl, 'control: the confirmation URL carries the order key').toContain(`key=${orderKey}`);

    ga.clear();
    google.clear();
    referers.length = 0;
    await goRaw(page, `${order.confirmationUrl}&gclid=TESTCLICK&utm_email=leak%40example.test`);
    await expect.poll(() => google.pings().length, { timeout: 30_000, message: 'a Google measurement request after the reject' }).toBeGreaterThan(0);
    await page.waitForTimeout(SETTLE_MS);

    const forbidden = [`key=${orderKey}`, orderKey, `id_order=${order.idOrder}`, 'id_order', 'leak'];
    const sentToGoogle = [
      ...google.pings().map((ping) => decodeURIComponent(ping.url)),
      ...google.libraries().map((library) => decodeURIComponent(library.url)),
    ];
    const configs = ga.entries().filter((e) => e && e.gtag && e.gtag[0] === 'config');
    expect(configs.length, 'the page configured Google tags').toBeGreaterThan(0);
    const configured = JSON.stringify(configs);
    forbidden.forEach((needle) => {
      sentToGoogle.forEach((url) => expect(url, `a Google request holds ${needle}`).not.toContain(needle));
      expect(configured, `a config command holds ${needle}`).not.toContain(needle);
    });
    referers.forEach((referer) => expect(decodeURIComponent(referer), 'a Referer to Google holds no key=').not.toContain('key='));

    const locations = configs.map((e) => e.gtag[2] && e.gtag[2].page_location).filter(Boolean);
    expect(locations.length, 'a config command carries page_location').toBeGreaterThan(0);
    locations.forEach((location) => expect(location, 'the click id survives').toContain('gclid=TESTCLICK'));
  });
});

/* ----- guard: no hash of the buyer's e-mail or phone in the confirmation HTML, whatever the stored consent ----- */

const sha256Hex = (value) => crypto.createHash('sha256').update(value, 'utf8').digest('hex');

test.describe('Server never renders personal data without consent (guard)', () => {
  test.use({ viewport: DESKTOP });
  test.setTimeout(300_000);
  const PHONE = '600100200';

  async function confirmationHtmls(page, placeOrder) {
    const bodies = [];
    page.on('response', async (response) => {
      if (/order-confirmation/.test(response.url()) && response.request().resourceType() === 'document') {
        bodies.push(await response.text().catch(() => '')); // a redirect has no body
      }
    });
    const order = await placeOrder();
    await page.waitForLoadState('load');
    const second = await page.context().request.get(order.confirmationUrl);
    bodies.push(await second.text());
    return { order, bodies: bodies.filter((html) => html.includes('</html>')) };
  }

  for (const consent of ['everything granted', 'a reject']) {
    test(`the confirmation HTML holds no SHA-256 of the e-mail or the phone [${consent}]`, async ({ page, ga }) => {
      configure({ cookieless: true, labels: true });
      await installGoogleStub(page);
      const place = consent === 'a reject'
        ? async () => { await addToCartAfterChoice(page, 'reject'); return checkoutBankWireOrder(page, 'hash-guard', { phone: PHONE }); }
        : async () => { await addToCartAfterChoice(page, 'accept'); return checkoutBankWireOrder(page, 'hash-guard', { phone: PHONE }); };

      const { order, bodies } = await confirmationHtmls(page, place);

      const [[email]] = sql(`SELECT c.email FROM ps_customer c JOIN ps_orders o ON o.id_customer=c.id_customer WHERE o.id_order=${Number(order.idOrder)}`);
      const [[phone]] = sql(`SELECT a.phone FROM ps_address a JOIN ps_orders o ON o.id_address_delivery=a.id_address WHERE o.id_order=${Number(order.idOrder)}`);
      expect(email, 'the fixture e-mail').toMatch(/@example\.test$/);
      expect(phone, 'the fixture phone was stored').toBe(PHONE);
      const digits = phone.replace(/\D/g, '');
      const candidates = [
        email, email.toLowerCase(), email.trim(), phone, digits, `48${digits}`, `+48${digits}`, `+48 ${digits}`,
      ];
      const hashes = Array.from(new Set(candidates.map(sha256Hex)));
      expect(bodies.length, 'both views of the confirmation page were read').toBeGreaterThanOrEqual(2);
      bodies.forEach((html) => {
        hashes.forEach((hash) => {
          expect(html.toLowerCase().includes(hash), `no SHA-256 ${hash.slice(0, 12)}… in the page`).toBe(false);
        });
      });
      ga.entries().forEach((entry) => {
        const text = JSON.stringify(entry);
        hashes.forEach((hash) => expect(text.toLowerCase().includes(hash)).toBe(false));
        expect(text).not.toContain(email);
        expect(text, 'no user_data field in any pushed entry').not.toMatch(/"user_data"/);
      });
    });
  }
});
