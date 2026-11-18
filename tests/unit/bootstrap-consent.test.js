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
