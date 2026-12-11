'use strict';

/**
 * Cookieless measurement after a choice (change fix-consent-gaps-and-cookieless-measurement, D6, specs
 * consent-gated-tag-loading and google-tag-integration). The setting arrives as SCM_GCM_DATA.config.cookieless (the same
 * object that already carries enabled, signals, waitMs, adsRedaction, urlPassthrough, securityGranted; PHP adds the
 * key next to them) and defaults to false.
 *
 * Under test: the head bootstrap through its public surface (dataLayer, requested scripts, SCM_GCM.*, document.cookie,
 * Clarity and Meta stubs), source and minified copy. Conversions after a reject are in
 * ads-conversion-consent-withdrawal.test.js; Clarity shopping steps in clarity-diagnostics.test.js.
 *
 * Contract reading: with the setting on, "valid choice" is a stored or just-made choice that passes the validity rule
 * (D1); a store that is stale or incomplete is no choice. The stub Google tag never writes a cookie, so the cookie
 * assertions pin that the module itself writes none.
 *
 * Green now (guards, must stay green): everything before a choice, the setting off, Consent Mode disabled, Meta and
 * Clarity, the partial choice that only grants analytics. Red now: every case that needs the tag after a reject.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');
const { loadBanner } = require('./support/banner-page');
const { recordScriptRequestsInDataLayer } = require('./support/script-requests');
const { CONSENT_VALIDITY_CASES } = require('./fixtures/consent-validity-cases');

const GA4_ID = 'G-TEST123';
const ADS_ID = 'AW-1000000';
const GTAG_SRC = 'https://www.googletagmanager.com/gtag/js?id=' + GA4_ID;
const GOOGLE_HOSTS = ['googletagmanager.com', 'google-analytics.com'];
const GTM_SRC = 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST1';
const CLARITY_ID = 'abc12345xy';
const REJECT_ALL = { 2: false, 3: false, 4: false, 5: false };
// L17: with the setting on, a stored reject counts only when the banner stamped it while the setting was on.
const STAMPED_REJECT = Object.assign({}, REJECT_ALL, { __cl: 1 });
const ANALYTICS_ONLY = { 2: false, 3: true, 4: false, 5: false };
const ACCEPT_ALL = { 2: true, 3: true, 4: true, 5: true };
const GOOGLE_COOKIE = /(?:^|;\s*)(_ga|_ga_[^=]*|_gid|_gcl_au|_gcl_aw|_gcl_dc)=/;
const SIGNALS_WITHOUT_SECURITY = [
  'ad_storage', 'ad_user_data', 'ad_personalization', 'analytics_storage', 'functionality_storage', 'personalization_storage',
];

const DIRECT_TAGS = {
  gtmId: '', ga4Id: GA4_ID, adsId: ADS_ID, adsConversionLabel: 'LABEL1', metaPixelId: '1234567890', clarityId: CLARITY_ID,
};
const GTM_TAGS = Object.assign({}, DIRECT_TAGS, { gtmId: 'GTM-TEST1', ga4Id: '' });

function cookielessPage(bootstrap, opts = {}) {
  return loadStorefront(Object.assign({}, opts, {
    bootstrap,
    tags: Object.assign({}, DIRECT_TAGS, opts.tags),
    config: Object.assign({ cookieless: true }, opts.config),
    beforeLoad: recordScriptRequestsInDataLayer,
  }));
}

const gtagCommands = (page) => page.dataLayer().filter((e) => e.gtag);
const commandsNamed = (page, name, second) => gtagCommands(page)
  .filter((e) => e.gtag[0] === name && (second === undefined || e.gtag[1] === second));
const indexOfEntry = (page, predicate) => page.dataLayer().findIndex(predicate);
const isScriptRequest = (src) => (e) => e.scriptRequested === src;
const isConsentUpdate = (e) => !!e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === 'update';
const isConfig = (id) => (e) => !!e.gtag && e.gtag[0] === 'config' && e.gtag[1] === id;
const isEventCommand = (name) => (e) => !!e.gtag && e.gtag[0] === 'event' && e.gtag[1] === name;
const requestedScripts = (page) => page.dataLayer().filter((e) => e.scriptRequested).map((e) => e.scriptRequested);

function assertEverySignalDenied(update) {
  for (const signal of SIGNALS_WITHOUT_SECURITY) {
    assert.equal(update[signal], 'denied', signal);
  }
}

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  for (const cookieless of [true, false]) {
    const setting = ' (setting ' + (cookieless ? 'on' : 'off') + ')';

    test('No choice: no request, no cookie, no event in the dataLayer' + setting + label, () => {
      const page = cookielessPage(bootstrap, { config: { cookieless } });
      page.window.SCM_GCM.track('view_item', { items: [] });
      page.window.SCM_GCM.purchase({ transaction_id: 'REF1', value: 1, currency: 'EUR', items: [] }, 'scm_purchase_REF1');
      page.ready();
      page.clock.tick(5000);

      assert.equal(page.window.SCM_GCM.config.cookieless, cookieless, 'precondition: the setting reached the bootstrap');
      assert.deepEqual(page.injectedScripts(), [], 'no script of any host');
      assert.deepEqual(commandsNamed(page, 'config'), []);
      assert.deepEqual(commandsNamed(page, 'js'), []);
      assert.deepEqual(commandsNamed(page, 'event'), []);
      assert.equal(commandsNamed(page, 'consent', 'default').length, 1, 'the default is still recorded');
      assert.equal(GOOGLE_COOKIE.test(page.document.cookie), false);
      assert.equal(page.window.SCM_GCM.ready, false);
      assert.deepEqual(page.clarityCalls(), []);
    });

    test('No choice, GTM mode: the container is not requested' + setting + label, () => {
      const page = cookielessPage(bootstrap, { tags: GTM_TAGS, config: { cookieless } });
      page.ready();

      assert.deepEqual(page.injectedScripts(), []);
      assert.equal(page.window.SCM_GCM.mode.ecommerce, 'none');
    });
  }

  test('Setting off, visitor rejects: nothing is requested, no config, the queued event is dropped' + label, () => {
    const page = cookielessPage(bootstrap, { config: { cookieless: false } });
    page.window.SCM_GCM.track('view_item', { items: [] });
    page.ready();

    page.grant(REJECT_ALL);
    page.window.SCM_GCM.track('add_to_cart', { items: [] });

    assert.deepEqual(page.injectedScripts(), []);
    assert.deepEqual(commandsNamed(page, 'config'), []);
    assert.deepEqual(commandsNamed(page, 'event'), []);
    assert.equal(page.window.SCM_GCM.ready, false);
    assert.equal(GOOGLE_COOKIE.test(page.document.cookie), false);
  });

  test('Consent Mode disabled with the setting on: no tag after any choice' + label, () => {
    const page = cookielessPage(bootstrap, { config: { enabled: false } });
    page.ready();

    page.grant(REJECT_ALL);

    assert.deepEqual(page.injectedScripts(), []);
    assert.deepEqual(commandsNamed(page, 'config'), []);
  });

  for (const stale of CONSENT_VALIDITY_CASES.filter((c) => !c.valid && c.store !== null)) {
    test('Stale store with the setting on loads nothing, as a first visit: ' + stale.name + label, () => {
      const page = cookielessPage(bootstrap, {
        now: stale.now, rawConsent: stale.store, config: { expiryDays: stale.expiryDays }, categories: stale.categories,
      });
      page.ready();

      assert.equal(page.window.SCM_GCM.stored, null);
      assert.deepEqual(page.injectedScripts(), []);
      assert.deepEqual(commandsNamed(page, 'config'), []);
      assert.deepEqual(commandsNamed(page, 'consent', 'update'), []);
    });
  }

  test('Reject on the choice page: tag requested once, update all denied, config per id, no cookie' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();

    page.grant(REJECT_ALL);

    assert.deepEqual(requestedScripts(page), [GTAG_SRC], 'gtag.js requested exactly once, nothing else');
    const updates = commandsNamed(page, 'consent', 'update');
    assert.equal(updates.length, 1);
    assertEverySignalDenied(updates[0].gtag[2]);
    assert.equal(commandsNamed(page, 'config', GA4_ID).length, 1);
    assert.equal(commandsNamed(page, 'config', ADS_ID).length, 1);
    assert.equal(commandsNamed(page, 'js').length, 1);
    assert.equal(GOOGLE_COOKIE.test(page.document.cookie), false, 'the module writes no Google cookie');
    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtag');
  });

  test('Reject on the choice page: tag request, then consent update, then js and config (D2 order)' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();

    page.grant(REJECT_ALL);

    const at = {
      script: indexOfEntry(page, isScriptRequest(GTAG_SRC)),
      update: indexOfEntry(page, isConsentUpdate),
      js: indexOfEntry(page, (e) => !!e.gtag && e.gtag[0] === 'js'),
      ga4: indexOfEntry(page, isConfig(GA4_ID)),
      ads: indexOfEntry(page, isConfig(ADS_ID)),
      scmUpdate: indexOfEntry(page, (e) => e.event === 'scm_consent_update'),
    };
    assert.ok(at.script > -1 && at.script < at.update, 'script before the update: ' + JSON.stringify(at));
    assert.ok(at.update < at.js && at.js < at.ga4 && at.ga4 < at.ads, 'update, js, config GA4, config Ads: ' + JSON.stringify(at));
    assert.ok(at.ads < at.scmUpdate, 'scm_consent_update after the tag commands: ' + JSON.stringify(at));
  });

  test('Reject repeated: the tag is not requested again and no config is doubled' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();

    page.grant(REJECT_ALL);
    page.grant(REJECT_ALL);

    assert.deepEqual(requestedScripts(page), [GTAG_SRC]);
    assert.equal(commandsNamed(page, 'config', GA4_ID).length, 1);
    assert.equal(commandsNamed(page, 'config', ADS_ID).length, 1);
  });

  test('Partial choice, analytics only: analytics granted, advertising denied, both configs, one script' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();

    page.grant(ANALYTICS_ONLY);

    const update = commandsNamed(page, 'consent', 'update')[0].gtag[2];
    assert.equal(update.analytics_storage, 'granted');
    for (const signal of ['ad_storage', 'ad_user_data', 'ad_personalization']) {
      assert.equal(update[signal], 'denied', signal);
    }
    assert.deepEqual(requestedScripts(page).filter((src) => src.includes('gtag/js')), [GTAG_SRC]);
    assert.equal(commandsNamed(page, 'config', ADS_ID).length, 1, 'Ads configured under the denied advertising state');
    assert.equal(GOOGLE_COOKIE.test(page.document.cookie), false);
  });

  test('Accept all with the setting on loads the same tag once, as in basic mode' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();

    page.grant(ACCEPT_ALL);

    assert.deepEqual(requestedScripts(page).filter((src) => src.includes('gtag/js')), [GTAG_SRC]);
    assert.equal(commandsNamed(page, 'config', GA4_ID).length, 1);
    assert.equal(commandsNamed(page, 'config', ADS_ID).length, 1);
  });

  test('Later page from a stored reject: the tag loads without a click, every signal denied, no cookie' + label, () => {
    const page = cookielessPage(bootstrap, { consent: STAMPED_REJECT });
    page.window.SCM_GCM.track('view_item', { items: [{ item_id: '1' }] });
    page.ready();

    assert.deepEqual(requestedScripts(page), [GTAG_SRC]);
    assert.equal(commandsNamed(page, 'config', GA4_ID).length, 1);
    assert.equal(commandsNamed(page, 'config', ADS_ID).length, 1);
    const updates = commandsNamed(page, 'consent', 'update');
    assert.equal(updates.length, 1, 'the head pushes the stored choice as an update');
    assertEverySignalDenied(updates[0].gtag[2]);
    assertEverySignalDenied(commandsNamed(page, 'consent', 'default')[0].gtag[2]);
    assert.equal(commandsNamed(page, 'event', 'view_item').length, 1, 'the page event is delivered');
    assert.equal(GOOGLE_COOKIE.test(page.document.cookie), false);
  });

  test('Pending events after a reject: delivered once, in order, after the update that denies everything' + label, () => {
    const page = cookielessPage(bootstrap);
    page.window.SCM_GCM.track('view_item', { items: [{ item_id: '1' }] });
    page.window.SCM_GCM.event('select_content', { content_type: 'banner', content_id: 'b1' });
    page.ready();
    assert.equal(commandsNamed(page, 'event').length, 0, 'precondition: nothing is delivered before the choice');

    page.grant(REJECT_ALL);

    const at = {
      update: indexOfEntry(page, isConsentUpdate),
      view: indexOfEntry(page, isEventCommand('view_item')),
      selectContent: indexOfEntry(page, isEventCommand('select_content')),
    };
    assert.ok(at.update > -1 && at.update < at.view && at.view < at.selectContent, JSON.stringify(at));
    assert.equal(commandsNamed(page, 'event', 'view_item').length, 1);
    assert.equal(commandsNamed(page, 'event', 'select_content').length, 1);
    assert.equal(page.window.SCM_GCM.ready, true);
  });

  test('Events raised after a reject are delivered under the denied state' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();
    page.grant(REJECT_ALL);

    page.window.SCM_GCM.track('add_to_cart', { items: [{ item_id: '1' }] });

    assert.equal(commandsNamed(page, 'event', 'add_to_cart').length, 1);
    assert.equal(page.window.SCM_GCM.granted('analytics_storage'), false);
  });

  test('Withdrawal on the page: the denied update precedes the next event, which is delivered denied' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();
    page.grant(ACCEPT_ALL);

    page.grant(REJECT_ALL);
    page.window.SCM_GCM.event('select_content', { content_type: 'banner', content_id: 'after' });

    const updates = commandsNamed(page, 'consent', 'update');
    assert.equal(updates.length, 2);
    assertEverySignalDenied(updates[1].gtag[2]);
    const lastUpdateAt = page.dataLayer().map(isConsentUpdate).lastIndexOf(true);
    const eventAt = indexOfEntry(page, isEventCommand('select_content'));
    assert.ok(eventAt > lastUpdateAt, 'the event comes after the denying update');
    assert.equal(commandsNamed(page, 'event', 'select_content').length, 1);
    const googleRequests = requestedScripts(page).filter((src) => GOOGLE_HOSTS.some((host) => src.includes(host)));
    assert.deepEqual(googleRequests, [GTAG_SRC], 'no second Google request');
  });

  test('Reject with the setting on: no Meta Pixel and no Clarity, no fbq or Clarity call' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();

    page.grant(REJECT_ALL);
    page.window.SCM_GCM.clarity('view_item', false);

    const hosts = page.injectedScripts().join(' ');
    assert.equal(hosts.includes('connect.facebook.net'), false);
    assert.equal(hosts.includes('clarity.ms'), false);
    assert.equal(typeof page.window.fbq, 'undefined');
    assert.deepEqual(page.clarityCalls(), []);
  });

  test('Stored reject on a later page with the setting on: Meta and Clarity stay unloaded' + label, () => {
    const page = cookielessPage(bootstrap, { consent: REJECT_ALL });
    page.ready();

    const hosts = page.injectedScripts().join(' ');
    assert.equal(hosts.includes('connect.facebook.net'), false);
    assert.equal(hosts.includes('clarity.ms'), false);
    assert.equal(typeof page.window.fbq, 'undefined');
    assert.deepEqual(page.clarityCalls(), []);
  });

  test('Analytics only with the setting on: Clarity runs on its own category, Meta stays unloaded' + label, () => {
    const page = cookielessPage(bootstrap);
    page.ready();

    page.grant(ANALYTICS_ONLY);

    const hosts = page.injectedScripts().join(' ');
    assert.equal(hosts.includes('clarity.ms'), true);
    assert.equal(hosts.includes('connect.facebook.net'), false);
  });

  test('GTM mode, reject with the setting on: the container loads once, the denying update precedes the first event' + label, () => {
    const page = cookielessPage(bootstrap, { tags: GTM_TAGS });
    page.window.SCM_GCM.track('view_item', { items: [{ item_id: '1' }] });
    page.ready();

    page.grant(REJECT_ALL);

    assert.deepEqual(requestedScripts(page), [GTM_SRC], 'gtm.js once, no gtag.js');
    const updateAt = indexOfEntry(page, isConsentUpdate);
    const eventAt = indexOfEntry(page, (e) => e.event === 'view_item');
    assert.ok(updateAt > -1 && updateAt < eventAt, 'update ' + updateAt + ', event ' + eventAt);
    assertEverySignalDenied(commandsNamed(page, 'consent', 'update')[0].gtag[2]);
    assert.ok(indexOfEntry(page, (e) => e.ecommerce === null) > -1, 'the existing ecommerce reset and event pair');
    assert.equal(page.window.SCM_GCM.mode.ecommerce, 'gtm');
    assert.equal(GOOGLE_COOKIE.test(page.document.cookie), false);
  });

  test('GTM mode, stored reject on a later page with the setting on: the container loads' + label, () => {
    const page = cookielessPage(bootstrap, { tags: GTM_TAGS, consent: STAMPED_REJECT });
    page.ready();

    assert.deepEqual(requestedScripts(page), [GTM_SRC]);
  });

  for (const cookieless of [true, false]) {
    test('Ads data redaction is pushed only with the setting off (setting ' + (cookieless ? 'on' : 'off') + ')' + label, () => {
      const page = cookielessPage(bootstrap, { config: { cookieless, adsRedaction: true, urlPassthrough: true } });
      page.ready();
      page.grant(REJECT_ALL);

      assert.equal(commandsNamed(page, 'set', 'ads_data_redaction').length, cookieless ? 0 : 1);
      assert.equal(commandsNamed(page, 'set', 'url_passthrough').length, 1, 'url_passthrough is unchanged');
    });
  }

  test('Withdrawal removes the Google cookies of the withdrawn categories (banner script, setting on)' + label, () => {
    const categories = [
      { id: 1, required: true, signals: ['security_storage'], cookieNames: [] },
      { id: 2, required: false, signals: ['functionality_storage'], cookieNames: [] },
      { id: 3, required: false, signals: ['analytics_storage'], cookieNames: ['_ga', '_ga_*', '_gid'] },
      { id: 4, required: false, signals: ['ad_storage', 'ad_user_data', 'ad_personalization'], cookieNames: ['_gcl_au', '_gcl_aw', '_gcl_dc'] },
      { id: 5, required: false, signals: ['personalization_storage'], cookieNames: [] },
    ];
    const page = loadBanner({
      bootstrap,
      categories,
      tags: DIRECT_TAGS,
      config: { cookieless: true },
      consent: ACCEPT_ALL,
      beforeLoad(window) {
        ['_ga=GA1.1.1', '_ga_ABC123=GS1.1.1', '_gid=GA1.1.2', '_gcl_au=1.1.3', '_gcl_aw=GCL.1', '_gcl_dc=GCL.2']
          .forEach((cookie) => { window.document.cookie = cookie + '; path=/'; });
      },
    });
    assert.equal(GOOGLE_COOKIE.test(page.document.cookie), true, 'precondition: the Google cookies exist');

    page.window.SCM_Consent.reopen();
    page.click('scm-btn-reject-all');

    assert.equal(GOOGLE_COOKIE.test(page.document.cookie), false, page.document.cookie);
  });
}
