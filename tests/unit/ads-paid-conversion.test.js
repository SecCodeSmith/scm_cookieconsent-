'use strict';

/**
 * Payment-complete Google Ads conversion in the head bootstrap (OpenSpec change
 * add-ads-payment-complete-conversion, spec google-ads-conversion-tracking, design D6 and the test contract).
 * Scenario names are the spec scenario names where they map.
 *
 * Contract (fixed by the team leader):
 *  - tag variable SCM_GCM_DATA.tags.adsPaidLabel;
 *  - SCM_GCM.adsAllowed() returns a boolean: adsConversionAllowed() (mode.ads === 'gtag', ad_storage and ad_user_data
 *    currently granted);
 *  - SCM_GCM.paidConversion(c) returns a boolean. It sends
 *    gtag('event', 'conversion', { send_to: adsId + '/' + adsPaidLabel, value, currency, transaction_id })
 *    only when adsId && adsPaidLabel && (!gtmId || adsForceDirect) && adsConversionAllowed();
 *  - the purchase and checkout-start conversions are unchanged.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');

const ADS_ID = 'AW-123456789';
const PAID_LABEL = 'PaId_done-1';
const PURCHASE_LABEL = 'AbCdEfGh_123';
const CHECKOUT_LABEL = 'ChEcK_out-1';
const ALL_CONSENT = { 3: true, 4: true };
const ANALYTICS_ONLY = { 3: true };

const DIRECT_TAGS = { gtmId: '', ga4Id: 'G-TEST123', adsId: ADS_ID, adsPaidLabel: PAID_LABEL };
const CONTAINER_TAGS = { gtmId: 'GTM-TEST1', ga4Id: '', adsId: ADS_ID, adsPaidLabel: PAID_LABEL };
const FORCED_DIRECT_TAGS = Object.assign({}, CONTAINER_TAGS, { adsForceDirect: true });

const PAID = { value: 300, currency: 'PLN', transaction_id: 'ORDER-REF-1' };

// category 4 carries ad_storage, category 6 carries ad_user_data alone
const SPLIT_CATEGORIES = [
  { id: 1, required: true, signals: ['security_storage'], cookieNames: [] },
  { id: 3, required: false, signals: ['analytics_storage'], cookieNames: [] },
  { id: 4, required: false, signals: ['ad_storage', 'ad_personalization'], cookieNames: [] },
  { id: 6, required: false, signals: ['ad_user_data'], cookieNames: [] },
];

function conversions(page) {
  return page.dataLayer()
    .filter((entry) => entry.gtag && entry.gtag[0] === 'event' && entry.gtag[1] === 'conversion')
    .map((entry) => entry.gtag[2]);
}

function loadAfterChoice(options) {
  const page = loadStorefront({ bootstrap: options.bootstrap, tags: options.tags, categories: options.categories });
  page.grant(options.consent);
  return page;
}

const MODE_CASES = [
  { name: 'direct mode', tags: DIRECT_TAGS },
  { name: 'GTM with force-direct', tags: FORCED_DIRECT_TAGS },
];

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  for (const mode of MODE_CASES) {
    test('Paid conversion sent in direct mode: ' + mode.name + label, () => {
      const page = loadAfterChoice({ bootstrap, tags: mode.tags, consent: ALL_CONSENT });
      assert.equal(page.window.SCM_GCM.mode.ads, 'gtag', 'precondition: the module is the Ads sender');

      const sent = page.window.SCM_GCM.paidConversion(PAID);

      assert.equal(sent, true);
      assert.deepEqual(conversions(page), [{
        send_to: ADS_ID + '/' + PAID_LABEL,
        value: 300,
        currency: 'PLN',
        transaction_id: 'ORDER-REF-1',
      }]);
    });
  }

  test('Paid conversion without a paid label: false and nothing sent' + label, () => {
    const page = loadAfterChoice({
      bootstrap, tags: Object.assign({}, DIRECT_TAGS, { adsPaidLabel: '' }), consent: ALL_CONSENT,
    });

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
  });

  test('Paid conversion without an Ads ID: false and nothing sent' + label, () => {
    const page = loadAfterChoice({
      bootstrap, tags: Object.assign({}, DIRECT_TAGS, { adsId: '' }), consent: ALL_CONSENT,
    });

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
  });

  test('Container owns the conversion: GTM without force-direct sends no paid conversion' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: CONTAINER_TAGS, consent: ALL_CONSENT });
    assert.equal(page.window.SCM_GCM.mode.ads, 'container', 'precondition: the container is the target');

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
    assert.equal(page.events('conversion').length, 0);
  });

  test('Advertising consent denied: false, nothing sent, no Ads tag loaded' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ANALYTICS_ONLY });

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
    assert.equal(page.injectedScripts().some((src) => /googleadservices|doubleclick/i.test(src)), false);
  });

  test('No choice made yet: nothing sent' + label, () => {
    const page = loadStorefront({ bootstrap, tags: DIRECT_TAGS });

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
  });

  test('ad_user_data denied while ad_storage is granted: false and nothing sent' + label, () => {
    const page = loadAfterChoice({
      bootstrap, tags: DIRECT_TAGS, categories: SPLIT_CATEGORIES, consent: { 3: true, 4: true },
    });
    assert.equal(page.window.SCM_GCM.granted('ad_storage'), true, 'precondition: ad_storage granted');
    assert.equal(page.window.SCM_GCM.granted('ad_user_data'), false, 'precondition: ad_user_data denied');

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
  });

  test('ad_storage denied while ad_user_data is granted: false and nothing sent' + label, () => {
    const page = loadAfterChoice({
      bootstrap, tags: DIRECT_TAGS, categories: SPLIT_CATEGORIES, consent: { 3: true, 6: true },
    });
    assert.equal(page.window.SCM_GCM.granted('ad_storage'), false, 'precondition: ad_storage denied');
    assert.equal(page.window.SCM_GCM.granted('ad_user_data'), true, 'precondition: ad_user_data granted');

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
  });

  test('Advertising consent withdrawn on the same page: no paid conversion' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });
    page.grant(ANALYTICS_ONLY);
    assert.equal(page.window.SCM_GCM.mode.ads, 'gtag', 'precondition: the mode stays gtag after the withdrawal');

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(conversions(page).length, 0);
  });

  test('Advertising consent re-granted after a withdrawal: the paid conversion is sent' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });
    page.grant(ANALYTICS_ONLY);
    page.grant(ALL_CONSENT);

    assert.equal(page.window.SCM_GCM.paidConversion(PAID), true);
    assert.equal(conversions(page).length, 1);
  });

  test('adsAllowed mirrors the current grants' + label, () => {
    const page = loadStorefront({ bootstrap, tags: DIRECT_TAGS });
    assert.equal(page.window.SCM_GCM.adsAllowed(), false, 'before any choice');

    page.grant(ALL_CONSENT);
    assert.equal(page.window.SCM_GCM.adsAllowed(), true, 'advertising granted');

    page.grant(ANALYTICS_ONLY);
    assert.equal(page.window.SCM_GCM.adsAllowed(), false, 'advertising withdrawn');

    page.grant(ALL_CONSENT);
    assert.equal(page.window.SCM_GCM.adsAllowed(), true, 'advertising granted again');
  });

  test('adsAllowed is false without ad_user_data even with ad_storage' + label, () => {
    const page = loadAfterChoice({
      bootstrap, tags: DIRECT_TAGS, categories: SPLIT_CATEGORIES, consent: { 3: true, 4: true },
    });

    assert.equal(page.window.SCM_GCM.adsAllowed(), false);
  });

  test('adsAllowed is false in container mode' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: CONTAINER_TAGS, consent: ALL_CONSENT });

    assert.equal(page.window.SCM_GCM.adsAllowed(), false);
  });

  test('adsAllowed is a boolean' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });

    assert.equal(typeof page.window.SCM_GCM.adsAllowed(), 'boolean');
  });

  test('Purchase and checkout conversions unchanged: three conversions, each with its own label' + label, () => {
    const page = loadAfterChoice({
      bootstrap,
      tags: Object.assign({}, DIRECT_TAGS, { adsConversionLabel: PURCHASE_LABEL, adsCheckoutLabel: CHECKOUT_LABEL }),
      consent: ALL_CONSENT,
    });

    page.window.SCM_GCM.track(
      'begin_checkout', { currency: 'PLN', value: 300, items: [{ item_id: '1', quantity: 1, price: 300 }] }, 'scm_begin_42'
    );
    page.window.SCM_GCM.purchase(
      { transaction_id: 'ORDER-REF-1', value: 300, currency: 'PLN', items: [] }, 'scm_purchase_ORDER-REF-1'
    );
    page.window.SCM_GCM.paidConversion(PAID);

    const sent = conversions(page);
    assert.equal(sent.length, 3);
    assert.deepEqual(sent.map((c) => c.send_to).sort(), [
      ADS_ID + '/' + CHECKOUT_LABEL,
      ADS_ID + '/' + PAID_LABEL,
      ADS_ID + '/' + PURCHASE_LABEL,
    ].sort());
    assert.equal(sent.find((c) => c.send_to.endsWith(PAID_LABEL)).transaction_id, 'ORDER-REF-1');
    assert.equal(sent.find((c) => c.send_to.endsWith(CHECKOUT_LABEL)).transaction_id, 'checkout-42');
  });

  test('Only the paid label set: the purchase sends no conversion' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });

    page.window.SCM_GCM.purchase(
      { transaction_id: 'ORDER-REF-1', value: 300, currency: 'PLN', items: [] }, 'scm_purchase_ORDER-REF-1'
    );

    assert.equal(conversions(page).length, 0, 'the paid label must not leak into the purchase conversion');
  });
}
