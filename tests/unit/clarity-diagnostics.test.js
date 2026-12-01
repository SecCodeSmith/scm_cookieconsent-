'use strict';

/**
 * Shopping steps in Clarity (change fix-consent-gaps-and-cookieless-measurement, D12, spec clarity-integration
 * "Shopping steps are marked in Clarity"). While Clarity runs, each of view_item, add_to_cart, begin_checkout,
 * add_shipping_info, add_payment_info and purchase that the module delivers to the Google tag is also sent to Clarity as
 * exactly ['event', name]: no value, currency, items, transaction id or cart id, no `upgrade`, and the only custom tag
 * ever `set` stays page_type. Other events (view_item_list, select_item, view_cart, remove_from_cart) give nothing.
 * Queued events reach Clarity only when they are delivered, after the grant.
 *
 * The Clarity stub records every call in window.clarity.q (page.clarityCalls()). Order checks use a recorder that
 * writes into the dataLayer, so a Clarity call can be compared with the Google event it follows.
 *
 * Green now (guards): the four excluded names, tags unchanged, nothing before analytics, the cookieless guard.
 * Red now: the six names reach Clarity, once.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');

const CLARITY_ID = 'abc12345xy';
const ANALYTICS_ONLY = { 3: true };
const REJECT_ALL = {};
const ORDER_REFERENCE = 'ORDER-REF-7Q';
const ORDER_VALUE = 123.45;
const PAYLOAD = { currency: 'PLN', value: ORDER_VALUE, items: [{ item_id: '1', quantity: 1, price: ORDER_VALUE }] };
const PURCHASE = { transaction_id: ORDER_REFERENCE, value: ORDER_VALUE, currency: 'PLN', items: PAYLOAD.items };
const DIRECT_TAGS = { gtmId: '', ga4Id: 'G-TEST123', clarityId: CLARITY_ID, adsId: 'AW-1000000', adsCheckoutLabel: 'CHECKOUT1' };

const STEP_EVENTS = [
  { name: 'view_item', raise: (gcm) => gcm.track('view_item', PAYLOAD) },
  { name: 'add_to_cart', raise: (gcm) => gcm.track('add_to_cart', PAYLOAD) },
  { name: 'begin_checkout', raise: (gcm) => gcm.track('begin_checkout', PAYLOAD, 'scm_begin_42') },
  { name: 'add_shipping_info', raise: (gcm) => gcm.track('add_shipping_info', PAYLOAD) },
  { name: 'add_payment_info', raise: (gcm) => gcm.track('add_payment_info', PAYLOAD) },
  { name: 'purchase', raise: (gcm) => gcm.purchase(PURCHASE, 'scm_purchase_' + ORDER_REFERENCE) },
];
const UNLISTED_EVENTS = ['view_item_list', 'select_item', 'view_cart', 'remove_from_cart'];

function clarityPage(bootstrap, opts = {}) {
  return loadStorefront(Object.assign({ tags: DIRECT_TAGS }, opts, { bootstrap }));
}

function clarityRunning(bootstrap) {
  const page = clarityPage(bootstrap);
  page.ready();
  page.grant(ANALYTICS_ONLY);
  return page;
}

const callsAfterStart = (page, startCount) => page.clarityCalls().slice(startCount);

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  for (const step of STEP_EVENTS) {
    test('Shopping step ' + step.name + ' with Clarity running: exactly [event, ' + step.name + '], no upgrade' + label, () => {
      const page = clarityRunning(bootstrap);
      const before = page.clarityCalls().length;

      step.raise(page.window.SCM_GCM);

      assert.deepEqual(callsAfterStart(page, before), [['event', step.name]]);
      assert.equal(page.clarityCalls().some((call) => call[0] === 'upgrade'), false);
    });
  }

  for (const name of UNLISTED_EVENTS) {
    test('Event outside the list: ' + name + ' sends nothing to Clarity' + label, () => {
      const page = clarityRunning(bootstrap);
      const before = page.clarityCalls().length;

      page.window.SCM_GCM.track(name, PAYLOAD);

      assert.deepEqual(callsAfterStart(page, before), []);
    });
  }

  test('Tags unchanged: through a whole order flow the only custom tag set is page_type' + label, () => {
    const page = clarityRunning(bootstrap);

    for (const step of STEP_EVENTS) { step.raise(page.window.SCM_GCM); }

    const tagCalls = page.clarityCalls().filter((call) => call[0] === 'set');
    assert.ok(tagCalls.length > 0, 'precondition: page_type is set');
    assert.equal(tagCalls.every((call) => call[1] === 'page_type'), true, JSON.stringify(tagCalls));  });

  test('Purchase sent once: the confirmation page viewed twice gives one Clarity purchase and no reference or value' + label, () => {
    const page = clarityRunning(bootstrap);
    const key = 'scm_purchase_' + ORDER_REFERENCE;

    page.window.SCM_GCM.purchase(PURCHASE, key);
    page.window.SCM_GCM.purchase(PURCHASE, key);

    const purchases = page.clarityCalls().filter((call) => call[0] === 'event' && call[1] === 'purchase');
    assert.equal(purchases.length, 1);
    const everything = JSON.stringify(page.clarityCalls());
    assert.equal(everything.includes(ORDER_REFERENCE), false, 'no order reference');
    assert.equal(everything.includes(String(ORDER_VALUE)), false, 'no value');
  });

  test('No Clarity call carries an argument beyond the event name' + label, () => {
    const page = clarityRunning(bootstrap);
    const before = page.clarityCalls().length;

    for (const step of STEP_EVENTS) { step.raise(page.window.SCM_GCM); }

    for (const call of callsAfterStart(page, before)) {
      assert.equal(call.length, 2, JSON.stringify(call));
    }
  });

  test('Events queued before consent: add_to_cart reaches Clarity when delivered after the grant, not before' + label, () => {
    const page = clarityPage(bootstrap);
    page.window.SCM_GCM.track('add_to_cart', PAYLOAD);
    page.ready();
    assert.deepEqual(page.clarityCalls(), [], 'nothing before the grant');

    page.grant(ANALYTICS_ONLY);

    const calls = page.clarityCalls();
    const eventAt = calls.findIndex((call) => call[0] === 'event' && call[1] === 'add_to_cart');
    const startAt = calls.findIndex((call) => call[0] === 'consentv2');
    assert.ok(eventAt > -1, JSON.stringify(calls));
    assert.ok(startAt > -1 && startAt < eventAt, 'Clarity is started before the queued event is sent');
    assert.equal(calls.filter((call) => call[0] === 'event').length, 1);
  });

  test('Analytics denied with the cookieless setting on: no Clarity call and no Clarity script' + label, () => {
    const page = clarityPage(bootstrap, { config: { cookieless: true } });
    page.window.SCM_GCM.track('begin_checkout', PAYLOAD, 'scm_begin_42');
    page.ready();

    page.grant(REJECT_ALL);
    page.window.SCM_GCM.track('add_to_cart', PAYLOAD);

    assert.deepEqual(page.clarityCalls(), []);
    assert.equal(page.injectedScripts().some((src) => src.includes('clarity.ms')), false);
  });

  test('Analytics denied (marketing only): no Clarity call for a delivered shopping step' + label, () => {
    const page = clarityPage(bootstrap, { config: { cookieless: true } });
    page.ready();
    page.grant({ 4: true });

    page.window.SCM_GCM.track('add_to_cart', PAYLOAD);

    assert.deepEqual(page.clarityCalls(), []);
  });

  test('Clarity from another source: events go to the existing instance and no second tag is loaded' + label, () => {
    const page = clarityPage(bootstrap, {
      beforeLoad(window) {
        const existing = function () { (existing.q = existing.q || []).push(arguments); };
        window.clarity = existing;
      },
    });
    page.ready();
    page.grant(ANALYTICS_ONLY);

    page.window.SCM_GCM.track('add_to_cart', PAYLOAD);

    assert.deepEqual(page.clarityCalls().slice(-1), [['event', 'add_to_cart']]);
    assert.equal(page.injectedScripts().some((src) => src.includes('clarity.ms')), false, 'no second Clarity tag');
  });

  test('The Clarity event follows the Google event it marks' + label, () => {
    const page = clarityPage(bootstrap, {
      beforeLoad(window) {
        window.dataLayer = [];
        window.clarity = function () { window.dataLayer.push({ clarityCall: Array.from(arguments) }); };
      },
    });
    page.ready();
    page.grant(ANALYTICS_ONLY);

    page.window.SCM_GCM.track('add_to_cart', PAYLOAD);

    const layer = page.dataLayer();
    const googleAt = layer.findIndex((e) => e.gtag && e.gtag[0] === 'event' && e.gtag[1] === 'add_to_cart');
    const clarityAt = layer.findIndex((e) => e.clarityCall && e.clarityCall[0] === 'event' && e.clarityCall[1] === 'add_to_cart');
    assert.ok(googleAt > -1, 'the Google event is delivered');
    assert.ok(clarityAt > googleAt, 'Clarity event at ' + clarityAt + ', Google event at ' + googleAt);
  });
}
