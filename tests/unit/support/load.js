'use strict';

/**
 * loadStorefront(opts): builds a jsdom storefront page and evaluates the
 * module's front-office scripts in it, as contract.md section 0 describes.
 *
 * Additive option beyond the contract (test-only): opts.beforeLoad(window),
 * called after the globals are set and before the bootstrap runs, so a test
 * can pre-install e.g. window.clarity.
 *
 * Time: the page gets a fake clock (setTimeout, clearTimeout, Date). Nothing
 * runs until clock.tick(ms). opts.now (ISO string) sets where the clock starts.
 *
 * Stored choice (change fix-consent-gaps-and-cookieless-measurement, D1): the bootstrap only trusts a
 * complete store, one with an explicit value for every optional category. opts.consent keeps its meaning
 * "these categories are on": every optional category it does not name is written as off, so a test that says
 * { 3: true } still means "analytics only" under the validity rule. opts.rawConsent is written exactly as
 * given (any JSON value) for the tests of the validity rule itself.
 *
 * opts.referrer sets document.referrer.
 */

const fs = require('node:fs');
const path = require('node:path');
const { JSDOM, VirtualConsole } = require('jsdom');

const MODULE_ROOT = path.resolve(__dirname, '..', '..', '..');
const JS_DIR = path.join(MODULE_ROOT, 'views', 'js');
const BOOTSTRAP_SOURCE = path.join(JS_DIR, 'src', 'gcm_bootstrap.src.js');
const BOOTSTRAP_TEMPLATE = path.join(MODULE_ROOT, 'views', 'templates', 'hook', 'gcm_bootstrap.tpl');

const CLOCK_START = Date.UTC(2026, 0, 1, 12, 0, 0);

const DEFAULT_TAGS = {
  gtmId: 'GTM-TEST1',
  ga4Id: '',
  adsId: '',
  metaPixelId: '',
  adsConversionLabel: '',
  adsCheckoutLabel: '',
  adsForceDirect: false,
  clarityId: '',
  clarityMask: false,
  pageType: 'index',
};

const DEFAULT_CONFIG = {
  enabled: true,
  signals: [
    'ad_storage', 'ad_user_data', 'ad_personalization',
    'analytics_storage', 'functionality_storage',
    'personalization_storage', 'security_storage',
  ],
  waitMs: 500,
  urlPassthrough: true,
  adsRedaction: true,
  securityGranted: true,
  region: [],
  expiryDays: 365,
  cookieless: false,
};

// Mirrors getDefaultCategoryData() + buildJsCategories() in scm_cookieconsent.php.
const DEFAULT_CATEGORIES = [
  { id: 1, required: true, signals: ['security_storage'], cookieNames: [] },
  { id: 2, required: false, signals: ['functionality_storage'], cookieNames: [] },
  { id: 3, required: false, signals: ['analytics_storage'], cookieNames: [] },
  { id: 4, required: false, signals: ['ad_storage', 'ad_user_data', 'ad_personalization'], cookieNames: [] },
  { id: 5, required: false, signals: ['personalization_storage'], cookieNames: [] },
];

const DEFAULT_EC = {
  currency: 'USD',
  pageEvent: null,
  list: null,
  coupon: '',
  shipping: null,
  userEvent: null,
  search: '',
  pageType: '',
  posted: false,
  pageErrors: null,
  searchEmpty: false,
  unavailable: null,
  leads: [],
};

function extractMinifiedBootstrap() {
  const tpl = fs.readFileSync(BOOTSTRAP_TEMPLATE, 'utf8');
  const start = tpl.indexOf('{literal}');
  const end = tpl.indexOf('{/literal}');
  if (start === -1 || end === -1) {
    throw new Error('gcm_bootstrap.tpl has no {literal} block');
  }
  return tpl.slice(start + '{literal}'.length, end);
}

function readBootstrap(kind) {
  if (kind === 'minified') { return extractMinifiedBootstrap(); }
  if (kind === 'source') { return fs.readFileSync(BOOTSTRAP_SOURCE, 'utf8'); }
  throw new Error('opts.bootstrap must be "source" or "minified", got ' + kind);
}

