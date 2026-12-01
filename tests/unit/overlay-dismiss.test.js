'use strict';

/**
 * Tapping outside the banner does nothing (change fix-consent-gaps-and-cookieless-measurement, D2, spec
 * consent-banner-choices). A click on #scm-overlay neither stores a choice nor closes the banner nor sends a consent
 * record, on every viewport width; the close button #scm-btn-close and Escape keep their behaviour.
 *
 * jsdom has no layout, so the width only sets window.innerWidth; the real phone and desktop taps are the e2e cases.
 * Green now (guards of the kept behaviour): X and Escape on a first visit. Red now: every overlay case, because the
 * 2.3.0 banner binds dismissBanner to the overlay.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBanner, RECORD_URL, BANNER_VERSION } = require('./support/banner-page');

const VIEWPORTS = [
  { name: 'phone 390 wide', innerWidth: 390 },
  { name: 'desktop 1366 wide', innerWidth: 1366 },
];
const COMPLETE_ACCEPT_ALL = { 2: true, 3: true, 4: true, 5: true, __ts: '2026-01-01T12:00:00.000Z' };

function clickOverlay(page) {
  page.document.getElementById('scm-overlay').click();
}

function assertNothingChosen(page) {
  assert.equal(page.banner.hidden, false, 'the banner stays open');
  assert.equal(page.storedChoice(), null, 'nothing in localStorage');
  assert.equal(page.cookieChoice(), null, 'no scm_consent cookie');
  assert.deepEqual(page.recordRequests, [], 'no consent record is sent');
  assert.deepEqual(page.consentUpdates(), [], 'the Consent Mode state is unchanged');
  assert.equal(page.status().hasConsent, false);
  assert.deepEqual(page.errors, []);
}

for (const viewport of VIEWPORTS) {
  test('Tap outside, first visit: nothing is stored and the banner stays [' + viewport.name + ']', () => {
    const page = loadBanner({ innerWidth: viewport.innerWidth });
    assert.equal(page.banner.hidden, false, 'precondition: the banner is open');

    clickOverlay(page);

    assertNothingChosen(page);
  });

  test('Tap outside twice, first visit: still nothing is stored [' + viewport.name + ']', () => {
    const page = loadBanner({ innerWidth: viewport.innerWidth });

    clickOverlay(page);
    clickOverlay(page);

    assertNothingChosen(page);
  });
}

test('Tap outside on the settings screen: the screen and the banner stay, nothing is stored', () => {
  const page = loadBanner();
  page.click('scm-btn-settings');

  clickOverlay(page);

  assertNothingChosen(page);
  assert.equal(page.window.SCM_Consent.screen(), 'settings');
});

test('Tap outside with a stored choice reopened: the banner stays open and the choice is unchanged', () => {
  const page = loadBanner({ consent: COMPLETE_ACCEPT_ALL });
  page.window.SCM_Consent.reopen();
  const before = page.storedChoice();
  assert.equal(page.banner.hidden, false, 'precondition: the banner was reopened');

  clickOverlay(page);

  assert.equal(page.banner.hidden, false);
  assert.deepEqual(page.storedChoice(), before);
  assert.deepEqual(page.recordRequests, []);
});

test('The X button still rejects on a first visit: every optional category off, one reject_optional record, banner closed', () => {
  const page = loadBanner();

  page.click('scm-btn-close');

  assert.equal(page.banner.hidden, true);
  const stored = page.storedChoice();
  assert.deepEqual([stored[2], stored[3], stored[4], stored[5]], [false, false, false, false]);
  assert.deepEqual(page.recordRequests.map((r) => [r.url, r.body.action, r.body.granted, r.body.banner_version]),
    [[RECORD_URL, 'reject_optional', [], BANNER_VERSION]]);
});

test('Escape still rejects on the first screen of a first visit', () => {
  const page = loadBanner();

  page.pressEscape();

  assert.equal(page.banner.hidden, true);
  const stored = page.storedChoice();
  assert.deepEqual([stored[2], stored[3], stored[4], stored[5]], [false, false, false, false]);
  assert.deepEqual(page.recordRequests.map((r) => r.body.action), ['reject_optional']);
});

test('Escape on the settings screen goes back to the first screen and stores nothing', () => {
  const page = loadBanner();
  page.click('scm-btn-settings');

  page.pressEscape();
  page.env.clock.tick(1000);

  assert.equal(page.storedChoice(), null);
  assert.deepEqual(page.recordRequests, []);
  assert.equal(page.window.SCM_Consent.screen(), 'main');
});

test('The X button with a stored choice closes the banner and keeps the choice', () => {
  const page = loadBanner({ consent: COMPLETE_ACCEPT_ALL });
  page.window.SCM_Consent.reopen();
  const before = page.storedChoice();

  page.click('scm-btn-close');

  assert.equal(page.banner.hidden, true);
  assert.deepEqual(page.storedChoice(), before);
  assert.deepEqual(page.recordRequests, []);
});
