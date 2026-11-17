#!/usr/bin/env node
/**
 * Node harness for the consent cookie written by views/js/scm_cookieconsent.min.js (the file the shop loads).
 * It evaluates the script against a lenient stub DOM, clicks "accept all" and reads what was assigned to
 * document.cookie. No dependencies.
 *
 *   node tests/unit/consent_cookie.harness.js [path/to/scm_cookieconsent.min.js]
 *
 * Exit code 0 when every scenario passes.
 */
'use strict';
var fs = require('fs');
var path = require('path');

var SRC = process.argv[2] || path.join(__dirname, '..', '..', 'views', 'js', 'scm_cookieconsent.min.js');
var source = fs.readFileSync(SRC, 'utf8');

function stubElement(id) {
    var listeners = {};
    var attrs = {};
    return {
        id: id, hidden: false, style: {}, dataset: {}, children: [], parentNode: null, textContent: '',
        listeners: listeners,
        classList: { add: function () {}, remove: function () {}, toggle: function () {}, contains: function () { return false; } },
        addEventListener: function (name, fn) { (listeners[name] = listeners[name] || []).push(fn); },
        removeEventListener: function () {},
        getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
        setAttribute: function (k, v) { attrs[k] = String(v); },
        removeAttribute: function (k) { delete attrs[k]; },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; },
        appendChild: function () {}, focus: function () {}, contains: function () { return false; },
        getBoundingClientRect: function () { return { top: 0, left: 0, width: 0, height: 0 }; }
    };
}

/** Runs the script on a page with the given protocol, accepts everything and returns the cookie assignments. */
function acceptAllOn(protocol) {
    var assigned = [];
    var elements = {};
    var domReady = [];
    var body = stubElement('body');
    var doc = {
        readyState: 'loading', body: body, documentElement: stubElement('html'),
        addEventListener: function (name, fn) { if (name === 'DOMContentLoaded') { domReady.push(fn); } },
        removeEventListener: function () {},
        getElementById: function (id) {
            if (['scm-cookie-banner', 'scm-overlay', 'scm-reopen-widget', 'scm-btn-accept-all'].indexOf(id) === -1) { return null; }
            return elements[id] || (elements[id] = stubElement(id));
        },
        querySelector: function () { return null; },
        querySelectorAll: function () { return []; },
        createElement: function () { return stubElement('new'); }
    };
    Object.defineProperty(doc, 'cookie', { get: function () { return ''; }, set: function (v) { assigned.push(v); } });
    var win = {
        document: doc,
        location: { protocol: protocol, hostname: 'shop.example', reload: function () {} },
        localStorage: { getItem: function () { return null; }, setItem: function () {}, removeItem: function () {} },
        SCM_COOKIE_CONFIG: { expiryDays: 30, position: 'bottom', showReopen: true, labels: { enabled: 'on', disabled: 'off' },
            categories: [{ id: 1, required: true, cookieNames: [] }, { id: 2, required: false, cookieNames: [] }] },
        dataLayer: [],
        setTimeout: function (fn) { return 0; }, clearTimeout: function () {},
        requestAnimationFrame: function () { return 0; },
        addEventListener: function () {}, removeEventListener: function () {},
        matchMedia: function () { return { matches: true, addEventListener: function () {}, addListener: function () {} }; }
    };
    win.window = win;
    // eslint-disable-next-line no-new-func
    new Function('window', 'document', 'location', 'localStorage', 'setTimeout', 'clearTimeout', 'requestAnimationFrame', source)(
        win, doc, win.location, win.localStorage, win.setTimeout, win.clearTimeout, win.requestAnimationFrame);
    domReady.forEach(function (fn) { fn(); });
    var accept = elements['scm-btn-accept-all'];
    (accept && accept.listeners.click || []).forEach(function (fn) { fn({ preventDefault: function () {} }); });
    return assigned.filter(function (c) { return c.indexOf('scm_consent=') === 0 && c.indexOf('expires=Thu, 01 Jan 1970') === -1; });
}

var failures = 0, passes = 0;
function check(name, cond, detail) {
    if (cond) { passes++; console.log('PASS  ' + name); }
    else { failures++; console.log('FAIL  ' + name + (detail ? '  -> ' + detail : '')); }
}

var https = acceptAllOn('https:');
check('the consent cookie is written when "accept all" is clicked', https.length === 1, JSON.stringify(https));
check('P8: on HTTPS the consent cookie carries Secure', https.length === 1 && /;\s*Secure(;|$)/.test(https[0]), JSON.stringify(https));
check('P8: SameSite=Lax is kept', https.length === 1 && /;\s*SameSite=Lax/.test(https[0]), JSON.stringify(https));

var http = acceptAllOn('http:');
check('P8: on plain HTTP the cookie has no Secure (the browser would drop it)', http.length === 1 && !/Secure/.test(http[0]), JSON.stringify(http));

console.log('\n' + passes + ' passed, ' + failures + ' failed');
process.exit(failures ? 1 : 0);
