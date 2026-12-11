/**
 * scm_cookieconsent — GA4 friction events
 *
 * Tells the merchant where visitors get stuck, without sending anything they
 * typed. Every event is a flat GA4 event (no ecommerce wrapper) carrying
 * `page_type`, and is mirrored to Microsoft Clarity when Clarity is running.
 *
 *   cart_error        — shop refused an add-to-cart / quantity change
 *   voucher_rejected  — shop rejected a voucher code (the code is never sent)
 *   form_error        — server or browser validation errors on a tracked form
 *   shop_error        — server-rendered error notification on a flow page
 *   rage_click        — 3+ clicks within 1 s inside 30 px
 *   dead_click        — click on a non-interactive image / pointer element, nothing happened
 *   scroll_depth      — 25 / 50 / 75 / 100 % of the page height reached
 *   form_abandon      — typed into a tracked form, left without submitting
 *   search_no_results — search page with a term and no products
 *   filter_no_results — facet / AJAX list update that returned no products
 *   view_out_of_stock — product or combination that cannot be ordered
 *
 * Consent: the error and empty-result events carry no behavioural tracking and
 * are always observed. rage_click, dead_click, scroll_depth and form_abandon
 * run only while SCM_GCM.granted('analytics_storage') is true: they start when
 * consent is granted (no reload) and stop when it is withdrawn.
 *
 * Privacy: input values, link targets and visible text are never read (only
 * the text of server error messages, which is redacted: e-mail addresses and
 * runs of six or more digits become [redacted], at most 100 characters).
 * A page view sends at most 30 friction events.
 *
 * ES5 / no dependencies / IIFE / no Element.closest, no Object.assign (IE 11).
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1 — free for SMB,
 *            paid license required for Enterprise. See the LICENSE file.
 */
