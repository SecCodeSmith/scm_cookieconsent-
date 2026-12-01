'use strict';

/**
 * The cookieless stamp (change fix-consent-gaps-and-cookieless-measurement, design L17, spec consent-gated-tag-loading
 * "A choice made before the cookieless notice is asked again"). With config.cookieless true the banner stamps a saved
 * choice with __cl: 1. A store without the stamp that leaves any Google signal denied (analytics_storage, ad_storage,
 * ad_user_data, ad_personalization) counts as no choice, so the banner asks once; an unstamped accept-all stays valid.
 * With the setting off the stamp is neither written nor read (the 2.3.0 behaviour, the basic-mode golden).
 *
 * Contract readings: a stamped reject is a valid choice (the Google tag starts under the denied state); the stores
 * seeded below have no __ts, which the validity rule accepts. "Banner shown" is banner.hidden === false; "no Google
 * request" is no googletagmanager / google-analytics script.
 *
 * Fixtures: only placeholder ids. Runs against the source and the minified bootstrap.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');
const { loadBanner } = require('./support/banner-page');

const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js?id=G-TEST123';
const TAGS = { gtmId: '', ga4Id: 'G-TEST123', metaPixelId: '1234567890', clarityId: 'abc12345xy' };
const REJECT_ALL = { 2: false, 3: false, 4: false, 5: false };
const ACCEPT_ALL = { 2: true, 3: true, 4: true, 5: true };
const SIGNAL_CATEGORIES = [
  ['analytics_storage', 3], ['ad_storage', 4], ['ad_user_data', 4], ['ad_personalization', 4],
];
const PARTIAL_STORES = [
  ['analytics only', { 2: false, 3: true, 4: false, 5: false }],
  ['everything but advertising', { 2: true, 3: true, 4: false, 5: true }],
  ['everything but analytics', { 2: true, 3: false, 4: true, 5: true }],
  ['only functional', { 2: true, 3: false, 4: false, 5: false }],
];
const STAMP = { __cl: 1 };

const googleScripts = (page) => page.injectedScripts().filter((src) => /googletagmanager|google-analytics/.test(src));
const consentUpdates = (page) => page.dataLayer().filter((e) => e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === 'update');

function bannerWith(bootstrap, cookieless, consent) {
  return loadBanner({ bootstrap, tags: TAGS, config: { cookieless }, consent });
}

function bootstrapWith(bootstrap, cookieless, consent) {
  const page = loadStorefront({ bootstrap, tags: TAGS, config: { cookieless }, consent });
  page.ready();
  return page;
}

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('Stamp: unstamped reject all, setting on: no Google request, no stored choice, the banner asks' + label, () => {
    const boot = bootstrapWith(bootstrap, true, REJECT_ALL);
    const banner = bannerWith(bootstrap, true, REJECT_ALL);

    assert.deepEqual(googleScripts(boot), []);
    assert.equal(boot.window.SCM_GCM.stored, null);
    assert.equal(banner.banner.hidden, false, 'banner shown');
  });

  for (const [name, store] of PARTIAL_STORES) {
    test('Stamp: unstamped partial (' + name + '), setting on: no Google request, no stored choice, the banner asks' + label, () => {
      const boot = bootstrapWith(bootstrap, true, store);
      const banner = bannerWith(bootstrap, true, store);

      assert.deepEqual(googleScripts(boot), []);
      assert.equal(boot.window.SCM_GCM.stored, null);
      assert.equal(banner.banner.hidden, false, 'banner shown');
    });
  }

  for (const [signal, categoryId] of SIGNAL_CATEGORIES) {
    test('Stamp: unstamped store denying ' + signal + ' counts as no choice, setting on' + label, () => {
      const store = Object.assign({}, ACCEPT_ALL, { [categoryId]: false });
      const boot = bootstrapWith(bootstrap, true, store);

      assert.equal(boot.window.SCM_GCM.stored, null);
      assert.deepEqual(googleScripts(boot), []);
    });
  }

  test('Stamp: unstamped accept all, setting on: valid, granted tags load, the banner stays closed' + label, () => {
    const boot = bootstrapWith(bootstrap, true, ACCEPT_ALL);
    const banner = bannerWith(bootstrap, true, ACCEPT_ALL);

    assert.notEqual(boot.window.SCM_GCM.stored, null);
    assert.deepEqual(googleScripts(boot), [GTAG_SRC]);
    assert.equal(consentUpdates(boot)[0].gtag[2].analytics_storage, 'granted');
    assert.equal(banner.banner.hidden, true);
  });

  test('Stamp: unstamped store denying only personalization_storage, setting on: every Google signal granted, so it stays valid' + label, () => {
    const allGoogleSignalsGranted = { 2: true, 3: true, 4: true, 5: false };
    const boot = bootstrapWith(bootstrap, true, allGoogleSignalsGranted);
    const banner = bannerWith(bootstrap, true, allGoogleSignalsGranted);

    assert.notEqual(boot.window.SCM_GCM.stored, null);
    assert.deepEqual(googleScripts(boot), [GTAG_SRC]);
    assert.equal(banner.banner.hidden, true);
  });

  test('Stamp: a stamped reject, setting on, is a valid choice: the tag starts under the denied state' + label, () => {
    const boot = bootstrapWith(bootstrap, true, Object.assign({}, REJECT_ALL, STAMP));

    assert.notEqual(boot.window.SCM_GCM.stored, null);
    assert.deepEqual(googleScripts(boot), [GTAG_SRC]);
    assert.equal(consentUpdates(boot)[0].gtag[2].analytics_storage, 'denied');
  });

  test('Stamp: reject in the banner, setting on, stores __cl: 1 in the cookie and in localStorage' + label, () => {
    const page = bannerWith(bootstrap, true);

    page.click('scm-btn-reject-all');

    assert.equal(page.cookieChoice().__cl, 1, 'cookie');
    assert.equal(page.storedChoice().__cl, 1, 'localStorage mirror');
  });

  test('Stamp: the next page with a banner-saved reject starts the Google tag under the denied state' + label, () => {
    const first = bannerWith(bootstrap, true);
    first.click('scm-btn-reject-all');

    const next = loadStorefront({ bootstrap, tags: TAGS, config: { cookieless: true }, rawConsent: first.cookieChoice() });
    next.ready();

    assert.deepEqual(googleScripts(next), [GTAG_SRC]);
    assert.equal(consentUpdates(next)[0].gtag[2].analytics_storage, 'denied');
    assert.equal(next.window.SCM_GCM.granted('analytics_storage'), false);
  });

  test('Stamp: setting off, an unstamped reject is valid as in 2.3.0' + label, () => {
    const boot = bootstrapWith(bootstrap, false, REJECT_ALL);
    const banner = bannerWith(bootstrap, false, REJECT_ALL);

    assert.notEqual(boot.window.SCM_GCM.stored, null);
    assert.deepEqual(googleScripts(boot), []);
    assert.equal(banner.banner.hidden, true);
    assert.equal(banner.status().hasConsent, true);
  });

  test('Stamp: setting off, a choice saved in the banner carries no __cl' + label, () => {
    const page = bannerWith(bootstrap, false);

    page.click('scm-btn-reject-all');

    assert.equal('__cl' in page.cookieChoice(), false, 'cookie');
    assert.equal('__cl' in page.storedChoice(), false, 'localStorage mirror');
  });

  for (const [name, store] of [['reject all', REJECT_ALL]].concat(PARTIAL_STORES)) {
    test('Stamp: status().hasConsent is false for an unstamped ' + name + ' store, setting on' + label, () => {
      assert.equal(bannerWith(bootstrap, true, store).status().hasConsent, false);
    });
  }
}
