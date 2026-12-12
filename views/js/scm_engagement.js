/**
 * scm_cookieconsent — GA4 engagement events
 *
 * Conversions that are not purchases, plus product interest. No personal data
 * is sent: no e-mail, phone number, contact link, query string or fragment.
 *
 *   generate_lead    — contact form sent / newsletter subscribed (SCM_EC.leads, once per id)
 *   contact_click    — tel:, mailto:, sms:, WhatsApp, Messenger link (method + location only)
 *   outbound_click   — link to another host (domain + path, max 100 chars)
 *   document_download— pdf/doc/xls/... link or product attachment
 *   select_content   — product thumbnail, zoom, tab, quick view (once per page view)
 *   share            — share-buttons module click
 *   add_to_wishlist  — wishlist module confirmed an add (ecommerce shape)
 *
 * Routing: flat events go through window.SCM_GCM.event(), the wishlist event
 * through the ecommerce shape. If the bootstrap is missing nothing is emitted.
 * Listeners never cancel,
 * stop or delay a click. Only generate_lead is mirrored to Clarity.
 *
 * ES5 / no dependencies / IIFE / no Element.closest, no Object.assign (IE 11).
 * Item mapping comes from window.SCM_ECOM (scm_ecommerce.js).
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1 — free for SMB,
 *            paid license required for Enterprise. See the LICENSE file.
 */
