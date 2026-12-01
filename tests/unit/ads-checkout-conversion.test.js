'use strict';

/**
 * Checkout-start Google Ads conversion (OpenSpec change add-ads-checkout-conversion, spec
 * google-ads-conversion-tracking). Scenario names are the spec scenario names.
 *
 * Contract (fixed by the team leader):
 *  - tag variable SCM_GCM_DATA.tags.adsCheckoutLabel;
 *  - when a queued track item `begin_checkout` is delivered (after dispatchTrack) and
 *    SCM_GCM.mode.ads === 'gtag' && adsId && adsCheckoutLabel, the bootstrap calls
 *    gtag('event', 'conversion', { send_to: adsId/label, value, currency, transaction_id: 'checkout-<id>' });
 *  - <id> is parsed from the once-key scm_begin_<id>; id 0 or a missing key: NO checkout conversion at all
 *    (spec D2 changed after the red team: without an id every new tab would count again);
 *  - same once-guard as begin_checkout; none in container mode (mode.ads 'container') or without ad_storage ('none');
 *  - the purchase conversion (adsConversionLabel) is unchanged and both can be sent.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');

const ADS_ID = 'AW-123456789';
const CHECKOUT_LABEL = 'ChEcK_out-1';
const PURCHASE_LABEL = 'AbCdEfGh_123';
const ALL_CONSENT = { 3: true, 4: true };
const ANALYTICS_ONLY = { 3: true };

const DIRECT_TAGS = { gtmId: '', ga4Id: 'G-TEST123', adsId: ADS_ID, adsCheckoutLabel: CHECKOUT_LABEL };
const CONTAINER_TAGS = { gtmId: 'GTM-TEST1', ga4Id: '', adsId: ADS_ID, adsCheckoutLabel: CHECKOUT_LABEL };
const FORCED_DIRECT_TAGS = Object.assign({}, CONTAINER_TAGS, { adsForceDirect: true });

const CHECKOUT_PAYLOAD = { currency: 'PLN', value: 300, items: [{ item_id: '1', quantity: 1, price: 300 }] };

function conversions(page) {
  return page.dataLayer()
    .filter((entry) => entry.gtag && entry.gtag[0] === 'event' && entry.gtag[1] === 'conversion')
    .map((entry) => entry.gtag[2]);
}

function beginCheckoutEvents(page) {
  return page.dataLayer().filter((entry) => (
    (entry.gtag && entry.gtag[0] === 'event' && entry.gtag[1] === 'begin_checkout') || entry.event === 'begin_checkout'
  ));
}

/** A page on which the visitor already chose: the banner calls SCM_GCM.update() with the stored consent. */
function loadAfterChoice(options) {
  const page = loadStorefront({ bootstrap: options.bootstrap, tags: options.tags });
  page.grant(options.consent);
  return page;
}

function startCheckout(page, onceKey, payload) {
  page.window.SCM_GCM.track('begin_checkout', payload || CHECKOUT_PAYLOAD, onceKey);
}

