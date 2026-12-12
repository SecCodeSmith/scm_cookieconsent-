'use strict';

/**
 * Banner consent records (OpenSpec change add-consent-records, design.md C6 and C11, specs/consent-banner-choices
 * and specs/consent-records). Under test: views/js/scm_cookieconsent.js (and the drift of its minified build),
 * loaded after the head bootstrap with a banner DOM that mirrors cookie_banner.tpl.
 *
 * Contract readings these tests fix (all from C6, nothing invented):
 *  - every save sends one record: accept all -> accept_all, reject -> reject_optional, "Zapisz wybor" -> save_selection,
 *    closing the banner with no stored choice -> reject_optional; closing it with a stored choice sends nothing;
 *  - body {action, granted, banner_version, choice_page} plus consent_id only when the stored value has a valid __id (32 hex);
 *    granted = ascending numeric ids of the non-required categories switched on;
 *  - transport: fetch(url, {method POST, keepalive true, credentials same-origin, Content-Type application/json, body}),
 *    XMLHttpRequest open('POST', url, true) + the same header and body when fetch is not a function;
 *  - one request in flight, later records wait in a FIFO queue of at most 10 (the oldest is dropped);
 *  - answer 200 + {status: ok, consent_id: <32 hex>} -> __id is stored next to the choice with the same __ts; every
 *    other answer is ignored (no UI, no change to the choice);
 *  - #scm-consent-id-block is shown with "Identyfikator zgody: <id>" only when a valid __id is stored;
 *  - SCM_Consent.status().consentId is the valid __id or null.
 *
 * The record is sent asynchronously, so the tests answer each recorded request by hand (support: fakes below) and let
 * the promise microtasks run (settle()). Reduced motion is switched on so that the banner hides at once.
 * Objects that the script builds inside the jsdom window are compared after a JSON round trip (cross-realm).
 */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront, DEFAULT_CATEGORIES, MODULE_ROOT } = require('./support/load');

const RECORD_URL = 'https://shop.test/module/scm_cookieconsent/consentrecord';
const VERSION = 'fedcba9876543210';
const ID_ONE = '0123456789abcdef0123456789abcdef';
const ID_TWO = 'abcdefabcdefabcdefabcdefabcdefab';
const CLOCK_ISO = '2026-01-01T12:00:00.000Z';
const OPTIONAL_IDS = [2, 3, 4, 5];
const CONFIG = { expiryDays: 365, position: 'bottom', showReopen: true, labels: { enabled: 'On', disabled: 'Off' } };
const NO_ID_STORE = { 2: false, 3: true, 4: false, 5: false, __ts: CLOCK_ISO };
const WITH_ID_STORE = Object.assign({}, NO_ID_STORE, { __id: ID_ONE });

function toggleHtml(cat) {
  if (cat.required) {
    return '<button type="button" class="scm-toggle scm-toggle-on" aria-checked="true" disabled></button>';
  }
  return '<span class="scm-toggle-label" data-label-on="On" data-label-off="Off">Off</span>'
    + '<button type="button" class="scm-toggle" role="switch" aria-checked="false" data-category-id="' + cat.id + '"></button>';
}

function bannerHtml(attributes) {
  const cards = DEFAULT_CATEGORIES.map((cat) => '<div class="scm-category" data-id="' + cat.id + '">'
    + '<div class="scm-category-header"><span class="scm-category-name">Cat ' + cat.id + '</span>'
    + '<div class="scm-toggle-wrap">' + toggleHtml(cat) + '</div></div></div>').join('');

  return '<div id="scm-overlay" hidden></div>'
    + '<div id="scm-cookie-banner" hidden' + attributes + '>'
    + '<button type="button" id="scm-btn-close"></button>'
    + '<div class="scm-screen" id="scm-screen-main" data-screen="main">'
    + '<h2 id="scm-banner-title" tabindex="-1">T</h2><p id="scm-banner-desc"></p>'
    + '<div class="scm-actions">'
    + '<button type="button" id="scm-btn-accept-all">Accept</button>'
    + '<button type="button" id="scm-btn-settings">Settings</button>'
    + '<button type="button" id="scm-btn-reject-all">Reject</button></div></div>'
    + '<div class="scm-screen" id="scm-screen-settings" data-screen="settings" hidden>'
    + '<h2 id="scm-settings-title" tabindex="-1">S</h2><p id="scm-settings-desc"></p>'
    + '<div id="scm-consent-id-block" class="scm-consent-id-block" hidden>'
    + '<p id="scm-consent-id" class="scm-consent-id" data-label="Identyfikator zgody:"></p>'
    + '<p id="scm-consent-id-note" class="scm-consent-id-note">Podaj ten identyfikator.</p></div>'
    + '<div class="scm-categories">' + cards + '</div>'
    + '<div class="scm-actions scm-actions-sticky">'
    + '<button type="button" id="scm-btn-back">Back</button>'
    + '<button type="button" id="scm-btn-reject-settings">Reject</button>'
    + '<button type="button" id="scm-btn-save">Save</button>'
    + '<button type="button" id="scm-btn-accept-settings">Accept</button></div></div>'
    + '</div>'
    + '<button type="button" id="scm-reopen-widget" hidden></button>';
}

function makeResponse(status, body, headers = {}) {
  const isText = typeof body === 'string';
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => (Object.prototype.hasOwnProperty.call(headers, name.toLowerCase()) ? headers[name.toLowerCase()] : null) },
    json: () => (isText ? Promise.reject(new SyntaxError('bad json')) : Promise.resolve(body)),
    text: () => Promise.resolve(isText ? body : JSON.stringify(body)),
  };
}

