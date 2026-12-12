'use strict';

/**
 * The page address the module hands to Google, Meta and Clarity carries no secret (change harden-privacy-and-consent-register,
 * design D1 and D2, tasks 1.1; test contract U-A1..U-A9).
 *
 * D1: every Google `config` the module pushes carries page_location and page_referrer. Granted: a denylist of parameter names
 * (case-insensitive, URL-decoded) is removed; on a URL-secret page (pageType password, order-confirmation or guest-tracking, or a
 * query that holds a denylisted name) the whole query is dropped except the click parameters, and the fragment too.
 * D2: Meta and Clarity do not start on a URL-secret page.
 *
 * Contract reading recorded here (QUESTION to the leader, see the report): U-A1 writes the expected address as
 * `/p?a=1` for `/p?<name>=SECRET&a=1`, but design D1.2 and U-A4 make any page with a denylisted name a URL-secret page, which
 * drops the whole query. These tests follow D1.2: the expected address is `/p`, and the table keeps `a=1` in the input so a
 * sanitiser that only removes the named parameter fails.
 * A granted config always carries page_location (U-A5: an ordinary address is passed on unchanged).
 *
 * Red now: the granted config has no page_location (U-A1..U-A6) and Meta/Clarity start on every page (U-A7, U-A8 second part).
 * Green now (guards): U-A8 product page, U-A9 cookieless allowlist.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');
const { recordScriptRequestsInDataLayer } = require('./support/script-requests');

const GA4_ID = 'G-DEAD000';
const ANALYTICS_ONLY = { 3: true };
const ALL_CONSENT = { 2: true, 3: true, 4: true, 5: true };
const REJECT_ALL = { 2: false, 3: false, 4: false, 5: false };
const ORIGIN = 'https://shop.test';
const GOOGLE_TAGS = { gtmId: '', ga4Id: GA4_ID, adsId: '' };
const THIRD_PARTY_TAGS = { gtmId: '', ga4Id: GA4_ID, adsId: '', metaPixelId: '1234567890', clarityId: 'abc12345xy' };

const SENSITIVE_NAMES = [
  'token', 'reset_token', 'key', 'secure_key', 'id_customer', 'id_cart', 'id_order', 'id_order_return', 'id_module',
  'order_reference', 'email', 'passwd', 'password', 'back', 'discount_name', 'TOKEN', 't%6Fken',
  'token_cart', 'recover_cart', 'adtoken', 'id_employee', 'reference',
];

function pageAt(bootstrap, url, options = {}) {
  return loadStorefront({
    bootstrap,
    url,
    referrer: options.referrer,
    consent: options.consent,
    tags: Object.assign({}, GOOGLE_TAGS, options.tags),
    config: { cookieless: !!options.cookieless },
    beforeLoad: recordScriptRequestsInDataLayer,
  });
}

const ga4Config = (page) => page.dataLayer()
  .filter((e) => e.gtag && e.gtag[0] === 'config' && e.gtag[1] === GA4_ID)
  .map((e) => e.gtag[2] || {});

function grantedConfig(bootstrap, url, options = {}) {
  const page = pageAt(bootstrap, url, options);
  page.ready();
  page.grant(ANALYTICS_ONLY);
  const found = ga4Config(page);
  assert.equal(found.length, 1, 'precondition: the GA4 config runs once');
  return { page, config: found[0] };
}

const referrerPolicies = (page) => Array.from(page.document.head.querySelectorAll('meta[name="referrer"]')).map((m) => m.getAttribute('content'));
const hostsOf = (page) => page.injectedScripts().join(' ');

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  for (const name of SENSITIVE_NAMES) {
    test('U-A1 granted: the parameter ' + name + ' never reaches page_location' + label, () => {
      const { page, config } = grantedConfig(bootstrap, ORIGIN + '/p?' + name + '=SECRET&a=1');

      assert.equal(config.page_location, ORIGIN + '/p');
      assert.equal(JSON.stringify(page.dataLayer()).includes('SECRET'), false, 'the value is nowhere in the dataLayer');
    });
  }

  test('U-A2 password page: the query keeps only campaign tags, the fragment is gone' + label, () => {
    const url = ORIGIN + '/password-recovery?token=TKN-SECRET-1&id_customer=7&reset_token=RST-SECRET-1&utm_source=mail#x';
    const { page, config } = grantedConfig(bootstrap, url, { tags: { pageType: 'password' } });

    assert.equal(config.page_location, ORIGIN + '/password-recovery?utm_source=mail');
    const serialised = JSON.stringify(page.dataLayer());
    for (const secret of ['TKN-SECRET-1', 'RST-SECRET-1', 'id_customer']) { assert.equal(serialised.includes(secret), false, secret); }
  });

  test('U-A3 order confirmation: only the click parameter stays' + label, () => {
    const url = ORIGIN + '/index.php?controller=order-confirmation&id_cart=5&id_module=9&id_order=8&key=KEY-SECRET-1&gclid=G1';
    const { page, config } = grantedConfig(bootstrap, url, { tags: { pageType: 'order-confirmation' } });

    assert.equal(config.page_location, ORIGIN + '/index.php?gclid=G1');
    assert.equal(JSON.stringify(page.dataLayer()).includes('KEY-SECRET-1'), false);
  });

  test('U-A3 guest tracking: no query at all' + label, () => {
    const url = ORIGIN + '/guest-tracking?order_reference=ABCDEFGHI&email=jan%40example.com';
    const { page, config } = grantedConfig(bootstrap, url, { tags: { pageType: 'guest-tracking' } });

    assert.equal(config.page_location, ORIGIN + '/guest-tracking');
    assert.equal(JSON.stringify(page.dataLayer()).includes('ABCDEFGHI'), false);
  });

  test('U-A4 unknown page type with a denylisted parameter: no query' + label, () => {
    const { config } = grantedConfig(bootstrap, ORIGIN + '/module/pay/back?key=KEY-SECRET-2&status=ok', { tags: { pageType: 'module-pay-return' } });

    assert.equal(config.page_location, ORIGIN + '/module/pay/back');
  });

  test('U-A5 ordinary page: the address is passed on without its fragment' + label, () => {
    const url = ORIGIN + '/search?controller=search&s=boots&page=2';
    const { config } = grantedConfig(bootstrap, url + '#top');

    assert.equal(config.page_location, url, 'the fragment is dropped (S1 F2)');
  });

  test('U-A6 referrer: a denylisted parameter is removed, the rest stays' + label, () => {
    const { config } = grantedConfig(bootstrap, ORIGIN + '/p', { referrer: ORIGIN + '/password-recovery?token=TKN-SECRET-1&x=1' });

    assert.equal(config.page_referrer, ORIGIN + '/password-recovery?x=1');
  });

  test('U-A6 referrer without a query and a cross-origin referrer are unchanged' + label, () => {
    const plain = grantedConfig(bootstrap, ORIGIN + '/p', { referrer: ORIGIN + '/category' });
    const foreign = grantedConfig(bootstrap, ORIGIN + '/p', { referrer: 'https://other.example/' });

    assert.equal(plain.config.page_referrer, ORIGIN + '/category');
    assert.equal(foreign.config.page_referrer, 'https://other.example/');
  });

  for (const pageType of ['password', 'order-confirmation', 'guest-tracking']) {
    test('U-A7 ' + pageType + ': Meta and Clarity do not start with every category granted' + label, () => {
      const page = pageAt(bootstrap, ORIGIN + '/' + pageType + '?key=KEY-SECRET-1', { tags: Object.assign({ pageType }, THIRD_PARTY_TAGS) });
      page.ready();

      page.grant(ALL_CONSENT);

      assert.equal(hostsOf(page).includes('connect.facebook.net'), false, 'no Meta script');
      assert.equal(hostsOf(page).includes('clarity.ms'), false, 'no Clarity script');
      assert.equal(typeof page.window.fbq, 'undefined');
      assert.equal(typeof page.window.clarity, 'undefined');
    });
  }

  test('U-A8 product page: Meta and Clarity start (guard)' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/p?id_product=1', { tags: Object.assign({ pageType: 'product' }, THIRD_PARTY_TAGS) });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.equal(hostsOf(page).includes('connect.facebook.net'), true);
    assert.equal(hostsOf(page).includes('clarity.ms'), true);
  });

  test('U-A8 ordinary page with a denylisted parameter: Meta and Clarity do not start' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/p?token=T', { tags: Object.assign({ pageType: 'product' }, THIRD_PARTY_TAGS) });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.equal(hostsOf(page).includes('connect.facebook.net'), false);
    assert.equal(hostsOf(page).includes('clarity.ms'), false);
  });

  test('U-A9 cookieless allowlist is unchanged after a reject (guard)' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/p?x=1&gclid=G1&email=a@b.c', { cookieless: true });
    page.ready();

    page.grant(REJECT_ALL);

    const configs = ga4Config(page);
    assert.equal(configs.length, 1);
    assert.equal(configs[0].page_location, ORIGIN + '/p?gclid=G1');
  });
  test('U-A8 referrer carrying an order key: Meta and Clarity do not start (S1 F1)' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/p?id_product=1', {
      tags: Object.assign({ pageType: 'product' }, THIRD_PARTY_TAGS),
      referrer: ORIGIN + '/order-confirmation?id_order=8&key=KEY-SECRET-9',
    });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.equal(hostsOf(page).includes('connect.facebook.net'), false, 'no Meta script');
    assert.equal(hostsOf(page).includes('clarity.ms'), false, 'no Clarity script');
    assert.equal(typeof page.window.fbq, 'undefined');
    assert.equal(typeof page.window.clarity, 'undefined');
  });

  test('U-A8 referrer with only a campaign tag: Meta and Clarity start (guard, S1 F1)' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/p?id_product=1', {
      tags: Object.assign({ pageType: 'product' }, THIRD_PARTY_TAGS),
      referrer: ORIGIN + '/category?utm_source=mail',
    });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.equal(hostsOf(page).includes('connect.facebook.net'), true);
    assert.equal(hostsOf(page).includes('clarity.ms'), true);
  });
  test('F3 bare guest-tracking page: Meta and Clarity stay off because of the page type alone' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/guest-tracking', { tags: Object.assign({ pageType: 'guest-tracking' }, THIRD_PARTY_TAGS) });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.equal(hostsOf(page).includes('connect.facebook.net'), false);
    assert.equal(hostsOf(page).includes('clarity.ms'), false);
  });

  test('F3 returning visitor on a free-order confirmation: Meta and Clarity stay off because of the page type alone' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/order-confirmation?free_order=1', {
      tags: Object.assign({ pageType: 'order-confirmation' }, THIRD_PARTY_TAGS),
      consent: ALL_CONSENT,
    });
    page.ready();

    assert.equal(page.window.SCM_GCM.granted('ad_storage'), true, 'precondition: the stored choice is applied');
    assert.equal(hostsOf(page).includes('connect.facebook.net'), false);
    assert.equal(hostsOf(page).includes('clarity.ms'), false);
  });
  test('U-A6 referrer fragment is dropped (S1 F2)' + label, () => {
    const { config } = grantedConfig(bootstrap, ORIGIN + '/p', { referrer: ORIGIN + '/category?x=1#combination-secret' });

    assert.equal(config.page_referrer, ORIGIN + '/category?x=1');
  });
  for (const [name, url, pageType] of [
    ['password page', ORIGIN + '/password-recovery?token=TKN-SECRET-1', 'password'],
    ['order confirmation', ORIGIN + '/order-confirmation?id_order=8&key=KEY-SECRET-1', 'order-confirmation'],
    ['page with a denylisted query name', ORIGIN + '/p?id_product=1&email=jan%40example.com', 'product'],
  ]) {
    test('7.2 ' + name + ': one strict-origin referrer policy is added' + label, () => {
      const page = pageAt(bootstrap, url, { tags: { pageType } });
      page.ready();

      assert.deepEqual(referrerPolicies(page), ['strict-origin']);
    });
  }

  test('7.2 plain product page: no referrer policy is added (guard)' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/p?id_product=1', { tags: { pageType: 'product' } });
    page.ready();

    assert.deepEqual(referrerPolicies(page), []);
  });
  const BAD_CAMPAIGN_VALUES = [
    ['an e-mail address', 'jan%40example.pl'],
    ['a space', 'a%20b'],
    ['more than 64 characters', 'x'.repeat(65)],
    ['a character outside the safe set', 'caf%C3%A9'],
  ];
  for (const [what, value] of BAD_CAMPAIGN_VALUES) {
    test('privacy L1 cookieless: a utm value with ' + what + ' is dropped, a normal one stays' + label, () => {
      const page = pageAt(bootstrap, ORIGIN + '/produkt?utm_source=nl&utm_term=' + value + '&gclid=G1', { cookieless: true });
      page.ready();

      page.grant(REJECT_ALL);

      assert.equal(ga4Config(page)[0].page_location, ORIGIN + '/produkt?utm_source=nl&gclid=G1');
    });
  }

  test('privacy L1 cookieless: a 64 character value of the safe set is kept (guard)' + label, () => {
    const value = 'a-B_c.9'.repeat(9) + 'x';
    const page = pageAt(bootstrap, ORIGIN + '/produkt?utm_campaign=' + value, { cookieless: true });
    page.ready();

    page.grant(REJECT_ALL);

    assert.equal(value.length, 64);
    assert.equal(ga4Config(page)[0].page_location, ORIGIN + '/produkt?utm_campaign=' + value);
  });

  for (const encoded of ['jan%40example.pl', 'a@b']) {
    test('privacy L1 granted: a parameter whose value holds an at sign (' + encoded + ') leaves page_location, the others stay' + label, () => {
      const { page, config } = grantedConfig(bootstrap, ORIGIN + '/produkt?a=1&email_hash=' + encoded + '&b=2');

      assert.equal(config.page_location, ORIGIN + '/produkt?a=1&b=2');
      assert.equal(JSON.stringify(page.dataLayer()).includes('example.pl'), false);
      assert.equal(JSON.stringify(page.dataLayer()).includes('a@b'), false);
    });

    test('privacy L1 granted: the same rule applies to page_referrer (' + encoded + ')' + label, () => {
      const { config } = grantedConfig(bootstrap, ORIGIN + '/produkt', { referrer: ORIGIN + '/list?x=1&ref=' + encoded + '&y=2' });

      assert.equal(config.page_referrer, ORIGIN + '/list?x=1&y=2');
    });
  }
  const MALFORMED_OR_ENCODED_VALUES = [
    ['a malformed escape after an e-mail', 'a%40b.pl%zz'],
    ['a trailing percent sign', 'a%40b.pl%'],
    ['an undecodable sequence without an at sign', '%E0%A4%A'],
    ['a double-encoded at sign', 'a%2540b.pl'],
    ['an encoded fullwidth at sign', 'a%EF%BC%A0b.pl'],
    ['a raw fullwidth at sign', 'a\uFF20b.pl'],
  ];
  for (const [what, value] of MALFORMED_OR_ENCODED_VALUES) {
    test('privacy re-check F1 granted: ' + what + ' is dropped from page_location' + label, () => {
      const { page, config } = grantedConfig(bootstrap, ORIGIN + '/produkt?q=shoes&x=' + value + '&page=2');

      assert.equal(config.page_location, ORIGIN + '/produkt?q=shoes&page=2');
      assert.equal(JSON.stringify(page.dataLayer()).includes('b.pl'), false);
    });

    test('privacy re-check F1 granted: ' + what + ' is dropped from page_referrer' + label, () => {
      const { config } = grantedConfig(bootstrap, ORIGIN + '/produkt', { referrer: ORIGIN + '/list?q=shoes&x=' + value + '&page=2' });

      assert.equal(config.page_referrer, ORIGIN + '/list?q=shoes&page=2');
    });
  }

  test('privacy re-check F1 granted: ordinary parameters are unchanged (guard)' + label, () => {
    const { config } = grantedConfig(bootstrap, ORIGIN + '/produkt?q=shoes&page=2');

    assert.equal(config.page_location, ORIGIN + '/produkt?q=shoes&page=2');
  });
  for (const [path, redacted] of [
    ['/unsubscribe/jan@firma.pl', '/unsubscribe/redacted'],
    ['/newsletter/jan%40firma.pl/confirm', '/newsletter/redacted/confirm'],
    ['/category/boots-1', '/category/boots-1'],
  ]) {
    test('privacy re-check F2 granted: page_location path ' + path + ' becomes ' + redacted + label, () => {
      const { page, config } = grantedConfig(bootstrap, ORIGIN + path);

      assert.equal(config.page_location, ORIGIN + redacted);
      assert.equal(JSON.stringify(page.dataLayer()).includes('firma.pl'), false);
    });
  }

  test('privacy re-check F2 granted: an e-mail in the referrer path becomes redacted' + label, () => {
    const { config } = grantedConfig(bootstrap, ORIGIN + '/produkt', { referrer: 'https://ext.example/u/a%40b.pl/x' });

    assert.equal(config.page_referrer, 'https://ext.example/u/redacted/x');
  });
  const ADDRESS_PAIRS = [
    ['a bare encoded address', 'jan%40firma.pl'],
    ['an address as a parameter name', 'jan@firma.pl=1'],
    ['an encoded address as a parameter name', 'jan%40firma.pl=1'],
    ['a small commercial at sign (U+FE6B)', 'e=jan%EF%B9%ABfirma.pl'],
  ];
  for (const [what, pair] of ADDRESS_PAIRS) {
    test('privacy re-check 2 granted: ' + what + ' is dropped from page_location' + label, () => {
      const { page, config } = grantedConfig(bootstrap, ORIGIN + '/produkt?q=shoes&' + pair + '&page=2');

      assert.equal(config.page_location, ORIGIN + '/produkt?q=shoes&page=2');
      assert.equal(JSON.stringify(page.dataLayer()).includes('firma.pl'), false);
    });

    test('privacy re-check 2 granted: ' + what + ' is dropped from page_referrer' + label, () => {
      const { config } = grantedConfig(bootstrap, ORIGIN + '/produkt', { referrer: ORIGIN + '/list?q=shoes&' + pair + '&page=2' });

      assert.equal(config.page_referrer, ORIGIN + '/list?q=shoes&page=2');
    });
  }

  test('privacy re-check 2 granted: a bare parameter without an address stays (guard)' + label, () => {
    const { config } = grantedConfig(bootstrap, ORIGIN + '/produkt?q=shoes&print&page=2');

    assert.equal(config.page_location, ORIGIN + '/produkt?q=shoes&print&page=2');
  });
  for (const pageType of ['password', 'order-confirmation', 'guest-tracking']) {
    test('audit T-password: the page type alone (no query) keeps the third parties off and the policy in place: ' + pageType + label, () => {
      const page = pageAt(bootstrap, ORIGIN + '/' + pageType + '?utm_source=mail', { tags: Object.assign({ pageType }, THIRD_PARTY_TAGS) });
      page.ready();

      page.grant(ALL_CONSENT);

      assert.equal(hostsOf(page).includes('connect.facebook.net'), false);
      assert.equal(hostsOf(page).includes('clarity.ms'), false);
      assert.deepEqual(referrerPolicies(page), ['strict-origin']);
      assert.equal(ga4Config(page)[0].page_location, ORIGIN + '/' + pageType + '?utm_source=mail');
    });
  }

  test('audit R10: the referrer policy is the first child of head' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/password-recovery?token=TKN-SECRET-1', { tags: { pageType: 'password' } });
    page.ready();

    const first = page.document.head.firstElementChild;
    assert.equal(first.tagName, 'META');
    assert.equal(first.getAttribute('name'), 'referrer');
  });

  test('audit R14: a referrer that is not http or https is not passed on' + label, () => {
    const { config } = grantedConfig(bootstrap, ORIGIN + '/produkt', { referrer: 'android-app://com.example.mail/path?x=1' });

    assert.equal('page_referrer' in config, false);
  });

  for (const pair of ['id_order[]=1', 'token[]=x', 'ID_ORDER%5B%5D=1']) {
    test('audit R18: a bracketed denylisted name (' + pair + ') makes the page URL-secret' + label, () => {
      const { page, config } = grantedConfig(bootstrap, ORIGIN + '/produkt?' + pair + '&a=1', { tags: { pageType: 'product' } });

      assert.equal(config.page_location, ORIGIN + '/produkt');
      assert.equal(JSON.stringify(page.dataLayer()).includes('a=1'), false);
    });
  }

  test('audit R20: an undecodable utm value is dropped after a reject and does not break the config' + label, () => {
    const page = pageAt(bootstrap, ORIGIN + '/produkt?utm_source=%E0%A4%A&gclid=G1', { cookieless: true });
    page.ready();

    page.grant(REJECT_ALL);

    assert.equal(ga4Config(page)[0].page_location, ORIGIN + '/produkt?gclid=G1');
  });
  for (const [pageType, path, query] of [
    ['guest-tracking', '/guest-tracking/jan@firma.pl', '?order_reference=ABCDEFGHI'],
    ['order-confirmation', '/order-confirmation/jan%40firma.pl', '?id_order=8&key=KEY-SECRET-1&gclid=G1'],
  ]) {
    test('audit PA7: the page path is redacted on a URL-secret page too (' + pageType + ')' + label, () => {
      const { page, config } = grantedConfig(bootstrap, ORIGIN + path + query, { tags: { pageType } });

      assert.equal(config.page_location, ORIGIN + '/' + pageType + '/redacted' + (query.includes('gclid') ? '?gclid=G1' : ''));
      assert.equal(JSON.stringify(page.dataLayer()).includes('firma.pl'), false);
    });
  }
}
