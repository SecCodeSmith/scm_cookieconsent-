'use strict';

/**
 * Meta Pixel consent (change harden-privacy-and-consent-register, design D4, audit F-M2, tasks 1.1 and 1.11; contract U-M1..U-M7).
 * The pixel loads only while ad_storage AND ad_user_data are granted, starts with autoConfig off (no automatic form or text
 * reading) and an init without a user-data argument, and is revoked (fbq('consent','revoke')) when either signal is withdrawn.
 *
 * ad_storage and ad_user_data share one category in the shop, so these tests use a custom split: category 4 grants ad_storage
 * and ad_personalization, category 6 grants ad_user_data.
 *
 * Red now: the pixel loads on ad_storage alone (U-M1), no autoConfig call (U-M2, U-M4), no revoke on an ad_user_data withdrawal
 * (U-M5 second part). Green now (guards): U-M3, U-M6 partly, U-M7, the ad_storage revoke.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront, DEFAULT_CATEGORIES } = require('./support/load');

const PIXEL_ID = '1234567890';
const AD_STORAGE = { 4: true };
const AD_USER_DATA = { 6: true };
const BOTH = { 4: true, 6: true };
const NEITHER = { 4: false, 6: false };
const CATEGORIES = DEFAULT_CATEGORIES.map((category) => (
  category.id === 4 ? Object.assign({}, category, { signals: ['ad_storage', 'ad_personalization'] }) : category
)).concat([{ id: 6, required: false, signals: ['ad_user_data'], cookieNames: [] }]);
const TAGS = { gtmId: '', ga4Id: '', adsId: '', metaPixelId: PIXEL_ID };
const EXPECTED_START = [
  ['consent', 'grant'],
  ['set', 'autoConfig', false, PIXEL_ID],
  ['init', PIXEL_ID],
  ['track', 'PageView'],
];

function pageWith(bootstrap, opts = {}) {
  return loadStorefront(Object.assign({ bootstrap, tags: TAGS, categories: CATEGORIES }, opts));
}

const fbqCalls = (page) => (page.window.fbq ? Array.from(page.window.fbq.queue).map((args) => Array.from(args)) : []);
const metaScripts = (page) => page.injectedScripts().filter((src) => src.includes('connect.facebook.net'));
const callsOf = (page, name, second) => fbqCalls(page).filter((c) => c[0] === name && (second === undefined || c[1] === second));

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('U-M1 ad_storage granted, ad_user_data denied: no pixel' + label, () => {
    const page = pageWith(bootstrap);
    page.ready();

    page.grant(AD_STORAGE);

    assert.deepEqual(metaScripts(page), []);
    assert.equal(typeof page.window.fbq, 'undefined');
  });

  test('U-M2 both granted: consent grant, autoConfig off, init without user data, PageView, in that order' + label, () => {
    const page = pageWith(bootstrap);
    page.ready();

    page.grant(BOTH);

    assert.equal(metaScripts(page).length, 1);
    assert.deepEqual(fbqCalls(page), EXPECTED_START);
  });

  test('U-M3 ad_user_data granted, ad_storage denied: no pixel' + label, () => {
    const page = pageWith(bootstrap);
    page.ready();

    page.grant(AD_USER_DATA);

    assert.deepEqual(metaScripts(page), []);
    assert.equal(typeof page.window.fbq, 'undefined');
  });

  test('U-M4 returning visitor with both granted: the pixel loads at startup in the same order' + label, () => {
    const page = pageWith(bootstrap, { consent: BOTH });
    page.ready();

    assert.equal(metaScripts(page).length, 1);
    assert.deepEqual(fbqCalls(page), EXPECTED_START);
  });

  test('U-M5 ad_user_data withdrawn after load: consent revoke once' + label, () => {
    const page = pageWith(bootstrap);
    page.ready();
    page.grant(BOTH);

    page.grant(AD_STORAGE);

    assert.equal(callsOf(page, 'consent', 'revoke').length, 1);
  });

  test('U-M5 ad_storage withdrawn after load: consent revoke once' + label, () => {
    const page = pageWith(bootstrap);
    page.ready();
    page.grant(BOTH);

    page.grant(AD_USER_DATA);

    assert.equal(callsOf(page, 'consent', 'revoke').length, 1);
  });

  test('U-M6 revoked and granted again: consent grant, no second script' + label, () => {
    const page = pageWith(bootstrap);
    page.ready();
    page.grant(BOTH);
    page.grant(NEITHER);
    assert.equal(callsOf(page, 'consent', 'revoke').length, 1, 'precondition: revoked');

    page.grant(BOTH);

    assert.equal(callsOf(page, 'consent', 'grant').length, 2, 'the start grant and the new grant');
    assert.equal(fbqCalls(page).slice(-1)[0].join(','), 'consent,grant');
    assert.equal(metaScripts(page).length, 1);
  });

  test('U-M7 no pixel id configured: nothing happens and nothing throws' + label, () => {
    const page = pageWith(bootstrap, { tags: Object.assign({}, TAGS, { metaPixelId: '' }) });
    page.ready();

    page.grant(BOTH);

    assert.deepEqual(metaScripts(page), []);
    assert.equal(typeof page.window.fbq, 'undefined');
  });
}