function createFakeXhr(requests) {
  return class FakeXhr {
    constructor() {
      this.headers = {};
      this.listeners = {};
      this.readyState = 0;
      this.status = 0;
      this.responseText = '';
      requests.push(this);
    }

    open(method, url, asyncFlag) {
      this.method = method;
      this.url = url;
      this.asyncFlag = asyncFlag;
    }

    setRequestHeader(name, value) { this.headers[String(name).toLowerCase()] = value; }

    addEventListener(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); }

    send(body) { this.body = body; }

    abort() {}

    fire(name) {
      if (typeof this['on' + name] === 'function') { this['on' + name]({ type: name }); }
      (this.listeners[name] || []).forEach((fn) => fn({ type: name }));
    }

    getResponseHeader(name) { const key = String(name).toLowerCase(); return this.responseHeaders && key in this.responseHeaders ? this.responseHeaders[key] : null; }

    respond(status, body, headers) {
      this.responseHeaders = headers || {};
      this.status = status;
      this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
      this.readyState = 4;
      this.fire('readystatechange');
      this.fire('load');
    }
  };
}

function settle() {
  return new Promise((resolve) => setImmediate(resolve)).then(() => new Promise((resolve) => setImmediate(resolve)));
}

/**
 * Loads the banner. transport: 'fetch' (calls wait for the test to answer them), 'throwing' (fetch throws),
 * 'none' (no fetch, a fake XMLHttpRequest), 'xhr-missing' is not needed.
 */
function setup(opts = {}) {
  const transport = opts.transport || 'fetch';
  const fetchCalls = [];
  const xhrRequests = [];
  const errors = [];
  const fetchAttempts = { count: 0 };
  const attributes = (opts.recordUrl === null ? '' : ' data-record-url="' + (opts.recordUrl || RECORD_URL) + '"')
    + (opts.version === null ? '' : ' data-banner-version="' + (opts.version === undefined ? VERSION : opts.version) + '"');

  const env = loadStorefront({
    files: [opts.script || 'scm_cookieconsent.js'],
    html: bannerHtml(attributes),
    consent: opts.consent,
    referrer: opts.referrer,
    beforeLoad(window) {
      window.SCM_COOKIE_CONFIG = Object.assign(
        { categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES)) },
        JSON.parse(JSON.stringify(CONFIG))
      );
      window.matchMedia = () => ({ matches: true });
      // D36: the retry delay carries +/-20 % jitter; 0.5 is no jitter, so the exact-delay tests stay exact.
      window.Math.random = () => (opts.random === undefined ? 0.5 : opts.random);
      window.addEventListener('error', (event) => { errors.push(event.message); });
      if (transport === 'fetch') {
        window.fetch = (url, options) => new Promise((resolve, reject) => {
          fetchCalls.push({
            url,
            options,
            answer: (status, body, headers) => resolve(makeResponse(status, body, headers)),
            fail: (error) => reject(error),
          });
        });
      } else if (transport === 'throwing') {
        window.fetch = () => { fetchAttempts.count += 1; throw new Error('fetch is broken'); };
      } else {
        window.fetch = undefined;
        window.XMLHttpRequest = createFakeXhr(xhrRequests);
      }
    },
  });
  env.ready();

  const document = env.document;
  const window = env.window;
  return {
    env,
    window,
    document,
    fetchCalls,
    fetchAttempts,
    xhrRequests,
    errors,
    banner: document.getElementById('scm-cookie-banner'),
    click(id) { document.getElementById(id).click(); },
    toggle(id) { document.querySelector('.scm-toggle[data-category-id="' + id + '"]').click(); },
    reopen() { window.SCM_Consent.reopen(); },
    openSettings() { document.getElementById('scm-btn-settings').click(); },
    storedChoice() {
      const raw = window.localStorage.getItem('scm_consent');
      return raw === null ? null : JSON.parse(raw);
    },
    cookieChoice() {
      const match = window.document.cookie.match(/(?:^|;\s*)scm_consent=([^;]*)/);
      return match ? JSON.parse(decodeURIComponent(match[1])) : null;
    },
    consentUpdates() {
      return env.dataLayer().filter((e) => e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === 'update');
    },
    html() { return document.documentElement.outerHTML; },
    bodyOf(call) { return JSON.parse(call.options.body); },
    status() { return JSON.parse(JSON.stringify(window.SCM_Consent.status())); },
    idBlock() {
      const block = document.getElementById('scm-consent-id-block');
      return { hidden: block.hasAttribute('hidden'), text: document.getElementById('scm-consent-id').textContent };
    },
  };
}

function assertChoiceMadeAndNothingShown(page, referenceHtml) {
  assert.equal(page.banner.hidden, true, 'the banner is closed');
  assert.notEqual(page.storedChoice(), null, 'the choice is stored');
  assert.ok(page.consentUpdates().length >= 1, 'the consent update is pushed');
  assert.deepEqual(page.errors, [], 'nothing was thrown into the page');
  if (referenceHtml !== undefined) {
    assert.equal(page.html(), referenceHtml, 'nothing was added to the DOM');
  }
}

/** The page after an accept-all click while the record is still pending: the reference for "nothing is shown". */
function pendingReferenceHtml() {
  const page = setup();
  page.click('scm-btn-accept-all');
  return page.html();
}

// ---- each save sends one record with the right action and granted keys ----

test('accept all sends accept_all with every optional id', async () => {
  const page = setup();
  assert.equal(page.fetchCalls.length, 0, 'First visit: nothing is sent before a choice');
  page.click('scm-btn-accept-all');

  assert.equal(page.fetchCalls.length, 1);
  assert.deepEqual(page.bodyOf(page.fetchCalls[0]), { action: 'accept_all', granted: OPTIONAL_IDS, banner_version: VERSION, choice_page: 'landing' });
});

test('accept all on the settings screen sends accept_all too', async () => {
  const page = setup();
  page.openSettings();
  page.click('scm-btn-accept-settings');

  assert.equal(page.fetchCalls.length, 1);
  assert.equal(page.bodyOf(page.fetchCalls[0]).action, 'accept_all');
});

test('reject optional sends reject_optional with an empty list', async () => {
  const page = setup();
  page.click('scm-btn-reject-all');

  assert.equal(page.fetchCalls.length, 1);
  assert.deepEqual(page.bodyOf(page.fetchCalls[0]), { action: 'reject_optional', granted: [], banner_version: VERSION, choice_page: 'landing' });
});