const MODE_CASES = [
  { name: 'direct mode', tags: DIRECT_TAGS },
  { name: 'GTM with force-direct', tags: FORCED_DIRECT_TAGS },
];

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  for (const mode of MODE_CASES) {
    test('Checkout conversion sent in direct mode: ' + mode.name + label, () => {
      const page = loadAfterChoice({ bootstrap, tags: mode.tags, consent: ALL_CONSENT });
      assert.equal(page.window.SCM_GCM.mode.ads, 'gtag', 'precondition: the module is the Ads sender');

      startCheckout(page, 'scm_begin_42');

      assert.deepEqual(conversions(page), [{
        send_to: ADS_ID + '/' + CHECKOUT_LABEL,
        value: 300,
        currency: 'PLN',
        transaction_id: 'checkout-42',
      }]);
      assert.equal(beginCheckoutEvents(page).length, 1, 'begin_checkout is still delivered');
    });
  }

  test('Checkout conversion follows begin_checkout in the dataLayer order' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });
    startCheckout(page, 'scm_begin_42');

    const names = page.dataLayer()
      .filter((entry) => entry.gtag && entry.gtag[0] === 'event')
      .map((entry) => entry.gtag[1]);
    assert.ok(names.indexOf('begin_checkout') !== -1, 'begin_checkout sent');
    assert.ok(names.indexOf('conversion') > names.indexOf('begin_checkout'), 'conversion comes after begin_checkout');
  });

  test('Checkout reloaded: no second checkout conversion for the same cart' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });

    startCheckout(page, 'scm_begin_42');
    startCheckout(page, 'scm_begin_42');

    assert.equal(conversions(page).length, 1);
    assert.equal(beginCheckoutEvents(page).length, 1);
  });

  test('Checkout reloaded: a different cart is counted on its own' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });

    startCheckout(page, 'scm_begin_42');
    startCheckout(page, 'scm_begin_43');

    assert.deepEqual(conversions(page).map((c) => c.transaction_id), ['checkout-42', 'checkout-43']);
  });

  const UNKNOWN_CART_CASES = [
    { name: 'cart id 0 means unknown', key: 'scm_begin_0' },
    { name: 'no once-key', key: undefined },
  ];
  for (const c of UNKNOWN_CART_CASES) {
    test('Unknown cart id: no checkout conversion (' + c.name + ')' + label, () => {
      const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });

      startCheckout(page, c.key);

      assert.equal(conversions(page).length, 0);
      assert.equal(beginCheckoutEvents(page).length, 1, 'begin_checkout is still delivered');
    });
  }

  test('No checkout label: begin_checkout is delivered and no checkout conversion is sent' + label, () => {
    const page = loadAfterChoice({
      bootstrap, tags: Object.assign({}, DIRECT_TAGS, { adsCheckoutLabel: '' }), consent: ALL_CONSENT,
    });

    startCheckout(page, 'scm_begin_42');

    assert.equal(conversions(page).length, 0);
    assert.equal(beginCheckoutEvents(page).length, 1);
  });

  test('No Ads ID: no checkout conversion' + label, () => {
    const page = loadAfterChoice({
      bootstrap, tags: Object.assign({}, DIRECT_TAGS, { adsId: '' }), consent: ALL_CONSENT,
    });

    startCheckout(page, 'scm_begin_42');

    assert.equal(conversions(page).length, 0);
    assert.equal(beginCheckoutEvents(page).length, 1);
  });

  test('Advertising consent denied: no checkout conversion, no Ads tag loaded' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ANALYTICS_ONLY });
    assert.equal(page.window.SCM_GCM.mode.ads, 'none', 'precondition: no ad_storage');

    startCheckout(page, 'scm_begin_42');

    assert.equal(conversions(page).length, 0);
    assert.equal(beginCheckoutEvents(page).length, 1, 'begin_checkout still reaches GA4');
    assert.equal(page.injectedScripts().some((src) => /googleadservices|doubleclick/i.test(src)), false);
  });

  test('Advertising consent denied, then granted: the queued checkout is converted once' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ANALYTICS_ONLY });
    startCheckout(page, 'scm_begin_42');
    assert.equal(conversions(page).length, 0);

    page.grant(ALL_CONSENT);

    assert.equal(conversions(page).length, 1);
    assert.equal(conversions(page)[0].transaction_id, 'checkout-42');
  });

  test('Container owns the conversion: GTM without force-direct sends no checkout conversion' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: CONTAINER_TAGS, consent: ALL_CONSENT });
    assert.equal(page.window.SCM_GCM.mode.ads, 'container', 'precondition: the container is the target');

    startCheckout(page, 'scm_begin_42');

    assert.equal(conversions(page).length, 0);
    assert.equal(page.events('conversion').length, 0);
    const reached = page.events('begin_checkout');
    assert.equal(reached.length, 1, 'begin_checkout reaches the dataLayer for the container');
    assert.equal(reached[0].ecommerce.currency, 'PLN');
  });

  test('Purchase still counted: one checkout conversion and one purchase conversion, each with its own label' + label, () => {
    const page = loadAfterChoice({
      bootstrap,
      tags: Object.assign({}, DIRECT_TAGS, { adsConversionLabel: PURCHASE_LABEL }),
      consent: ALL_CONSENT,
    });

    startCheckout(page, 'scm_begin_42');
    page.window.SCM_GCM.purchase(
      { transaction_id: 'ORDER-REF-1', value: 300, currency: 'PLN', items: [] },
      'scm_purchase_ORDER-REF-1'
    );

    const sent = conversions(page);
    assert.equal(sent.length, 2);
    assert.deepEqual(sent.map((c) => c.send_to).sort(), [
      ADS_ID + '/' + CHECKOUT_LABEL,
      ADS_ID + '/' + PURCHASE_LABEL,
    ].sort());
    assert.equal(sent.find((c) => c.send_to.endsWith(CHECKOUT_LABEL)).transaction_id, 'checkout-42');
    assert.equal(sent.find((c) => c.send_to.endsWith(PURCHASE_LABEL)).transaction_id, 'ORDER-REF-1');
  });

  test('Other track events never become checkout conversions' + label, () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });

    page.window.SCM_GCM.track('add_to_cart', CHECKOUT_PAYLOAD, 'scm_add_1');
    page.window.SCM_GCM.track('view_cart', CHECKOUT_PAYLOAD, 'scm_view_1');

    assert.equal(conversions(page).length, 0);
  });

  test('Only the purchase label set: checkout start sends no conversion' + label, () => {
    const page = loadAfterChoice({
      bootstrap,
      tags: Object.assign({}, DIRECT_TAGS, { adsCheckoutLabel: '', adsConversionLabel: PURCHASE_LABEL }),
      consent: ALL_CONSENT,
    });

    startCheckout(page, 'scm_begin_42');

    assert.equal(conversions(page).length, 0);
  });
}

