'use strict';

/**
 * Consent withdrawal on the same page: analytics stays granted, advertising (ad_storage) is withdrawn
 * through SCM_GCM.update(). SCM_GCM.mode.ads stays 'gtag' after the withdrawal, so a conversion must check
 * the current ad_storage grant, not only the mode. Applies to the purchase and the checkout-start conversion.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');

const ADS_ID = 'AW-123456789';
const CHECKOUT_LABEL = 'ChEcK_out-1';
const PURCHASE_LABEL = 'AbCdEfGh_123';
const ALL_CONSENT = { 3: true, 4: true };
const ANALYTICS_ONLY = { 3: true };

const DIRECT_TAGS = {
  gtmId: '', ga4Id: 'G-TEST123', adsId: ADS_ID, adsCheckoutLabel: CHECKOUT_LABEL, adsConversionLabel: PURCHASE_LABEL,
};
const PAYLOAD = { currency: 'PLN', value: 300, items: [{ item_id: '1', quantity: 1, price: 300 }] };
const PURCHASE = { transaction_id: 'ORDER-REF-1', value: 300, currency: 'PLN', items: [] };

function gtagEvents(page, name) {
  return page.dataLayer()
    .filter((entry) => entry.gtag && entry.gtag[0] === 'event' && entry.gtag[1] === name)
    .map((entry) => entry.gtag[2]);
}

function pageWithAdvertisingWithdrawn(bootstrap) {
  const page = loadStorefront({ bootstrap, tags: DIRECT_TAGS });
  page.grant(ALL_CONSENT);
  assert.equal(page.window.SCM_GCM.mode.ads, 'gtag', 'precondition: the module is the Ads sender');
  page.grant(ANALYTICS_ONLY);
  assert.equal(page.window.SCM_GCM.granted('ad_storage'), false, 'precondition: advertising withdrawn');
  assert.equal(page.window.SCM_GCM.granted('analytics_storage'), true, 'precondition: analytics kept');
  return page;
}

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('Advertising consent withdrawn while analytics kept: no purchase conversion' + label, () => {
    const page = pageWithAdvertisingWithdrawn(bootstrap);

    page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_ORDER-REF-1');

    assert.equal(gtagEvents(page, 'purchase').length, 1, 'the GA4 purchase is still delivered');
    assert.equal(gtagEvents(page, 'conversion').length, 0, 'no Ads conversion without ad_storage');
  });

  test('Advertising consent withdrawn while analytics kept: no checkout conversion' + label, () => {
    const page = pageWithAdvertisingWithdrawn(bootstrap);

    page.window.SCM_GCM.track('begin_checkout', PAYLOAD, 'scm_begin_42');

    assert.equal(gtagEvents(page, 'begin_checkout').length, 1, 'begin_checkout still reaches GA4');
    assert.equal(gtagEvents(page, 'conversion').length, 0);
  });

  test('Advertising re-granted after withdrawal: a later purchase converts once' + label, () => {
    const page = pageWithAdvertisingWithdrawn(bootstrap);
    page.grant(ALL_CONSENT);

    page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_ORDER-REF-1');

    const sent = gtagEvents(page, 'conversion');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].send_to, ADS_ID + '/' + PURCHASE_LABEL);
    assert.equal(sent[0].transaction_id, 'ORDER-REF-1');
  });
}

/**
 * Red team 2026-11-20 (design D5): both conversions need ad_storage AND ad_user_data at send time.
 * The default categories carry the advertising signals together, so these tests use their own split:
 * category 4 carries ad_storage, category 6 carries ad_user_data alone.
 */
const SPLIT_CATEGORIES = [
  { id: 1, required: true, signals: ['security_storage'], cookieNames: [] },
  { id: 3, required: false, signals: ['analytics_storage'], cookieNames: [] },
  { id: 4, required: false, signals: ['ad_storage', 'ad_personalization'], cookieNames: [] },
  { id: 6, required: false, signals: ['ad_user_data'], cookieNames: [] },
];
const EVERYTHING = { 3: true, 4: true, 6: true };
const AD_USER_DATA_WITHDRAWN = { 3: true, 4: true };

const AWAITING_CHECKOUT_CAP = 100;
const CARTS_DELIVERED_WHILE_AWAITING = 150;

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  function pageWithAdUserDataWithdrawn() {
    const page = loadStorefront({ bootstrap, tags: DIRECT_TAGS, categories: SPLIT_CATEGORIES });
    page.grant(EVERYTHING);
    assert.equal(page.window.SCM_GCM.mode.ads, 'gtag', 'precondition: the module is the Ads sender');
    page.grant(AD_USER_DATA_WITHDRAWN);
    assert.equal(page.window.SCM_GCM.granted('ad_storage'), true, 'precondition: ad_storage kept');
    assert.equal(page.window.SCM_GCM.granted('ad_user_data'), false, 'precondition: ad_user_data withdrawn');
    return page;
  }

  test('ad_user_data withdrawn while ad_storage and analytics kept: no purchase conversion' + label, () => {
    const page = pageWithAdUserDataWithdrawn();

    page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_ORDER-REF-1');

    assert.equal(gtagEvents(page, 'purchase').length, 1, 'the GA4 purchase is still delivered');
    assert.equal(gtagEvents(page, 'conversion').length, 0);
  });

  test('ad_user_data withdrawn while ad_storage and analytics kept: no checkout conversion' + label, () => {
    const page = pageWithAdUserDataWithdrawn();

    page.window.SCM_GCM.track('begin_checkout', PAYLOAD, 'scm_begin_42');

    assert.equal(gtagEvents(page, 'begin_checkout').length, 1, 'begin_checkout still reaches GA4');
    assert.equal(gtagEvents(page, 'conversion').length, 0);
  });

  test('Checkouts awaiting the advertising grant are capped at 100' + label, () => {
    const page = loadStorefront({ bootstrap, tags: DIRECT_TAGS });
    page.grant(ANALYTICS_ONLY);
    for (let cart = 1; cart <= CARTS_DELIVERED_WHILE_AWAITING; cart++) {
      page.window.SCM_GCM.track('begin_checkout', PAYLOAD, 'scm_begin_' + cart);
    }
    assert.equal(gtagEvents(page, 'conversion').length, 0, 'precondition: nothing sent without advertising');

    page.grant(ALL_CONSENT);

    const sentFor = gtagEvents(page, 'conversion').map((c) => c.transaction_id);
    assert.equal(sentFor.length, AWAITING_CHECKOUT_CAP);
    assert.equal(sentFor.includes('checkout-1'), false, 'the oldest carts are dropped');
    assert.equal(sentFor.includes('checkout-50'), false);
    assert.equal(sentFor.includes('checkout-51'), true, 'the most recent 100 are kept');
    assert.equal(sentFor.includes('checkout-150'), true);
  });
}
