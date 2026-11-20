'use strict';

/**
 * Payment-complete waiter views/js/scm_payment_wait.js (OpenSpec change add-ads-payment-complete-conversion,
 * design D6 and the test contract). Scenario names are the spec scenario names where they map.
 *
 * Contract (fixed by the team leader):
 *  - ES5 IIFE; CHECK_INTERVAL_MS = 5000, WAIT_WINDOW_MS = 180000; it starts when the script runs:
 *    a tick at once, then every 5000 ms; no tick after WAIT_WINDOW_MS from the start;
 *  - a tick is skipped while SCM_GCM.adsAllowed() is false or a request is in flight;
 *  - XMLHttpRequest POST to data-url of #scm-payment-wait, Content-Type application/x-www-form-urlencoded,
 *    body token=<encodeURIComponent(data-token)>;
 *  - it stops for good on paid (SCM_GCM.paidConversion(conversion) exactly once), done, stop, a non-200 response,
 *    a network error or bad JSON;
 *  - it does nothing when #scm-payment-wait or window.SCM_GCM is missing.
 *
 * Boundary note (kept loose on purpose): the design counts 36 checks (ticks at 0 ... 175000 ms). The tests only
 * require that no request is made after 180000 ms and that the ticks run every 5000 ms until then.
 *
 * The script is evaluated by this file after the bootstrap, so a test controls the DOM, the consent and the
 * XMLHttpRequest the script finds when it runs. Time is the fake clock of support/load.js.
 */

const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront, MODULE_ROOT } = require('./support/load');

const WAITER_FILE = path.join(MODULE_ROOT, 'views', 'js', 'scm_payment_wait.js');
const ADS_ID = 'AW-123456789';
const PAID_LABEL = 'PaId_done-1';
const ENDPOINT_URL = 'https://shop.test/module/scm_cookieconsent/paymentstatus';
const TOKEN = '42.1790000900.abc+/=&x y';
const ALL_CONSENT = { 3: true, 4: true };
const ANALYTICS_ONLY = { 3: true };
const CHECK_INTERVAL_MS = 5000;
const WAIT_WINDOW_MS = 180000;

const DIRECT_TAGS = { gtmId: '', ga4Id: 'G-TEST123', adsId: ADS_ID, adsPaidLabel: PAID_LABEL };
const CONVERSION = { value: 300, currency: 'PLN', transaction_id: 'ORDER-REF-1' };

const WAIT_ELEMENT = '<div id="scm-payment-wait" hidden data-url="' + ENDPOINT_URL
  + '" data-token="' + TOKEN.replace(/&/g, '&amp;') + '"></div>';

/** Records every request; the test answers it with respond() or fail(). */
function createFakeXhr() {
  const requests = [];

  class FakeXhr {
    constructor() {
      this.readyState = 0;
      this.status = 0;
      this.responseText = '';
      this.headers = {};
      this.listeners = {};
      this.onload = null;
      this.onerror = null;
      this.onreadystatechange = null;
      requests.push(this);
    }

    open(method, url) {
      this.method = method;
      this.url = url;
      this.readyState = 1;
    }

    setRequestHeader(name, value) { this.headers[String(name).toLowerCase()] = value; }

    addEventListener(name, fn) { (this.listeners[name] = this.listeners[name] || []).push(fn); }

    send(body) {
      this.body = body;
      this.sentAt = FakeXhr.now();
    }

    abort() { this.aborted = true; }

    fire(name) {
      if (typeof this['on' + name] === 'function') { this['on' + name]({ type: name }); }
      (this.listeners[name] || []).forEach((fn) => fn({ type: name }));
    }

    respond(status, body) {
      this.status = status;
      this.responseText = typeof body === 'string' ? body : JSON.stringify(body);
      this.readyState = 4;
      this.fire('readystatechange');
      this.fire('load');
    }

    fail() {
      this.status = 0;
      this.responseText = '';
      this.readyState = 4;
      this.fire('readystatechange');
      this.fire('error');
    }
  }
  FakeXhr.requests = requests;

  return FakeXhr;
}

/** Fake setInterval on top of the fake clock, in case the waiter uses it instead of chained timeouts. */
function installFakeIntervals(page) {
  const { window, clock } = page;
  const live = new Map();
  let nextId = 100000;
  window.setInterval = (fn, ms) => {
    const id = nextId++;
    const step = () => {
      live.set(id, clock.setTimeout(() => { step(); fn(); }, ms));
    };
    step();
    return id;
  };
  window.clearInterval = (id) => { clock.clearTimeout(live.get(id)); live.delete(id); };
}

/**
 * options.html: markup of the page (default the waiting element); options.consent: stored consent or null;
 * options.keepGcm: false removes window.SCM_GCM before the waiter runs.
 */