(function () {
    'use strict';

    var ANALYTICS_SIGNAL = 'analytics_storage';
    var MAX_EVENTS_PER_PAGE = 30;
    var NON_PRIORITY_EVENT = 'scroll_depth';
    var MAX_DEAD_CLICKS_PER_PAGE = 5;
    var MAX_TEXT_LENGTH = 100;
    var RAGE_MIN_CLICKS = 3;
    var RAGE_WINDOW_MS = 1000;
    var RAGE_RADIUS_PX = 30;
    var DEAD_CLICK_WAIT_MS = 1000;
    var VOUCHER_WINDOW_MS = 5000;
    var SCROLL_THROTTLE_MS = 200;
    var SCROLL_THRESHOLDS = [25, 50, 75, 100];
    var REDACTED = '[redacted]';
    var TYPED_MARK = '\u0000';
    var MIN_TYPED_VALUE_LENGTH = 3;
    var MAX_TYPED_VALUES = 50;
    var TYPED_INPUT_TYPES = ['text', 'email', 'tel', 'search', 'number', 'url', 'textarea'];
    var MIN_REDACTED_DIGITS = 6;
    var RETRY_SUBSCRIBE_MS = 400;
    var SUBMIT_ATTEMPT_WINDOW_MS = 1000;
    var INVALID_QUIET_WINDOW_MS = 50;
    var POINTER_CLICK_PAIR_MS = 500;
    var CART_ERROR_EVENT_TYPES = ['addProductToCart', 'updateCart', 'updateProductInCart', 'updateProductQuantityInCart'];

    var SELECTORS = {
        productDetails: '#product-details[data-product]',
        quantityWanted: '#quantity_wanted',
        cartLineQuantity: 'input.js-cart-line-product-quantity',
        checkoutStep: '.checkout-step[id]',
        searchForm: '#search_widget form, form[data-search-controller-url], form[action*="controller=search"]',
        voucherForm: 'form[data-link-action="add-voucher"]',
        voucherError: '.js-error-text',
        markedFields: '.has-error input, .has-error select, .has-error textarea, ' +
            '.is-invalid input, .is-invalid select, .is-invalid textarea, ' +
            'input.is-invalid, select.is-invalid, textarea.is-invalid',
        errorMessages: '.help-block .alert-danger, .invalid-feedback',
        typedFields: 'input, textarea',
        interactive: 'a[href], button, input, select, textarea, label, summary, ' +
            '[role="button"], [role="link"], [role="tab"], [role="menuitem"], ' +
            '[onclick], [data-toggle], [data-bs-toggle]'
    };

    var eventsSent = 0;

    function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

    function currentEc() { return window.SCM_EC || {}; }

    function pageType() {
        try {
            if (window.prestashop && prestashop.page && prestashop.page.page_name) {
                return String(prestashop.page.page_name);
            }
        } catch (e) { /* no prestashop page object: server-side page type below */ }
        return String(currentEc().pageType || '');
    }

    function behaviourAllowed() {
        var gcm = window.SCM_GCM;
        return !!(gcm && typeof gcm.granted === 'function' && gcm.granted(ANALYTICS_SIGNAL));
    }

    /* ===== Delivery: one emitter, cap, Clarity mirror ===== */

    function consentBootstrapReady() {
        return !!(window.SCM_GCM && typeof window.SCM_GCM.event === 'function');
    }

    function deliver(name, payload) {
        window.SCM_GCM.event(name, payload);
    }

    // scroll_depth fires on every long page: it is mirrored but never upgrades the recording.
    function mirrorToClarity(name) {
        if (window.SCM_GCM && typeof window.SCM_GCM.clarity === 'function') {
            window.SCM_GCM.clarity(name, name !== NON_PRIORITY_EVENT);
        }
    }

    function emitFriction(name, params) {
        // Without the consent bootstrap nothing is sent: a direct dataLayer push would bypass consent routing.
        if (!consentBootstrapReady() || eventsSent >= MAX_EVENTS_PER_PAGE) { return; }
        eventsSent++;
        var payload = { page_type: pageType() };
        for (var k in params) {
            if (hasOwn(params, k) && params[k] !== '' && params[k] !== null && params[k] !== undefined) {
                payload[k] = params[k];
            }
        }
        deliver(name, payload);
        mirrorToClarity(name);
    }

    /* ===== Pure helpers ===== */

    function digitCount(text) { return text.replace(/\D/g, '').length; }

    function redactDigitRuns(text) {
        return text.replace(/\d[\d\s\u0000().\/+-]{4,}\d/g, function (run) {
            return digitCount(run) >= MIN_REDACTED_DIGITS ? REDACTED : run;
        });
    }

    function escapeForRegExp(text) { return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

    // Longest first, so a value that contains another one is replaced whole.
    function redactTypedValues(text, values) {
        var ordered = values.slice().sort(function (a, b) { return b.length - a.length; });
        ordered.forEach(function (value) {
            text = text.replace(new RegExp(escapeForRegExp(value), 'gi'), TYPED_MARK);
        });
        return text;
    }

    // Linear: every whitespace-separated token holding an @ is blanked, even a cut-off "jan@".
    function redactEmailTokens(text) {
        return text.split(/(\s+)/).map(function (token) {
            return token.indexOf('@') === -1 ? token : REDACTED;
        }).join('');
    }

    // NFKC folds fullwidth and compatibility characters to ASCII; the guard keeps old browsers working.
    function normalised(text) {
        var plain = String(text);
        return typeof plain.normalize === 'function' ? plain.normalize('NFKC') : plain;
    }

    function decodeAtSignEntities(text) {
        return text.replace(/&#0*64;|&#x0*40;|&commat;/gi, '@');
    }

    function redactMessage(message, typedValues) {
        var text = message === null || message === undefined ? '' : String(message);
        text = decodeAtSignEntities(normalised(text));
        text = redactTypedValues(text, (typedValues || collectTypedValues()).map(normalised));
        text = redactDigitRuns(redactEmailTokens(text));
        text = text.split(TYPED_MARK).join(REDACTED);
        return text.replace(/\s+/g, ' ').replace(/^ | $/g, '').substring(0, MAX_TEXT_LENGTH);
    }

    function isElement(node) { return !!node && node.nodeType === 1; }

    // Digits become 'n': element ids such as "address-5" carry customer record ids.
    function withoutDigits(name) { return String(name).replace(/\d+/g, 'n'); }

    function describeElement(el) {
        var text = String(el.tagName || '').toLowerCase();
        if (el.id) { text += '#' + withoutDigits(el.id).toLowerCase(); }
        var classes = String(el.getAttribute('class') || '').toLowerCase().split(/\s+/).filter(Boolean);
        classes.slice(0, 2).forEach(function (name) { text += '.' + withoutDigits(name); });
        return text.substring(0, MAX_TEXT_LENGTH);
    }

    function flagIsSet(value) { return value === true || !!Number(value); }

    /** PrestaShop 9 leaves `quantity` out of the product data when stock display is off; `availability` then says it. */
    function hasQuantity(productData) {
        return productData.quantity !== undefined && productData.quantity !== null && productData.quantity !== '';
    }

    function isUnavailable(productData) { return productData.availability === 'unavailable'; }

    function classifyCartError(requestedQty, productData) {
        if (!productData) { return 'other'; }
        var minimal = Number(productData.minimal_quantity) || 1;
        if (requestedQty < minimal) { return 'minimum_quantity'; }
        if (flagIsSet(productData.allow_oosp)) { return 'other'; }
        if (!hasQuantity(productData)) { return isUnavailable(productData) ? 'out_of_stock' : 'other'; }
        var stock = Number(productData.quantity);
        if (stock <= 0 || requestedQty > stock) { return 'out_of_stock'; }
        return 'other';
    }

    function distance(a, b) {
        var dx = a.x - b.x, dy = a.y - b.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    function clicksAroundFirst(clicks, start) {
        var count = 0;
        for (var j = start; j < clicks.length; j++) {
            if (clicks[j].t - clicks[start].t <= RAGE_WINDOW_MS && distance(clicks[start], clicks[j]) <= RAGE_RADIUS_PX) {
                count++;
            }
        }
        return count;
    }

    function isRageBurst(clicks) {
        for (var i = 0; i < clicks.length; i++) {
            if (clicksAroundFirst(clicks, i) >= RAGE_MIN_CLICKS) { return true; }
        }
        return false;
    }

    function fieldName(raw) { return String(raw || '').replace(/\[[^\]]*\]/g, ''); }

    function cut(text) { return String(text).substring(0, MAX_TEXT_LENGTH); }

    /* ===== DOM helpers (no Element.closest) ===== */

    function matches(el, selector) {
        var fn = el.matches || el.msMatchesSelector || el.webkitMatchesSelector;
        return fn ? fn.call(el, selector) : false;
    }

    function closestMatching(node, selector) {
        while (isElement(node)) {
            if (matches(node, selector)) { return node; }
            node = node.parentNode;
        }
        return null;
    }

    function formOf(node) {
        return (node && node.form) || closestMatching(node, 'form');
    }

    // Precedence: checkout step id, form id, data-link-action. Search forms and anonymous forms are not tracked.
    function formIdOf(form) {
        if (!form || matches(form, SELECTORS.searchForm)) { return ''; }
        var step = closestMatching(form, SELECTORS.checkoutStep);
        if (step) { return step.id.replace(/-step$/, ''); }
        return withoutDigits(form.id || form.getAttribute('data-link-action') || '');
    }

    function readProductDetails() {
        try {
            var el = document.querySelector(SELECTORS.productDetails);
            var raw = el && el.getAttribute('data-product');
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    function itemOf(productData) {
        if (window.SCM_ECOM && typeof window.SCM_ECOM.mapItem === 'function') {
            return window.SCM_ECOM.mapItem(productData, 1);
        }
        return { item_id: String(productData.id_product), item_name: productData.name || '' };
    }

    function requestedQuantity() {
        var input = document.querySelector(SELECTORS.quantityWanted);
        var qty = input ? parseInt(input.value, 10) : NaN;
        return qty > 0 ? qty : 1;
    }

    // Typed values are read only to blank them out of shop messages that echo
    // them; they are never stored or sent. Search forms are excluded.
    function collectTypedValues() {
        var values = [];
        var fields = document.querySelectorAll(SELECTORS.typedFields);
        for (var i = 0; i < fields.length && values.length < MAX_TYPED_VALUES; i++) {
            var form = formOf(fields[i]);
            if (form && matches(form, SELECTORS.searchForm)) { continue; }
            if (TYPED_INPUT_TYPES.indexOf(String(fields[i].type).toLowerCase()) === -1) { continue; }
            var value = String(fields[i].value || '').replace(/^\s+|\s+$/g, '');
            if (value.length >= MIN_TYPED_VALUE_LENGTH && values.indexOf(value) === -1) {
                values.push(value);
            }
        }
        return values;
    }

    /* ===== cart_error ===== */

    function cartErrorMessage(resp) {
        if (!resp) { return ''; }
        var first = Object.prototype.toString.call(resp.errors) === '[object Array]' ? resp.errors[0] : resp.errors;
        return redactMessage(first || resp.error || '');
    }

    function emitCartError(resp, requestedQty, productData, itemSource) {
        var params = {
            error_type: classifyCartError(requestedQty, productData),
            error_message: cartErrorMessage(resp)
        };
        if (itemSource) {
            var item = itemOf(itemSource);
            params.item_id = item.item_id;
            params.item_variant = item.item_variant;
        }
        emitFriction('cart_error', params);
    }

    function onHandleError(e) {
        if (!e || CART_ERROR_EVENT_TYPES.indexOf(e.eventType) === -1) { return; }
        var productData = readProductDetails();
        emitCartError(e.resp, requestedQuantity(), productData, productData);
    }

    /* Cart page: a refused quantity change is answered with HTTP 200 { hasError: true, errors }, so the theme
       emits `updateCart` (not `handleError`). The product comes from prestashop.cart, the wanted quantity from its line input. */

    // The theme sets prestashop.cart to the (cart-less) refusal answer before this module runs,
    // so the last cart seen on a successful answer, or at subscription time, is kept here.
    var knownCartProducts = [];

    function rememberCartProducts(cart) {
        if (cart && cart.products) { knownCartProducts = cart.products; }
    }

    function cartLineProduct(idProduct) {
        var products = knownCartProducts;
        for (var i = 0; i < products.length; i++) {
            if (String(products[i].id_product) === String(idProduct)) { return products[i]; }
        }
        return null;
    }

    function stockViewOf(cartProduct) {
        return {
            quantity: cartProduct.quantity_available,
            minimal_quantity: cartProduct.minimal_quantity,
            allow_oosp: cartProduct.allow_oosp
        };
    }

    function wantedLineQuantity(idProduct, cartProduct) {
        var inputs = document.querySelectorAll(SELECTORS.cartLineQuantity + '[data-product-id="' + String(idProduct).replace(/\D/g, '') + '"]');
        for (var i = 0; i < inputs.length; i++) {
            var wanted = parseInt(inputs[i].value, 10);
            if (wanted > 0 && wanted !== Number(cartProduct.quantity)) { return wanted; }
        }
        return Number(cartProduct.quantity) || 1;
    }

    // The theme resets the line input to the stock-side quantity before it emits updateCart,
    // so the quantity the visitor asked for is remembered when the input changes.
    var cartLineWish = null;

    function onCartLineChanged(e) {
        var field = e && e.target;
        if (!isElement(field) || !matches(field, SELECTORS.cartLineQuantity)) { return; }
        cartLineWish = { productId: field.getAttribute('data-product-id'), wanted: parseInt(field.value, 10) };
    }

    function onUpdateCartAnswer(e) {
        var resp = e && e.resp;
        if (resp && resp.cart) { rememberCartProducts(resp.cart); }
        if (!resp || resp.hasError !== true) { return; }
        var reason = e.reason || {};
        var wish = cartLineWish;
        var idProduct = reason.productId || reason.idProduct || (wish && wish.productId);
        var cartProduct = idProduct ? cartLineProduct(idProduct) : null;
        if (!cartProduct) { emitCartError(resp, 1, null, null); return; }
        var wanted = wish && String(wish.productId) === String(idProduct) && wish.wanted > 0
            ? wish.wanted : wantedLineQuantity(idProduct, cartProduct);
        emitCartError(resp, wanted, stockViewOf(cartProduct), cartProduct);
    }

    /* ===== voucher_rejected ===== */

    var voucherObserver = null;
    var voucherTimer = null;

    function stopWatchingVoucher() {
        if (voucherObserver) { voucherObserver.disconnect(); voucherObserver = null; }
        if (voucherTimer) { window.clearTimeout(voucherTimer); voucherTimer = null; }
    }

    var voucherTypedValues = [];

    function voucherErrorText() {
        var node = document.querySelector(SELECTORS.voucherError);
        return node ? redactMessage(node.textContent, voucherTypedValues) : '';
    }

    function onVoucherMutation() {
        var text = voucherErrorText();
        if (!text) { return; }
        stopWatchingVoucher();
        emitFriction('voucher_rejected', { error_message: text });
    }

    function watchVoucherAnswer() {
        stopWatchingVoucher();
        voucherTypedValues = collectTypedValues();
        if (typeof window.MutationObserver !== 'function' || !document.body) { return; }
        voucherObserver = new window.MutationObserver(onVoucherMutation);
        voucherObserver.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
        voucherTimer = window.setTimeout(stopWatchingVoucher, VOUCHER_WINDOW_MS);
    }

    /* ===== form_error ===== */

    function markedFieldNames(form) {
        var names = [];
        var fields = form.querySelectorAll(SELECTORS.markedFields);
        for (var i = 0; i < fields.length; i++) {
            var name = fieldName(fields[i].getAttribute('name'));
            if (name && names.indexOf(name) === -1) { names.push(name); }
        }
        return names;
    }

    function emitFormError(formId, names, count) {
        emitFriction('form_error', {
            form_id: formId,
            error_fields: cut(names.join(',')),
            error_count: count
        });
    }

    // The login error is rendered in the page notification area, outside the form: with exactly one
    // tracked form on the page it belongs to that form.
    function outsideFormErrorCount() {
        var nodes = document.querySelectorAll(SELECTORS.errorMessages);
        var count = 0;
        for (var i = 0; i < nodes.length; i++) {
            if (!closestMatching(nodes[i], 'form')) { count++; }
        }
        return count;
    }

    function reportServerFormErrors() {
        var forms = document.querySelectorAll('form');
        var tracked = [];
        var reported = false;
        for (var i = 0; i < forms.length; i++) {
            var formId = formIdOf(forms[i]);
            if (!formId) { continue; }
            tracked.push(formId);
            var names = markedFieldNames(forms[i]);
            var messages = forms[i].querySelectorAll(SELECTORS.errorMessages).length;
            if (!names.length && !messages) { continue; }
            reported = true;
            emitFormError(formId, names, Math.max(messages, 1));
        }
        var outside = outsideFormErrorCount();
        if (!reported && tracked.length === 1 && outside) { emitFormError(tracked[0], [], outside); }
    }

    var invalidByForm = [];
    var invalidFlushTimer = null;
    var submitAttempts = [];

    function noteSubmitAttempt(form) {
        if (!form) { return; }
        submitAttempts = submitAttempts.filter(function (attempt) { return attempt.form !== form; });
        submitAttempts.push({ form: form, at: Date.now() });
    }

    function recentSubmitAttempt(form) {
        var now = Date.now();
        return submitAttempts.some(function (attempt) {
            return attempt.form === form && now - attempt.at <= SUBMIT_ATTEMPT_WINDOW_MS;
        });
    }

    function isSubmitControl(el) {
        return isElement(el) && (el.getAttribute('type') === 'submit' || matches(el, 'button:not([type])'));
    }

    function onSubmitControlPress(e) {
        var control = closestMatching(e && e.target, '[type="submit"], button:not([type])');
        if (control && isSubmitControl(control)) { noteSubmitAttempt(formOf(control)); }
    }

    function onEnterKey(e) {
        if (e && e.key === 'Enter') { noteSubmitAttempt(formOf(e.target)); }
    }

    function flushInvalidFields() {
        var batches = invalidByForm;
        invalidByForm = [];
        invalidFlushTimer = null;
        batches.forEach(function (batch) { emitFormError(batch.formId, batch.names, batch.names.length); });
    }

    function batchFor(form, formId) {
        for (var i = 0; i < invalidByForm.length; i++) {
            if (invalidByForm[i].form === form) { return invalidByForm[i]; }
        }
        var batch = { form: form, formId: formId, names: [] };
        invalidByForm.push(batch);
        return batch;
    }

    function onInvalid(e) {
        var field = e && e.target;
        var form = formOf(field);
        var formId = formIdOf(form);
        if (!formId || !recentSubmitAttempt(form)) { return; }
        var batch = batchFor(form, formId);
        var name = fieldName(field.getAttribute && field.getAttribute('name'));
        if (name && batch.names.indexOf(name) === -1) { batch.names.push(name); }
        if (invalidFlushTimer) { window.clearTimeout(invalidFlushTimer); }
        invalidFlushTimer = window.setTimeout(flushInvalidFields, INVALID_QUIET_WINDOW_MS);
    }

    /* ===== form_abandon ===== */

    var dirtyForms = [];

    function dirtyRecordFor(form, formId) {
        for (var i = 0; i < dirtyForms.length; i++) {
            if (dirtyForms[i].form === form) { return dirtyForms[i]; }
        }
        var record = { form: form, formId: formId, fields: [], last: '' };
        dirtyForms.push(record);
        return record;
    }

    var focusedFields = [];
    var submittedForms = [];

    function onFocusIn(e) {
        var field = e && e.target;
        if (field && focusedFields.indexOf(field) === -1) { focusedFields.push(field); }
    }

    function onFieldEdited(e) {
        if (!behaviourAllowed()) { return; }
        var field = e && e.target;
        if (focusedFields.indexOf(field) === -1 || submittedForms.indexOf(formOf(field)) !== -1) { return; }
        var name = fieldName(field && field.getAttribute && field.getAttribute('name'));
        var form = formOf(field);
        var formId = formIdOf(form);
        if (!name || !formId) { return; }
        var record = dirtyRecordFor(form, formId);
        if (record.fields.indexOf(name) === -1) { record.fields.push(name); }
        record.last = name;
    }

    function forgetDirtyForm(form) {
        dirtyForms = dirtyForms.filter(function (record) { return record.form !== form; });
    }

    function reportAbandonedForms() {
        var abandoned = dirtyForms;
        dirtyForms = [];
        if (!behaviourAllowed()) { return; }
        abandoned.forEach(function (record) {
            emitFriction('form_abandon', {
                form_id: record.formId,
                last_field: record.last,
                fields_filled: record.fields.length
            });
        });
    }

    function onVisibilityChange() {
        if (document.visibilityState === 'hidden' || document.hidden) { reportAbandonedForms(); }
    }

    function onSubmit(e) {
        var form = e && e.target;
        if (!isElement(form)) { return; }
        forgetDirtyForm(form);
        submittedForms.push(form);
        noteSubmitAttempt(form);
        if (matches(form, SELECTORS.voucherForm)) { watchVoucherAnswer(); }
    }

    /* ===== rage_click ===== */

    var recentClicks = [];
    var rageDescriptorsSent = {};
    var burst = null;
    var burstTimer = null;

    function endBurst() {
        var finished = burst;
        burst = null;
        burstTimer = null;
        recentClicks = [];
        if (!finished || rageDescriptorsSent[finished.element] || !behaviourAllowed()) { return; }
        rageDescriptorsSent[finished.element] = true;
        emitFriction('rage_click', { element: finished.element, click_count: finished.count });
    }

    function recordRageClick(e, now) {
        recentClicks = recentClicks.filter(function (c) { return now - c.t <= RAGE_WINDOW_MS; });
        recentClicks.push({ t: now, x: e.clientX || 0, y: e.clientY || 0 });
        if (!isRageBurst(recentClicks)) { return; }
        if (burst) { burst.count++; burst.element = describeElement(e.target); }
        else { burst = { count: recentClicks.length, element: describeElement(e.target) }; }
        if (burstTimer) { window.clearTimeout(burstTimer); }
        burstTimer = window.setTimeout(endBurst, RAGE_WINDOW_MS);
    }

    /* ===== dead_click ===== */

    var deadClicksSent = 0;

    function pointerCursor(el) {
        try { return window.getComputedStyle(el).cursor === 'pointer'; } catch (e) { return false; }
    }

    function isDeadClickCandidate(el) {
        if (closestMatching(el, SELECTORS.interactive)) { return false; }
        return String(el.tagName).toLowerCase() === 'img' || pointerCursor(el);
    }

    function watchForPageReaction(onSilence, onDone) {
        var reacted = false;
        var observer = null;
        function react() { reacted = true; }
        function finish() {
            if (observer) { observer.disconnect(); }
            window.removeEventListener('scroll', react, true);
            window.removeEventListener('hashchange', react, false);
            window.removeEventListener('pagehide', react, false);
            onDone();
            if (!reacted) { onSilence(); }
        }
        if (typeof window.MutationObserver === 'function' && document.body) {
            observer = new window.MutationObserver(react);
            observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
        }
        window.addEventListener('scroll', react, true);
        window.addEventListener('hashchange', react, false);
        window.addEventListener('pagehide', react, false);
        window.setTimeout(finish, DEAD_CLICK_WAIT_MS);
    }

    var deadWatchActive = false;

    function watchDeadClick(el) {
        if (deadWatchActive || deadClicksSent >= MAX_DEAD_CLICKS_PER_PAGE || !isDeadClickCandidate(el)) { return; }
        deadWatchActive = true;
        var element = describeElement(el);
        watchForPageReaction(function () {
            if (deadClicksSent >= MAX_DEAD_CLICKS_PER_PAGE || !behaviourAllowed()) { return; }
            deadClicksSent++;
            emitFriction('dead_click', { element: element });
        }, function () { deadWatchActive = false; });
    }

    var lastPointerDownAt = -Infinity;

    // pointerdown is dispatched even on disabled buttons; a click right after one is the same press.
    function onPointerDown(e) {
        if (!behaviourAllowed() || !e || !isElement(e.target)) { return; }
        lastPointerDownAt = Date.now();
        recordRageClick(e, lastPointerDownAt);
    }

    function onClick(e) {
        if (!behaviourAllowed() || !e || !isElement(e.target)) { return; }
        var now = Date.now();
        if (now - lastPointerDownAt > POINTER_CLICK_PAIR_MS) { recordRageClick(e, now); }
        watchDeadClick(e.target);
    }

    /* ===== scroll_depth ===== */

    var scrollPending = false;
    var scrollReached = {};

    function pageHeight() {
        var root = document.documentElement || {};
        var body = document.body || {};
        return Math.max(root.scrollHeight || 0, body.scrollHeight || 0);
    }

    function scrollPercent() {
        var height = pageHeight();
        var viewport = window.innerHeight || 0;
        if (!height || height <= viewport) { return 0; }
        var top = window.pageYOffset || window.scrollY || 0;
        if (top <= 0) { return 0; } // the first screen is not "scrolled"
        return ((top + viewport) / height) * 100;
    }

    function measureScroll() {
        scrollPending = false;
        if (!behaviourAllowed()) { return; }
        var percent = scrollPercent();
        SCROLL_THRESHOLDS.forEach(function (threshold) {
            if (percent < threshold || scrollReached[threshold]) { return; }
            scrollReached[threshold] = true;
            emitFriction('scroll_depth', { percent_scrolled: threshold });
        });
    }

    function onScroll() {
        if (scrollPending) { return; }
        scrollPending = true;
        if (typeof window.requestAnimationFrame === 'function') {
            window.requestAnimationFrame(measureScroll);
        } else {
            window.setTimeout(measureScroll, SCROLL_THROTTLE_MS);
        }
    }

    /* ===== Empty results and out-of-stock ===== */

    function filterQueryOf(url) {
        var found = /[?&]q=([^&#]*)/.exec(String(url || ''));
        if (!found) { return ''; }
        var raw = found[1].split('+').join(' ');
        try { return cut(decodeURIComponent(raw)); } catch (e) { return cut(raw); }
    }

    function currentListId() {
        var fromHelper = window.SCM_ECOM && typeof window.SCM_ECOM.listId === 'function' ? window.SCM_ECOM.listId() : '';
        var list = currentEc().list;
        return fromHelper || (list && list.id) || '';
    }

    var requestedFacetUrl = '';

    function onUpdateFacets(url) { requestedFacetUrl = typeof url === 'string' ? url : ''; }

    function onUpdateProductList(data) {
        var facetUrl = requestedFacetUrl;
        requestedFacetUrl = '';
        if (!data || Object.prototype.toString.call(data.products) !== '[object Array]' || data.products.length) { return; }
        emitFriction('filter_no_results', {
            item_list_id: currentListId(),
            filter_query: filterQueryOf(facetUrl) || filterQueryOf(data.current_url)
        });
    }

    var outOfStockSeen = {};

    function reportOutOfStock(item) {
        if (!item || !item.item_id) { return; }
        var key = item.item_id + '|' + (item.item_variant || '');
        if (outOfStockSeen[key]) { return; }
        outOfStockSeen[key] = true;
        emitFriction('view_out_of_stock', {
            item_id: String(item.item_id),
            item_name: item.item_name,
            item_variant: item.item_variant
        });
    }

    function cannotBeOrdered(productData) {
        if (flagIsSet(productData.allow_oosp)) { return false; }
        if (hasQuantity(productData)) { return Number(productData.quantity) <= 0; }
        // Without a quantity, PrestaShop 9 also says "unavailable" when more than the stock is wanted; only the minimal quantity proves it is sold out.
        var wanted = Number(productData.quantity_wanted) || 1;
        var minimal = Number(productData.minimal_quantity) || 1;
        return isUnavailable(productData) && wanted <= minimal;
    }

    function onUpdatedProduct() {
        var productData = readProductDetails();
        if (productData && cannotBeOrdered(productData)) { reportOutOfStock(itemOf(productData)); }
    }

    /* ===== Page-load events ===== */

    function reportShopError() {
        var errors = currentEc().pageErrors;
        if (!errors || !(Number(errors.count) > 0)) { return; }
        emitFriction('shop_error', { error_count: Number(errors.count), error_message: redactMessage(errors.message) });
    }

    function reportEmptySearch() {
        var ec = currentEc();
        var term = String(ec.search || '').replace(/^\s+|\s+$/g, '');
        if (ec.searchEmpty === true && term) { emitFriction('search_no_results', { search_term: term }); }
    }

    function reportUnavailableProduct() {
        var unavailable = currentEc().unavailable;
        if (unavailable && unavailable.item) { reportOutOfStock(unavailable.item); }
    }

    function firePageEvents() {
        if (currentEc().posted === true) { reportServerFormErrors(); }
        reportShopError();
        reportEmptySearch();
        reportUnavailableProduct();
    }

    var subscribed = false;

    function subscribe() {
        if (subscribed) { return; }
        if (!window.prestashop || typeof prestashop.on !== 'function') {
            window.setTimeout(subscribe, RETRY_SUBSCRIBE_MS); // core JS loads at end of <body>
            return;
        }
        subscribed = true;
        rememberCartProducts(prestashop.cart);
        prestashop.on('handleError', onHandleError);
        prestashop.on('updateCart', onUpdateCartAnswer);
        prestashop.on('updateFacets', onUpdateFacets);
        prestashop.on('updateProductList', onUpdateProductList);
        prestashop.on('updatedProduct', onUpdatedProduct);
    }

    if (window.__SCM_TEST__) {
        window.__SCM_TEST__.friction = {
            redactMessage: redactMessage,
            describeElement: describeElement,
            classifyCartError: classifyCartError,
            isRageBurst: isRageBurst
        };
    }

    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('pointerdown', onSubmitControlPress, true);
    document.addEventListener('click', onSubmitControlPress, true);
    document.addEventListener('keydown', onEnterKey, true);
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('change', onCartLineChanged, true);
    document.addEventListener('input', onCartLineChanged, true);
    document.addEventListener('keyup', onCartLineChanged, true);
    document.addEventListener('click', onClick, true);
    document.addEventListener('submit', onSubmit, true);
    document.addEventListener('invalid', onInvalid, true);
    document.addEventListener('input', onFieldEdited, true);
    document.addEventListener('change', onFieldEdited, true);
    document.addEventListener('visibilitychange', onVisibilityChange, false);
    window.addEventListener('pagehide', reportAbandonedForms, false);
    window.addEventListener('scroll', onScroll, true);

    subscribe();
    document.addEventListener('DOMContentLoaded', firePageEvents);
}());
