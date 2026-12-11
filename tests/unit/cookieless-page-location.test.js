'use strict';

/**
 * Cookieless pings carry only the click parameters of the page address (change
 * fix-consent-gaps-and-cookieless-measurement, design.md L26, spec consent-gated-tag-loading).
 *
 * While a gtag configuration runs only because of the cookieless setting (its own signal is denied), the config
 * command carries page_location = origin + path + only gclid, gbraid, wbraid, dclid and utm_* (in the order of the
 * original address) and page_referrer = the referrer origin with a root path. Order keys and reset tokens in the
 * query must never reach the dataLayer. A configuration that is granted keeps today's bare config command.
 *
 * Contract reading: "every config command" after a reject covers the GA4 and the Ads config of the direct gtag
 * mode. With analytics granted and ads denied, only the Ads config is cookieless-only, so only it is rewritten.
 *
 * Red now: the config command is gtag('config', id) with no second argument. Green now (guards): granted
 * configurations without an override, setting off unchanged.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');
const { recordScriptRequestsInDataLayer } = require('./support/script-requests');

const GA4_ID = 'G-TEST123';
const ADS_ID = 'AW-1000000';
const REJECT_ALL = { 2: false, 3: false, 4: false, 5: false };
const ANALYTICS_ONLY = { 2: false, 3: true, 4: false, 5: false };
const TAGS = { gtmId: '', ga4Id: GA4_ID, adsId: ADS_ID };
const REFERRER = 'https://other.example/path?token=X';
const ORDER_URL = 'https://shop.test/index.php?controller=order-confirmation&id_order=9&key=SECRETKEY&gclid=ABC&utm_source=g&token=T';
const CLEAN_URL = 'https://shop.test/index.php?gclid=ABC&utm_source=g';
// Granted configs (harden-privacy-and-consent-register D1): the order-confirmation style address keeps only the click parameters, the referrer loses its token.
const GRANTED_URL = CLEAN_URL;
const GRANTED_REFERRER = 'https://other.example/path';

function pageAt(bootstrap, url, cookieless) {
  return loadStorefront({
    bootstrap, url, referrer: REFERRER, tags: TAGS, config: { cookieless }, beforeLoad: recordScriptRequestsInDataLayer,
  });
}

const configs = (page) => page.dataLayer().filter((e) => e.gtag && e.gtag[0] === 'config');

function rejectedConfigs(bootstrap, url) {
  const page = pageAt(bootstrap, url, true);
  page.ready();
  page.grant(REJECT_ALL);
  return { page, found: configs(page) };
}

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('L26 rejected: every config carries origin, path and only the click parameters' + label, () => {
    const { found } = rejectedConfigs(bootstrap, ORDER_URL);

    assert.deepEqual(found.map((e) => e.gtag[1]).sort(), [ADS_ID, GA4_ID].sort(), 'precondition: both configs run');
    for (const entry of found) {
      assert.equal(entry.gtag[2] && entry.gtag[2].page_location, CLEAN_URL, entry.gtag[1]);
    }
  });

  test('L26 rejected: page_referrer is the referrer origin only' + label, () => {
    const { found } = rejectedConfigs(bootstrap, ORDER_URL);

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const entry of found) {
      assert.equal(entry.gtag[2] && entry.gtag[2].page_referrer, 'https://other.example/', entry.gtag[1]);
    }
  });

  test('L26 rejected: no dataLayer entry contains the order key or a token' + label, () => {
    const { page, found } = rejectedConfigs(bootstrap, ORDER_URL);
    const serialised = JSON.stringify(page.dataLayer());

    assert.ok(found.length > 0, 'precondition: a config runs');
    assert.equal(serialised.includes('SECRETKEY'), false, 'order key');
    assert.equal(serialised.includes('token='), false, 'token parameter');
  });

  for (const param of ['gbraid', 'wbraid', 'dclid']) {
    test('L26 rejected: ' + param + ' is kept with the other click parameters' + label, () => {
      const url = 'https://shop.test/p?key=SECRETKEY&' + param + '=XYZ&utm_medium=cpc&q=1';
      const { found } = rejectedConfigs(bootstrap, url);

      assert.ok(found.length > 0, 'precondition: a config runs');
      for (const entry of found) {
        assert.equal(entry.gtag[2] && entry.gtag[2].page_location, 'https://shop.test/p?' + param + '=XYZ&utm_medium=cpc');
      }
    });
  }

  test('L26 guard: analytics granted, the GA4 config carries the sanitised address, not the click-only cookieless form' + label, () => {
    const page = pageAt(bootstrap, ORDER_URL, true);
    page.ready();
    page.grant(ANALYTICS_ONLY);
    const ga4 = configs(page).filter((e) => e.gtag[1] === GA4_ID);

    assert.equal(ga4.length, 1, 'precondition: GA4 is configured');
    assert.deepEqual(ga4[0].gtag, ['config', GA4_ID, { page_location: GRANTED_URL, page_referrer: GRANTED_REFERRER }]);
  });

  test('L26 guard: setting off, analytics granted, only the GA4 config, with the sanitised address' + label, () => {
    const page = pageAt(bootstrap, ORDER_URL, false);
    page.ready();
    page.grant(ANALYTICS_ONLY);

    assert.deepEqual(configs(page).map((e) => e.gtag), [['config', GA4_ID, { page_location: GRANTED_URL, page_referrer: GRANTED_REFERRER }]]);
  });

  test('L26 guard: setting off, reject, no config at all' + label, () => {
    const page = pageAt(bootstrap, ORDER_URL, false);
    page.ready();
    page.grant(REJECT_ALL);

    assert.deepEqual(configs(page), []);
  });
}

/**
 * L34 (reviewer of the L26 fix): the campaign tags are an exact list, not the utm_ prefix, and the bypass shapes of a
 * URL or referrer never reach a command. Green now (guards): the bypass cases. Red now: the exact-list cases, because
 * the prefix rule still keeps utm_email and utm_foo.
 */
