// A tap or click on the banner overlay does nothing (OpenSpec change fix-consent-gaps-and-cookieless-measurement;
// spec consent-gated-tag-loading scenario "Tap on the overlay", spec consent-banner-choices, design D2).
//
// On a phone the overlay dims the page and absorbs the tap; before 2.4.0 it stored "reject_optional". Now it stores nothing,
// the banner stays, no consent record is sent and no tracking request is made, with the cookieless setting on or off.
// The X button and Escape keep storing "reject_optional" on a first visit (design A5); those cases are guards.
//
// Red: the phone cases of the overlay tap. Green now: the desktop overlay is click-through (pointer-events none), and the
// X and Escape cases.
//
// Note for the leader: 06-consent-basic.spec.js test "1b. banner closed without a choice stores a rejection and requests nothing"
// still closes the banner with a click on #scm-overlay at 390x844 and expects a stored rejection. That case contradicts this
// change and needs an approved edit (drop the overlay closer) when the overlay binding is removed.
const {
  test, expect, configValue, setConfigRow, restoreConfigRow, goRaw,
} = require('./helpers');
const { installGoogleStub } = require('./google-stub');

test.setTimeout(120_000);

const PRODUCT = '/index.php?id_product=1&controller=product';
const COOKIELESS_KEY = 'SCM_COOKIE_GCM_COOKIELESS';
const GA4 = 'G-E2ETEST123';
const SETTLE_MS = 1500;
const TAP_POINT = { x: 5, y: 5 };
const RECORD_ENDPOINT = /consentrecord/;
const VIEWPORTS = { phone: { width: 390, height: 844 }, desktop: { width: 1366, height: 768 } };
const RESTORED_KEYS = [COOKIELESS_KEY, 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GA4_ID'];
const savedConfig = {};

test.beforeAll(() => {
  RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); });
  setConfigRow('SCM_COOKIE_GTM_ID', '');
  setConfigRow('SCM_COOKIE_GA4_ID', GA4);
});
test.afterAll(() => { Object.entries(savedConfig).forEach(([name, original]) => restoreConfigRow(name, original)); });

async function openFirstVisit(page) {
  await goRaw(page, PRODUCT);
  await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
  await expect(page.locator('#scm-cookie-banner')).toHaveAttribute('data-state', 'open');
}

const storedChoice = (page) => page.evaluate(() => {
  try { return JSON.parse(window.localStorage.getItem('scm_consent')); } catch (e) { return 'unreadable'; }
});
const recordRequests = (requests) => requests.urls.filter((u) => RECORD_ENDPOINT.test(u));

for (const [label, viewport] of Object.entries(VIEWPORTS)) {
  for (const cookieless of [true, false]) {
    const setting = cookieless ? 'setting on' : 'setting off';

    test(`Tap on the overlay [${label}, ${setting}]`, async ({ page, requests, context }) => {
      setConfigRow(COOKIELESS_KEY, cookieless ? '1' : '0');
      await page.setViewportSize(viewport);
      const google = await installGoogleStub(page);
      await openFirstVisit(page);
      const urlBefore = page.url();
      const mark = requests.mark();

      await page.mouse.click(TAP_POINT.x, TAP_POINT.y);
      await page.waitForTimeout(SETTLE_MS);

      await expect(page.locator('#scm-cookie-banner'), 'the banner stays open').toBeVisible();
      expect(await storedChoice(page), 'no choice is stored').toBeNull();
      expect((await context.cookies()).filter((c) => c.name === 'scm_consent'), 'no consent cookie').toEqual([]);
      expect(recordRequests(requests), 'no consent record is sent').toEqual([]);
      expect(requests.tracking(mark), 'no optional request').toEqual([]);
      expect(google.libraries()).toEqual([]);
      expect(page.url(), 'the tap did not reach the page behind').toBe(urlBefore);
    });
  }
}

test.describe('Closing the banner on a first visit still stores a refusal (guard)', () => {
  test.use({ viewport: VIEWPORTS.phone });

  const closers = {
    'the X button': (page) => page.locator('#scm-btn-close').click(),
    'the Escape key': (page) => page.keyboard.press('Escape'),
  };

  for (const [name, close] of Object.entries(closers)) {
    test(`${name} stores reject_optional [phone, setting off]`, async ({ page, requests }) => {
      setConfigRow(COOKIELESS_KEY, '0');
      await installGoogleStub(page);
      await openFirstVisit(page);

      await close(page);

      await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
      const refused = await page.evaluate(() => {
        const store = JSON.parse(window.localStorage.getItem('scm_consent'));
        return window.SCM_GCM.categories.filter((c) => !c.required).map((c) => store[c.id]);
      });
      expect(refused.length).toBeGreaterThan(0);
      expect(refused.every((granted) => granted === false)).toBe(true);
      await page.waitForTimeout(SETTLE_MS);
      expect(requests.tracking(), 'no optional request with the setting off').toEqual([]);
    });
  }
});