test('reject optional on the settings screen sends reject_optional too', async () => {
  const page = setup();
  page.openSettings();
  page.toggle(3);
  page.click('scm-btn-reject-settings');

  assert.equal(page.fetchCalls.length, 1);
  assert.deepEqual(page.bodyOf(page.fetchCalls[0]), { action: 'reject_optional', granted: [], banner_version: VERSION, choice_page: 'landing' });
});

test('save selection sends only the switched-on ids ascending', async () => {
  const page = setup();
  page.openSettings();
  page.toggle(5);
  page.toggle(3);
  page.click('scm-btn-save');

  assert.equal(page.fetchCalls.length, 1);
  assert.deepEqual(page.bodyOf(page.fetchCalls[0]), { action: 'save_selection', granted: [3, 5], banner_version: VERSION, choice_page: 'landing' });
  const granted = page.bodyOf(page.fetchCalls[0]).granted;
  assert.ok(granted.every((id) => typeof id === 'number'), 'ids are numbers, not strings');
});

test('closing the banner without a choice sends reject_optional', async () => {
  const page = setup();
  page.click('scm-btn-close');

  assert.equal(page.fetchCalls.length, 1);
  assert.deepEqual(page.bodyOf(page.fetchCalls[0]), { action: 'reject_optional', granted: [], banner_version: VERSION, choice_page: 'landing' });
});

test('closing the banner with a stored choice sends nothing', async () => {
  const page = setup({ consent: WITH_ID_STORE });
  page.reopen();
  page.click('scm-btn-close');

  assert.equal(page.fetchCalls.length, 0);
  page.reopen();
  page.click('scm-btn-reject-all');
  assert.equal(page.fetchCalls.length, 1, 'control: a real choice from the same page does send a record');
});

test('required categories are never in granted', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');

  assert.ok(!page.bodyOf(page.fetchCalls[0]).granted.includes(1));
  assert.deepEqual(page.bodyOf(page.fetchCalls[0]).granted, OPTIONAL_IDS);
});

test('a later change from the reopened banner sends save_selection under the same ID', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: ID_ONE });
  await settle();

  page.reopen();
  page.openSettings();
  page.toggle(4);
  page.click('scm-btn-save');
  await settle();

  assert.equal(page.fetchCalls.length, 2);
  assert.deepEqual(page.bodyOf(page.fetchCalls[1]), {
    consent_id: ID_ONE, action: 'save_selection', granted: [2, 3, 5], banner_version: VERSION, choice_page: 'landing',
  });
});

// ---- the issued ID is stored and sent back ----

test("the first record has no consent_id and the answer's ID is stored in __id without changing __ts", async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  assert.equal('consent_id' in page.bodyOf(page.fetchCalls[0]), false);
  const before = page.storedChoice();
  assert.equal(before.__id, undefined);

  page.env.clock.tick(5000);
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: ID_ONE });
  await settle();

  const after = page.storedChoice();
  assert.equal(after.__id, ID_ONE);
  assert.equal(after.__ts, before.__ts, '__ts is the time of the choice, not of the answer');
  assert.deepEqual({ ...after, __id: undefined }, { ...before, __id: undefined });
  const cookie = page.cookieChoice();
  assert.equal(cookie.__id, ID_ONE);
  assert.equal(cookie.__ts, before.__ts);
  assert.equal(page.status().consentId, ID_ONE);
});

test('the second record sends the stored ID', async () => {
  const page = setup({ consent: WITH_ID_STORE });
  page.reopen();
  page.click('scm-btn-reject-all');

  assert.equal(page.fetchCalls.length, 1);
  assert.deepEqual(page.bodyOf(page.fetchCalls[0]), {
    consent_id: ID_ONE, action: 'reject_optional', granted: [], banner_version: VERSION, choice_page: 'landing',
  });
  assert.equal(page.storedChoice().__id, ID_ONE, 'the ID is copied onto the new store');
});

test('a store without __id keeps working', async () => {
  const page = setup({ consent: NO_ID_STORE });
  assert.equal(page.banner.hidden, true, 'a complete stored choice does not reopen the banner');
  assert.equal(page.status().consentId, null);
  assert.equal(page.fetchCalls.length, 0);

  page.reopen();
  page.click('scm-btn-reject-all');

  assert.deepEqual(page.bodyOf(page.fetchCalls[0]), { action: 'reject_optional', granted: [], banner_version: VERSION, choice_page: 'landing' });
  assert.equal(page.storedChoice()[3], false);
});

test('an invalid stored __id is neither sent nor copied', async () => {
  const page = setup({ consent: Object.assign({}, NO_ID_STORE, { __id: 'not-a-valid-id' }) });
  assert.equal(page.status().consentId, null);
  page.reopen();
  page.click('scm-btn-accept-all');

  assert.equal('consent_id' in page.bodyOf(page.fetchCalls[0]), false);
  assert.equal(page.storedChoice().__id, undefined);
});

for (const [label, id] of [
  ['upper case', ID_ONE.toUpperCase()],
  ['31 characters', ID_ONE.slice(0, 31)],
  ['33 characters', ID_ONE + '0'],
  ['not hex', 'g'.repeat(32)],
  ['a number', 12345],
  ['null', null],
  ['missing', undefined],
]) {
  test('a malformed consent_id in the answer is ignored: ' + label, async () => {
    const page = setup();
    page.click('scm-btn-accept-all');
    const before = page.storedChoice();
    page.fetchCalls[0].answer(200, { status: 'ok', consent_id: id });
    await settle();

    assert.deepEqual(page.storedChoice(), before);
    assert.equal(page.status().consentId, null);
    assert.deepEqual(page.errors, []);
  });
}

