'use strict';

/**
 * Consent Mode "basic" pin (change fix-consent-gaps-and-cookieless-measurement, spec consent-gated-tag-loading,
 * scenario "Setting off is basic mode"). The golden was recorded from the unchanged 2.3.0 bootstrap with
 * fixtures/make-basic-mode-golden.js: dataLayer commands, requested scripts, Clarity calls, modes, for no choice,
 * reject, partial, accept, a stored reject and a withdrawal, in direct and GTM mode. With cookieless=false the
 * bootstrap must reproduce it exactly, now and after the cookieless setting exists.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { runAllBasicModeScenarios } = require('./support/basic-mode-scenarios');

// D12 adds Clarity step events by design; the 2.3.0 golden predates them (L19).
const D12_SHOPPING_STEPS = ['view_item', 'add_to_cart', 'begin_checkout', 'add_shipping_info', 'add_payment_info', 'purchase'];
const isD12StepEvent = (call) => call[0] === 'event' && D12_SHOPPING_STEPS.includes(call[1]);

function withoutD12StepEvents(record) {
  return Object.assign({}, record, { clarityCalls: record.clarityCalls.filter((call) => !isD12StepEvent(call)) });
}

const GOLDEN = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'basic-mode-golden.json'), 'utf8'));

for (const bootstrap of ['source', 'minified']) {
  const recorded = runAllBasicModeScenarios(bootstrap);

  for (const name of Object.keys(GOLDEN)) {
    test('Setting off is basic mode: ' + name + ' [' + bootstrap + ']', () => {
      assert.deepEqual(withoutD12StepEvents(recorded[name]), GOLDEN[name]);
    });
  }

  test('Setting off is basic mode: the scenario set is complete [' + bootstrap + ']', () => {
    assert.deepEqual(Object.keys(recorded), Object.keys(GOLDEN));
  });
}
