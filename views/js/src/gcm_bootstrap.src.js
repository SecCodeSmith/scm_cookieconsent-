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
    if (m) { try { stored = JSON.parse(decodeURIComponent(m[1])); } catch (e) {} }
    if (!stored) {
        try { stored = JSON.parse(window.localStorage.getItem('scm_consent')); } catch (e) {}
    }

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

        if (GCM.region && GCM.region.length) {
            // Region-scoped: only listed countries get denied-by-default
            gtag('consent', 'default', Object.assign({}, defaults, { region: GCM.region }));

            // Outside the listed region — full grant (no consent required by law)
            var grants = {};
            GCM.signals.forEach(function (sig) { grants[sig] = 'granted'; });
            gtag('consent', 'default', grants);
        } else {
            gtag('consent', 'default', defaults);
        }

        // Privacy-preserving extras
        if (GCM.adsRedaction)   { gtag('set', 'ads_data_redaction', true); }
        if (GCM.urlPassthrough) { gtag('set', 'url_passthrough',    true); }

        // Returning visitor: also push an UPDATE. External marketing modules
        // (e.g. TagConcierge GTM) emit their own consent 'default' later in
        // the page — an update outranks any default, so the stored choice
        // survives regardless of snippet order.
        if (stored) { gtag('consent', 'update', initial); }
    }

    // === 5. Meta Pixel — script is NOT loaded until ad consent is granted ===
    // (Stricter than fbq('consent','revoke') alone: no request leaves the
    //  browser before consent — UODO/EROD 5/2020 compliant.)
    var metaLoaded = false;

    function loadMetaPixel() {
        if (metaLoaded || !TAGS.metaPixelId) { return; }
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
        window.fbq('init', TAGS.metaPixelId);
        window.fbq('track', 'PageView');
    }

    function applyMetaConsent(payload) {
        if (!TAGS.metaPixelId) { return; }
        if (payload.ad_storage === 'granted') {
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

    // === 6. Public update API — called by the banner after a user choice ===
    window.SCM_GCM.update = function (storeObj) {
        var payload = buildPayload(storeObj);
        currentPayload = copyOf(payload);
        consentGeneration++;
        isolated(applyClarityConsent, payload);
        if (GCM.enabled) { gtag('consent', 'update', payload); }
        isolated(applyMetaConsent, payload);
        // Custom event for GTM triggers (fire tags on consent change)
        window.dataLayer.push({ event: 'scm_consent_update', scm_consent: payload });
        notifyConsentSubscribers(payload);
    };

    // === 7+8. Google tag injection — deferred to DOMContentLoaded ===
    // This bootstrap is printed FIRST in <head>, so at execution time it
    // cannot see snippets that other marketing modules print after it.
    // Deferring to DOMContentLoaded lets the runtime dedup check observe the
    // whole document: if another module already pulled gtm.js / gtag.js, we
    // skip ours (consent default/update governs its tags anyway). Server-side
    // "installed module" detection proved unreliable — an installed module is
    // not necessarily an emitting one.
    //
    // The same pass resolves the ecommerce / Ads routing mode ONCE, then
    // flushes any track()/purchase() calls queued before it ran (scm_ecommerce.js
    // and the inline purchase snippet may execute earlier than DOMContentLoaded).
    var pending = [];

    function dispatchTrack(name, params) {
        if (window.SCM_GCM.mode.ecommerce === 'gtag') {
            gtag('event', name, params);
        } else {
            // GTM (or no Google tag): the dataLayer object pair GTM triggers read.
            window.dataLayer.push({ ecommerce: null });
            window.dataLayer.push({ event: name, ecommerce: params });
        }
    }

    function dispatchPurchase(p) {
        dispatchTrack('purchase', p);
        if (window.SCM_GCM.mode.ads === 'gtag' && TAGS.adsId && TAGS.adsConversionLabel) {
            gtag('event', 'conversion', {
                send_to:        TAGS.adsId + '/' + TAGS.adsConversionLabel,
                value:          p.value,
                currency:       p.currency,
                transaction_id: p.transaction_id
            });
        }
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

    window.SCM_GCM.event = function (name, params) {
        params = params || {};
        if (!window.SCM_GCM.ready) { pending.push(['event', name, params]); return; }
        dispatchFlat(name, params);
    };

    window.SCM_GCM.track = function (name, params) {
        if (!window.SCM_GCM.ready) { pending.push(['track', name, params]); return; }
        dispatchTrack(name, params);
    };

    window.SCM_GCM.purchase = function (payload) {
        if (!window.SCM_GCM.ready) { pending.push(['purchase', payload]); return; }
        dispatchPurchase(payload);
    };

    function finish(mode) {
        window.SCM_GCM.mode = mode;
        window.SCM_GCM.ready = true;
        var queue = pending;
        pending = [];
        queue.forEach(function (q) {
            if (q[0] === 'purchase') { dispatchPurchase(q[1]); }
            else if (q[0] === 'event') { dispatchFlat(q[1], q[2]); }
            else { dispatchTrack(q[1], q[2]); }
        });
    }

    function loadGtagJs(id) {
        var gs = document.createElement('script');
        gs.async = true;
        gs.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id);
        var first = document.getElementsByTagName('script')[0];
        first.parentNode.insertBefore(gs, first);
        gtag('js', new Date());
    }

    function injectGoogleTags() {
        var mode = { ecommerce: 'none', ads: 'none' };
        if (!GCM.enabled) { finish(mode); return; }

        var hasGtm = !!window.google_tag_manager
            || !!document.querySelector('script[src*="googletagmanager.com/gtm.js?"]');
        var hasGtagScript = !!document.querySelector('script[src*="googletagmanager.com/gtag/js?"]');
        var ownDirect = false;

        // GTM — the preferred path. No <noscript> iframe on purpose: without
        // JS no consent can be given, so it would fire without a legal basis.
        if (TAGS.gtmId && !hasGtm) {
            (function (w, d, s, l, i) {
                w[l] = w[l] || [];
                w[l].push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });
                var f = d.getElementsByTagName(s)[0], j = d.createElement(s);
                j.async = true;
                j.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(i);
                f.parentNode.insertBefore(j, f);
            })(window, document, 'script', 'dataLayer', TAGS.gtmId);
            hasGtm = true;
        }

        if (hasGtm) {
            mode.ecommerce = 'gtm';
            mode.ads = 'container';
        } else if ((TAGS.ga4Id || TAGS.adsId) && !TAGS.gtmId && !hasGtagScript) {
            // gtag.js direct — FALLBACK ONLY when no GTM container exists at all.
            // With GTM present, GA4/Ads tags belong in the container — loading
            // gtag.js next to it double-counts.
            loadGtagJs(TAGS.ga4Id || TAGS.adsId);
            if (TAGS.ga4Id) { gtag('config', TAGS.ga4Id); }
            if (TAGS.adsId) { gtag('config', TAGS.adsId); }
            ownDirect = true;
            mode.ecommerce = 'gtag';
            mode.ads = TAGS.adsId ? 'gtag' : 'none';
        }

        // Ads-only direct tag — opt-in, works next to a container or an external
        // gtag.js. Configures the AW id only (never GA4: no double-counting).
        if (!ownDirect && TAGS.adsForceDirect && TAGS.adsId) {
            loadGtagJs(TAGS.adsId);
            gtag('config', TAGS.adsId);
            mode.ads = 'gtag';
        }

        finish(mode);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectGoogleTags);
    } else {
        injectGoogleTags();
    }

    // === 9. Returning visitor with stored consent → apply Meta and Clarity immediately ===
    applyMetaConsent(initial);
    applyClarityConsent(initial);
}());