test('two quick choices are sent one after the other with the ID of the first answer', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.reopen();
  page.click('scm-btn-reject-all');

  assert.equal(page.fetchCalls.length, 1, 'only one request is in flight');
  assert.equal(page.bodyOf(page.fetchCalls[0]).action, 'accept_all');

  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: ID_ONE });
  await settle();

  assert.equal(page.fetchCalls.length, 2);
  assert.deepEqual(page.bodyOf(page.fetchCalls[1]), {
    consent_id: ID_ONE, action: 'reject_optional', granted: [], banner_version: VERSION, choice_page: 'landing',
  });
  assert.equal(page.storedChoice().__id, ID_ONE);
});

test('the queue holds at most 10 records and drops the oldest', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  for (let n = 2; n <= 13; n += 1) {
    page.reopen();
    page.click(n <= 3 ? 'scm-btn-reject-all' : 'scm-btn-accept-all');
  }
  assert.equal(page.fetchCalls.length, 1, 'the first record is still in flight');

  for (let sent = 0; sent < 12; sent += 1) {
    const call = page.fetchCalls[sent];
    if (!call) { break; }
    call.answer(200, { status: 'ok', consent_id: ID_ONE });
    await settle();
  }

  assert.equal(page.fetchCalls.length, 11, 'one in flight plus a queue of 10');
  assert.ok(
    page.fetchCalls.every((call) => page.bodyOf(call).action === 'accept_all'),
    'the two oldest queued records (the rejects) were dropped'
  );
});

// ---- a failed send does not block or change the choice ----

const FAILURES = [
  ['a network error', (call) => call.fail(new TypeError('network down'))],
  ['HTTP 429', (call) => call.answer(429, { status: 'error' })],
  ['HTTP 403', (call) => call.answer(403, { status: 'error' })],
  ['HTTP 500', (call) => call.answer(500, 'oops')],
  ['HTTP 200 with a body that is not JSON', (call) => call.answer(200, 'not json')],
];

for (const [label, fail] of FAILURES) {
  test('a failed send: ' + label + ' leaves the choice alone and shows nothing', async () => {
    const reference = pendingReferenceHtml();
    const page = setup();
    page.click('scm-btn-accept-all');
    const before = page.storedChoice();
    fail(page.fetchCalls[0]);
    await settle();

    assertChoiceMadeAndNothingShown(page, reference);
    assert.deepEqual(page.storedChoice(), before);
    assert.equal(page.status().consentId, null);
  });
}

test('a throwing fetch leaves the choice alone and shows nothing', async () => {
  const reference = pendingReferenceHtml();
  const page = setup({ transport: 'throwing' });
  page.click('scm-btn-accept-all');
  await settle();

  assert.equal(page.fetchAttempts.count, 1, 'the record was attempted');
  assertChoiceMadeAndNothingShown(page, reference);
  assert.equal(page.storedChoice()[4], true);
});

test('a missing fetch falls back to XMLHttpRequest with the same body', async () => {
  const reference = pendingReferenceHtml();
  const viaFetch = setup();
  viaFetch.click('scm-btn-accept-all');

  const page = setup({ transport: 'none' });
  page.click('scm-btn-accept-all');
  await settle();

  assert.equal(page.xhrRequests.length, 1);
  const request = page.xhrRequests[0];
  assert.equal(request.method, 'POST');
  assert.equal(request.url, RECORD_URL);
  assert.equal(request.asyncFlag, true);
  assert.equal(request.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(request.body), viaFetch.bodyOf(viaFetch.fetchCalls[0]));
  assertChoiceMadeAndNothingShown(page, reference);
});

test('the XMLHttpRequest answer stores the issued ID like the fetch answer', async () => {
  const page = setup({ transport: 'none' });
  page.click('scm-btn-accept-all');
  page.xhrRequests[0].respond(200, { status: 'ok', consent_id: ID_TWO });
  await settle();

  assert.equal(page.storedChoice().__id, ID_TWO);
});

test('a failing XMLHttpRequest leaves the choice alone and shows nothing', async () => {
  const reference = pendingReferenceHtml();
  const page = setup({ transport: 'none' });
  page.click('scm-btn-accept-all');
  page.xhrRequests[0].respond(429, { status: 'error' });
  page.xhrRequests[0].fire('error');
  await settle();

  assertChoiceMadeAndNothingShown(page, reference);
});

test('no request when data-banner-version is empty or data-record-url is missing', async () => {
  const cases = [
    { version: '' },
    { version: null },
    { version: 'FEDCBA9876543210' },
    { version: 'short' },
    { recordUrl: null },
  ];
  const control = setup({});
  control.click('scm-btn-accept-all');
  assert.equal(control.fetchCalls.length, 1, 'control: a valid banner does send a record');

  for (const opts of cases) {
    const page = setup(opts);
    page.click('scm-btn-accept-all');
    await settle();

    assert.equal(page.fetchCalls.length, 0, JSON.stringify(opts));
    assert.equal(page.banner.hidden, true, 'the choice still works: ' + JSON.stringify(opts));
    assert.notEqual(page.storedChoice(), null);
    assert.deepEqual(page.errors, []);
  }
});

test('fetch is called with POST, keepalive, same-origin and the JSON content type', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');

  const call = page.fetchCalls[0];
  assert.equal(call.url, RECORD_URL);
  const options = JSON.parse(JSON.stringify(call.options));
  assert.equal(options.method, 'POST');
  assert.equal(options.keepalive, true);
  assert.equal(options.credentials, 'same-origin');
  assert.deepEqual(options.headers, { 'Content-Type': 'application/json' });
  assert.equal(typeof call.options.body, 'string');
});

// ---- the ID is shown only after a choice ----

test('the settings screen hides the ID block before a choice', async () => {
  const page = setup();
  page.openSettings();

  assert.deepEqual(page.idBlock(), { hidden: true, text: '' });

  page.click('scm-btn-reject-settings');
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: ID_ONE });
  await settle();
  page.reopen();
  page.openSettings();
  assert.equal(page.idBlock().hidden, false, 'control: the block shows once an ID is stored');
});

