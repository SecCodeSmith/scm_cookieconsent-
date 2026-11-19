'use strict';

/**
 * Scenarios of specs/clarity-integration/spec.md that are observable in the
 * browser, run against the readable source and the minified template copy.
 * Interface: contract.md section 1 (SCM_GCM.clarity, step order 1-5).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');

const CLARITY_ID = 'abc12345xy';
const CLARITY_SRC = 'https://www.clarity.ms/tag/' + CLARITY_ID;
const ANALYTICS = { 3: true };
const MARKETING = { 4: true };
const ANALYTICS_AND_MARKETING = { 3: true, 4: true };

function clarityScripts(page) {
  return page.injectedScripts().filter((src) => src.includes('clarity.ms'));
}

function clarityPage(bootstrap, opts = {}) {
  return loadStorefront(Object.assign({}, opts, {
    bootstrap,
    tags: Object.assign({ clarityId: CLARITY_ID }, opts.tags),
  }));
}

function installClarityRecorder(window) {
  const recorder = function () { (recorder.q = recorder.q || []).push(arguments); };
  window.clarity = recorder;
}

for (const bootstrap of ['source', 'minified']) {
  const scenario = (name, fn) => test(name + ' [' + bootstrap + ']', fn);

  scenario('First visit, no choice yet', () => {
    const page = clarityPage(bootstrap);
    page.ready();
    page.clock.tick(5000);

    assert.deepEqual(clarityScripts(page), []);
    assert.deepEqual(page.clarityCalls(), []);
    assert.equal(page.window.clarity, undefined);
  });

  scenario('Only marketing granted', () => {
    const page = clarityPage(bootstrap);
    page.ready();
    page.grant(MARKETING);

    assert.deepEqual(clarityScripts(page), []);
    assert.deepEqual(page.clarityCalls(), []);
  });

  scenario('Analytics granted in the banner', () => {
    const page = clarityPage(bootstrap, { tags: { pageType: 'category' } });
    page.ready();
    page.grant(ANALYTICS);

    assert.deepEqual(page.clarityCalls(), [
      ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }],
      ['set', 'page_type', 'category'],
    ]);
    assert.deepEqual(clarityScripts(page), [CLARITY_SRC]);
    const script = page.document.querySelector('script[src="' + CLARITY_SRC + '"]');
    assert.equal(script.async, true);
    assert.equal(
      page.document.querySelectorAll('script')[0],
      script,
      'the Clarity script is inserted before the first script'
    );

    page.grant(ANALYTICS);
    assert.deepEqual(clarityScripts(page), [CLARITY_SRC], 'loaded once');
  });

  scenario('Returning visitor', () => {
    const page = clarityPage(bootstrap, { consent: ANALYTICS_AND_MARKETING });
    page.ready();

    assert.deepEqual(page.clarityCalls(), [
      ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'granted' }],
      ['set', 'page_type', 'index'],
    ]);
    assert.deepEqual(clarityScripts(page), [CLARITY_SRC]);
  });

  scenario('Marketing changed later', () => {
    const page = clarityPage(bootstrap, { consent: ANALYTICS });
    page.ready();
    page.grant(ANALYTICS_AND_MARKETING);

    assert.deepEqual(page.clarityCalls(), [
      ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }],
      ['set', 'page_type', 'index'],
      ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'granted' }],
    ]);
    assert.deepEqual(clarityScripts(page), [CLARITY_SRC]);
  });

  scenario('Withdrawal on the page', () => {
    // Expectation changed from ['consent', false] to ['stop']: Clarity restarts
    // cookieless tracking after a denied consent (clarity-js data/metadata.ts,
    // leader-verified; contract section 1 updated in commit e4fbee9).
    const page = clarityPage(bootstrap, { consent: ANALYTICS });
    page.ready();
    page.document.cookie = '_clck=abc; path=/';
    page.document.cookie = '_clsk=def; path=/';
    const before = page.clarityCalls().length;
    page.grant({});

    const afterWithdrawal = page.clarityCalls().slice(before);
    assert.deepEqual(afterWithdrawal, [['stop']]);
    const all = page.clarityCalls();
    assert.equal(all.some((c) => c[0] === 'consent'), false, 'no consent call');
    assert.equal(
      all.some((c) => c[0] === 'consentv2' && c[1].analytics_Storage === 'denied'),
      false,
      'no consentv2 denied'
    );
    assert.equal(page.document.cookie.includes('_clck'), false, '_clck removed');
    assert.equal(page.document.cookie.includes('_clsk'), false, '_clsk removed');

    page.window.SCM_GCM.clarity('rage_click', true);
    assert.equal(page.clarityCalls().length, all.length, 'later calls are no-ops');
  });

  scenario('Withdrawal with a Google tag on the page', () => {
    const sequence = [];
    const page = loadStorefront({
      bootstrap,
      consent: ANALYTICS,
      tags: { clarityId: CLARITY_ID, gtmId: '', ga4Id: 'G-TEST1' },
      beforeLoad(window) {
        const layer = window.eval('[]');
        const push = layer.push.bind(layer);
        layer.push = function (entry) {
          const args = Array.from(entry);
          if (args[0] === 'consent' && args[1] === 'update') { sequence.push('gtag consent update'); }
          return push(entry);
        };
        window.dataLayer = layer;
        const recorder = function () {
          if (arguments[0] === 'stop') { sequence.push('clarity stop'); }
          (recorder.q = recorder.q || []).push(arguments);
        };
        window.clarity = recorder;
      },
    });
    page.ready();
    sequence.length = 0;
    page.grant({});

    assert.deepEqual(sequence, ['clarity stop', 'gtag consent update']);
  });

  scenario('Withdrawal before the tag has loaded', () => {
    const page = clarityPage(bootstrap);
    page.ready();
    page.grant(ANALYTICS);
    page.grant({});

    const calls = page.clarityCalls();
    assert.deepEqual(calls[calls.length - 1], ['stop']);
    assert.equal(calls.filter((c) => c[0] === 'stop').length, 1);
  });

  scenario('Re-grant on the same page after a withdrawal', () => {
    const page = clarityPage(bootstrap, { consent: ANALYTICS, tags: { pageType: 'cart' } });
    page.ready();
    page.grant({});
    const stopIndex = page.clarityCalls().length;
    page.grant(ANALYTICS);

    assert.deepEqual(page.clarityCalls().slice(stopIndex), [
      ['start'],
      ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }],
      ['set', 'page_type', 'cart'],
    ]);
    assert.deepEqual(clarityScripts(page), [CLARITY_SRC], 'no second script');
    page.window.SCM_GCM.clarity('dead_click', false);
    assert.deepEqual(page.clarityCalls().pop(), ['event', 'dead_click']);
  });

  scenario('Next page after withdrawal', () => {
    const page = clarityPage(bootstrap, { consent: {} });
    page.ready();

    assert.deepEqual(clarityScripts(page), []);
    assert.deepEqual(page.clarityCalls(), []);
  });

  scenario('Checkout page', () => {
    let maskWhenClarityRequested = 'never requested';
    const page = clarityPage(bootstrap, {
      consent: ANALYTICS,
      pageName: 'checkout',
      tags: { clarityMask: true, pageType: 'order' },
      beforeLoad(window) {
        const head = window.document.head;
        const insertBefore = head.insertBefore.bind(head);
        head.insertBefore = (node, reference) => {
          if (String(node.src).includes('clarity.ms/tag/')) {
            maskWhenClarityRequested = window.document.documentElement.getAttribute('data-clarity-mask');
          }
          return insertBefore(node, reference);
        };
      },
    });
    page.ready();

    assert.equal(page.document.documentElement.getAttribute('data-clarity-mask'), 'true');
    assert.equal(maskWhenClarityRequested, 'true', 'attribute set before the Clarity tag is requested');
  });

  scenario('Category page', () => {
    const page = clarityPage(bootstrap, {
      consent: ANALYTICS,
      pageName: 'category',
      tags: { clarityMask: false, pageType: 'category' },
    });
    page.ready();

    assert.equal(page.document.documentElement.hasAttribute('data-clarity-mask'), false);
    assert.deepEqual(clarityScripts(page), [CLARITY_SRC]);
  });

  scenario('Logged-in customer', () => {
    const page = clarityPage(bootstrap, {
      consent: ANALYTICS_AND_MARKETING,
      pageName: 'my-account',
      tags: { pageType: 'my-account' },
      prestashop: { customer: { id: 7, email: 'customer@example.test', is_logged: true } },
    });
    page.ready();
    page.window.SCM_GCM.clarity('form_error', true);

    const calls = page.clarityCalls();
    assert.ok(calls.length > 0, 'Clarity is running');
    assert.equal(calls.some((c) => c[0] === 'identify'), false);
    assert.deepEqual(calls.filter((c) => c[0] === 'set'), [['set', 'page_type', 'my-account']]);
    assert.equal(JSON.stringify(calls).includes('customer@example.test'), false);
  });

  scenario('Rage click with Clarity running', () => {
    const page = clarityPage(bootstrap, { consent: ANALYTICS });
    page.ready();
    page.window.SCM_GCM.clarity('rage_click', true);

    const calls = page.clarityCalls();
    assert.deepEqual(calls.slice(-2), [['event', 'rage_click'], ['upgrade', 'rage_click']]);
  });

  scenario('Mirrored event without prioritising sends no upgrade', () => {
    const page = clarityPage(bootstrap, { consent: ANALYTICS });
    page.ready();
    page.window.SCM_GCM.clarity('generate_lead', false);

    const calls = page.clarityCalls();
    assert.deepEqual(calls[calls.length - 1], ['event', 'generate_lead']);
    assert.equal(calls.some((c) => c[0] === 'upgrade'), false);
  });

  scenario('Clarity not loaded', () => {
    const page = clarityPage(bootstrap);
    page.ready();

    assert.equal(typeof page.window.SCM_GCM.clarity, 'function');
    page.window.SCM_GCM.clarity('form_error', true);
    assert.deepEqual(page.clarityCalls(), []);
    assert.equal(page.window.clarity, undefined);
  });

  scenario('Clarity in the GTM container: instance already on window', () => {
    const page = clarityPage(bootstrap, { beforeLoad: installClarityRecorder });
    page.ready();
    page.grant(ANALYTICS);

    assert.deepEqual(clarityScripts(page), [], 'no second Clarity script');
    assert.deepEqual(page.clarityCalls()[0], ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }]);
  });

  scenario('Clarity in the GTM container: tag script already in the document', () => {
    const existing = 'https://www.clarity.ms/tag/otherproj1';
    const page = clarityPage(bootstrap, { html: '<script src="' + existing + '"></script>' });
    page.ready();
    page.grant(ANALYTICS);

    assert.deepEqual(clarityScripts(page), [existing], 'only the existing tag is on the page');
    assert.deepEqual(page.clarityCalls()[0], ['consentv2', { analytics_Storage: 'granted', ad_Storage: 'denied' }]);
  });

  scenario('Empty Clarity ID', () => {
    const page = loadStorefront({ bootstrap, tags: { clarityId: '' }, consent: ANALYTICS_AND_MARKETING });
    page.ready();
    page.grant(ANALYTICS_AND_MARKETING);

    assert.deepEqual(clarityScripts(page), []);
    assert.deepEqual(page.clarityCalls(), []);
    assert.equal(page.window.clarity, undefined);
  });

  const withLeftoverCookies = (window) => {
    window.document.cookie = '_clck=abc; path=/';
    window.document.cookie = '_clsk=def; path=/';
  };
  const clarityCookiesPresent = (page) => /_cl(c|s)k=/.test(page.document.cookie);

  scenario('Leftover Clarity cookies with consent denied: no stored consent', () => {
    const page = clarityPage(bootstrap, { beforeLoad: withLeftoverCookies });
    page.ready();

    assert.equal(clarityCookiesPresent(page), false, '_clck and _clsk removed');
    assert.deepEqual(page.clarityCalls(), []);
    assert.deepEqual(clarityScripts(page), []);
  });

  scenario('Leftover Clarity cookies with consent denied: stored consent without analytics', () => {
    const page = clarityPage(bootstrap, { consent: MARKETING, beforeLoad: withLeftoverCookies });
    page.ready();

    assert.equal(clarityCookiesPresent(page), false, '_clck and _clsk removed');
    assert.deepEqual(page.clarityCalls(), []);
    assert.deepEqual(clarityScripts(page), []);
  });

  scenario('Leftover Clarity cookies deleted by update() with analytics denied', () => {
    const page = clarityPage(bootstrap);
    page.ready();
    withLeftoverCookies(page.window);
    page.grant({});

    assert.equal(clarityCookiesPresent(page), false, '_clck and _clsk removed');
    assert.deepEqual(page.clarityCalls(), [], 'Clarity never loaded, no call');
    assert.deepEqual(clarityScripts(page), []);
  });

  scenario('Clarity cookies are left alone when the integration is off', () => {
    const page = loadStorefront({ bootstrap, tags: { clarityId: '' }, beforeLoad: withLeftoverCookies });
    page.ready();
    page.grant({});

    assert.match(page.document.cookie, /_clck=abc/);
    assert.match(page.document.cookie, /_clsk=def/);
  });
}
