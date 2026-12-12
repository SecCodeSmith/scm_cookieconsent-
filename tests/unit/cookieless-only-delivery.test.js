'use strict';

/**
 * Cookieless-only delivery policy (change harden-privacy-and-consent-register, design D3, tasks 1.1; test contract U-C1..U-C10).
 * Cookieless-only = the cookieless setting is on and analytics_storage is not granted. deliver() then drops the events that carry
 * what a visitor typed (search, search_no_results, shop_error, voucher_rejected, filter_no_results) and strips the typed or
 * link fields from the others (coupon, error_message, link_url, file_name). The policy runs before the once-guard, so a
 * dropped event does not consume it. Ads conversions keep transaction_id (owner decision 2026-11-29).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');
const { recordScriptRequestsInDataLayer } = require('./support/script-requests');

const GA4_ID = 'G-DEAD000';
const ADS_ID = 'AW-1000000';
const REJECT_ALL = { 2: false, 3: false, 4: false, 5: false };
const ANALYTICS_ONLY = { 3: true };
const DIRECT_TAGS = { gtmId: '', ga4Id: GA4_ID, adsId: ADS_ID, adsConversionLabel: 'LABEL1', adsCheckoutLabel: 'CHECK1' };
const GTM_TAGS = { gtmId: 'GTM-TEST1', ga4Id: '', adsId: '' };
const ITEMS = [{ item_id: '1', item_name: 'Mug', price: 5, quantity: 1 }];
const TYPED = 'jan@example.com';

function pageAfterReject(bootstrap, tags = DIRECT_TAGS) {
  const page = loadStorefront({
    bootstrap, tags, config: { cookieless: true }, beforeLoad: recordScriptRequestsInDataLayer,
  });
  page.ready();
  page.grant(REJECT_ALL);
  return page;
}

const commands = (page, name) => page.dataLayer().filter((e) => e.gtag && e.gtag[0] === 'event' && e.gtag[1] === name);
const delivered = (page, name) => commands(page, name).map((e) => e.gtag[2]);

const DROPPED_EVENTS = [
  ['search', { search_term: TYPED }],
  ['search_no_results', { search_term: TYPED }],
  ['shop_error', { error_message: 'Typed ' + TYPED }],
  ['voucher_rejected', { error_message: 'Code ' + TYPED + ' is invalid' }],
  ['filter_no_results', { filter_query: TYPED }],
];

const STRIPPED_TRACKS = ['begin_checkout', 'add_shipping_info', 'add_payment_info'];

// The events of design D3 that pass unchanged in cookieless-only mode.
const PASSING_EVENTS = [
  ['login', { method: 'password' }],
  ['generate_lead', { lead_type: 'newsletter' }],
  ['form_error', { form_id: 'login-form', error_fields: 'email', error_count: 1 }],
  ['view_out_of_stock', { item_id: '1' }],
  ['share', { method: 'link', content_type: 'product', item_id: '1' }],
  ['select_content', { content_type: 'banner', content_id: 'b1' }],
  ['contact_click', { contact_method: 'phone' }],
  ['add_to_wishlist', { items: ITEMS }],
];

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('U-C1 a typed search term is not delivered and not in the dataLayer' + label, () => {
    const page = pageAfterReject(bootstrap);

    page.window.SCM_GCM.event('search', { search_term: TYPED });

    assert.deepEqual(commands(page, 'search'), []);
    assert.equal(JSON.stringify(page.dataLayer()).includes(TYPED), false);
  });

  for (const [name, params] of DROPPED_EVENTS) {
    test('U-C2 ' + name + ' is dropped' + label, () => {
      const page = pageAfterReject(bootstrap);

      page.window.SCM_GCM.event(name, params);

      assert.deepEqual(commands(page, name), []);
      assert.equal(JSON.stringify(page.dataLayer()).includes(TYPED), false);
    });
  }

  for (const name of STRIPPED_TRACKS) {
    test('U-C3 ' + name + ' is delivered without the coupon' + label, () => {
      const page = pageAfterReject(bootstrap);

      page.window.SCM_GCM.track(name, { coupon: 'WELCOME10', items: ITEMS });

      const sent = delivered(page, name);
      assert.equal(sent.length, 1, 'the event is still delivered');
      assert.equal('coupon' in sent[0], false);
      assert.deepEqual(sent[0].items, ITEMS, 'catalogue data stays');
      assert.equal(JSON.stringify(page.dataLayer()).includes('WELCOME10'), false);
    });
  }

  test('U-C4 purchase is delivered without the coupon and the Ads conversion keeps the transaction id' + label, () => {
    const page = pageAfterReject(bootstrap);

    page.window.SCM_GCM.purchase(
      { transaction_id: 'REF1', coupon: 'WELCOME10', value: 10, currency: 'EUR', items: ITEMS },
      'scm_purchase_REF1'
    );

    const purchases = delivered(page, 'purchase');
    assert.equal(purchases.length, 1);
    assert.equal('coupon' in purchases[0], false);
    assert.equal(purchases[0].transaction_id, 'REF1');
    const conversions = delivered(page, 'conversion');
    assert.equal(conversions.length, 1, 'the Ads conversion is still sent');
    assert.equal(conversions[0].transaction_id, 'REF1');
    assert.equal(conversions[0].send_to, ADS_ID + '/LABEL1');
    assert.equal(JSON.stringify(page.dataLayer()).includes('WELCOME10'), false);
  });

  test('U-C5 cart_error is delivered without error_message' + label, () => {
    const page = pageAfterReject(bootstrap);

    page.window.SCM_GCM.event('cart_error', { error_type: 'x', error_message: 'typed', item_id: '1' });

    const sent = delivered(page, 'cart_error');
    assert.equal(sent.length, 1);
    assert.deepEqual(sent[0], { error_type: 'x', item_id: '1' });
  });

  test('U-C6 outbound_click loses link_url and keeps link_domain' + label, () => {
    const page = pageAfterReject(bootstrap);

    page.window.SCM_GCM.event('outbound_click', { link_domain: 'other.example', link_url: 'https://other.example/a?t=1' });

    assert.deepEqual(delivered(page, 'outbound_click'), [{ link_domain: 'other.example' }]);
  });

  test('U-C6 document_download loses link_url and file_name and keeps file_extension' + label, () => {
    const page = pageAfterReject(bootstrap);

    page.window.SCM_GCM.event('document_download', { file_extension: 'pdf', file_name: 'invoice-jan.pdf', link_url: 'https://shop.test/invoice-jan.pdf' });

    assert.deepEqual(delivered(page, 'document_download'), [{ file_extension: 'pdf' }]);
  });

  test('U-C7 queued before the choice: the typed event is dropped, the catalogue event delivered, the once-guard not consumed' + label, () => {
    const page = loadStorefront({
      bootstrap, tags: DIRECT_TAGS, config: { cookieless: true }, beforeLoad: recordScriptRequestsInDataLayer,
    });
    page.window.SCM_GCM.event('shop_error', { error_message: 'typed' }, 'scm_shop_error_once');
    page.window.SCM_GCM.track('view_item', { items: ITEMS });
    page.ready();
    assert.equal(commands(page, 'view_item').length, 0, 'precondition: nothing is delivered before the choice');

    page.grant(REJECT_ALL);

    assert.deepEqual(commands(page, 'shop_error'), []);
    assert.equal(commands(page, 'view_item').length, 1);
    assert.equal(page.window.sessionStorage.getItem('scm_shop_error_once'), null, 'a dropped event consumes no once-guard');
  });

  test('U-C8 analytics granted: search, shop_error and coupon are delivered unchanged (guard)' + label, () => {
    const page = loadStorefront({
      bootstrap, tags: DIRECT_TAGS, config: { cookieless: true }, beforeLoad: recordScriptRequestsInDataLayer,
    });
    page.ready();
    page.grant(ANALYTICS_ONLY);

    page.window.SCM_GCM.event('search', { search_term: 'boots' });
    page.window.SCM_GCM.event('shop_error', { error_message: 'Payment failed' });
    page.window.SCM_GCM.track('begin_checkout', { coupon: 'WELCOME10', items: ITEMS });

    assert.deepEqual(delivered(page, 'search'), [{ search_term: 'boots' }]);
    assert.deepEqual(delivered(page, 'shop_error'), [{ error_message: 'Payment failed' }]);
    assert.equal(delivered(page, 'begin_checkout')[0].coupon, 'WELCOME10');
  });

  test('U-C9 GTM mode, reject, cookieless: search is not pushed, view_item is (guard for the second part)' + label, () => {
    const page = pageAfterReject(bootstrap, GTM_TAGS);

    page.window.SCM_GCM.event('search', { search_term: TYPED });
    page.window.SCM_GCM.track('view_item', { items: ITEMS });

    assert.deepEqual(page.dataLayer().filter((e) => e.event === 'search'), []);
    assert.equal(page.dataLayer().filter((e) => e.event === 'view_item').length, 1);
    assert.equal(JSON.stringify(page.dataLayer()).includes(TYPED), false);
  });

  for (const [name, params] of PASSING_EVENTS) {
    test('U-C10 ' + name + ' passes unchanged (guard)' + label, () => {
      const page = pageAfterReject(bootstrap);

      page.window.SCM_GCM.event(name, params);

      assert.deepEqual(delivered(page, name), [params]);
    });
  }
  test('audit C9/C10: the policy leaves the caller\'s params object untouched' + label, () => {
    const page = pageAfterReject(bootstrap);
    const params = { coupon: 'WELCOME10', items: ITEMS };
    const purchase = { transaction_id: 'REF1', coupon: 'WELCOME10', value: 10, currency: 'EUR', items: ITEMS };
    const download = { file_extension: 'pdf', file_name: 'a.pdf', link_url: 'https://shop.test/a.pdf' };

    page.window.SCM_GCM.track('begin_checkout', params);
    page.window.SCM_GCM.purchase(purchase, 'scm_purchase_REF1');
    page.window.SCM_GCM.event('document_download', download);

    assert.equal(params.coupon, 'WELCOME10');
    assert.equal(purchase.coupon, 'WELCOME10');
    assert.deepEqual(download, { file_extension: 'pdf', file_name: 'a.pdf', link_url: 'https://shop.test/a.pdf' });
    assert.equal(delivered(page, 'begin_checkout').length, 1, 'precondition: delivered');
  });

  test('audit C11: params that are not an object are delivered as they are' + label, () => {
    const page = pageAfterReject(bootstrap);

    page.window.SCM_GCM.track('add_payment_info', 'raw');

    assert.deepEqual(delivered(page, 'add_payment_info'), ['raw']);
  });
}
