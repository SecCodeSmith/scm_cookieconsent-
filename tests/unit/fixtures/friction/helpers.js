'use strict';

/**
 * Shared helpers of friction-errors.test.js and friction-behaviour.test.js.
 * Not a test file (node --test does not collect it). Uses the read-only
 * loader tests/unit/support/load.js.
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadStorefront, MODULE_ROOT } = require('../../support/load');

const FRICTION_SCRIPT = path.join(MODULE_ROOT, 'views', 'js', 'scm_friction.js');
const MODES = ['gtm', 'direct'];
const MODE_TAGS = {
  gtm: { gtmId: 'GTM-TEST1', ga4Id: '' },
  direct: { gtmId: '', ga4Id: 'G-TEST1' },
};
const ANALYTICS = { 3: true };
const MARKETING = { 4: true };

const FRICTION_EVENT_NAMES = [
  'cart_error', 'voucher_rejected', 'form_error', 'shop_error', 'rage_click', 'dead_click',
  'scroll_depth', 'form_abandon', 'search_no_results', 'filter_no_results', 'view_out_of_stock',
];

function fixture(name) {
  return fs.readFileSync(path.join(__dirname, name + '.html'), 'utf8');
}

function escapeAttribute(text) {
  return String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/** Classic theme product page seam: #product-details[data-product] + #quantity_wanted. */
function productDetailsHtml(product, requestedQty) {
  return '<section id="product-details" class="product-details js-product-details" data-product="' +
    escapeAttribute(JSON.stringify(product)) + '"></section>' +
    '<div class="product-quantity"><input type="number" name="qty" id="quantity_wanted" value="' +
    (requestedQty === undefined ? 1 : requestedQty) + '" min="1"></div>';
}

function product(overrides) {
  return Object.assign({
    id_product: 42,
    id_product_attribute: 0,
    name: 'Mug',
    price_amount: 9.9,
    quantity: 10,
    minimal_quantity: 1,
    allow_oosp: 0,
    attributes: [],
  }, overrides);
}

/**
 * The product data PrestaShop 9 prints in #product-details[data-product] when stock display is off: no `quantity` and no
 * `quantity_all_versions`; only the availability fields say whether the product can be ordered.
 */
function productWithoutQuantity(overrides) {
  const data = product({ availability: 'available', availability_message: '' });
  delete data.quantity;
  delete data.quantity_all_versions;
  return Object.assign(data, overrides);
}

/** The same product when it cannot be ordered, as PrestaShop 9 prints it. */
function outOfStockWithoutQuantity(overrides) {
  return productWithoutQuantity(Object.assign({ availability: 'unavailable', availability_message: 'Out-of-Stock', allow_oosp: 0 }, overrides));
}

/**
 * Loads bootstrap (source) + scm_ecommerce.js + scm_friction.js with the test
 * hooks enabled. A missing scm_friction.js fails here with one explicit
 * message, so every test reports red for exactly that reason.
 */
function loadFriction(opts) {
  const options = opts || {};
  if (!fs.existsSync(FRICTION_SCRIPT)) {
    assert.fail('views/js/scm_friction.js does not exist yet (red: production file missing)');
  }
  const mode = options.mode || 'gtm';
  // Since the basic-mode loader nothing is delivered before a stored grant.
  // Tests of friction behaviour start with an analytics grant; a test whose
  // subject is the missing grant passes `consent: null` explicitly.
  const consent = 'consent' in options ? options.consent : ANALYTICS;
  return loadStorefront(Object.assign({ pageName: 'product' }, options, {
    consent,
    bootstrap: 'source',
    testHooks: true,
    files: ['scm_ecommerce.js', 'scm_friction.js'],
    tags: Object.assign({}, MODE_TAGS[mode], options.tags),
  }));
}

/** Parameters of every delivery of `name`, identical shape in GTM and direct mode. */
function eventsOf(page, name) {
  return page.dataLayer().reduce((found, entry) => {
    if (entry.event === name) {
      const params = Object.assign({}, entry);
      delete params.event;
      found.push(params);
    } else if (entry.gtag && entry.gtag[0] === 'event' && entry.gtag[1] === name) {
      found.push(entry.gtag[2] || {});
    }
    return found;
  }, []);
}

function frictionEventsOf(page) {
  return FRICTION_EVENT_NAMES.reduce((all, name) => all.concat(eventsOf(page, name)), []);
}

/** jsdom delivers MutationObserver records in a microtask. */
function flushMutations() {
  return new Promise((resolve) => setImmediate(resolve));
}

function click(page, element, x, y) {
  element.dispatchEvent(new page.window.MouseEvent('click', {
    bubbles: true, cancelable: true, clientX: x === undefined ? 10 : x, clientY: y === undefined ? 10 : y,
  }));
}

function pointerDown(page, element, x, y) {
  const Ctor = page.window.PointerEvent || page.window.MouseEvent;
  element.dispatchEvent(new Ctor('pointerdown', {
    bubbles: true, cancelable: true, clientX: x === undefined ? 10 : x, clientY: y === undefined ? 10 : y,
  }));
}

/** A real user typing: the field gets focus first, then input. */
function focusAndType(page, field, value) {
  field.dispatchEvent(new page.window.FocusEvent('focusin', { bubbles: true }));
  field.value = value;
  field.dispatchEvent(new page.window.Event('input', { bubbles: true }));
}

function typeInto(page, field, value) {
  field.value = value;
  field.dispatchEvent(new page.window.Event('input', { bubbles: true }));
}

/** Browser-blocked submit: the invalid event does not bubble. */
function markInvalid(page, field) {
  field.dispatchEvent(new page.window.Event('invalid', { cancelable: true }));
}

function submit(page, form) {
  form.dispatchEvent(new page.window.Event('submit', { bubbles: true, cancelable: true }));
}

function handleError(page, eventType, resp) {
  page.emit('handleError', { eventType, resp });
}

module.exports = {
  ANALYTICS,
  MARKETING,
  MODES,
  FRICTION_EVENT_NAMES,
  fixture,
  product,
  productWithoutQuantity,
  outOfStockWithoutQuantity,
  productDetailsHtml,
  loadFriction,
  eventsOf,
  frictionEventsOf,
  flushMutations,
  click,
  typeInto,
  pointerDown,
  focusAndType,
  markInvalid,
  submit,
  handleError,
};
