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

/**
 * Cookieless measurement and the personal-data guard (change fix-consent-gaps-and-cookieless-measurement, D7, spec
 * google-ads-conversion-tracking "Ads conversion only after advertising consent"). The setting is
 * SCM_GCM_DATA.config.cookieless. Setting off: the 2.3.0 rule (ad_storage and ad_user_data at send time) is unchanged.
 * Setting on: conversions are permitted after any valid choice, with the signals as they are at send time (all denied
 * included), never before a choice; a conversion carries exactly send_to, value, currency, transaction_id, and
 * SCM_GCM.userDataAllowed() (ad_user_data granted right now) is the only gate for any user_data field.
 *
 * Green now (guards): exact key set of every conversion with the setting off, nothing before a choice or after a reject
 * with the setting off. Red now: sending after a reject, adsAllowed() after a reject, and userDataAllowed(), which is
 * not a function yet.
 */
const CONVERSION_KEYS = ['currency', 'send_to', 'transaction_id', 'value'];
const ALL_LABELS_TAGS = Object.assign({}, DIRECT_TAGS, { adsPaidLabel: 'PaId_done-1' });
const PAID = { value: 300, currency: 'PLN', transaction_id: 'ORDER-REF-1' };
const REJECT_ALL = {};

function pageWithSetting(bootstrap, cookieless, extra) {
  return loadStorefront(Object.assign({ bootstrap, tags: ALL_LABELS_TAGS, config: { cookieless } }, extra));
}

function sentConversions(page) {
  return gtagEvents(page, 'conversion');
}

