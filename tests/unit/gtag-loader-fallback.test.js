'use strict';

/**
 * gtag.js loader fallback (change fix-gtag-loader-fallback, spec google-tag-integration, contract-tests.md U1-U9 and the
 * review and red-team regressions U10-U14). The module requests gtag.js for the first configured id only. When that request
 * fails, the other configured id (queued on the same page) never gets a library, so its config and conversions die. The
 * fix: on the "error" event of the library script, request gtag.js again with the next configured id, each id at most once,
 * only while that id's own consent holds (analytics_storage for GA4, ad_storage for Ads, or cookieless measurement after
 * a choice), and warn once per failed id (console.warn text naming scm_cookieconsent and the id).
 *
 * jsdom never fetches an injected script: page.failScript(substring) dispatches "error" on it; page.warnings() lists the
 * console.warn messages of the page (pageWith sets expectWarnings, so they are recorded and not printed). Ids are placeholders.
 *
 * Behaviour, red before the fix: U1, U3, U4, U9 (a second request), U2, U8 (a warning).
 * Guards, green before the fix: U5 (healthy load), U6 (external gtag.js), U7 (GTM configured).
 * Regressions of the fix itself: U10 (full withdrawal, review L1), U11 and U12 (one signal withdrawn, red team R-1),
 * U13 and U14 (cookieless measurement after a reject or before a choice, owner decision 2026-11-29).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');
const { recordScriptRequestsInDataLayer } = require('./support/script-requests');

const GA4_ID = 'G-DEAD000';
const ADS_ID = 'AW-1000000';
const EXTERNAL_GTAG = '<script src="https://www.googletagmanager.com/gtag/js?id=G-EXTERNAL1"></script>';
const ANALYTICS_ONLY = { 3: true };
const ALL_CONSENT = { 3: true, 4: true };

const DIRECT_TAGS = { gtmId: '', ga4Id: GA4_ID, adsId: ADS_ID, adsConversionLabel: 'LABEL1' };
const GA4_ONLY_TAGS = { gtmId: '', ga4Id: GA4_ID, adsId: '' };
const ADS_ONLY_TAGS = { gtmId: '', ga4Id: '', adsId: ADS_ID, adsConversionLabel: 'LABEL1', adsForceDirect: true };
const OWN_GTM_TAGS = { gtmId: 'GTM-TEST1', ga4Id: '', adsId: ADS_ID, adsConversionLabel: 'LABEL1' };
const PURCHASE = { transaction_id: 'REF1', value: 10, currency: 'EUR', items: [{ item_id: '1' }] };

function pageWith(bootstrap, opts) {
  return loadStorefront(Object.assign({ expectWarnings: true }, opts, { bootstrap, beforeLoad: recordScriptRequestsInDataLayer }));
}

const requestedByModule = (page) => page.dataLayer().filter((e) => e.scriptRequested).map((e) => e.scriptRequested);
const gtagRequests = (page) => requestedByModule(page).filter((src) => src.includes('gtag/js'));
const idsOf = (requests) => requests.map((src) => new URL(src).searchParams.get('id'));
const commands = (page, name, second) => page.dataLayer()
  .filter((e) => e.gtag && e.gtag[0] === name && (second === undefined || e.gtag[1] === second));
const warningsFor = (page, id) => page.warnings().filter((w) => w.includes(id));

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('U1 GA4 library fails, both granted: the Ads id gets its library, nothing is pushed twice' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);
    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID], 'control: the first request is for the GA4 id');

    page.failScript('id=' + GA4_ID);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID, ADS_ID], 'the library is requested again with the Ads id');
    assert.equal(commands(page, 'js').length, 1);
    assert.equal(commands(page, 'config', GA4_ID).length, 1);
    assert.equal(commands(page, 'config', ADS_ID).length, 1);
    page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_REF1');
    const conversions = commands(page, 'event', 'conversion');
    assert.equal(conversions.length, 1, 'the conversion is sent once');
    assert.equal(conversions[0].gtag[2].send_to, ADS_ID + '/LABEL1');
  });

  test('U2 Only the GA4 id is configured and its library fails: no retry, one warning' + label, () => {
    const page = pageWith(bootstrap, { tags: GA4_ONLY_TAGS });
    page.ready();
    page.grant(ANALYTICS_ONLY);

    page.failScript('id=' + GA4_ID);

    assert.equal(gtagRequests(page).length, 1, 'nothing else to request');
    assert.equal(page.warnings().length, 1);
    assert.ok(page.warnings()[0].includes('scm_cookieconsent'), 'names the module');
    assert.ok(page.warnings()[0].includes(GA4_ID), 'names the failed id');
  });

  test('U3 Analytics first, Ads granted later, GA4 library failed: the Ads id is requested once' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();
    page.grant(ANALYTICS_ONLY);
    page.failScript('id=' + GA4_ID);

    page.grant(ALL_CONSENT);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID, ADS_ID]);
    assert.equal(commands(page, 'js').length, 1);
    assert.equal(commands(page, 'config', ADS_ID).length, 1);
  });

  test('U4 Both libraries fail: each id is requested once and warned once' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);
    page.failScript('id=' + GA4_ID);
    page.failScript('id=' + ADS_ID);

    page.grant(ALL_CONSENT);
    page.failScript('id=' + GA4_ID);
    page.failScript('id=' + ADS_ID);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID, ADS_ID], 'never the same id twice');
    assert.equal(warningsFor(page, GA4_ID).length, 1);
    assert.equal(warningsFor(page, ADS_ID).length, 1);
    assert.equal(page.warnings().length, 2);
  });

  test('U5 Healthy load (guard): one request, no warning, js then configs in order' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID]);
    assert.deepEqual(page.warnings(), []);
    const order = page.dataLayer()
      .filter((e) => e.gtag && (e.gtag[0] === 'js' || e.gtag[0] === 'config'))
      .map((e) => e.gtag.slice(0, 2).join(':'));
    assert.equal(order.filter((c) => c.startsWith('js')).length, 1);
    assert.deepEqual(order.filter((c) => c.startsWith('config')).sort(), ['config:' + ADS_ID, 'config:' + GA4_ID].sort());
    assert.ok(order.indexOf('config:' + GA4_ID) < order.indexOf('config:' + ADS_ID), 'GA4 config before Ads config');
  });

  test('U6 External gtag.js (guard): its failure is not the module\'s business' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);

    page.failScript('id=G-EXTERNAL1');

    assert.deepEqual(requestedByModule(page), []);
    assert.deepEqual(page.warnings(), []);
  });

  test('U7 GTM configured (guard): a failed container is not retried as gtag.js' + label, () => {
    const page = pageWith(bootstrap, { tags: OWN_GTM_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);
    assert.equal(requestedByModule(page).filter((src) => src.includes('gtm.js')).length, 1, 'control: container requested');

    page.failScript('gtm.js');

    assert.equal(requestedByModule(page).filter((src) => src.includes('gtm.js')).length, 1);
    assert.deepEqual(gtagRequests(page), []);
    assert.deepEqual(page.warnings(), []);
  });

  test('U8 Ads-only direct tag fails: no second request, one warning' + label, () => {
    const page = pageWith(bootstrap, { tags: ADS_ONLY_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);
    assert.deepEqual(idsOf(gtagRequests(page)), [ADS_ID], 'control: the Ads id is requested');

    page.failScript('id=' + ADS_ID);

    assert.equal(gtagRequests(page).length, 1);
    assert.equal(warningsFor(page, ADS_ID).length, 1);
    assert.equal(page.warnings().length, 1);
  });

  test('U9 The failure handler is single-shot: a repeated error requests the next id once' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);

    page.failScript('id=' + GA4_ID);
    page.failScript('id=' + GA4_ID);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID, ADS_ID]);
    assert.equal(warningsFor(page, GA4_ID).length, 1);
  });

  test('U10 A library refused after a full withdrawal requests no fallback, only a warning (review L1)' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);
    page.grant({});

    page.failScript('id=' + GA4_ID);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID], 'no request for the Ads id after the withdrawal');
    assert.equal(warningsFor(page, GA4_ID).length, 1);
    assert.equal(page.warnings().length, 1);
  });

  test('U11 Advertising withdrawn, analytics kept, GA4 library fails: the Ads library is not requested (red team R-1)' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);
    page.grant(ANALYTICS_ONLY);

    page.failScript('id=' + GA4_ID);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID], 'no request for the Ads id without advertising consent');
    assert.equal(warningsFor(page, GA4_ID).length, 1);
    assert.equal(page.warnings().length, 1);
  });

  test('U12 Analytics withdrawn, advertising kept, GA4 library fails: the Ads library is requested once (guard)' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();
    page.grant(ALL_CONSENT);
    page.grant({ 4: true });

    page.failScript('id=' + GA4_ID);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID, ADS_ID]);
  });
  test('U13 Cookieless on, reject-all made, GA4 library fails: the Ads library is requested once with denied signals' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS, config: { cookieless: true } });
    page.ready();
    page.grant({});
    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID], 'control: the GA4 library is requested after the choice');

    page.failScript('id=' + GA4_ID);

    assert.deepEqual(idsOf(gtagRequests(page)), [GA4_ID, ADS_ID]);
  });

  test('U14 Cookieless on, no choice made: no gtag.js is requested at all (guard)' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS, config: { cookieless: true } });
    page.ready();

    assert.deepEqual(gtagRequests(page), []);
    assert.deepEqual(page.warnings(), []);
  });
  test('audit G11: the fallback id is URL-encoded in the request' + label, () => {
    const page = pageWith(bootstrap, { tags: Object.assign({}, DIRECT_TAGS, { adsId: 'AW-1&x=1' }) });
    page.ready();
    page.grant(ALL_CONSENT);

    page.failScript('id=' + GA4_ID);

    const requests = gtagRequests(page);
    assert.equal(requests.length, 2);
    assert.ok(requests[1].endsWith('id=AW-1%26x%3D1'), requests[1]);
  });
}