test('the ID block stays hidden when the answer carried no valid ID', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(429, { status: 'error' });
  await settle();
  page.reopen();
  page.openSettings();

  assert.equal(page.idBlock().hidden, true);
});

test('shows "Identyfikator zgody: <ID>" after the answer arrives', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: ID_ONE });
  await settle();
  page.reopen();
  page.openSettings();

  assert.deepEqual(page.idBlock(), { hidden: false, text: 'Identyfikator zgody: ' + ID_ONE });
});

test('shows the stored ID for a returning visitor', async () => {
  const page = setup({ consent: WITH_ID_STORE });
  page.reopen();
  page.openSettings();

  assert.deepEqual(page.idBlock(), { hidden: false, text: 'Identyfikator zgody: ' + ID_ONE });
});

test('a returning visitor without a stored ID sees no ID block', async () => {
  const page = setup({ consent: NO_ID_STORE });
  page.reopen();
  page.openSettings();

  assert.deepEqual(page.idBlock(), { hidden: true, text: '' });

  page.click('scm-btn-reject-settings');
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: ID_TWO });
  await settle();
  page.reopen();
  page.openSettings();
  assert.deepEqual(page.idBlock(), { hidden: false, text: 'Identyfikator zgody: ' + ID_TWO });
});

test('status().consentId is the valid stored ID or null', async () => {
  assert.equal(setup({ consent: WITH_ID_STORE }).status().consentId, ID_ONE);
  assert.equal(setup({ consent: NO_ID_STORE }).status().consentId, null);
  assert.equal(setup().status().consentId, null);
  assert.equal(setup({ consent: Object.assign({}, NO_ID_STORE, { __id: ID_ONE.toUpperCase() }) }).status().consentId, null);
});

// ---- drift of the minified build ----

test('the minified build contains data-record-url and __id', () => {
  const minified = fs.readFileSync(path.join(MODULE_ROOT, 'views', 'js', 'scm_cookieconsent.min.js'), 'utf8');

  assert.ok(minified.includes('data-record-url'), 'data-record-url is missing from scm_cookieconsent.min.js');
  assert.ok(minified.includes('__id'), '__id is missing from scm_cookieconsent.min.js');
  assert.ok(minified.includes('data-banner-version'), 'data-banner-version is missing from scm_cookieconsent.min.js');
});

// ---- change fix-consent-gaps-and-cookieless-measurement: choice_page (D8, spec consent-records) ----
// Rule: "later" when document.referrer is non-empty and has the origin of the page (https://shop.test), else "landing".
// Red now: the 2.3.0 body has no choice_page key.

const SAME_ORIGIN_PAGE = 'https://shop.test/category/3-shoes';
const AD_CLICK_PAGE = 'https://ads.example.test/landing?gclid=PLACEHOLDER';
const CHOICE_PAGE_CASES = [
  { name: 'same-origin referrer', referrer: SAME_ORIGIN_PAGE, expected: 'later' },
  { name: 'same-origin referrer, the home page', referrer: 'https://shop.test/', expected: 'later' },
  { name: 'foreign referrer (an advertisement)', referrer: AD_CLICK_PAGE, expected: 'landing' },
  { name: 'empty referrer (typed address or stripped)', referrer: '', expected: 'landing' },
  { name: 'same host over http is another origin', referrer: 'http://shop.test/', expected: 'landing' },
  { name: 'a subdomain is another origin', referrer: 'https://www.shop.test/', expected: 'landing' },
  { name: 'another port is another origin', referrer: 'https://shop.test:8443/', expected: 'landing' },
];
const CHOICE_ACTIONS = [
  { name: 'accept all', act: (page) => page.click('scm-btn-accept-all'), action: 'accept_all' },
  { name: 'reject optional', act: (page) => page.click('scm-btn-reject-all'), action: 'reject_optional' },
  { name: 'close button', act: (page) => page.click('scm-btn-close'), action: 'reject_optional' },
];

for (const c of CHOICE_PAGE_CASES) {
  test('choice_page: ' + c.name + ' gives ' + c.expected, () => {
    const page = setup({ referrer: c.referrer });
    page.click('scm-btn-accept-all');

    assert.equal(page.fetchCalls.length, 1);
    assert.equal(page.bodyOf(page.fetchCalls[0]).choice_page, c.expected);
  });
}

for (const a of CHOICE_ACTIONS) {
  test('choice_page is sent with every action: ' + a.name, () => {
    const page = setup({ referrer: SAME_ORIGIN_PAGE });
    a.act(page);

    const body = page.bodyOf(page.fetchCalls[0]);
    assert.equal(body.action, a.action);
    assert.equal(body.choice_page, 'later');
  });
}

test('choice_page: a choice from the settings screen carries it too', () => {
  const page = setup({ referrer: AD_CLICK_PAGE });
  page.openSettings();
  page.toggle(3);
  page.click('scm-btn-save');

  assert.equal(page.bodyOf(page.fetchCalls[0]).choice_page, 'landing');
});

test('choice_page: it is one of the two whitelisted values and the body gets no other new key', () => {
  const page = setup({ referrer: SAME_ORIGIN_PAGE });
  page.click('scm-btn-reject-all');

  const keys = Object.keys(page.bodyOf(page.fetchCalls[0])).sort();
  assert.deepEqual(keys, ['action', 'banner_version', 'choice_page', 'granted']);
});

test('choice_page: no referrer, address or host leaves the page in the record', () => {
  const page = setup({ referrer: AD_CLICK_PAGE });
  page.click('scm-btn-reject-all');

  const sent = page.fetchCalls[0].options.body;
  assert.equal(sent.includes('example.test'), false, 'no referrer host');
  assert.equal(sent.includes('gclid'), false, 'no click identifier');
});

test('choice_page: the XMLHttpRequest fallback sends it too', async () => {
  const page = setup({ transport: 'none', referrer: SAME_ORIGIN_PAGE });
  page.click('scm-btn-accept-all');
  await settle();

  assert.equal(JSON.parse(page.xhrRequests[0].body).choice_page, 'later');
});