const NINE_UTM = [
  'utm_source=a', 'utm_medium=b', 'utm_campaign=c', 'utm_term=d', 'utm_content=e', 'utm_id=f',
  'utm_source_platform=g', 'utm_creative_format=h', 'utm_marketing_tactic=i',
];

function rejectedAt(bootstrap, url, options = {}) {
  const page = loadStorefront({
    bootstrap,
    url,
    referrer: 'referrer' in options ? options.referrer : REFERRER,
    tags: Object.assign({}, TAGS, options.tags),
    config: { cookieless: true },
    beforeLoad: recordScriptRequestsInDataLayer,
  });
  page.ready();
  page.grant(REJECT_ALL);
  return { page, found: configs(page), text: JSON.stringify(page.dataLayer()) };
}

const locationsOf = (found) => found.map((e) => e.gtag[2] && e.gtag[2].page_location);

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('L34 rejected: utm_email and an invented utm_foo are dropped, utm_source kept' + label, () => {
    const { found, text } = rejectedAt(bootstrap, 'https://shop.test/p?utm_email=jan%40example.test&utm_foo=x&utm_source=g');

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const location of locationsOf(found)) { assert.equal(location, 'https://shop.test/p?utm_source=g'); }
    assert.equal(text.includes('jan'), false);
  });

  test('L34 rejected: the nine named campaign tags are all kept in their original order' + label, () => {
    const reversed = NINE_UTM.slice().reverse();
    const { found } = rejectedAt(bootstrap, 'https://shop.test/p?key=S&' + reversed.join('&'));

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const location of locationsOf(found)) { assert.equal(location, 'https://shop.test/p?' + reversed.join('&')); }
  });

  test('L34 bypass: gclid[]=K, a percent-encoded name, an upper-case name and a fragment are dropped' + label, () => {
    const url = 'https://shop.test/p?gclid[]=K&key=S&%67clid=Z&GCLID=U&utm_source=g#reset_token';
    const { found, text } = rejectedAt(bootstrap, url);

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const location of locationsOf(found)) { assert.equal(location, 'https://shop.test/p?utm_source=g'); }
    for (const secret of ['=K', '=Z', '=S', '=U', 'reset_token']) {
      assert.equal(text.includes(secret), false, secret);
    }
  });

  test('L34 bypass: credentials in the page address are dropped' + label, () => {
    const { found, text } = rejectedAt(bootstrap, 'https://u:p@shop.test/p?gclid=A');

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const location of locationsOf(found)) { assert.equal(location, 'https://shop.test/p?gclid=A'); }
    assert.equal(text.includes('u:p'), false);
  });

  test('L34 bypass: a javascript: referrer gives no page_referrer' + label, () => {
    const { found, text } = rejectedAt(bootstrap, 'https://shop.test/p?gclid=A', { referrer: 'javascript:alert(1)' });

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const entry of found) { assert.equal(entry.gtag[2] && entry.gtag[2].page_referrer, undefined); }
    assert.equal(text.includes('javascript'), false);
  });

  test('L34 bypass: a referrer with credentials and a port keeps only scheme, host and port' + label, () => {
    const { found, text } = rejectedAt(bootstrap, 'https://shop.test/p?gclid=A', { referrer: 'https://u:p@other.example:8443/x?t=1' });

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const entry of found) { assert.equal(entry.gtag[2] && entry.gtag[2].page_referrer, 'https://other.example:8443/'); }
    assert.equal(text.includes('u:p'), false);
  });

  test('L34 bypass: an empty referrer gives no page_referrer' + label, () => {
    const { found } = rejectedAt(bootstrap, 'https://shop.test/p?gclid=A', { referrer: '' });

    assert.ok(found.length > 0, 'precondition: a config runs');
    for (const entry of found) { assert.equal(entry.gtag[2] && entry.gtag[2].page_referrer, undefined); }
  });

  test('L34 bypass: adsForceDirect beside a GTM id still cleans the Ads config' + label, () => {
    const { found, text } = rejectedAt(bootstrap, 'https://shop.test/p?key=S&gclid=A', {
      tags: { gtmId: 'GTM-TEST1', ga4Id: '', adsForceDirect: true },
    });
    const ads = found.filter((e) => e.gtag[1] === ADS_ID);

    assert.equal(ads.length, 1, 'precondition: the Ads config runs');
    assert.equal(ads[0].gtag[2] && ads[0].gtag[2].page_location, 'https://shop.test/p?gclid=A');
    assert.equal(text.includes('jan'), false);
    assert.equal(text.includes('key=S'), false);
  });
}