function startWaiting(bootstrap, options) {
  const opts = options || {};
  const Xhr = createFakeXhr();
  const page = loadStorefront({
    bootstrap,
    tags: DIRECT_TAGS,
    html: opts.html === undefined ? WAIT_ELEMENT : opts.html,
    beforeLoad: (window) => { window.XMLHttpRequest = Xhr; },
  });
  Xhr.now = () => page.clock.now();
  installFakeIntervals(page);
  if (opts.consent) { page.grant(opts.consent); }

  const paidCalls = [];
  const realPaidConversion = page.window.SCM_GCM.paidConversion;
  page.window.SCM_GCM.paidConversion = opts.realPaidConversion
    ? realPaidConversion
    : (conversion) => { paidCalls.push(conversion); return true; };
  if (opts.keepGcm === false) {
    delete page.window.SCM_GCM;
    assert.equal(page.window.SCM_GCM, undefined, 'precondition: the bootstrap is absent');
  }

  const startedAt = page.clock.now();
  page.window.eval(fs.readFileSync(WAITER_FILE, 'utf8'));

  return {
    page,
    requests: Xhr.requests,
    paidCalls,
    startedAt,
    offsets() { return Xhr.requests.map((request) => request.sentAt - startedAt); },
    /** Answers the newest request and lets the clock move on. */
    answer(status, body) { Xhr.requests[Xhr.requests.length - 1].respond(status, body); },
  };
}

function lastRequest(wait) { return wait.requests[wait.requests.length - 1]; }