// ---- change harden-privacy-and-consent-register: signed ids, display part, retry (D5, D7; contract U-R1..U-R7) ----
// Red now: the banner accepts only 32 hex, shows and stores whatever it was answered, and drops a refused record at once.
// The retry schedule is RETRY_DELAYS_MS = [5000, 65000]: first try, +5 s, +65 s after that (= +70 s from the first try).

const TAG_ONE = 'fedcba9876543210fedcba9876543210';
const TAG_TWO = '00112233445566778899aabbccddeeff';
const SIGNED_ONE = ID_ONE + '.' + TAG_ONE;
const SIGNED_TWO = ID_TWO + '.' + TAG_TWO;
const FIRST_RETRY_MS = 5000;
const SECOND_RETRY_MS = 65000;

async function advance(page, ms) {
  page.env.clock.tick(ms);
  await settle();
}

test('U-R1 the signed id is stored whole in __id and sent whole with the next record', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: SIGNED_ONE });
  await settle();

  assert.equal(page.storedChoice().__id, SIGNED_ONE);
  assert.equal(page.cookieChoice().__id, SIGNED_ONE);

  page.reopen();
  page.click('scm-btn-reject-all');
  await settle();
  assert.equal(page.bodyOf(page.fetchCalls[1]).consent_id, SIGNED_ONE, 'the whole wire id goes back to the server');
});

test('U-R1 the settings screen and the public status show only the 32 hex, never the tag', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: SIGNED_ONE });
  await settle();
  page.reopen();
  page.openSettings();

  assert.deepEqual(page.idBlock(), { hidden: false, text: 'Identyfikator zgody: ' + ID_ONE });
  assert.equal(page.status().consentId, ID_ONE);
  assert.equal(page.html().includes(TAG_ONE), false, 'the tag (a write capability) is nowhere in the DOM');
  assert.equal(JSON.stringify(page.status()).includes(TAG_ONE), false);
});

test('U-R1 a returning visitor with a stored signed id sees the 32 hex and sends the whole id', async () => {
  const page = setup({ consent: Object.assign({}, NO_ID_STORE, { __id: SIGNED_TWO }) });
  assert.equal(page.status().consentId, ID_TWO);
  page.reopen();
  page.openSettings();
  assert.deepEqual(page.idBlock(), { hidden: false, text: 'Identyfikator zgody: ' + ID_TWO });
  page.click('scm-btn-reject-settings');

  assert.equal(page.bodyOf(page.fetchCalls[0]).consent_id, SIGNED_TWO);
});

for (const [label, id] of [
  ['upper-case tag', ID_ONE + '.' + TAG_ONE.toUpperCase()],
  ['upper-case id part', ID_ONE.toUpperCase() + '.' + TAG_ONE],
  ['short tag', ID_ONE + '.' + TAG_ONE.slice(0, 31)],
  ['long tag', ID_ONE + '.' + TAG_ONE + '0'],
  ['empty tag', ID_ONE + '.'],
  ['a dash instead of the dot', ID_ONE + '-' + TAG_ONE],
  ['65 hex characters and no dot', ID_ONE + TAG_ONE + '0'],
  ['an extra segment', SIGNED_ONE + '.' + TAG_ONE],
]) {
  test('U-R7 a malformed signed answer is ignored: ' + label, async () => {
    const page = setup();
    page.click('scm-btn-accept-all');
    const before = page.storedChoice();
    page.fetchCalls[0].answer(200, { status: 'ok', consent_id: id });
    await settle();

    assert.deepEqual(page.storedChoice(), before);
    assert.equal(page.status().consentId, null);
    assert.deepEqual(page.errors, []);
  });
}

test('U-R7 an invalid stored signed id is neither sent nor shown', async () => {
  const page = setup({ consent: Object.assign({}, NO_ID_STORE, { __id: ID_ONE + '.' + TAG_ONE.toUpperCase() }) });
  assert.equal(page.status().consentId, null);
  page.reopen();
  page.click('scm-btn-accept-all');

  assert.equal('consent_id' in page.bodyOf(page.fetchCalls[0]), false);
});

test('U-R7 the legacy 32-hex answer is still accepted, stored as given and shown whole', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(200, { status: 'ok', consent_id: ID_ONE });
  await settle();

  assert.equal(page.storedChoice().__id, ID_ONE);
  assert.equal(page.status().consentId, ID_ONE);
});

test('U-R2 429, 429, 200: sends at 0 s, +5 s and +70 s, and the third answer id is stored', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  assert.equal(page.fetchCalls.length, 1);
  page.fetchCalls[0].answer(429, { status: 'error' });
  await settle();

  await advance(page, FIRST_RETRY_MS - 1);
  assert.equal(page.fetchCalls.length, 1, 'not yet: the first retry waits the full 5 s');
  await advance(page, 1);
  assert.equal(page.fetchCalls.length, 2, 'the first retry is sent at +5 s');
  assert.deepEqual(page.bodyOf(page.fetchCalls[1]), page.bodyOf(page.fetchCalls[0]), 'the retry carries the same record');

  page.fetchCalls[1].answer(429, { status: 'error' });
  await settle();
  await advance(page, SECOND_RETRY_MS - 1);
  assert.equal(page.fetchCalls.length, 2, 'not yet: the second retry waits 65 s after the first');
  await advance(page, 1);
  assert.equal(page.fetchCalls.length, 3, 'the second retry is sent at +70 s from the first try');

  page.fetchCalls[2].answer(200, { status: 'ok', consent_id: SIGNED_ONE });
  await settle();
  assert.equal(page.storedChoice().__id, SIGNED_ONE);
  await advance(page, 10 * SECOND_RETRY_MS);
  assert.equal(page.fetchCalls.length, 3, 'no further send after success');
});