function createClock(startMs) {
  let now = startMs;
  let nextId = 1;
  const timers = new Map();

  return {
    now() { return now; },
    setTimeout(fn, ms) {
      const id = nextId++;
      timers.set(id, { at: now + Math.max(0, Number(ms) || 0), fn, id });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    tick(ms) {
      const target = now + ms;
      for (;;) {
        let due = null;
        for (const t of timers.values()) {
          if (t.at <= target && (due === null || t.at < due.at || (t.at === due.at && t.id < due.id))) {
            due = t;
          }
        }
        if (due === null) { break; }
        timers.delete(due.id);
        now = Math.max(now, due.at);
        due.fn();
      }
      now = target;
    },
  };
}

function installFakeTime(window, clock) {
  window.setTimeout = (fn, ms) => clock.setTimeout(fn, ms);
  window.clearTimeout = (id) => clock.clearTimeout(id);
  window.Date = window.eval(
    '(function (now) {' +
    '  var Real = Date;' +
    '  function Fake() {' +
    '    if (!(this instanceof Fake)) { return new Real(now()).toString(); }' +
    '    if (arguments.length === 0) { return new Real(now()); }' +
    '    return new (Function.prototype.bind.apply(Real, [null].concat([].slice.call(arguments))))();' +
    '  }' +
    '  Fake.prototype = Real.prototype;' +
    '  Fake.now = now; Fake.UTC = Real.UTC; Fake.parse = Real.parse;' +
    '  return Fake;' +
    '})'
  )(() => clock.now());
}

function installPrestashop(window, opts) {
  const listeners = {};
  const prestashop = {
    page: { page_name: opts.pageName },
    currency: { iso_code: 'USD' },
    cart: { products: [] },
    on(name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
    emit(name, payload) { (listeners[name] || []).slice().forEach((fn) => fn(payload)); },
  };
  Object.assign(prestashop, opts.prestashop || {});
  window.prestashop = prestashop;
}

function setWindowJson(window, name, value) {
  window[name] = window.JSON.parse(JSON.stringify(value));
}

function normaliseEntry(entry) {
  const isArguments = Object.prototype.toString.call(entry) === '[object Arguments]';
  return JSON.parse(JSON.stringify(isArguments ? { gtag: Array.from(entry) } : entry));
}

function completeStore(consent, categories) {
  const store = Object.assign({}, consent);
  categories.filter((cat) => !cat.required).forEach((cat) => {
    if (!(cat.id in store)) { store[cat.id] = false; }
  });
  return store;
}

function consentCookieValue(opts, categories) {
  if ('rawConsent' in opts) { return JSON.stringify(opts.rawConsent); }
  if (opts.consent) { return JSON.stringify(completeStore(opts.consent, categories)); }
  return null;
}

// A click on a link or a form submit makes jsdom report 'Not implemented: navigation'. The behaviour under test never needs
// the navigation, so only that exact message is dropped; every other jsdom error still reaches the console.
const NAVIGATION_NOT_IMPLEMENTED = /^Not implemented: navigation/;

function quietNavigationConsole() {
  const virtualConsole = new VirtualConsole().forwardTo(console, { jsdomErrors: 'none' });
  virtualConsole.on('jsdomError', (error) => {
    if (NAVIGATION_NOT_IMPLEMENTED.test(error.message)) { return; }
    console.error(error.type === 'unhandled-exception' ? error.cause.stack : error.message);
  });
  return virtualConsole;
}

function loadStorefront(opts = {}) {
  const bootstrapKind = opts.bootstrap || 'source';
  const tags = Object.assign({}, DEFAULT_TAGS, opts.tags);
  const config = Object.assign({}, DEFAULT_CONFIG, opts.config);
  const categories = opts.categories || DEFAULT_CATEGORIES;
  const ec = Object.assign({}, DEFAULT_EC, opts.ec);
  const clock = createClock(opts.now ? Date.parse(opts.now) : CLOCK_START);

  const dom = new JSDOM(
    '<!doctype html><html><head><script data-scm-gcm="bootstrap"></script></head><body>' +
    (opts.html || '') + '</body></html>',
    { url: opts.url || 'https://shop.test/', referrer: opts.referrer || undefined, runScripts: 'outside-only', virtualConsole: quietNavigationConsole() }
  );
  const { window } = dom;
  const { document } = window;

  // jsdom fires its own DOMContentLoaded asynchronously. Only ready() may
  // dispatch it, so the test controls when page events run.
  let readyState = 'loading';
  Object.defineProperty(document, 'readyState', { get: () => readyState, configurable: true });
  document.addEventListener('DOMContentLoaded', (event) => {
    if (!event.scmManual) { event.stopImmediatePropagation(); }
  }, true);

  installFakeTime(window, clock);
  installPrestashop(window, opts);
  setWindowJson(window, 'SCM_GCM_DATA', { config, categories, tags });
  setWindowJson(window, 'SCM_EC', ec);
  if (opts.testHooks) { window.__SCM_TEST__ = {}; }
  const consentCookie = consentCookieValue(opts, categories);
  if (consentCookie !== null) {
    document.cookie = 'scm_consent=' + encodeURIComponent(consentCookie) + '; path=/';
  }
  const warned = [];
  // Recorded always; forwarded to the real console unless the test expects warnings, so an unexpected one stays visible.
  const forwardWarn = window.console.warn.bind(window.console);
  window.console.warn = (...args) => {
    warned.push(args.join(' '));
    if (!opts.expectWarnings) { forwardWarn(...args); }
  };
  if (typeof opts.beforeLoad === 'function') { opts.beforeLoad(window); }

  window.eval(readBootstrap(bootstrapKind));
  (opts.files || []).forEach((file) => {
    window.eval(fs.readFileSync(path.join(JS_DIR, file), 'utf8'));
  });

  function dataLayer() {
    return Array.from(window.dataLayer || []).map(normaliseEntry);
  }

  return {
    window,
    document,
    clock,
    dataLayer,
    events(name) { return dataLayer().filter((entry) => entry.event === name); },
    clarityCalls() {
      const queue = Array.from((window.clarity && window.clarity.q) || []);
      return queue.map((args) => JSON.parse(JSON.stringify(Array.from(args))));
    },
    injectedScripts() {
      return Array.from(document.querySelectorAll('script[src]')).map((s) => s.getAttribute('src'));
    },
    // jsdom never fetches an injected script: a load failure is simulated by dispatching `error` on the first match.
    failScript(srcSubstring) {
      const script = Array.from(document.querySelectorAll('script[src]'))
        .find((s) => s.getAttribute('src').includes(srcSubstring));
      if (!script) { throw new Error('no <script src> includes ' + srcSubstring); }
      script.dispatchEvent(new window.Event('error'));
    },
    warnings() { return warned.slice(); },
    emit(name, payload) { window.prestashop.emit(name, payload); },
    ready() {
      readyState = 'interactive';
      const event = new window.Event('DOMContentLoaded');
      event.scmManual = true;
      document.dispatchEvent(event);
    },
    grant(storeObj) { window.SCM_GCM.update(storeObj); },
  };
}

module.exports = { loadStorefront, DEFAULT_CATEGORIES, DEFAULT_TAGS, MODULE_ROOT, CLOCK_START };