(function () {
    'use strict';

    var EC = window.SCM_EC || {};

    var MAX_TEXT_LENGTH = 100;
    var WISHLIST_CONFIRM_WINDOW_MS = 5000;
    var RETRY_MS = 400;
    var LEAD_KEY_PREFIX = 'scm_lead_';
    var MAX_EVENTS_PER_PAGE = 30;

    var SELECTORS = {
        thumbnail: '.js-thumb, [data-ps-ref="product-thumbnail"]',
        zoom: '[data-target="#product-modal"], [data-bs-target="#product-modal"], .js-product-images-modal',
        tab: '.nav-tabs a[data-toggle="tab"], .accordion-button[data-bs-target^="#product_"]',
        share: '.social-sharing a'
    };

    var DOCUMENT_EXTENSIONS = [
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'ppt', 'pptx',
        'odt', 'ods', 'txt', 'zip', 'rar', '7z'
    ];
    var SHARE_METHODS = ['facebook', 'twitter', 'pinterest', 'linkedin', 'whatsapp', 'email'];
    var CONTACT_HOSTS = { 'wa.me': 'whatsapp', 'api.whatsapp.com': 'whatsapp', 'm.me': 'messenger' };
    var CONTACT_SCHEMES = { 'tel:': 'phone', 'mailto:': 'email', 'sms:': 'sms' };

    /* ===== helpers ===== */

    function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

    function contains(list, value) {
        for (var i = 0; i < list.length; i++) { if (list[i] === value) { return true; } }
        return false;
    }

    function trim(x) { return String(x == null ? '' : x).replace(/^\s+|\s+$/g, ''); }

    function cap(text) { return String(text).slice(0, MAX_TEXT_LENGTH); }

    function copyInto(target, source) {
        for (var k in source) { if (hasOwn(source, k)) { target[k] = source[k]; } }
        return target;
    }

    function pageType() {
        try {
            var name = window.prestashop && prestashop.page && prestashop.page.page_name;
            if (name) { return String(name); }
        } catch (e) { /* no prestashop page object: server-side page type below */ }
        return EC.pageType || '';
    }

    function ecom() { return window.SCM_ECOM || null; }

    /* ===== delivery ===== */

    function withPageType(params) {
        var out = copyInto({}, params);
        out.page_type = pageType();
        return out;
    }

    // Without the consent bootstrap there is no Consent Mode default, so nothing
    // is emitted (and nothing is thrown, the click goes on).
    function bootstrapOf(method) {
        var gcm = window.SCM_GCM;
        return gcm && typeof gcm[method] === 'function' ? gcm : null;
    }

    // One budget for every engagement event of a page view, so a looping
    // script or a hammered link cannot flood the property.
    var eventsSent = 0;
    function reserveEventSlot() {
        if (eventsSent >= MAX_EVENTS_PER_PAGE) { return false; }
        eventsSent += 1;
        return true;
    }

    function pushFlat(name, params) {
        var gcm = bootstrapOf('event');
        if (!gcm || !reserveEventSlot()) { return false; }
        gcm.event(name, withPageType(params));
        return true;
    }

    // Ecommerce shape: page_type travels inside the ecommerce params in every mode.
    function pushEcommerce(name, ecommerce) {
        var gcm = bootstrapOf('track');
        if (!gcm || !reserveEventSlot()) { return; }
        gcm.track(name, withPageType(ecommerce));
    }

    function mirrorToClarity(name) {
        if (window.SCM_GCM && typeof window.SCM_GCM.clarity === 'function') {
            window.SCM_GCM.clarity(name, false);
        }
    }

    // sessionStorage once-guard, checked before and set after a successful emit.
    // Storage blocked → once per page.
    var sentMem = {};
    function alreadySent(key) {
        try {
            if (window.sessionStorage) { return !!window.sessionStorage.getItem(key); }
        } catch (e) { /* sessionStorage blocked: in-memory fallback below */ }
        return !!sentMem[key];
    }

    function markSent(key) {
        try {
            if (window.sessionStorage) { window.sessionStorage.setItem(key, '1'); return; }
        } catch (e) { /* sessionStorage blocked: in-memory fallback below */ }
        sentMem[key] = true;
    }

    var seenThisPage = {};
    function firstTimeThisPage(key) {
        if (seenThisPage[key]) { return false; }
        seenThisPage[key] = true;
        return true;
    }

    /* ===== DOM helpers ===== */

    function matches(el, selector) {
        var fn = el.matches || el.msMatchesSelector || el.webkitMatchesSelector;
        return typeof fn === 'function' && fn.call(el, selector);
    }

    function isElement(node) { return !!node && node.nodeType === 1; }

    function closestMatching(node, selector) {
        while (isElement(node)) {
            if (matches(node, selector)) { return node; }
            node = node.parentNode;
        }
        return null;
    }

    function closestLink(node) {
        while (isElement(node)) {
            if (node.tagName === 'A' && node.getAttribute('href') !== null) { return node; }
            node = node.parentNode;
        }
        return null;
    }

    function linkLocation(link) {
        var node = link;
        while (isElement(node)) {
            if (node.tagName === 'HEADER' || node.id === 'header') { return 'header'; }
            if (node.tagName === 'FOOTER' || node.id === 'footer') { return 'footer'; }
            node = node.parentNode;
        }
        var page = pageType();
        if (page === 'product') { return 'product'; }
        return page === 'contact' ? 'contact_page' : 'other';
    }

    /* ===== links ===== */

    function contactMethodOf(href) {
        var text = trim(href).toLowerCase();
        for (var scheme in CONTACT_SCHEMES) {
            if (hasOwn(CONTACT_SCHEMES, scheme) && text.indexOf(scheme) === 0) {
                return CONTACT_SCHEMES[scheme];
            }
        }
        var host = /^(?:https?:)?\/\/([^\/?#:]+)(?:[:\/?#]|$)/.exec(text);
        return host && hasOwn(CONTACT_HOSTS, host[1]) ? CONTACT_HOSTS[host[1]] : null;
    }

    function parseUrl(href) {
        var a = document.createElement('a');
        a.href = href;
        return {
            protocol: a.protocol,
            hostname: String(a.hostname || '').toLowerCase(),
            host: String(a.host || '').toLowerCase(),
            path: String(a.pathname || '').charAt(0) === '/' ? a.pathname : '/' + a.pathname,
            search: a.search || ''
        };
    }

    function isAttachmentUrl(url) {
        if (/[?&]controller=attachment(&|$)/.test(url.search)) { return true; }
        // PrestaShop 9.2 friendly route attachment/{id}-{rewrite}, optionally under a language prefix.
        if (/\/attachment\/[0-9]+-[^\/]*$/.test(url.path)) { return true; }
        return /\/attachment$/.test(url.path) && /[?&]id_attachment=/.test(url.search);
    }

    function documentExtensionOf(path) {
        var match = /\.([a-z0-9]+)$/i.exec(path);
        var extension = match ? match[1].toLowerCase() : '';
        return contains(DOCUMENT_EXTENSIONS, extension) ? extension : null;
    }

    function isWebUrl(href) { return /^https?:/i.test(parseUrl(href).protocol); }

    function linkInfo(href, shopHost) {
        var url = parseUrl(href);
        return {
            internal: url.hostname === String(shopHost || '').toLowerCase(),
            link_domain: url.hostname,
            link_url: cap(url.protocol + '//' + url.host + url.path),
            file_extension: documentExtensionOf(url.path),
            isAttachment: isAttachmentUrl(url)
        };
    }

    function fileNameOf(link, info) {
        if (info.isAttachment) { return cap(trim(link.textContent)); }
        var path = parseUrl(link.href).path;
        var name = path.split('/').pop();
        try { name = decodeURIComponent(name); } catch (e) { /* malformed percent-encoding: keep the raw name */ }
        return cap(name);
    }

    function shareMethodOf(link) {
        var holder = closestMatching(link.parentNode, 'li');
        var classes = (String(link.className || '') + ' ' + String(holder ? holder.className || '' : '')).split(/\s+/);
        for (var i = 0; i < classes.length; i++) {
            if (contains(SHARE_METHODS, classes[i])) { return classes[i]; }
        }
        return 'other';
    }

    /* ===== product id ===== */

    function productData() {
        try {
            var el = document.querySelector('#product-details');
            var raw = el && el.getAttribute('data-product');
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    function currentProductId() {
        var product = productData();
        if (product && product.id_product != null && product.id_product !== '') {
            return String(product.id_product);
        }
        var input = document.querySelector('input[name="id_product"]');
        return input && input.value ? String(input.value) : '';
    }

    /* ===== events ===== */

    function emitLead(lead) {
        if (!lead || !lead.id || !lead.source) { return; }
        var key = LEAD_KEY_PREFIX + lead.id;
        if (alreadySent(key)) { return; }
        var params = { lead_source: String(lead.source) };
        if (lead.location) { params.form_location = String(lead.location); }
        if (!pushFlat('generate_lead', params)) { return; }
        markSent(key);
        mirrorToClarity('generate_lead');
    }

    function emitLeads() {
        var leads = EC.leads;
        if (!leads || !leads.length) { return; }
        for (var i = 0; i < leads.length; i++) { emitLead(leads[i]); }
    }

    function emitContentSelected(contentType, contentId, itemId) {
        if (!itemId || !contentId || !firstTimeThisPage(contentType + ':' + contentId)) { return; }
        pushFlat('select_content', { content_type: contentType, content_id: contentId, item_id: itemId });
    }

    function tabIdOf(el) {
        var target = el.getAttribute('data-bs-target') || el.getAttribute('href') || '';
        return target.replace(/^#/, '');
    }

    function onContentClick(target) {
        var itemId = currentProductId();
        if (closestMatching(target, SELECTORS.thumbnail)) {
            emitContentSelected('product_image', itemId, itemId);
        }
        if (closestMatching(target, SELECTORS.zoom)) {
            emitContentSelected('product_zoom', itemId, itemId);
        }
        var tab = closestMatching(target, SELECTORS.tab);
        if (tab) { emitContentSelected('product_tab', tabIdOf(tab), itemId); }
    }

    function emitShare(link) {
        var itemId = currentProductId();
        if (!itemId) { return; }
        pushFlat('share', { method: shareMethodOf(link), content_type: 'product', item_id: itemId });
    }

    function emitContact(link, method) {
        pushFlat('contact_click', { method: method, link_location: linkLocation(link) });
    }

    // Customer-only pages (clarityMask) may carry tracking numbers, customer
    // file names and e-mails in paths: only domain / extension leave the page.
    function onSensitivePage() {
        var gcm = window.SCM_GCM;
        return !!(gcm && gcm.tags && gcm.tags.clarityMask);
    }

    function emitDocument(link, info) {
        var extension = info.isAttachment ? 'attachment' : info.file_extension;
        if (onSensitivePage()) {
            pushFlat('document_download', { file_extension: extension });
            return;
        }
        pushFlat('document_download', {
            file_extension: extension,
            file_name: fileNameOf(link, info),
            link_url: info.link_url
        });
    }

    function emitOutbound(info) {
        if (onSensitivePage()) {
            pushFlat('outbound_click', { link_domain: info.link_domain });
            return;
        }
        pushFlat('outbound_click', { link_domain: info.link_domain, link_url: info.link_url });
    }

    // A click yields at most one link event: share, contact, document, outbound.
    function onLinkClick(link) {
        if (closestMatching(link, SELECTORS.share)) { emitShare(link); return; }
        var method = contactMethodOf(link.getAttribute('href'));
        if (method) { emitContact(link, method); return; }
        var info = linkInfo(link.href, window.location.hostname);
        if (info.isAttachment || info.file_extension) { emitDocument(link, info); return; }
        if (isWebUrl(link.href) && !info.internal) {
            emitOutbound(info);
        }
    }

    function onClick(e) {
        try {
            var target = e && e.target;
            onContentClick(target);
            var link = closestLink(target);
            if (link) { onLinkClick(link); }
        } catch (err) { /* a click handler must never break the visitor's click */ }
    }

    function onQuickView(e) {
        var id = e && e.dataset && (e.dataset.idProduct || e.dataset['id-product']);
        if (id) { emitContentSelected('quick_view', String(id), String(id)); }
    }

    /* ===== wishlist ===== */

    var pendingAdd = null;   // { productId, at }
    var boundBus = null;

    function wishlistItem(productId) {
        var id = String(productId);
        var shared = ecom();
        var product = productData();
        if (shared && product && String(product.id_product) === id) { return shared.mapItem(product, 1); }
        var listed = shared && shared.listItem(id);
        return listed ? copyInto({}, listed) : { item_id: id };
    }

    function wishlistPayload(item) {
        var shared = ecom();
        var payload = { currency: shared ? shared.currency() : '' };
        if (typeof item.price === 'number') {
            payload.value = Math.round(item.price * (item.quantity || 1) * 100) / 100;
        }
        payload.items = [item];
        return payload;
    }

    // blockwishlist 3.x/4.x emit showToast first and addedToWishlist second, in
    // the same tick, and addedToWishlist fires even when the add failed. So the
    // two are paired in either order, within a short window, on a success toast.
    var lastToast = null;    // { type, at }

    function isFresh(entry) {
        return !!entry && Date.now() - entry.at <= WISHLIST_CONFIRM_WINDOW_MS;
    }

    function settleWishlistAdd() {
        var add = pendingAdd;
        var toast = lastToast;
        if (!isFresh(add) || !isFresh(toast)) { return; }
        pendingAdd = null;
        lastToast = null;
        if (toast.type === 'success') {
            pushEcommerce('add_to_wishlist', wishlistPayload(wishlistItem(add.productId)));
        }
    }

    function onAddedToWishlist(e) {
        var detail = e && e.detail;
        if (!detail || detail.productId == null) { return; }
        pendingAdd = { productId: detail.productId, at: Date.now() };
        settleWishlistAdd();
    }

    function onWishlistToast(e) {
        var detail = e && e.detail;
        if (!detail) { return; }
        lastToast = { type: detail.type, at: Date.now() };
        if (detail.type !== 'success') { pendingAdd = null; }
        settleWishlistAdd();
    }

    function bindWishlistBus() {
        var bus = window.WishlistEventBus;
        if (!bus || typeof bus.$on !== 'function' || bus === boundBus) { return; }
        boundBus = bus;
        bus.$on('addedToWishlist', onAddedToWishlist);
        bus.$on('showToast', onWishlistToast);
    }

    /* ===== wiring ===== */

    function subscribe() {
        if (!window.prestashop || typeof prestashop.on !== 'function') {
            setTimeout(subscribe, RETRY_MS); // core JS loads at end of <body>; wait for it
            return;
        }
        prestashop.on('clickQuickView', onQuickView);
        prestashop.on('clickQuickview', onQuickView);
        prestashop.on('wishlistEventBusInit', bindWishlistBus);
    }

    if (window.__SCM_TEST__) {
        window.__SCM_TEST__.engagement = { contactMethodOf: contactMethodOf, linkInfo: linkInfo };
    }

    document.addEventListener('click', onClick, true);

    document.addEventListener('DOMContentLoaded', function () {
        EC = window.SCM_EC || {};
        try { emitLeads(); } catch (e) { /* a failing lead tracker must never break the page */ }
        bindWishlistBus();
        subscribe();
    });
}());