for (const bootstrap of ['source', 'minified']) {
  const label = ' [' + bootstrap + ']';

  test('Wait ticks at once, then every five seconds' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });
    assert.equal(wait.requests.length, 1, 'a tick at once');

    wait.answer(200, { status: 'pending' });
    wait.page.clock.tick(CHECK_INTERVAL_MS - 1);
    assert.equal(wait.requests.length, 1, 'nothing before the interval');

    wait.page.clock.tick(1);
    assert.equal(wait.requests.length, 2);
    wait.answer(200, { status: 'pending' });

    wait.page.clock.tick(CHECK_INTERVAL_MS);
    assert.equal(wait.requests.length, 3);
    assert.deepEqual(wait.offsets(), [0, CHECK_INTERVAL_MS, 2 * CHECK_INTERVAL_MS]);
  });

  test('Wait ends after three minutes: no request after the window' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });

    for (let elapsed = 0; elapsed <= WAIT_WINDOW_MS + 60000; elapsed += CHECK_INTERVAL_MS) {
      if (wait.requests.length && lastRequest(wait).readyState !== 4) { wait.answer(200, { status: 'pending' }); }
      wait.page.clock.tick(CHECK_INTERVAL_MS);
    }

    const offsets = wait.offsets();
    assert.ok(offsets.length >= 30, 'ticks kept running until the window ended: ' + offsets.length);
    assert.ok(Math.max.apply(null, offsets) <= WAIT_WINDOW_MS, 'no request after 180000 ms: ' + Math.max.apply(null, offsets));
    assert.ok(Math.max.apply(null, offsets) >= WAIT_WINDOW_MS - 2 * CHECK_INTERVAL_MS, 'the window was used up');
    const before = wait.requests.length;
    wait.page.clock.tick(10 * WAIT_WINDOW_MS);
    assert.equal(wait.requests.length, before, 'still nothing much later');
  });

  test('Request is a urlencoded POST with the encoded token' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });

    const request = lastRequest(wait);
    assert.equal(request.method, 'POST');
    assert.equal(request.url, ENDPOINT_URL);
    assert.match(request.headers['content-type'], /^application\/x-www-form-urlencoded/);
    assert.equal(request.body, 'token=' + encodeURIComponent(TOKEN));
  });

  test('No request while advertising is not allowed' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ANALYTICS_ONLY });
    assert.equal(wait.page.window.SCM_GCM.adsAllowed(), false, 'precondition: advertising denied');

    wait.page.clock.tick(60000);

    assert.equal(wait.requests.length, 0);
  });

  test('No request before the visitor made a choice' + label, () => {
    const wait = startWaiting(bootstrap);

    wait.page.clock.tick(60000);

    assert.equal(wait.requests.length, 0);
  });

  test('Waiting starts after advertising is granted on the page' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ANALYTICS_ONLY });
    wait.page.clock.tick(12000);
    assert.equal(wait.requests.length, 0, 'precondition: nothing while denied');

    wait.page.grant(ALL_CONSENT);
    wait.page.clock.tick(CHECK_INTERVAL_MS);

    assert.ok(wait.requests.length >= 1, 'the first request follows the grant');
    assert.ok(wait.offsets()[0] >= 12000, 'and was not sent earlier');
  });

  test('Waiting pauses when advertising is withdrawn and resumes after a new grant' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });
    wait.answer(200, { status: 'pending' });
    const beforeWithdrawal = wait.requests.length;

    wait.page.grant(ANALYTICS_ONLY);
    wait.page.clock.tick(4 * CHECK_INTERVAL_MS);
    assert.equal(wait.requests.length, beforeWithdrawal, 'no request while withdrawn');

    wait.page.grant(ALL_CONSENT);
    wait.page.clock.tick(CHECK_INTERVAL_MS);
    assert.ok(wait.requests.length > beforeWithdrawal, 'requests resume');
  });

  test('A tick is skipped while a request is in flight' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });

    wait.page.clock.tick(4 * CHECK_INTERVAL_MS);
    assert.equal(wait.requests.length, 1, 'the unanswered request blocks the next ticks');

    wait.answer(200, { status: 'pending' });
    wait.page.clock.tick(CHECK_INTERVAL_MS);
    assert.equal(wait.requests.length, 2, 'the next tick sends once the answer arrived');
  });

  test('Paid answer: paidConversion is called once with value, currency and transaction_id' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });

    wait.answer(200, { status: 'paid', conversion: CONVERSION });

    assert.equal(wait.paidCalls.length, 1);
    // Built by JSON.parse inside the jsdom window (another realm): strict deep equality would compare
    // prototypes, so the value is copied into this realm first, as support/load.js does.
    assert.deepEqual(JSON.parse(JSON.stringify(wait.paidCalls[0])), CONVERSION);
    wait.page.clock.tick(WAIT_WINDOW_MS);
    assert.equal(wait.requests.length, 1, 'no further request after paid');
    assert.equal(wait.paidCalls.length, 1, 'still one call');
  });

  test('Paid answer reaches Google Ads as one conversion through the real bootstrap' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT, realPaidConversion: true });

    wait.answer(200, { status: 'paid', conversion: CONVERSION });
    wait.page.clock.tick(WAIT_WINDOW_MS);

    const sent = wait.page.dataLayer()
      .filter((entry) => entry.gtag && entry.gtag[0] === 'event' && entry.gtag[1] === 'conversion')
      .map((entry) => entry.gtag[2]);
    assert.deepEqual(sent, [{
      send_to: ADS_ID + '/' + PAID_LABEL, value: 300, currency: 'PLN', transaction_id: 'ORDER-REF-1',
    }]);
  });

  const PENDING_THEN_PAID = 'Pending answer keeps waiting, then paid converts once';
  test(PENDING_THEN_PAID + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });

    wait.answer(200, { status: 'pending' });
    wait.page.clock.tick(CHECK_INTERVAL_MS);
    wait.answer(200, { status: 'pending' });
    wait.page.clock.tick(CHECK_INTERVAL_MS);
    assert.equal(wait.requests.length, 3, 'pending answers do not stop the waiting');
    assert.equal(wait.paidCalls.length, 0);

    wait.answer(200, { status: 'paid', conversion: CONVERSION });
    wait.page.clock.tick(WAIT_WINDOW_MS);

    assert.equal(wait.requests.length, 3);
    assert.equal(wait.paidCalls.length, 1);
  });

  const STOPPING_ANSWERS = [
    { name: 'done', status: 200, body: { status: 'done' } },
    { name: 'stop', status: 200, body: { status: 'stop' } },
    { name: 'forbidden (403)', status: 403, body: { status: 'error' } },
    { name: 'method not allowed (405)', status: 405, body: { status: 'error' } },
    { name: 'server error (500)', status: 500, body: '' },
    { name: 'bad JSON', status: 200, body: '<html>not json</html>' },
    { name: 'empty body', status: 200, body: '' },
    { name: 'JSON null', status: 200, body: 'null' },
  ];
  for (const answer of STOPPING_ANSWERS) {
    test('Waiting stops for good on ' + answer.name + ' and never converts' + label, () => {
      const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });

      wait.answer(answer.status, answer.body);
      wait.page.clock.tick(WAIT_WINDOW_MS);

      assert.equal(wait.requests.length, 1, 'no further request');
      assert.equal(wait.paidCalls.length, 0, 'no conversion');
    });
  }

  test('Waiting stops for good on a network error' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT });

    lastRequest(wait).fail();
    wait.page.clock.tick(WAIT_WINDOW_MS);

    assert.equal(wait.requests.length, 1);
    assert.equal(wait.paidCalls.length, 0);
  });

  test('Without #scm-payment-wait the script does nothing' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT, html: '' });

    wait.page.clock.tick(WAIT_WINDOW_MS);

    assert.equal(wait.requests.length, 0);
    assert.equal(wait.paidCalls.length, 0);
  });

  test('Without window.SCM_GCM the script does nothing and does not throw' + label, () => {
    const wait = startWaiting(bootstrap, { consent: ALL_CONSENT, keepGcm: false });

    wait.page.clock.tick(WAIT_WINDOW_MS);

    assert.equal(wait.requests.length, 0);
  });
}