test('U-R3 503 three times: exactly three sends, then silence, and the choice cookie exists from the first click', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  assert.notEqual(page.cookieChoice(), null, 'the choice does not wait for the register');
  assert.equal(page.banner.hidden, true);

  page.fetchCalls[0].answer(503, { status: 'error' });
  await settle();
  await advance(page, FIRST_RETRY_MS);
  page.fetchCalls[1].answer(503, { status: 'error' });
  await settle();
  await advance(page, SECOND_RETRY_MS);
  assert.equal(page.fetchCalls.length, 3);
  page.fetchCalls[2].answer(503, { status: 'error' });
  await settle();

  await advance(page, 24 * 60 * 60 * 1000);
  assert.equal(page.fetchCalls.length, 3, 'a record is tried three times in total, never more');
  assert.notEqual(page.cookieChoice(), null);
  assert.deepEqual(page.errors, []);
});

for (const status of [400, 403, 413, 415]) {
  test('U-R4 HTTP ' + status + ' is final: exactly one send', async () => {
    const page = setup();
    page.click('scm-btn-accept-all');
    page.fetchCalls[0].answer(status, { status: 'error' });
    await settle();

    await advance(page, 24 * 60 * 60 * 1000);
    assert.equal(page.fetchCalls.length, 1);
  });
}

test('U-R4 an HTTP 200 whose body is not JSON is final too', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(200, 'not json');
  await settle();

  await advance(page, 24 * 60 * 60 * 1000);
  assert.equal(page.fetchCalls.length, 1);
});

test('U-R5 a network error is retried like a 429', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].fail(new TypeError('network down'));
  await settle();
  await advance(page, FIRST_RETRY_MS);

  assert.equal(page.fetchCalls.length, 2);
  page.fetchCalls[1].answer(200, { status: 'ok', consent_id: SIGNED_ONE });
  await settle();
  assert.equal(page.storedChoice().__id, SIGNED_ONE);
});

test('U-R5 the XMLHttpRequest fallback retries a 429 as well', async () => {
  const page = setup({ transport: 'none' });
  page.click('scm-btn-accept-all');
  page.xhrRequests[0].respond(429, { status: 'error' });
  await settle();
  await advance(page, FIRST_RETRY_MS);

  assert.equal(page.xhrRequests.length, 2);
  assert.equal(page.xhrRequests[1].body, page.xhrRequests[0].body);
});

test('U-R6 two queued records, the first retried: order kept and the second carries the id learned', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.reopen();
  page.click('scm-btn-reject-all');
  assert.equal(page.fetchCalls.length, 1, 'one request in flight, the second record waits');

  page.fetchCalls[0].answer(429, { status: 'error' });
  await settle();
  assert.equal(page.fetchCalls.length, 1, 'the queued record does not overtake the one being retried');

  await advance(page, FIRST_RETRY_MS);
  assert.equal(page.fetchCalls.length, 2);
  assert.equal(page.bodyOf(page.fetchCalls[1]).action, 'accept_all', 'the retry is the first record');
  page.fetchCalls[1].answer(200, { status: 'ok', consent_id: SIGNED_ONE });
  await settle();

  assert.equal(page.fetchCalls.length, 3);
  assert.deepEqual(page.bodyOf(page.fetchCalls[2]), {
    consent_id: SIGNED_ONE, action: 'reject_optional', granted: [], banner_version: VERSION, choice_page: 'landing',
  });
});

test('U-R6 a record that gave up after three tries does not block the next one', async () => {
  const page = setup();
  page.click('scm-btn-accept-all');
  page.fetchCalls[0].answer(503, { status: 'error' });
  await settle();
  await advance(page, FIRST_RETRY_MS);
  page.fetchCalls[1].answer(503, { status: 'error' });
  await settle();
  await advance(page, SECOND_RETRY_MS);
  page.fetchCalls[2].answer(503, { status: 'error' });
  await settle();

  page.reopen();
  page.click('scm-btn-reject-all');
  await settle();

  assert.equal(page.fetchCalls.length, 4);
  assert.equal(page.bodyOf(page.fetchCalls[3]).action, 'reject_optional');
});

test('U-R2 a retry never changes the stored choice or shows anything', async () => {
  const reference = pendingReferenceHtml();
  const page = setup();
  page.click('scm-btn-accept-all');
  const before = page.storedChoice();
  page.fetchCalls[0].answer(429, { status: 'error' });
  await settle();
  await advance(page, FIRST_RETRY_MS);

  assertChoiceMadeAndNothingShown(page, reference);
  assert.deepEqual(page.storedChoice(), before);
});

test('the minified build knows the retry schedule', () => {
  const minified = fs.readFileSync(path.join(MODULE_ROOT, 'views', 'js', 'scm_cookieconsent.min.js'), 'utf8');

  assert.ok(minified.includes('65e3') || minified.includes('65000'), 'the 65 s retry delay is missing from scm_cookieconsent.min.js');
});

// ---- change harden-privacy-and-consent-register D36: the retry honours Retry-After, adds jitter, gives up on a daily cap ----
// delay = the schedule step with +/-20 % jitter (Math.random 0 gives -20 %, 1 gives +20 %), but never less than Retry-After seconds;
// a Retry-After above 300 s (a daily cap) means no retry at all. 5xx and network errors keep the plain schedule.

const RETRY_SCRIPTS = ['scm_cookieconsent.js', 'scm_cookieconsent.min.js'];