/**
 * Value basis, JS side (change fix-consent-gaps-and-cookieless-measurement, D5): under net_products the page carries
 * window.SCM_ECOM.checkoutValue and the checkout conversion uses it when it is a finite number; otherwise (gross_total
 * has no such key, or it is not a number) the value is the begin_checkout value, byte-identical to 2.3.0.
 */
const CHECKOUT_VALUE_CASES = [
  { name: 'a finite number is used', checkoutValue: 247.5, expectedValue: 247.5 },
  { name: 'zero is a finite number and is used', checkoutValue: 0, expectedValue: 0 },
  { name: 'absent falls back to the begin_checkout value', checkoutValue: undefined, expectedValue: 300 },
  { name: 'null falls back', checkoutValue: null, expectedValue: 300 },
  { name: 'a numeric string falls back', checkoutValue: '247.50', expectedValue: 300 },
  { name: 'NaN falls back', checkoutValue: NaN, expectedValue: 300 },
  { name: 'Infinity falls back', checkoutValue: Infinity, expectedValue: 300 },
];

for (const bootstrap of ['source', 'minified']) {
  for (const c of CHECKOUT_VALUE_CASES) {
    test('Checkout conversion value basis: ' + c.name + ' [' + bootstrap + ']', () => {
      const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });
      page.window.SCM_ECOM = { checkoutValue: c.checkoutValue };

      startCheckout(page, 'scm_begin_42');

      const sent = conversions(page);
      assert.equal(sent.length, 1);
      assert.equal(sent[0].value, c.expectedValue);
      assert.deepEqual(Object.keys(sent[0]).sort(), ['currency', 'send_to', 'transaction_id', 'value']);
      assert.equal(beginCheckoutEvents(page)[0].gtag[2].value, 300, 'begin_checkout itself keeps its own value');
    });
  }

  test('Checkout conversion value basis: no SCM_ECOM object at all keeps the begin_checkout value [' + bootstrap + ']', () => {
    const page = loadAfterChoice({ bootstrap, tags: DIRECT_TAGS, consent: ALL_CONSENT });
    delete page.window.SCM_ECOM;

    startCheckout(page, 'scm_begin_42');

    assert.equal(conversions(page)[0].value, 300);
  });
}
