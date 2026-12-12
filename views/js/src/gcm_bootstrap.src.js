/**
 * scm_cookieconsent — Consent Mode v2 head bootstrap (readable source)
 * Minified output is pasted into views/templates/hook/gcm_bootstrap.tpl.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1 — free for SMB,
 *            paid license required for Enterprise. See the LICENSE file.
 */
(function () {
    'use strict';

    var GCM  = window.SCM_GCM_DATA.config;
    var CATS = window.SCM_GCM_DATA.categories;
    var TAGS = window.SCM_GCM_DATA.tags;

    // === 1. dataLayer + gtag() shim BEFORE GTM/gtag.js loads ===
    window.dataLayer = window.dataLayer || [];
    function gtag() { window.dataLayer.push(arguments); }
    if (typeof window.gtag !== 'function') { window.gtag = gtag; }

    // === 2. Read previously stored consent (cookie, then localStorage mirror) ===
    var stored = null;
    var m = document.cookie.match(/(?:^|;)\s*scm_consent=([^;]*)/);
    if (m) { try { stored = JSON.parse(decodeURIComponent(m[1])); } catch (e) { /* malformed consent cookie: no stored choice */ } }
    if (!m || !m[1]) {
        try { stored = JSON.parse(window.localStorage.getItem('scm_consent')); } catch (e) { /* storage blocked or malformed mirror: no stored choice */ }
    }

    // A stored choice counts only while it is a complete object within its lifetime (same rule
    // as the banner script): a stale or incomplete one is no choice. Cookie and mirror are left
    // alone here, the banner clears the mirror and the next save overwrites both.
    var DAY_MS = 86400000;
    var MAX_LIFETIME_DAYS = 365;

    function isWithinLifetime(timestamp) {
        var age = Date.now() - Date.parse(timestamp);
        var lifetimeDays = Math.min(GCM.expiryDays > 0 ? GCM.expiryDays : MAX_LIFETIME_DAYS, MAX_LIFETIME_DAYS);
        return isFinite(age) && age >= -DAY_MS && age <= lifetimeDays * DAY_MS;
    }

    // Signals whose denial makes an unstamped store a choice made before the cookieless notice.
    var GOOGLE_SIGNALS = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization'];
    var COOKIELESS_STAMP_KEY = '__cl';

    // With cookieless measurement on, only a store the banner stamped (or one that grants all
    // four Google signals) was made knowing about the pings; the visitor is asked once more.
    function madeBeforeCookielessNotice(store) {
        if (!GCM.cookieless || store[COOKIELESS_STAMP_KEY] === 1) { return false; }
        var payload = buildPayload(store);
        return GOOGLE_SIGNALS.some(function (sig) { return payload[sig] !== 'granted'; });
    }

    function storeIsValid(store) {
        if (!store || typeof store !== 'object' || Array.isArray(store)) { return false; }
        if (store.__ts !== undefined && !isWithinLifetime(store.__ts)) { return false; }
        var complete = CATS.every(function (cat) {
            return cat.required || Object.prototype.hasOwnProperty.call(store, cat.id);
        });
        return complete && !madeBeforeCookielessNotice(store);
    }

    if (!storeIsValid(stored)) { stored = null; }
    var choiceMade = stored !== null;

    // === 3. Project categories onto the 7 v2 signals (OR-combined grants) ===
    function buildPayload(store) {
        var payload = {};
        GCM.signals.forEach(function (sig) { payload[sig] = 'denied'; });
        CATS.forEach(function (cat) {
            if (!cat.signals.length) { return; }
            var granted = cat.required || !!(store && store[cat.id]);
            if (!granted) { return; }
            cat.signals.forEach(function (sig) { payload[sig] = 'granted'; });
        });
        if (GCM.securityGranted) { payload.security_storage = 'granted'; }
        return payload;
    }

    var initial = buildPayload(stored);
    var currentPayload = copyOf(initial);

    // Expose for the banner JS to reuse
    window.SCM_GCM = {
        config: GCM, categories: CATS, tags: TAGS, stored: stored,
        mode: { ecommerce: 'none', ads: 'none' },
        ready: false
    };

    // Current consent state for other scripts (friction/engagement listeners).
    window.SCM_GCM.granted = function (signal) { return currentPayload[signal] === 'granted'; };

    var consentSubscribers = [];
    window.SCM_GCM.onConsent = function (fn) {
        if (typeof fn === 'function') { consentSubscribers.push(fn); }
    };
    var consentGeneration = 0;

    // Rethrow later so a failing third-party sink is visible but cannot
    // interrupt the rest of the consent propagation.
    function isolated(fn, arg) {
        try { fn(arg); } catch (e) { window.setTimeout(function () { throw e; }, 0); }
    }

    function copyOf(payload) {
        var copy = {};
        for (var k in payload) {
            if (Object.prototype.hasOwnProperty.call(payload, k)) { copy[k] = payload[k]; }
        }
        return copy;
    }

    // One failing subscriber must not break consent propagation to the rest.
    // A subscriber that calls update() bumps the generation: stale payloads
    // are then not delivered to the remaining subscribers.
    function notifyConsentSubscribers(payload) {
        var generation = consentGeneration;
        consentSubscribers.slice().forEach(function (fn) {
            if (generation !== consentGeneration) { return; }
            isolated(function () { fn(copyOf(payload)); });
        });
    }

    // === 4. Consent Mode v2 default — MUST precede any Google tag ===
    if (GCM.enabled) {
        var defaults = {};
        GCM.signals.forEach(function (sig) { defaults[sig] = initial[sig]; });
        if (GCM.waitMs && GCM.waitMs > 0) { defaults.wait_for_update = GCM.waitMs; }

        gtag('consent', 'default', defaults);

        // Privacy-preserving extras. Redaction is not applied while cookieless pings are on:
        // the pings are the measurement and redaction would blank their click identifiers.
        if (GCM.adsRedaction && !GCM.cookieless) { gtag('set', 'ads_data_redaction', true); }
        if (GCM.urlPassthrough) { gtag('set', 'url_passthrough',    true); }

        // Returning visitor: also push an UPDATE. External marketing modules
        // (e.g. TagConcierge GTM) emit their own consent 'default' later in
        // the page — an update outranks any default, so the stored choice
        // survives regardless of snippet order.
        if (stored) { gtag('consent', 'update', initial); }
    }

    // === 4b. Page address privacy (D1, D2) ===
    // Names (lower case, URL-decoded, array brackets cut) that carry a secret or an identity in a
    // PrestaShop front URL: password reset, order confirmation, guest tracking, order detail,
    // newsletter verification, login redirect, voucher by link, cart recovery, admin preview,
    // order detail by reference (checked against the front controllers of 8.1.7, 9.1.5 and 9.2.1).
    var SENSITIVE_PARAMETERS = [
        'token', 'reset_token', 'key', 'secure_key', 'id_customer', 'id_cart', 'id_order',
        'id_order_return', 'id_module', 'order_reference', 'email', 'passwd', 'password', 'back',
        'discount_name', 'token_cart', 'recover_cart', 'adtoken', 'id_employee', 'reference'
    ];
    // Pages whose address is a secret by type, whatever its query holds.
    var URL_SECRET_PAGE_TYPES = ['password', 'order-confirmation', 'guest-tracking'];

    function parameterNameOf(pair) {
        var raw = pair.split('=')[0];
        try { raw = decodeURIComponent(raw); } catch (e) { /* undecodable: the raw name is compared */ }
        return raw.split('[')[0].toLowerCase();
    }

    function isSensitiveParameter(pair) {
        return SENSITIVE_PARAMETERS.indexOf(parameterNameOf(pair)) !== -1;
    }

    function pairsOfQuery(query) {
        var bare = query.replace(/^\?/, '');
        return bare === '' ? [] : bare.split('&');
    }

    function queryHoldsSecret(query) {
        return pairsOfQuery(query).some(isSensitiveParameter);
    }

    // True when the page's own address may not leave the shop: Meta and Clarity cannot rewrite it.
    function onUrlSecretPage() {
        return URL_SECRET_PAGE_TYPES.indexOf(TAGS.pageType) !== -1 || queryHoldsSecret(window.location.search);
    }

    function referrerHoldsSecret() {
        if (!document.referrer) { return false; }
        var link = document.createElement('a');
        link.href = document.referrer;
        return queryHoldsSecret(link.search);
    }

    // Meta and Clarity also send document.referrer unscrubbed, so the page after a secret page
    // (the referrer still carries its query) must not start them either.
    function thirdPartySeesSecretAddress() {
        return onUrlSecretPage() || referrerHoldsSecret();
    }

    // A URL-secret page leaves only its origin in the next page's referrer, which also covers
    // tags inside a GTM container that read document.referrer themselves. Inserted once, at the
    // top of the head, so the policy is in force for the page's own navigations.
    function restrictReferrerOnUrlSecretPage() {
        if (!onUrlSecretPage() || !document.head) { return; }
        var policy = document.createElement('meta');
        policy.name = 'referrer';
        policy.content = 'strict-origin';
        document.head.insertBefore(policy, document.head.firstChild);
    }

    restrictReferrerOnUrlSecretPage();

    // === 5. Meta Pixel — script is NOT loaded until ad consent is granted ===
    // (Stricter than fbq('consent','revoke') alone: no request leaves the
    //  browser before consent — UODO/EROD 5/2020 compliant.)
    var metaLoaded = false;

    function loadMetaPixel() {
        if (metaLoaded || !TAGS.metaPixelId || thirdPartySeesSecretAddress()) { return; }
        metaLoaded = true;
        !function (f, b, e, v, n, t, s) {
            if (f.fbq) { return; }
            n = f.fbq = function () {
                n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
            };
            if (!f._fbq) { f._fbq = n; }
            n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
            t = b.createElement(e); t.async = true; t.src = v;
            s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
        }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
        window.fbq('consent', 'grant');
        // Without it the pixel reads form fields and page text on its own.
        window.fbq('set', 'autoConfig', false, TAGS.metaPixelId);
        window.fbq('init', TAGS.metaPixelId);
        window.fbq('track', 'PageView');
    }

    function applyMetaConsent(payload) {
        if (!TAGS.metaPixelId) { return; }
        if (payload.ad_storage === 'granted' && payload.ad_user_data === 'granted') {
            if (metaLoaded && window.fbq) { window.fbq('consent', 'grant'); }
            else { loadMetaPixel(); }
        } else if (metaLoaded && window.fbq) {
            window.fbq('consent', 'revoke');
        }
    }

    // === 5b. Microsoft Clarity — no request until analytics_storage is granted ===
    // Withdrawal sends clarity('stop'), NOT consent(false) / consentv2 denied:
    // Clarity restarts cookieless tracking 250 ms after a denied consent, so
    // data would keep flowing after withdrawal. update() runs this branch
    // BEFORE gtag('consent','update'): Clarity's Google Consent Mode listener
    // would otherwise send consentv2 denied first. Once stopped, that
    // listener's consentv2 returns early.
    var CLARITY_COOKIES = ['_clck', '_clsk'];
    var CLARITY_OFF = 0, CLARITY_RUNNING = 1, CLARITY_STOPPED = 2;
    var clarityState = CLARITY_OFF;
    var clarityAdStorage = '';

    function claritySend() {
        if (typeof window.clarity === 'function') { window.clarity.apply(window, arguments); }
    }

    function installClarityStub() {
        window.clarity = function () {
            (window.clarity.q = window.clarity.q || []).push(arguments);
        };
    }

    function injectClarityScript() {
        var s = document.createElement('script');
        s.async = true;
        s.src = 'https://www.clarity.ms/tag/' + encodeURIComponent(TAGS.clarityId);
        var first = document.getElementsByTagName('script')[0];
        first.parentNode.insertBefore(s, first);
    }

    function sendClarityConsent(payload) {
        clarityAdStorage = payload.ad_storage;
        claritySend('consentv2', { analytics_Storage: 'granted', ad_Storage: clarityAdStorage });
    }

    function claritySetPageType() { claritySend('set', 'page_type', TAGS.pageType || ''); }

    // Bare host plus every parent domain of the hostname.
    function clarityCookieDomains() {
        var parts = window.location.hostname.split('.');
        var domains = [''];
        for (var i = 0; i < parts.length; i++) {
            domains.push('; domain=' + parts.slice(i).join('.'));
        }
        return domains;
    }

    function deleteClarityCookies() {
        clarityCookieDomains().forEach(function (domain) {
            CLARITY_COOKIES.forEach(function (name) {
                document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + domain;
            });
        });
    }

    function stopClarity() {
        claritySend('stop');
        clarityState = CLARITY_STOPPED;
    }

    function startClarity(payload) {
        if (TAGS.clarityMask) {
            document.documentElement.setAttribute('data-clarity-mask', 'true');
        }
        var alreadyPresent = typeof window.clarity === 'function';
        if (!alreadyPresent) { installClarityStub(); }
        sendClarityConsent(payload);
        claritySetPageType();
        if (!alreadyPresent && !document.querySelector('script[src^="https://www.clarity.ms/tag/"]')) {
            injectClarityScript();
        }
        clarityState = CLARITY_RUNNING;
    }

    function restartClarity(payload) {
        claritySend('start');
        sendClarityConsent(payload);
        claritySetPageType();
        clarityState = CLARITY_RUNNING;
    }

    function applyClarityConsent(payload) {
        if (!TAGS.clarityId) { return; }
        if (payload.analytics_storage === 'granted') {
            if (thirdPartySeesSecretAddress()) { return; }
            if (clarityState === CLARITY_OFF) { startClarity(payload); }
            else if (clarityState === CLARITY_STOPPED) { restartClarity(payload); }
            else if (payload.ad_storage !== clarityAdStorage) { sendClarityConsent(payload); }
        } else {
            if (clarityState === CLARITY_RUNNING) { stopClarity(); }
            // Idempotent: also clears cookies left by an earlier visit or a
            // Clarity instance that ran before consent was withdrawn.
            deleteClarityCookies();
        }
    }

    window.SCM_GCM.clarity = function (name, prioritise) {
        if (clarityState !== CLARITY_RUNNING) { return; }
        claritySend('event', name);
        if (prioritise === true) { claritySend('upgrade', name); }
    };

    // === 6. Consent Mode "basic": tags load on a grant, events wait for it ===
    // Nothing optional is requested until the visitor (or a stored choice) has granted a
    // category that needs it (D1). Events raised earlier are kept in memory only: never
    // pushed to the dataLayer, never stored, dropped on a reject or when the page is left (D3).
    var ANY_TAG_SIGNALS = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization'];
    var QUEUE_CAP = 100;
    var pending = [];
    var onceMem = {};
    var loaded = { gtm: false, gtagjs: false, ga4: false, ads: false };

    function isGranted(payload, sig) { return payload[sig] === 'granted'; }

    function tagGrant(payload) {
        for (var i = 0; i < ANY_TAG_SIGNALS.length; i++) {
            if (isGranted(payload, ANY_TAG_SIGNALS[i])) { return true; }
        }
        return false;
    }

    // With cookieless measurement the Google tag also loads after a reject, with denied signals;
    // before any choice nothing loads either way.
    function measurementAllowed(payload) {
        return tagGrant(payload) || (!!GCM.cookieless && choiceMade);
    }

    // Once-guard recorded at DELIVERY time (D4). Storage blocked: in-memory fallback.
    function once(key) {
        if (!key) { return true; }
        try {
            if (window.sessionStorage) {
                if (window.sessionStorage.getItem(key)) { return false; }
                window.sessionStorage.setItem(key, '1');
                return true;
            }
        } catch (e) { /* sessionStorage blocked: in-memory once-guard below */ }
        if (onceMem[key]) { return false; }
        onceMem[key] = true;
        return true;
    }

    function dispatchTrack(name, params) {
        if (window.SCM_GCM.mode.ecommerce === 'gtag') {
            gtag('event', name, params);
        } else {
            // GTM (or no Google tag): the dataLayer object pair GTM triggers read.
            window.dataLayer.push({ ecommerce: null });
            window.dataLayer.push({ event: name, ecommerce: params });
        }
    }

    // The Ads conversion needs ad_storage (D5): mode.ads becomes 'gtag' only after the
    // advertising grant has loaded the Ads config. In GTM mode the conversion is the container's.
    function dispatchPurchase(p) {
        dispatchTrack('purchase', p);
        if (adsConversionPermitted() && TAGS.adsId && TAGS.adsConversionLabel) {
            gtag('event', 'conversion', {
                send_to:        TAGS.adsId + '/' + TAGS.adsConversionLabel,
                value:          p.value,
                currency:       p.currency,
                transaction_id: p.transaction_id
            });
        }
    }

    // The cart id is the tail of the begin_checkout once-key; 0 or unparsable means no id, and
    // without it Google Ads cannot de-duplicate the conversion, so none is sent.
    var BEGIN_CHECKOUT_KEY_PREFIX = 'scm_begin_';

    function checkoutTransactionId(onceKey) {
        if (!onceKey || onceKey.indexOf(BEGIN_CHECKOUT_KEY_PREFIX) !== 0) { return ''; }
        var cartId = parseInt(onceKey.substring(BEGIN_CHECKOUT_KEY_PREFIX.length), 10);
        return cartId > 0 ? 'checkout-' + cartId : '';
    }

    // Delivered checkouts whose conversion waits for the advertising grant (memory only, like pending).
    var checkoutsAwaitingAds = [];

    function moduleSendsCheckoutConversion() {
        return !!(TAGS.adsId && TAGS.adsCheckoutLabel && (!TAGS.gtmId || TAGS.adsForceDirect));
    }

    // Same ad_storage rule as the purchase conversion; runs only when begin_checkout was delivered.
    function dispatchCheckoutConversion(p, onceKey) {
        dispatchTrack('begin_checkout', p);
        if (!moduleSendsCheckoutConversion() || !checkoutTransactionId(onceKey)) { return; }
        if (adsConversionPermitted()) { sendCheckoutConversion(p, onceKey); }
        else {
            checkoutsAwaitingAds.push([p, onceKey]);
            if (checkoutsAwaitingAds.length > QUEUE_CAP) { checkoutsAwaitingAds.shift(); }
        }
    }

    // mode.ads stays 'gtag' after a partial withdrawal, so the current grants are checked too.
    function adsConversionGranted(payload) {
        return isGranted(payload, 'ad_storage') && isGranted(payload, 'ad_user_data');
    }

    // The conversion ping carries no personal data (no user_data), so with cookieless measurement
    // a made choice is enough; any personal-data field stays behind SCM_GCM.userDataAllowed().
    function adsConversionPermitted() {
        if (window.SCM_GCM.mode.ads !== 'gtag') { return false; }
        return GCM.cookieless ? choiceMade : adsConversionGranted(currentPayload);
    }

    function flushCheckoutsAwaitingAds() {
        if (!adsConversionPermitted()) { return; }
        var waiting = checkoutsAwaitingAds;
        checkoutsAwaitingAds = [];
        waiting.forEach(function (w) { sendCheckoutConversion(w[0], w[1]); });
    }

    // The server supplies a basis-adjusted value under net_products; absent, the event value stands.
    function checkoutConversionValue(p) {
        var served = window.SCM_ECOM && window.SCM_ECOM.checkoutValue;
        return typeof served === 'number' && isFinite(served) ? served : p.value;
    }

    function sendCheckoutConversion(p, onceKey) {
        gtag('event', 'conversion', {
            send_to:        TAGS.adsId + '/' + TAGS.adsCheckoutLabel,
            value:          checkoutConversionValue(p),
            currency:       p.currency,
            transaction_id: checkoutTransactionId(onceKey)
        });
    }

    // Non-ecommerce GA4 events (login, sign_up, search): same mode and queue
    // as track(), but GTM users expect FLAT keys — no { ecommerce: null }
    // reset and no ecommerce wrapper. ES5 key copy (no Object.assign).
    function dispatchFlat(name, params) {
        if (window.SCM_GCM.mode.ecommerce === 'gtag') {
            gtag('event', name, params);
            return;
        }
        var obj = { event: name };
        for (var k in params) {
            if (Object.prototype.hasOwnProperty.call(params, k)) { obj[k] = params[k]; }
        }
        window.dataLayer.push(obj);
    }

    // Shopping steps shown in Clarity: the event name only, never an order reference or a value.
    var CLARITY_SHOPPING_STEPS = [
        'view_item', 'add_to_cart', 'begin_checkout', 'add_shipping_info', 'add_payment_info', 'purchase'
    ];

    function reportShoppingStep(name) {
        if (CLARITY_SHOPPING_STEPS.indexOf(name) !== -1) { window.SCM_GCM.clarity(name, false); }
    }

    // Cookieless-only = cookieless measurement on and no analytics grant: nothing a visitor typed
    // may leave. Events carrying typed text are dropped, the typed or link fields of the others
    // are stripped. Ads conversions are built elsewhere and keep transaction_id.
    var COOKIELESS_ONLY_POLICY = {
        drop: ['search', 'search_no_results', 'shop_error', 'voucher_rejected', 'filter_no_results'],
        strip: {
            begin_checkout: ['coupon'], add_shipping_info: ['coupon'], add_payment_info: ['coupon'],
            purchase: ['coupon'], cart_error: ['error_message'], outbound_click: ['link_url'],
            document_download: ['file_name', 'link_url']
        }
    };

    function inCookielessOnlyMode() {
        return !!GCM.cookieless && !isGranted(currentPayload, 'analytics_storage');
    }

    function withoutFields(params, fields) {
        var kept = {};
        for (var k in params) {
            if (Object.prototype.hasOwnProperty.call(params, k) && fields.indexOf(k) === -1) { kept[k] = params[k]; }
        }
        return kept;
    }

    // The entry to deliver in cookieless-only mode (a copy when stripped), or null when it is dropped.
    function screenedForCookielessOnly(q) {
        var isPurchase = q[0] === 'purchase';
        var name = isPurchase ? 'purchase' : q[1];
        if (COOKIELESS_ONLY_POLICY.drop.indexOf(name) !== -1) { return null; }
        var fields = Object.prototype.hasOwnProperty.call(COOKIELESS_ONLY_POLICY.strip, name)
            ? COOKIELESS_ONLY_POLICY.strip[name] : null;
        var paramsAt = isPurchase ? 1 : 2;
        if (!fields || !q[paramsAt] || typeof q[paramsAt] !== 'object') { return q; }
        var screened = q.slice();
        screened[paramsAt] = withoutFields(q[paramsAt], fields);
        return screened;
    }

    // entry = [kind, a, b, guardKey]; the policy runs before the once-guard so a dropped event consumes none.
    function deliver(entry) {
        var q = inCookielessOnlyMode() ? screenedForCookielessOnly(entry) : entry;
        if (!q || !once(q[3])) { return; }
        if (q[0] === 'purchase') { dispatchPurchase(q[1]); reportShoppingStep('purchase'); }
        else if (q[0] === 'event') { dispatchFlat(q[1], q[2]); }
        else {
            if (q[1] === 'begin_checkout') { dispatchCheckoutConversion(q[2], q[3]); }
            else { dispatchTrack(q[1], q[2]); }
            reportShoppingStep(q[1]);
        }
    }

    function submit(entry) {
        if (window.SCM_GCM.ready) { deliver(entry); return; }
        pending.push(entry);
        if (pending.length > QUEUE_CAP) { pending.shift(); }
    }

    // Optional last argument = once-guard key (checked and recorded at delivery).
    window.SCM_GCM.event = function (name, params, guardKey) {
        submit(['event', name, params || {}, guardKey]);
    };

    window.SCM_GCM.track = function (name, params, guardKey) {
        submit(['track', name, params, guardKey]);
    };

    window.SCM_GCM.purchase = function (payload, guardKey) {
        submit(['purchase', payload, null, guardKey]);
    };

    window.SCM_GCM.adsAllowed = function () {
        return adsConversionPermitted();
    };

    // The only gate for any user_data field: unlike the conversion permission it never opens by a mere choice.
    window.SCM_GCM.userDataAllowed = function () {
        return isGranted(currentPayload, 'ad_user_data');
    };

    function moduleSendsPaidConversion() {
        return !!(TAGS.adsId && TAGS.adsPaidLabel && (!TAGS.gtmId || TAGS.adsForceDirect));
    }

    // Payment-complete conversion: the server already decided "paid" and spent the once-per-order claim.
    window.SCM_GCM.paidConversion = function (c) {
        if (!c || !moduleSendsPaidConversion() || !adsConversionPermitted()) { return false; }
        gtag('event', 'conversion', {
            send_to:        TAGS.adsId + '/' + TAGS.adsPaidLabel,
            value:          c.value,
            currency:       c.currency,
            transaction_id: c.transaction_id
        });
        return true;
    };

    // A grant exists and its tag has been started: deliver the page's queued events in order.
    function becomeReady() {
        window.SCM_GCM.ready = true;
        var queue = pending;
        pending = [];
        queue.forEach(deliver);
        flushCheckoutsAwaitingAds();
    }

    function loadScript(src, onError) {
        var s = document.createElement('script');
        s.async = true;
        s.src = src;
        if (onError) { s.onerror = function () { s.onerror = null; onError(); }; }
        var first = document.getElementsByTagName('script')[0];
        first.parentNode.insertBefore(s, first);
    }

    // The module's own gtag.js request. Google answers 404 for an id it does not serve as a
    // loader (for example a GA4 id combined into an Ads tag), and the commands queued for the
    // other ids would never run. So a refused id is followed by the next configured id, each id
    // at most once per page, and the dataLayer queue is replayed by the library that loads.
    var GTAG_LIBRARY_URL = 'https://www.googletagmanager.com/gtag/js?id=';
    var gtagLibrary = { configuredIds: [], triedIds: [], failed: false };

    // A fallback must not load Google for an id whose own consent was withdrawn meanwhile.
    function idStillAllowed(entry) {
        return isGranted(currentPayload, entry.signal) || (!!GCM.cookieless && choiceMade);
    }

    function untriedAllowedConfiguredId() {
        for (var i = 0; i < gtagLibrary.configuredIds.length; i++) {
            var entry = gtagLibrary.configuredIds[i];
            if (gtagLibrary.triedIds.indexOf(entry.id) === -1 && idStillAllowed(entry)) { return entry.id; }
        }
        return '';
    }

    function requestGtagLibrary(id) {
        gtagLibrary.triedIds.push(id);
        loadScript(GTAG_LIBRARY_URL + encodeURIComponent(id), function () { gtagLibraryRefused(id); });
    }

    // A failure is always logged; the next id is requested only while its own consent holds.
    function gtagLibraryRefused(id) {
        gtagLibrary.failed = true;
        if (window.console && window.console.warn) {
            window.console.warn('scm_cookieconsent: gtag.js failed for ' + id);
        }
        var next = untriedAllowedConfiguredId();
        if (next) { requestGtagLibrary(next); }
    }

    // A later grant can configure an id after the library failed: that id gets its own try.
    function retryFailedGtagLibraryWith(id) {
        if (gtagLibrary.failed) { requestGtagLibrary(id); }
    }

    // A config that runs only because of cookieless measurement must not carry the page address
    // as is: order keys and reset tokens live in the query. Only the ad click parameters and the
    // named campaign tags stay (an exact list of names), and only with a short value of safe
    // characters, because a campaign value is free text (a newsletter link can carry an e-mail
    // address in utm_term); the referrer is cut to its origin.
    var CLICK_PARAMETERS = [
        'gclid', 'gbraid', 'wbraid', 'dclid',
        'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
        'utm_source_platform', 'utm_creative_format', 'utm_marketing_tactic'
    ];

    var SAFE_CAMPAIGN_VALUE = /^[A-Za-z0-9_.-]{1,64}$/;

    function rawValueOf(pair) {
        var at = pair.indexOf('=');
        return at === -1 ? '' : pair.slice(at + 1);
    }

    // The raw value is returned when it cannot be decoded: the campaign whitelist then fails on it.
    function decodedValueOf(pair) {
        var raw = rawValueOf(pair);
        try { return decodeURIComponent(raw); } catch (e) { return raw; }
    }

    // One decision for "this text may carry an e-mail address": it cannot be decoded (never fall
    // back to the raw text), or the decoded text holds an at sign, its fullwidth form, or an
    // encoded percent sign / at sign left over from double encoding.
    var ADDRESS_SIGN = /[@\uFF20]|%40|%25/i;

    function holdsAddressSign(encoded) {
        try { return ADDRESS_SIGN.test(decodeURIComponent(encoded)); } catch (e) { return true; }
    }

    function isClickParameter(pair) {
        return CLICK_PARAMETERS.indexOf(pair.split('=')[0]) !== -1 && SAFE_CAMPAIGN_VALUE.test(decodedValueOf(pair));
    }

    // Google's rule: no e-mail address in a page address, whatever the parameter is called.
    function valueHoldsAtSign(pair) {
        return holdsAddressSign(rawValueOf(pair));
    }

    function withoutAtSignValues(query) {
        return pairsOfQuery(query).filter(function (pair) { return !valueHoldsAtSign(pair); }).join('&');
    }

    function clickParametersOfQuery(query) {
        return query.replace(/^\?/, '').split('&').filter(isClickParameter).join('&');
    }

    function referrerOrigin(referrer) {
        var link = document.createElement('a');
        link.href = referrer;
        return /^https?:$/.test(link.protocol) ? link.protocol + '//' + link.host + '/' : '';
    }

    function cookielessPageParams() {
        var where = window.location;
        var clicks = clickParametersOfQuery(where.search);
        var params = { page_location: where.origin + where.pathname + (clicks ? '?' + clicks : '') };
        var origin = document.referrer ? referrerOrigin(document.referrer) : '';
        if (origin) { params.page_referrer = origin; }
        return params;
    }

    // Granted configs: the page address is the shop's own unless it is a secret (D1). A URL-secret
    // page keeps only the click parameters and loses the fragment; the referrer loses sensitive names.
    // A path segment that may carry an e-mail address (unsubscribe or confirmation links) is replaced.
    var REDACTED_SEGMENT = 'redacted';

    function pathWithoutAddressSigns(pathname) {
        return pathname.split('/').map(function (segment) {
            return holdsAddressSign(segment) ? REDACTED_SEGMENT : segment;
        }).join('/');
    }

    function grantedPageParams() {
        var where = window.location;
        var base = where.origin + pathWithoutAddressSigns(where.pathname);
        var params = { page_location: onUrlSecretPage()
            ? base + (clickParametersOfQuery(where.search) ? '?' + clickParametersOfQuery(where.search) : '')
            : base + (withoutAtSignValues(where.search) ? '?' + withoutAtSignValues(where.search) : '') };
        var referrer = document.referrer ? referrerWithoutSecrets(document.referrer) : '';
        if (referrer) { params.page_referrer = referrer; }
        return params;
    }

    function referrerWithoutSecrets(referrer) {
        var link = document.createElement('a');
        link.href = referrer;
        if (!/^https?:$/.test(link.protocol)) { return ''; }
        var kept = pairsOfQuery(link.search).filter(function (pair) { return !isSensitiveParameter(pair) && !valueHoldsAtSign(pair); }).join('&');
        return link.protocol + '//' + link.host + pathWithoutAddressSigns(link.pathname) + (kept ? '?' + kept : '');
    }

    function bareConfig(id) { return function () { gtag('config', id, grantedPageParams()); }; }

    function cookielessConfig(id) { return function () { gtag('config', id, cookielessPageParams()); }; }

    // Idempotent (D1): remembers what this page already loaded, requests gtag.js / gtm.js at
    // most once and only adds a `config` for a newly granted id. With nothing granted it does
    // nothing — no request, no cookie, no cookieless ping.
    //
    // Phases, so the tag sees the right consent state: (1) the script is requested,
    // (2) `between` runs (the consent update), (3) the dataLayer commands that start the tag
    // (`gtm.start`, `js`, `config`) are pushed. Both gtag.js and gtm.js read the dataLayer in
    // order once loaded, so a `config` pushed before the update would be evaluated as denied.
    function loadTags(payload, between) {
        var cmds = [];
        var mode = window.SCM_GCM.mode;

        if (GCM.enabled && measurementAllowed(payload)) {
            // Cookieless: the Google tag is configured for every id, its signals stay denied.
            var analytics = isGranted(payload, 'analytics_storage') || !!GCM.cookieless;
            var ads       = isGranted(payload, 'ad_storage') || !!GCM.cookieless;

            // A gtag.js another module already requested: reuse it, never request a second one.
            var externalGtag = !loaded.gtagjs
                && !!document.querySelector('script[src*="googletagmanager.com/gtag/js?"]');

            // Runtime dedup: other modules print their snippets after this bootstrap, so
            // the check runs here (DOMContentLoaded or later), not when the script executes.
            var hasGtm = loaded.gtm || !!window.google_tag_manager
                || !!document.querySelector('script[src*="googletagmanager.com/gtm.js?"]');

            // GTM — the preferred path. No <noscript> iframe on purpose: without JS no
            // consent can be given, so it would fire without a legal basis.
            if (TAGS.gtmId && !hasGtm) {
                loaded.gtm = true;
                hasGtm = true;
                loadScript('https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(TAGS.gtmId));
                cmds.push(function () {
                    window.dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
                });
            }

            var directTag = function (id, ownSignal) {
                gtagLibrary.configuredIds.push({ id: id, signal: ownSignal });
                if (!loaded.gtagjs) {
                    loaded.gtagjs = true;
                    if (!externalGtag) {
                        requestGtagLibrary(id);
                        cmds.push(function () { gtag('js', new Date()); });
                    }
                } else {
                    retryFailedGtagLibraryWith(id);
                }
                cmds.push(isGranted(payload, ownSignal) ? bareConfig(id) : cookielessConfig(id));
            };

            if (hasGtm) {
                mode.ecommerce = 'gtm';
                mode.ads = 'container';
            } else if ((TAGS.ga4Id || TAGS.adsId) && !TAGS.gtmId) {
                // gtag.js direct — FALLBACK ONLY when no GTM container exists at all.
                // Each category adds only its own config: analytics -> GA4, advertising -> Ads.
                if (analytics && TAGS.ga4Id && !loaded.ga4) { loaded.ga4 = true; directTag(TAGS.ga4Id, 'analytics_storage'); }
                if (ads && TAGS.adsId && !loaded.ads)       { loaded.ads = true;  directTag(TAGS.adsId, 'ad_storage'); }
                if (loaded.ga4 || loaded.ads) { mode.ecommerce = 'gtag'; }
                if (loaded.ads) { mode.ads = 'gtag'; }
            }

            // Ads-only direct tag — opt-in, works next to a container or an external
            // gtag.js. Configures the AW id only (never GA4: no double-counting).
            if (ads && !loaded.ads && TAGS.adsForceDirect && TAGS.adsId) {
                loaded.ads = true;
                directTag(TAGS.adsId, 'ad_storage');
                mode.ads = 'gtag';
            }
        }

        if (between) { between(); }
        cmds.forEach(function (c) { c(); });
    }

    // === 7. Public update API — called by the banner after a user choice ===
    // D2 order: tag requested, consent `update`, `scm_consent_update`, then the queue.
    window.SCM_GCM.update = function (storeObj) {
        var payload = buildPayload(storeObj);
        currentPayload = copyOf(payload);
        consentGeneration++;
        choiceMade = true;
        var grant = measurementAllowed(payload);
        // Clarity right before the consent update: its own Consent Mode listener would otherwise
        // see the update first and send consentv2 denied.
        var pushUpdate = function () {
            isolated(applyClarityConsent, payload);
            if (GCM.enabled) { gtag('consent', 'update', payload); }
        };

        if (grant) { loadTags(payload, pushUpdate); } else { pushUpdate(); }
        isolated(applyMetaConsent, payload);
        // Custom event for GTM triggers (fire tags on consent change)
        window.dataLayer.push({ event: 'scm_consent_update', scm_consent: payload });

        if (grant) {
            becomeReady();
        } else {
            // Reject / withdrawal: nothing pending is ever delivered, later events wait again.
            window.SCM_GCM.ready = false;
            pending = [];
        }
        if (!GCM.cookieless && !adsConversionGranted(payload)) { checkoutsAwaitingAds = []; }
        notifyConsentSubscribers(payload);
    };

    // === 8. Returning visitor with a stored grant — DOMContentLoaded ===
    // The default and the update are already in the dataLayer (head); load the tag the stored
    // choice allows, then deliver the events raised so far.
    function startFromStored() {
        if (measurementAllowed(initial)) {
            loadTags(initial);
            becomeReady();
        }
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', startFromStored);
    } else {
        startFromStored();
    }

    // === 9. Returning visitor with stored consent → apply Meta and Clarity immediately ===
    applyMetaConsent(initial);
    applyClarityConsent(initial);
}());
