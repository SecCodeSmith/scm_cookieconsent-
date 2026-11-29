'use strict';

/**
 * SCM_GCM.granted() and SCM_GCM.onConsent() (contract.md section 1), plus a
 * golden guard that update() keeps pushing exactly what it pushed before.
 * Golden fixture: fixtures/update-dataLayer.json, captured from the bootstrap
 * before this change (regenerate only against an unchanged bootstrap).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStorefront } = require('./support/load');
const { UPDATE_CASES } = require('./fixtures/update-cases');

const GOLDEN = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'update-dataLayer.json'), 'utf8'));

const GRANTED_CASES = [
  { name: 'analytics stored', consent: { 3: true }, signal: 'analytics_storage', expected: true },
  { name: 'analytics not stored', consent: { 4: true }, signal: 'analytics_storage', expected: false },
  { name: 'no stored consent', consent: null, signal: 'analytics_storage', expected: false },
  { name: 'marketing stored', consent: { 4: true }, signal: 'ad_storage', expected: true },
  { name: 'ad_user_data follows marketing', consent: { 4: true }, signal: 'ad_user_data', expected: true },
  { name: 'security is always granted', consent: null, signal: 'security_storage', expected: true },
  { name: 'unknown signal', consent: { 3: true }, signal: 'no_such_signal', expected: false },
];

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  for (const c of GRANTED_CASES) {
    test('granted(): ' + c.name + label, () => {
      const page = loadStorefront({ bootstrap, consent: c.consent });
      assert.equal(page.window.SCM_GCM.granted(c.signal), c.expected);
    });
  }

  test('granted() follows update()' + label, () => {
    const page = loadStorefront({ bootstrap });
    assert.equal(page.window.SCM_GCM.granted('analytics_storage'), false);
    page.grant({ 3: true });
    assert.equal(page.window.SCM_GCM.granted('analytics_storage'), true);
    page.grant({});
    assert.equal(page.window.SCM_GCM.granted('analytics_storage'), false);
  });

  test('onConsent(): called after update() with the payload, not on registration' + label, () => {
    const page = loadStorefront({ bootstrap });
    const received = [];
    page.window.SCM_GCM.onConsent((payload) => received.push(JSON.parse(JSON.stringify(payload))));
    assert.equal(received.length, 0, 'not called on registration');

    page.grant({ 3: true });
    assert.equal(received.length, 1);
    assert.equal(received[0].analytics_storage, 'granted');
    assert.equal(received[0].ad_storage, 'denied');
  });

  test('onConsent(): runs after the existing pushes' + label, () => {
    const page = loadStorefront({ bootstrap });
    let layerLengthInCallback = -1;
    page.window.SCM_GCM.onConsent(() => { layerLengthInCallback = page.window.dataLayer.length; });
    page.grant({ 3: true });

    const last = page.dataLayer().pop();
    assert.equal(last.event, 'scm_consent_update');
    assert.equal(layerLengthInCallback, page.window.dataLayer.length);
  });

  test('onConsent(): subscriber gets a copy, mutating it does not change granted()' + label, () => {
    const page = loadStorefront({ bootstrap });
    page.window.SCM_GCM.onConsent((payload) => { payload.analytics_storage = 'denied'; });
    page.grant({ 3: true });

    assert.equal(page.window.SCM_GCM.granted('analytics_storage'), true);
  });

  test('onConsent(): a throwing subscriber stops neither the next one nor the push' + label, () => {
    const page = loadStorefront({ bootstrap });
    const second = [];
    page.window.SCM_GCM.onConsent(() => { throw new Error('subscriber failed'); });
    page.window.SCM_GCM.onConsent((payload) => second.push(payload.analytics_storage));

    assert.doesNotThrow(() => page.grant({ 3: true }));
    assert.deepEqual(second, ['granted']);
    assert.equal(page.events('scm_consent_update').length, 1);
  });

  for (const name of Object.keys(UPDATE_CASES)) {
    test('update() dataLayer is unchanged: ' + name + label, () => {
      const page = loadStorefront({ bootstrap });
      page.grant(UPDATE_CASES[name]);
      assert.deepEqual(page.dataLayer(), GOLDEN[name]);
    });
  }
}

// ---- change fix-consent-gaps-and-cookieless-measurement: validity of the stored choice (D1) and one default (D4) ----

const { CONSENT_VALIDITY_CASES } = require('./fixtures/consent-validity-cases');

const VALIDITY_TAGS = { gtmId: '', ga4Id: 'G-TEST123', metaPixelId: '1234567890', clarityId: 'abc12345xy' };
const ALL_SIGNALS_DENIED_EXCEPT_SECURITY = (signals) => signals.filter((s) => s !== 'security_storage');

function loadWithStoredValue(bootstrap, validityCase) {
  const page = loadStorefront({
    bootstrap,
    tags: VALIDITY_TAGS,
    categories: validityCase.categories,
    now: validityCase.now,
    config: { expiryDays: validityCase.expiryDays },
    rawConsent: validityCase.store,
  });
  page.ready();
  return page;
}

function consentCommands(page, kind) {
  return page.dataLayer().filter((e) => e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === kind);
}

function googleScripts(page) {
  return page.injectedScripts().filter((src) => /googletagmanager|google-analytics|doubleclick|googleadservices/.test(src));
}

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';
  const firstVisit = loadStorefront({ bootstrap, tags: VALIDITY_TAGS });
  firstVisit.ready();

  for (const c of CONSENT_VALIDITY_CASES.filter((item) => !item.valid)) {
    test('Invalid stored choice counts as no choice: ' + c.name + label, () => {
      const page = loadWithStoredValue(bootstrap, c);

      assert.equal(page.window.SCM_GCM.stored, null, 'SCM_GCM.stored is null');
      assert.deepEqual(page.dataLayer(), firstVisit.dataLayer(), 'the dataLayer is that of a first visit');
      assert.equal(consentCommands(page, 'update').length, 0, 'no returning-visitor update');
      assert.equal(consentCommands(page, 'default').length, 1);
      assert.equal(googleScripts(page).length, 0, 'no Google script');
      assert.deepEqual(page.injectedScripts(), [], 'no Meta or Clarity script either');
      assert.equal(typeof page.window.fbq, 'undefined');
      assert.deepEqual(page.clarityCalls(), []);
      assert.equal(page.window.SCM_GCM.granted('analytics_storage'), false);
    });
  }

  for (const c of CONSENT_VALIDITY_CASES.filter((item) => item.valid)) {
    test('Valid stored choice behaves as before: ' + c.name + label, () => {
      const page = loadWithStoredValue(bootstrap, c);

      assert.deepEqual(JSON.parse(JSON.stringify(page.window.SCM_GCM.stored)), c.store);
      const updates = consentCommands(page, 'update');
      assert.equal(updates.length, 1, 'the returning-visitor update is pushed');
      assert.equal(updates[0].gtag[2].analytics_storage, 'granted');
      assert.equal(updates[0].gtag[2].ad_storage, 'denied');
      assert.deepEqual(googleScripts(page), ['https://www.googletagmanager.com/gtag/js?id=G-TEST123']);
    });
  }

  test('One Consent Mode default and no region mode: no region key in the config' + label, () => {
    const page = loadStorefront({ bootstrap, tags: VALIDITY_TAGS, config: { region: undefined } });
    page.ready();

    const defaults = consentCommands(page, 'default');
    assert.equal(defaults.length, 1);
    assert.equal('region' in defaults[0].gtag[2], false);
    for (const signal of ALL_SIGNALS_DENIED_EXCEPT_SECURITY(page.window.SCM_GCM.config.signals)) {
      assert.equal(defaults[0].gtag[2][signal], 'denied', signal);
    }
  });

  test('One Consent Mode default and no region mode: a region list left in the config is ignored' + label, () => {
    const page = loadStorefront({ bootstrap, tags: VALIDITY_TAGS, config: { region: ['PL', 'DE'] } });
    page.ready();

    const defaults = consentCommands(page, 'default');
    assert.equal(defaults.length, 1, 'exactly one default command, not a denied one plus an all-granted one');
    assert.equal('region' in defaults[0].gtag[2], false);
    assert.equal(defaults[0].gtag[2].analytics_storage, 'denied');
  });
}
