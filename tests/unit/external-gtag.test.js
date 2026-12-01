'use strict';

/**
 * Reuse of an external gtag.js (change fix-consent-gaps-and-cookieless-measurement, D3, spec google-tag-integration).
 * Another module already prints <script src="https://www.googletagmanager.com/gtag/js?id=G-X"> on the page and no GTM
 * container is configured: the module pushes only `config` for its ids, never requests gtag.js again and never
 * pushes `js`, sets mode.ecommerce to 'gtag' and sends events as gtag commands. `adsForceDirect` goes through the same
 * path, so it never requests a second gtag.js either.
 *
 * Green now (guards): combinations with an own or external GTM container, the plain own-gtag path, no choice.
 * Red now: every case that needs the module to adopt the external gtag.js (mode stays 'none', GTM-shaped events, and
 * adsForceDirect requests a second gtag.js).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');
const { recordScriptRequestsInDataLayer } = require('./support/script-requests');

const GA4_ID = 'G-TEST123';
const ADS_ID = 'AW-1000000';
const EXTERNAL_GTAG = '<script src="https://www.googletagmanager.com/gtag/js?id=G-EXTERNAL1"></script>';
const EXTERNAL_GTM = '<script src="https://www.googletagmanager.com/gtm.js?id=GTM-OTHER"></script>';
const ANALYTICS_ONLY = { 3: true };
const ALL_CONSENT = { 3: true, 4: true };
const REJECT_ALL = {};

const DIRECT_TAGS = { gtmId: '', ga4Id: GA4_ID, adsId: ADS_ID, adsConversionLabel: 'LABEL1' };
const ADS_ONLY_TAGS = { gtmId: '', ga4Id: '', adsId: ADS_ID, adsConversionLabel: 'LABEL1', adsForceDirect: true };
const OWN_GTM_TAGS = { gtmId: 'GTM-TEST1', ga4Id: '', adsId: ADS_ID, adsConversionLabel: 'LABEL1' };
const OWN_GTM_FORCE_DIRECT_TAGS = Object.assign({}, OWN_GTM_TAGS, { adsForceDirect: true });
const PURCHASE = { transaction_id: 'REF1', value: 10, currency: 'EUR', items: [{ item_id: '1' }] };

function pageWith(bootstrap, opts) {
  return loadStorefront(Object.assign({}, opts, { bootstrap, beforeLoad: recordScriptRequestsInDataLayer }));
}

const requestedByModule = (page) => page.dataLayer().filter((e) => e.scriptRequested).map((e) => e.scriptRequested);
const gtagLibraryRequests = (page) => requestedByModule(page).filter((src) => src.includes('gtag/js'));
const commands = (page, name, second) => page.dataLayer()
  .filter((e) => e.gtag && e.gtag[0] === name && (second === undefined || e.gtag[1] === second));
const gtmShaped = (page, name) => page.dataLayer().filter((e) => e.event === name);

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('External gtag.js, analytics granted: mode is gtag, config pushed, no js, no second request' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS });
    page.ready();

    page.grant(ANALYTICS_ONLY);

    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtag');
    assert.equal(commands(page, 'config', GA4_ID).length, 1);
    assert.equal(commands(page, 'js').length, 0, 'the other module already started the library');
    assert.deepEqual(requestedByModule(page), [], 'no script added');
    assert.equal(page.injectedScripts().filter((src) => src.includes('gtag/js')).length, 1, 'still the one external script');
  });

  test('External gtag.js: events are gtag commands, not GTM-shaped objects' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS });
    page.window.SCM_GCM.track('view_item', { items: [{ item_id: '1' }] });
    page.ready();

    page.grant(ANALYTICS_ONLY);
    page.window.SCM_GCM.track('add_to_cart', { items: [{ item_id: '2' }] });

    assert.equal(commands(page, 'event', 'view_item').length, 1, 'the queued event');
    assert.equal(commands(page, 'event', 'add_to_cart').length, 1, 'a later event');
    assert.deepEqual(gtmShaped(page, 'view_item'), []);
    assert.deepEqual(gtmShaped(page, 'add_to_cart'), []);
  });

  test('External gtag.js, returning visitor with analytics: config and events without a click' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS, consent: ANALYTICS_ONLY });
    page.window.SCM_GCM.track('view_item', { items: [] });
    page.ready();

    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtag');
    assert.equal(commands(page, 'config', GA4_ID).length, 1);
    assert.equal(commands(page, 'event', 'view_item').length, 1);
    assert.deepEqual(requestedByModule(page), []);
  });

  test('External gtag.js, everything granted: Ads configured, conversion sent once, no request' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);
    page.window.SCM_GCM.purchase(PURCHASE, 'scm_purchase_REF1');

    assert.equal(commands(page, 'config', ADS_ID).length, 1);
    assert.equal(page.window.SCM_GCM.mode.ads, 'gtag');
    assert.equal(commands(page, 'event', 'purchase').length, 1);
    assert.equal(commands(page, 'event', 'conversion').length, 1);
    assert.deepEqual(requestedByModule(page), []);
  });

  test('External gtag.js, marketing granted later: only the Ads config is added' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS });
    page.ready();
    page.grant(ANALYTICS_ONLY);

    page.grant(ALL_CONSENT);

    assert.equal(commands(page, 'config', GA4_ID).length, 1);
    assert.equal(commands(page, 'config', ADS_ID).length, 1);
    assert.deepEqual(requestedByModule(page), []);
    assert.equal(commands(page, 'js').length, 0);
  });

  test('External gtag.js, no choice: nothing is pushed or requested' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS });
    page.ready();

    assert.deepEqual(requestedByModule(page), []);
    assert.deepEqual(commands(page, 'config'), []);
    assert.deepEqual(commands(page, 'js'), []);
    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'none');
  });

  test('External gtag.js and adsForceDirect, Ads id only: no second gtag.js, Ads configured' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: ADS_ONLY_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.deepEqual(gtagLibraryRequests(page), [], 'no second gtag.js');
    assert.equal(commands(page, 'config', ADS_ID).length, 1);
    assert.equal(commands(page, 'js').length, 0);
    assert.equal(page.window.SCM_GCM.mode.ads, 'gtag');
  });

  test('External gtag.js, own GTM id and adsForceDirect: the container loads, gtag.js is not requested again' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: OWN_GTM_FORCE_DIRECT_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.deepEqual(gtagLibraryRequests(page), [], 'no second gtag.js');
    assert.equal(requestedByModule(page).filter((src) => src.includes('gtm.js')).length, 1, 'own container once');
    assert.equal(commands(page, 'config', ADS_ID).length, 1);
  });

  test('External gtag.js with the cookieless setting on: a reject configures the ids and requests nothing' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: DIRECT_TAGS, config: { cookieless: true } });
    page.ready();

    page.grant(REJECT_ALL);

    assert.deepEqual(requestedByModule(page), []);
    assert.equal(commands(page, 'js').length, 0);
    assert.equal(commands(page, 'config', GA4_ID).length, 1);
    assert.equal(commands(page, 'config', ADS_ID).length, 1);
    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtag');
  });

  test('Own GTM and an external gtag.js: gtm.js once, no gtag.js request' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTAG, tags: OWN_GTM_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.deepEqual(requestedByModule(page), ['https://www.googletagmanager.com/gtm.js?id=GTM-TEST1']);
    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtm');
  });

  test('Own GTM id and an external container on the page: no second gtm.js and no gtag.js' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTM, tags: OWN_GTM_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.deepEqual(requestedByModule(page).filter((src) => src.includes('gtm.js')), [], 'no second container');
    assert.deepEqual(gtagLibraryRequests(page), [], 'no gtag.js');
    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtm');
  });

  test('External container and an external gtag.js together: the module requests neither' + label, () => {
    const page = pageWith(bootstrap, { html: EXTERNAL_GTM + EXTERNAL_GTAG, tags: DIRECT_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.deepEqual(requestedByModule(page), []);
  });

  test('No external script: the module requests gtag.js once and pushes js once (unchanged)' + label, () => {
    const page = pageWith(bootstrap, { tags: DIRECT_TAGS });
    page.ready();

    page.grant(ALL_CONSENT);

    assert.deepEqual(gtagLibraryRequests(page), ['https://www.googletagmanager.com/gtag/js?id=' + GA4_ID]);
    assert.equal(commands(page, 'js').length, 1);
    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtag');
  });
}