for (const script of RETRY_SCRIPTS) {
  const tag = ' [' + script + ']';

  test('D36 a 429 with Retry-After: 60 is not retried before 60 s, even with the lowest jitter' + tag, async () => {
    const page = setup({ script, random: 0 });
    page.click('scm-btn-accept-all');
    page.fetchCalls[0].answer(429, { status: 'error' }, { 'retry-after': '60' });
    await settle();

    await advance(page, 59999);
    assert.equal(page.fetchCalls.length, 1, 'not before the 60 s the server asked for');
    await advance(page, 1);
    assert.equal(page.fetchCalls.length, 2, 'retried once the wait is over');
  });

  test('D36 a Retry-After of 300 s is still honoured, 301 s is a daily cap and is not retried' + tag, async () => {
    const page = setup({ script, random: 0 });
    page.click('scm-btn-accept-all');
    page.fetchCalls[0].answer(429, { status: 'error' }, { 'retry-after': '300' });
    await settle();
    await advance(page, 299999);
    assert.equal(page.fetchCalls.length, 1);
    await advance(page, 1);
    assert.equal(page.fetchCalls.length, 2, '300 s is the longest wait that is retried');

    const capped = setup({ script, random: 0 });
    capped.click('scm-btn-accept-all');
    capped.fetchCalls[0].answer(429, { status: 'error' }, { 'retry-after': '301' });
    await settle();
    await advance(capped, 24 * 60 * 60 * 1000);
    assert.equal(capped.fetchCalls.length, 1, 'above 300 s the record is not retried');
  });

  test('D36 a 429 with Retry-After: 3600 (the daily cap) is not retried at all' + tag, async () => {
    const page = setup({ script });
    page.click('scm-btn-accept-all');
    page.fetchCalls[0].answer(429, { status: 'error' }, { 'retry-after': '3600' });
    await settle();

    await advance(page, 48 * 60 * 60 * 1000);
    assert.equal(page.fetchCalls.length, 1);
    assert.notEqual(page.cookieChoice(), null, 'the choice itself is unaffected');
    assert.deepEqual(page.errors, []);
  });

  test('D36 Retry-After is also honoured on a 503, as a floor above the schedule step' + tag, async () => {
    const page = setup({ script, random: 0 });
    page.click('scm-btn-accept-all');
    page.fetchCalls[0].answer(503, { status: 'error' }, { 'retry-after': '30' });
    await settle();

    await advance(page, 29999);
    assert.equal(page.fetchCalls.length, 1);
    await advance(page, 1);
    assert.equal(page.fetchCalls.length, 2);
  });

  test('D36 a Retry-After smaller than the step changes nothing' + tag, async () => {
    const page = setup({ script, random: 0.5 });
    page.click('scm-btn-accept-all');
    page.fetchCalls[0].answer(429, { status: 'error' }, { 'retry-after': '1' });
    await settle();

    await advance(page, FIRST_RETRY_MS - 1);
    assert.equal(page.fetchCalls.length, 1);
    await advance(page, 1);
    assert.equal(page.fetchCalls.length, 2);
  });

  for (const header of ['abc', '-5', '', '1.5e2', '60 seconds']) {
    test('D36 an unusable Retry-After (' + JSON.stringify(header) + ') falls back to the plain schedule' + tag, async () => {
      const page = setup({ script, random: 0.5 });
      page.click('scm-btn-accept-all');
      page.fetchCalls[0].answer(429, { status: 'error' }, { 'retry-after': header });
      await settle();

      await advance(page, FIRST_RETRY_MS);
      assert.equal(page.fetchCalls.length, 2);
    });
  }

  for (const [label, random, firstMs, secondMs] of [['the lowest', 0, 4000, 52000], ['the highest', 1, 6000, 78000]]) {
    test('D36 jitter at ' + label + ' keeps each delay within +/-20 % of the step' + tag, async () => {
      const page = setup({ script, random });
      page.click('scm-btn-accept-all');
      page.fetchCalls[0].answer(503, { status: 'error' });
      await settle();

      await advance(page, firstMs - 1);
      assert.equal(page.fetchCalls.length, 1, 'first retry not before ' + firstMs + ' ms');
      await advance(page, 1);
      assert.equal(page.fetchCalls.length, 2, 'first retry exactly at ' + firstMs + ' ms');

      page.fetchCalls[1].answer(503, { status: 'error' });
      await settle();
      await advance(page, secondMs - 1);
      assert.equal(page.fetchCalls.length, 2, 'second retry not before ' + secondMs + ' ms');
      await advance(page, 1);
      assert.equal(page.fetchCalls.length, 3, 'second retry exactly at ' + secondMs + ' ms');
    });
  }

  test('D36 a network error keeps the schedule (with jitter)' + tag, async () => {
    const page = setup({ script, random: 1 });
    page.click('scm-btn-accept-all');
    page.fetchCalls[0].fail(new TypeError('network down'));
    await settle();

    await advance(page, 5999);
    assert.equal(page.fetchCalls.length, 1);
    await advance(page, 1);
    assert.equal(page.fetchCalls.length, 2);
  });

  test('D36 the XMLHttpRequest fallback reads Retry-After too' + tag, async () => {
    const page = setup({ script, transport: 'none', random: 0 });
    page.click('scm-btn-accept-all');
    page.xhrRequests[0].respond(429, { status: 'error' }, { 'retry-after': '3600' });
    await settle();

    await advance(page, 24 * 60 * 60 * 1000);
    assert.equal(page.xhrRequests.length, 1);
  });
}

// ---- audit K9, K16 (design D47): every 5xx and an XMLHttpRequest network error are retried, not only a 503 or a fetch error ----

for (const script of RETRY_SCRIPTS) {
  const tag = ' [' + script + ']';

  for (const status of [500, 502, 504]) {
    test('K9 an HTTP ' + status + ' is retried like a 503' + tag, async () => {
      const page = setup({ script });
      page.click('scm-btn-accept-all');
      page.fetchCalls[0].answer(status, 'oops');
      await settle();
      await advance(page, FIRST_RETRY_MS);

      assert.equal(page.fetchCalls.length, 2);
      assert.deepEqual(page.bodyOf(page.fetchCalls[1]), page.bodyOf(page.fetchCalls[0]), 'the same record is sent again');
    });
  }

  test('K16 an XMLHttpRequest network error is retried' + tag, async () => {
    const page = setup({ script, transport: 'none' });
    page.click('scm-btn-accept-all');
    page.xhrRequests[0].fire('error');
    await settle();
    await advance(page, FIRST_RETRY_MS);

    assert.equal(page.xhrRequests.length, 2);
    assert.equal(page.xhrRequests[1].body, page.xhrRequests[0].body);
  });
}