function raiseOrderFlow(page) {
  page.window.SCM_GCM.track('begin_checkout', PAYLOAD, 'scm_begin_42');
  page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_ORDER-REF-1');
}

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('Setting off, everything granted: every conversion carries exactly send_to, value, currency, transaction_id' + label, () => {
    const page = pageWithSetting(bootstrap, false);
    page.ready();
    page.grant(ALL_CONSENT);

    raiseOrderFlow(page);
    page.window.SCM_GCM.paidConversion(PAID);

    const sent = sentConversions(page);
    assert.equal(sent.length, 3, 'checkout, purchase and paid');
    for (const conversion of sent) {
      assert.deepEqual(Object.keys(conversion).sort(), CONVERSION_KEYS);
    }
  });

  test('Setting off, no choice yet: no conversion and nothing allowed' + label, () => {
    const page = pageWithSetting(bootstrap, false);
    page.ready();

    raiseOrderFlow(page);

    assert.deepEqual(sentConversions(page), []);
    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(page.window.SCM_GCM.adsAllowed(), false);
  });

  test('Setting on, no choice yet: no conversion and nothing allowed' + label, () => {
    const page = pageWithSetting(bootstrap, true);
    page.ready();

    raiseOrderFlow(page);

    assert.deepEqual(sentConversions(page), []);
    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false);
    assert.equal(page.window.SCM_GCM.adsAllowed(), false);
    assert.deepEqual(page.injectedScripts(), []);
  });

  test('Setting off, reject: no conversion and adsAllowed() stays false' + label, () => {
    const page = pageWithSetting(bootstrap, false);
    page.ready();
    page.grant(REJECT_ALL);

    raiseOrderFlow(page);

    assert.deepEqual(sentConversions(page), []);
    assert.equal(page.window.SCM_GCM.adsAllowed(), false);
  });

  test('Purchase after a reject, setting on: one conversion with exactly the four keys, signals all denied' + label, () => {
    const page = pageWithSetting(bootstrap, true);
    page.ready();
    page.grant(REJECT_ALL);
    assert.equal(page.window.SCM_GCM.granted('ad_storage'), false, 'precondition: advertising denied');
    assert.equal(page.window.SCM_GCM.mode.ads, 'gtag', 'precondition: the Ads tag is the sender');

    page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_ORDER-REF-1');

    assert.deepEqual(sentConversions(page), [{
      send_to: ADS_ID + '/' + PURCHASE_LABEL, value: 300, currency: 'PLN', transaction_id: 'ORDER-REF-1',
    }]);
    assert.equal(gtagEvents(page, 'purchase').length, 1);
    assert.equal(page.window.SCM_GCM.adsAllowed(), true);
  });

  test('Checkout start after a reject, setting on: one conversion with exactly the four keys' + label, () => {
    const page = pageWithSetting(bootstrap, true);
    page.ready();
    page.grant(REJECT_ALL);

    page.window.SCM_GCM.track('begin_checkout', PAYLOAD, 'scm_begin_42');

    assert.deepEqual(sentConversions(page), [{
      send_to: ADS_ID + '/' + CHECKOUT_LABEL, value: 300, currency: 'PLN', transaction_id: 'checkout-42',
    }]);
  });

  test('Payment complete after a reject, setting on: sent once with exactly the four keys' + label, () => {
    const page = pageWithSetting(bootstrap, true);
    page.ready();
    page.grant(REJECT_ALL);

    const sent = page.window.SCM_GCM.paidConversion(PAID);

    assert.equal(sent, true);
    assert.deepEqual(sentConversions(page), [{
      send_to: ADS_ID + '/PaId_done-1', value: 300, currency: 'PLN', transaction_id: 'ORDER-REF-1',
    }]);
  });

  test('Partial choice (analytics only), setting on: the conversions are sent too' + label, () => {
    const page = pageWithSetting(bootstrap, true);
    page.ready();
    page.grant(ANALYTICS_ONLY);

    raiseOrderFlow(page);

    assert.deepEqual(sentConversions(page).map((c) => c.transaction_id).sort(), ['ORDER-REF-1', 'checkout-42']);
  });

  test('Conversion before any choice, setting on: none is sent; after the reject on the same page each is delivered once' + label, () => {
    const page = pageWithSetting(bootstrap, true);
    page.ready();

    raiseOrderFlow(page);
    assert.deepEqual(sentConversions(page), [], 'nothing before the choice');
    assert.equal(page.window.SCM_GCM.paidConversion(PAID), false, 'the paid conversion waits too');
    assert.equal(page.window.SCM_GCM.adsAllowed(), false);

    page.grant(REJECT_ALL);

    assert.deepEqual(sentConversions(page).map((c) => c.transaction_id).sort(), ['ORDER-REF-1', 'checkout-42']);
    assert.equal(page.window.SCM_GCM.paidConversion(PAID), true, 'the status poll can now send it');
    assert.equal(sentConversions(page).length, 3);
  });

  test('Withdrawal of everything on the page, setting on: later conversions are sent under the denied state' + label, () => {
    const page = pageWithSetting(bootstrap, true);
    page.ready();
    page.grant(ALL_CONSENT);
    page.grant(REJECT_ALL);

    raiseOrderFlow(page);

    assert.deepEqual(sentConversions(page).map((c) => c.transaction_id).sort(), ['ORDER-REF-1', 'checkout-42']);
    for (const conversion of sentConversions(page)) {
      assert.deepEqual(Object.keys(conversion).sort(), CONVERSION_KEYS);
    }
  });

  test('Withdrawal with the setting off: a checkout awaiting the advertising grant is dropped (unchanged)' + label, () => {
    const page = pageWithSetting(bootstrap, false);
    page.ready();
    page.grant(ANALYTICS_ONLY);
    page.window.SCM_GCM.track('begin_checkout', PAYLOAD, 'scm_begin_42');

    page.grant(REJECT_ALL);
    page.grant(ALL_CONSENT);

    assert.deepEqual(sentConversions(page), []);
  });

  test('ad_user_data withdrawn, setting on: the conversion is still sent, without user_data, and userDataAllowed() is false' + label, () => {
    const page = pageWithSetting(bootstrap, true, { categories: SPLIT_CATEGORIES });
    page.ready();
    page.grant(EVERYTHING);
    assert.equal(page.window.SCM_GCM.userDataAllowed(), true, 'precondition: granted right now');
    page.grant(AD_USER_DATA_WITHDRAWN);

    page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_ORDER-REF-1');

    assert.equal(page.window.SCM_GCM.userDataAllowed(), false);
    assert.equal(sentConversions(page).length, 1);
    assert.deepEqual(Object.keys(sentConversions(page)[0]).sort(), CONVERSION_KEYS, 'no user_data field');
  });

  for (const cookieless of [false, true]) {
    const setting = ' (setting ' + (cookieless ? 'on' : 'off') + ')';

    test('userDataAllowed() is true only while ad_user_data is granted: everything, then withdrawn' + setting + label, () => {
      const page = pageWithSetting(bootstrap, cookieless);
      page.ready();
      assert.equal(page.window.SCM_GCM.userDataAllowed(), false, 'no choice');

      page.grant(ALL_CONSENT);
      assert.equal(page.window.SCM_GCM.userDataAllowed(), true, 'everything granted');

      page.grant(ANALYTICS_ONLY);
      assert.equal(page.window.SCM_GCM.userDataAllowed(), false, 'advertising withdrawn');
    });

    test('userDataAllowed() is false after a reject and with analytics only' + setting + label, () => {
      const page = pageWithSetting(bootstrap, cookieless);
      page.ready();

      page.grant(REJECT_ALL);
      assert.equal(page.window.SCM_GCM.userDataAllowed(), false, 'reject');

      page.grant(ANALYTICS_ONLY);
      assert.equal(page.window.SCM_GCM.userDataAllowed(), false, 'analytics only');
    });
  }
}
