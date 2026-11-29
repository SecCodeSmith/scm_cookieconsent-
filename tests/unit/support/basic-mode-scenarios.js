'use strict';

/**
 * The scenarios of the Consent Mode "basic" golden (fixtures/basic-mode-golden.json). Shared by the generator
 * (fixtures/make-basic-mode-golden.js, run against the unchanged 2.3.0 bootstrap) and by basic-mode-golden.test.js.
 *
 * Every scenario raises the same events before and after the choice, so the record shows what is delivered, what is
 * dropped and which scripts are requested. Dates and timestamps are normalised; the fake clock makes the rest stable.
 */

const { loadStorefront } = require('./load');

const REJECT_ALL = { 2: false, 3: false, 4: false, 5: false };
const ANALYTICS_ONLY = { 2: false, 3: true, 4: false, 5: false };
const ACCEPT_ALL = { 2: true, 3: true, 4: true, 5: true };

const DIRECT_TAGS = {
  gtmId: '', ga4Id: 'G-TEST123', adsId: 'AW-1000000', adsConversionLabel: 'LABEL1', adsCheckoutLabel: 'CHECKOUT1',
  adsPaidLabel: 'PAID1', metaPixelId: '1234567890', clarityId: 'abc12345xy',
};
const GTM_TAGS = Object.assign({}, DIRECT_TAGS, { gtmId: 'GTM-TEST1', ga4Id: '' });

const SCENARIOS = {
  'no choice': { stored: null, choices: [] },
  reject: { stored: null, choices: [REJECT_ALL] },
  'partial, analytics only': { stored: null, choices: [ANALYTICS_ONLY] },
  accept: { stored: null, choices: [ACCEPT_ALL] },
  'returning reject (stored)': { stored: REJECT_ALL, choices: [] },
  'withdrawal on the same page (accept, then reject)': { stored: null, choices: [ACCEPT_ALL, REJECT_ALL] },
};
const MODES = { direct: DIRECT_TAGS, gtm: GTM_TAGS };

const PURCHASE = { transaction_id: 'REF1', value: 10, currency: 'EUR', items: [{ item_id: '1' }] };
const PAID = { value: 10, currency: 'EUR', transaction_id: 'REF1' };
const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

function normalise(value, key) {
  if (key === 'gtm.start') { return '<ms>'; }
  if (typeof value === 'string' && ISO_DATE.test(value)) { return '<date>'; }
  if (Array.isArray(value)) { return value.map((item) => normalise(item)); }
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, normalise(v, k)]));
  }
  return value;
}

function raiseEvents(page, suffix) {
  const gcm = page.window.SCM_GCM;
  gcm.track('view_item_' + suffix, { items: [{ item_id: '1' }] });
  gcm.event('search_' + suffix, { search_term: 'x' });
  gcm.track('begin_checkout', { currency: 'EUR', value: 10, items: [] }, 'scm_begin_' + (suffix === 'before' ? 41 : 42));
  gcm.purchase(Object.assign({}, PURCHASE, { transaction_id: 'REF-' + suffix }), 'scm_purchase_' + suffix);
}

function runScenario(bootstrap, tags, scenario) {
  const page = loadStorefront({
    bootstrap, tags, config: { cookieless: false }, consent: scenario.stored || undefined,
  });
  raiseEvents(page, 'before');
  page.ready();
  scenario.choices.forEach((store) => page.grant(store));
  raiseEvents(page, 'after');
  const paidConversionSent = page.window.SCM_GCM.paidConversion(PAID);

  return normalise({
    dataLayer: page.dataLayer(),
    scripts: page.injectedScripts(),
    clarityCalls: page.clarityCalls(),
    metaPixelLoaded: typeof page.window.fbq === 'function',
    modes: JSON.parse(JSON.stringify(page.window.SCM_GCM.mode)),
    ready: page.window.SCM_GCM.ready,
    paidConversionSent,
  });
}

function runAllBasicModeScenarios(bootstrap) {
  const record = {};
  Object.entries(MODES).forEach(([mode, tags]) => {
    Object.entries(SCENARIOS).forEach(([name, scenario]) => {
      record[mode + ' / ' + name] = runScenario(bootstrap, tags, scenario);
    });
  });
  return record;
}

module.exports = { runAllBasicModeScenarios };
