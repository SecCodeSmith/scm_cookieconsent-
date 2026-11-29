'use strict';

/**
 * The banner script against the shared validity fixture (change fix-consent-gaps-and-cookieless-measurement, D1,
 * spec consent-banner-choices "Both scripts agree"). The same cases run through the head bootstrap in
 * bootstrap-consent.test.js. Verdict in the banner: a valid store keeps the banner closed; an invalid one counts as
 * no choice and the banner opens.
 *
 * Contract readings fixed here (reported to the team leader):
 *  - a __ts that does not parse makes the store invalid (design D1 says "__ts parses"); the 2.3.0 banner accepted it;
 *  - a lifetime above 365 days is capped to 365 in the banner as well (the bootstrap rule is min(expiryDays, 365));
 *  - SCM_Consent.status().hasConsent follows the same verdict (an incomplete store reports no consent).
 *
 * Green already in 2.3.0 (the banner has the rule): every valid case, age over the lifetime, missing category,
 * array store, null store. Red now: capped lifetime, unparsable __ts, string store (the banner throws on the
 * "in" operator for a string), and the status() verdict of an incomplete or array store.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadBanner } = require('./support/banner-page');
const { CONSENT_VALIDITY_CASES } = require('./fixtures/consent-validity-cases');

function pageFor(validityCase) {
  return loadBanner({
    categories: validityCase.categories,
    expiryDays: validityCase.expiryDays,
    now: validityCase.now,
    rawConsent: validityCase.store,
  });
}

for (const c of CONSENT_VALIDITY_CASES) {
  const verdict = c.valid ? 'valid, the banner stays closed' : 'invalid, the banner opens';
  test('Both scripts agree, banner: ' + c.name + ' is ' + verdict, () => {
    const page = pageFor(c);

    assert.equal(page.banner.hidden, c.valid, 'banner.hidden');
  });

  test('Both scripts agree, status(): ' + c.name + (c.valid ? ' reports a choice' : ' reports no choice'), () => {
    const page = pageFor(c);

    assert.equal(page.status().hasConsent, c.valid, 'status().hasConsent');
  });
}

test('An invalid choice is not pre-ticked in the settings of the reopened first screen', () => {
  const stale = CONSENT_VALIDITY_CASES.find((c) => c.name === 'missing optional category');
  const page = pageFor(stale);

  page.click('scm-btn-settings');

  const switchedOn = page.document.querySelectorAll('.scm-toggle[aria-checked="true"]:not([disabled])');
  assert.equal(switchedOn.length, 0, 'nothing is ticked from a store that no longer counts');
});
