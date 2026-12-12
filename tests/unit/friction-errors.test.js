'use strict';

/**
 * RED tests for views/js/scm_friction.js, part 1: shop-flow errors, delivery
 * and redaction. Spec: specs/ga4-friction-events/spec.md; contract.md sections
 * 4 (payloads), 5 (test hooks), 6 (DOM seams); design.md D4.
 *
 * Until scm_friction.js exists every test fails in loadFriction() with
 * "views/js/scm_friction.js does not exist yet" (see fixtures/friction/helpers.js).
 *
 * Interpretation notes (leader to confirm):
 *  - Failed login: the classic theme renders the error as
 *    `.help-block .alert-danger` inside #login-form WITHOUT marking any field,
 *    so error_count is 1 and error_fields may be empty (only error_count and
 *    form_id are asserted).
 *  - error_fields separator is a comma; optional spaces after it are accepted.
 *  - Browser-blocked submit: the `invalid` listener is attached at load (contract
 *    section 2) and flushes in a setTimeout(0), so tests tick the fake clock.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ANALYTICS, MODES, fixture, product, productWithoutQuantity, outOfStockWithoutQuantity, productDetailsHtml, loadFriction, eventsOf,
  frictionEventsOf, flushMutations, click, typeInto, pointerDown, markInvalid, submit, handleError,
} = require('./fixtures/friction/helpers');

const STOCK_MESSAGE_PL = 'Nie ma wystarczającej ilości produktu w magazynie.';
const MIN_QTY_MESSAGE = 'The minimum purchase order quantity for the product Mug is 3.';

function fields(params) {
  return String(params.error_fields || '').split(/\s*,\s*/).filter(Boolean);
}

/* ---------- pure helpers through __SCM_TEST__.friction ---------- */

function frictionHooks() {
  const page = loadFriction();
  const hooks = page.window.__SCM_TEST__ && page.window.__SCM_TEST__.friction;
  assert.ok(hooks, 'window.__SCM_TEST__.friction is not exposed');
  return { page, hooks };
}

const REDACT_CASES = [
  ['e-mail', 'Address jan@example.com is not valid', 'Address [redacted] is not valid'],
  ['e-mail with plus and dots', 'Mail jan.kowalski+shop@mail.example.pl rejected', 'Mail [redacted] rejected'],
  ['phone without separators', 'Phone 600123456 is invalid', 'Phone [redacted] is invalid'],
  ['phone with spaces', 'Call 600 123 456 now', 'Call [redacted] now'],
  ['phone with dashes', 'Call 600-123-456 now', 'Call [redacted] now'],
  ['phone only', '600 123 456', '[redacted]'],
  ['seven digit order id', 'Order 1234567 failed', 'Order [redacted] failed'],
  ['five digits stay', 'Code 12345 is invalid', 'Code 12345 is invalid'],
  ['Polish core message', STOCK_MESSAGE_PL, STOCK_MESSAGE_PL],
  ['German core message', 'Der Artikel ist nicht in ausreichender Menge vorrätig.', 'Der Artikel ist nicht in ausreichender Menge vorrätig.'],
  ['English core message', 'There are not enough products in stock.', 'There are not enough products in stock.'],
  ['minimum quantity message', MIN_QTY_MESSAGE, MIN_QTY_MESSAGE],
  ['format placeholders stay', 'The minimum purchase order quantity for the product %s is %d.',
    'The minimum purchase order quantity for the product %s is %d.'],
  ['whitespace is collapsed', '  Not   enough \n products  ', 'Not enough products'],
  ['empty string', '', ''],
  ['undefined', undefined, ''],
  ['null', null, ''],
];

for (const [label, input, expected] of REDACT_CASES) {
  test('redactMessage: ' + label, () => {
    const { hooks } = frictionHooks();
    assert.equal(hooks.redactMessage(input), expected);
  });
}

test('redactMessage: a 250 character message is cut to 100 characters', () => {
  const { hooks } = frictionHooks();
  const result = hooks.redactMessage('x'.repeat(250));
  assert.equal(result, 'x'.repeat(100));
});

test('redactMessage: redaction happens before truncation', () => {
  const { hooks } = frictionHooks();
  const result = hooks.redactMessage('a'.repeat(95) + ' jan@example.com tail');
  assert.equal(result, 'a'.repeat(95) + ' [red');
});

test('redactMessage: the cut never leaves part of an e-mail or digit run behind', () => {
  const { hooks } = frictionHooks();
  const result = hooks.redactMessage('b'.repeat(90) + ' 600123456 and jan@example.com');
  assert.ok(result.length <= 100);
  assert.ok(!/@|\d{6}/.test(result), result);
});

const CLASSIFY_CASES = [
  ['above stock', 5, { quantity: 3, minimal_quantity: 1, allow_oosp: 0 }, 'out_of_stock'],
  ['out of stock entirely', 1, { quantity: 0, minimal_quantity: 1, allow_oosp: false }, 'out_of_stock'],
  ['below minimum', 1, { quantity: 10, minimal_quantity: 3, allow_oosp: 0 }, 'minimum_quantity'],
  ['below minimum wins over stock', 1, { quantity: 0, minimal_quantity: 3, allow_oosp: 0 }, 'minimum_quantity'],
  ['back-orders allowed', 5, { quantity: 0, minimal_quantity: 1, allow_oosp: true }, 'other'],
  ['back-orders allowed as 1', 5, { quantity: 2, minimal_quantity: 1, allow_oosp: 1 }, 'other'],
  ['exactly the stock', 3, { quantity: 3, minimal_quantity: 1, allow_oosp: 0 }, 'other'],
  ['exactly the minimum', 3, { quantity: 10, minimal_quantity: 3, allow_oosp: 0 }, 'other'],
  ['PrestaShop 9, no quantity, unavailable', 1, outOfStockWithoutQuantity(), 'out_of_stock'],
  ['PrestaShop 9, no quantity, unavailable, large request', 5, outOfStockWithoutQuantity(), 'out_of_stock'],
  ['PrestaShop 9, no quantity, available', 1, productWithoutQuantity(), 'other'],
  ['PrestaShop 9, no quantity, unavailable but back-orders allowed', 1, outOfStockWithoutQuantity({ allow_oosp: 1 }), 'other'],
  ['PrestaShop 9, no quantity, below minimum wins over unavailable', 1, outOfStockWithoutQuantity({ minimal_quantity: 3 }), 'minimum_quantity'],
  ['product unknown (list page)', 1, null, 'other'],
  ['product unknown, large quantity', 99, null, 'other'],
];

for (const [label, requested, productData, expected] of CLASSIFY_CASES) {
  test('classifyCartError: ' + label, () => {
    const { hooks } = frictionHooks();
    assert.equal(hooks.classifyCartError(requested, productData), expected);
  });
}

function describe(html) {
  const { page, hooks } = frictionHooks();
  page.document.body.innerHTML = html;
  return hooks.describeElement(page.document.body.firstElementChild);
}

const DESCRIBE_CASES = [
  ['tag, id and two classes', '<button id="add-to-cart" class="btn btn-primary">Buy</button>', 'button#add-to-cart.btn.btn-primary'],
  ['only the first two classes', '<button id="add" class="a b c d">x</button>', 'button#add.a.b'],
  ['no id', '<div class="product-cover img-fluid"></div>', 'div.product-cover.img-fluid'],
  ['no class', '<span id="total"></span>', 'span#total'],
  ['tag only', '<section></section>', 'section'],
  ['id is lower-cased', '<div id="MixedCase" class="Foo Bar"></div>', 'div#mixedcase.foo.bar'],
  ['text is never read', '<a href="/secret?token=abc" class="buy">Jan Kowalski jan@example.com</a>', 'a.buy'],
  ['input value is never read', '<input id="email" class="form-control" value="jan@example.com">', 'input#email.form-control'],
];

for (const [label, html, expected] of DESCRIBE_CASES) {
  test('describeElement: ' + label, () => {
    assert.equal(describe(html), expected);
  });
}

test('describeElement: truncated to 100 characters', () => {
  const result = describe('<div id="' + 'x'.repeat(200) + '"></div>');
  assert.equal(result.length, 100);
  assert.ok(result.startsWith('div#xxx'));
});

/* ---------- typed values are scrubbed from messages (spec: Message echoes a typed name) ---------- */

function pageWithTypedValues(typed) {
  const page = loadFriction({
    pageName: 'registration',
    html: fixture('registration-form') + fixture('search-widget') + productDetailsHtml(product(), 1),
  });
  for (const [selector, value] of Object.entries(typed)) {
    typeInto(page, page.document.querySelector(selector), value);
  }
  page.ready();
  return page;
}

const TYPED_NAME = { '#customer-form [name="firstname"]': 'Zbigniew Kowalski' };

const TYPED_REDACT_CASES = [
  ['typed name echoed', TYPED_NAME, 'Zbigniew Kowalski nie może zamówić', '[redacted] nie może zamówić'],
  ['typed name inside a sentence', TYPED_NAME, 'Customer Zbigniew Kowalski is blocked', 'Customer [redacted] is blocked'],
  ['case-insensitive match', { '#customer-form [name="firstname"]': 'kowalski' }, 'KOWALSKI cannot order', '[redacted] cannot order'],
  ['typed value is not part of the message', TYPED_NAME, 'There are not enough products in stock.', 'There are not enough products in stock.'],
  ['two-character value is not scrubbed', { '#customer-form [name="firstname"]': 'ab' }, 'Value ab is too short', 'Value ab is too short'],
  ['search box value is not used for scrubbing', { '#search_widget [name="s"]': 'mug' }, 'The mug is out of stock', 'The mug is out of stock'],
];

for (const [label, typed, message, expected] of TYPED_REDACT_CASES) {
  test('redactMessage with typed values: ' + label, () => {
    const page = pageWithTypedValues(typed);
    const hooks = page.window.__SCM_TEST__ && page.window.__SCM_TEST__.friction;
    assert.ok(hooks, 'window.__SCM_TEST__.friction is not exposed');
    assert.equal(hooks.redactMessage(message), expected);
  });
}

/* ---------- delivery in each tag mode (exact spec scenario names) ---------- */

test('Friction event in GTM mode', () => {
  const page = loadFriction({
    mode: 'gtm',
    pageName: 'product',
    html: productDetailsHtml(product({ quantity: 3 }), 5),
  });
  page.ready();
  handleError(page, 'addProductToCart', { errors: [STOCK_MESSAGE_PL] });

  const entries = page.dataLayer();
  const index = entries.findIndex((entry) => entry.event === 'cart_error');
  assert.notEqual(index, -1, 'cart_error was not pushed');
  assert.equal(entries[index].page_type, 'product');
  assert.equal(entries[index].ecommerce, undefined, 'a friction event has no ecommerce key');
  assert.notDeepEqual(entries[index - 1], { ecommerce: null }, 'no ecommerce reset precedes it');
  assert.equal(entries.filter((entry) => entry.event === 'cart_error').length, 1);
});

test('Friction event in direct gtag.js mode', () => {
  const page = loadFriction({
    mode: 'direct',
    pageName: 'product',
    consent: ANALYTICS,
    html: '<button id="add" class="btn btn-primary" type="button">Add</button>',
  });
  page.ready();
  const button = page.document.getElementById('add');
  for (let i = 0; i < 4; i++) { click(page, button, 100, 100); page.clock.tick(100); }
  page.clock.tick(1500);

  const calls = page.dataLayer().filter((e) => e.gtag && e.gtag[1] === 'rage_click');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].gtag[0], 'event');
  assert.equal(calls[0].gtag[2].page_type, 'product');
});

/* ---------- scenarios, run in GTM and in direct gtag.js mode ---------- */

for (const mode of MODES) {
  const scenario = (name, fn) => test(name + ' [' + mode + ']', fn);

  function productPage(productData, requestedQty, extra) {
    const page = loadFriction(Object.assign({
      mode,
      pageName: 'product',
      html: productDetailsHtml(productData, requestedQty),
    }, extra));
    page.ready();
    return page;
  }

  /* --- Delivery and common parameters --- */

  scenario('Event fired before tag mode is resolved', () => {
    const page = loadFriction({
      mode,
      pageName: 'authentication',
      html: fixture('registration-form') + fixture('login-form-failed'),
    });
    const emailOfRegistration = page.document.querySelector('#customer-form [name="email"]');
    const emailOfLogin = page.document.querySelector('#login-form [name="email"]');

    submit(page, page.document.getElementById('customer-form'));
    markInvalid(page, emailOfRegistration);
    page.clock.tick(100);
    submit(page, page.document.getElementById('login-form'));
    markInvalid(page, emailOfLogin);
    page.clock.tick(100);
    assert.equal(eventsOf(page, 'form_error').length, 0, 'nothing is delivered before resolution');

    page.ready();
    page.clock.tick(100);
    const delivered = eventsOf(page, 'form_error');
    assert.deepEqual(delivered.map((p) => p.form_id), ['customer-form', 'login-form']);
    assert.equal(delivered.length, 2, 'delivered once each');
  });

  /* --- No form values or personal data --- */

  scenario('Error message containing an e-mail', () => {
    const page = productPage(product(), 1);
    handleError(page, 'updateCart', { errors: ['Address jan@example.com is not valid'] });

    assert.equal(eventsOf(page, 'cart_error')[0].error_message, 'Address [redacted] is not valid');
  });

  scenario('Error message with a phone number', () => {
    const page = productPage(product(), 1);
    handleError(page, 'updateCart', { errors: ['Phone 600123456 is invalid'] });

    const message = eventsOf(page, 'cart_error')[0].error_message;
    assert.ok(message.includes('[redacted]'), message);
    assert.ok(!message.includes('600123456'), message);
  });

  scenario('Message echoes a typed name', () => {
    const page = productPage(product(), 1, { html: fixture('registration-form') + productDetailsHtml(product(), 1) });
    typeInto(page, page.document.querySelector('#customer-form [name="firstname"]'), 'Zbigniew Kowalski');
    handleError(page, 'updateCart', { errors: ['Zbigniew Kowalski nie może zamówić'] });

    const message = eventsOf(page, 'cart_error')[0].error_message;
    assert.ok(message.includes('[redacted]'), message);
    assert.ok(!message.includes('Zbigniew'), message);
    assert.ok(!message.includes('Kowalski'), message);
  });

  scenario('Message echoes a two-character value: not scrubbed', () => {
    const page = productPage(product(), 1, { html: fixture('registration-form') + productDetailsHtml(product(), 1) });
    typeInto(page, page.document.querySelector('#customer-form [name="firstname"]'), 'ab');
    handleError(page, 'updateCart', { errors: ['Value ab is too short'] });

    assert.equal(eventsOf(page, 'cart_error')[0].error_message, 'Value ab is too short');
  });

  scenario('Message echoes the search box value: not scrubbed', () => {
    const page = productPage(product(), 1, { html: fixture('search-widget') + productDetailsHtml(product(), 1) });
    typeInto(page, page.document.querySelector('#search_widget [name="s"]'), 'mug');
    handleError(page, 'updateCart', { errors: ['The mug is out of stock'] });

    assert.equal(eventsOf(page, 'cart_error')[0].error_message, 'The mug is out of stock');
  });

  scenario('Long message', () => {
    const page = productPage(product(), 1);
    handleError(page, 'updateCart', { errors: ['x'.repeat(250)] });

    assert.equal(eventsOf(page, 'cart_error')[0].error_message, 'x'.repeat(100));
  });

  scenario('Payload inspected', () => {
    const page = loadFriction({
      mode,
      pageName: 'authentication',
      ec: { posted: true, pageErrors: { count: 1, message: 'Mail jan@example.com or 600123456 is wrong' } },
      html: fixture('registration-form') + productDetailsHtml(product(), 1),
    });
    page.document.querySelector('[name="email"]').value = 'jan@example.com';
    typeInto(page, page.document.querySelector('[name="firstname"]'), 'Zbigniew Kowalski');
    typeInto(page, page.document.querySelector('[name="phone"]'), '600123456');
    page.ready();
    submit(page, page.document.getElementById('customer-form'));
    markInvalid(page, page.document.querySelector('[name="email"]'));
    handleError(page, 'updateCart', { errors: ['Zbigniew Kowalski jan@example.com 600123456'] });
    page.clock.tick(100);

    const sent = JSON.stringify(frictionEventsOf(page));
    assert.ok(frictionEventsOf(page).length >= 2, 'friction events were produced');
    assert.ok(!sent.includes('@'), sent);
    assert.ok(!sent.includes('Kowalski'), sent);
    assert.ok(!sent.includes('Zbigniew'), sent);
    assert.ok(!sent.includes('600123456'), sent);
  });

  /* --- Add-to-cart refused --- */

  scenario('Quantity above stock', () => {
    const page = productPage(product({ quantity: 3 }), 5);
    handleError(page, 'addProductToCart', { errors: [STOCK_MESSAGE_PL] });

    assert.deepEqual(eventsOf(page, 'cart_error'), [{
      page_type: 'product',
      error_type: 'out_of_stock',
      item_id: '42',
      error_message: STOCK_MESSAGE_PL,
    }]);
  });

  scenario('Add to cart refused on a product without a quantity in its data (PrestaShop 9)', () => {
    const page = productPage(outOfStockWithoutQuantity(), 1);
    handleError(page, 'addProductToCart', { errors: [STOCK_MESSAGE_PL] });

    assert.deepEqual(eventsOf(page, 'cart_error'), [{
      page_type: 'product',
      error_type: 'out_of_stock',
      item_id: '42',
      error_message: STOCK_MESSAGE_PL,
    }]);
  });

  scenario('Below minimum quantity', () => {
    const page = productPage(product({ quantity: 10, minimal_quantity: 3 }), 1);
    handleError(page, 'addProductToCart', { errors: [MIN_QTY_MESSAGE] });

    const delivered = eventsOf(page, 'cart_error');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].error_type, 'minimum_quantity');
  });

  scenario('Cart error on a combination carries item_variant', () => {
    const page = productPage(product({
      id_product_attribute: 7,
      quantity: 1,
      attributes: { 1: { group: 'Size', name: 'M' } },
    }), 4);
    handleError(page, 'updateCart', { errors: [STOCK_MESSAGE_PL] });

    const delivered = eventsOf(page, 'cart_error');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].item_id, '42');
    assert.equal(delivered[0].item_variant, 'Size: M');
  });

  scenario('Cart error without product data is classified other and omits item keys', () => {
    const page = loadFriction({ mode, pageName: 'category' });
    page.ready();
    handleError(page, 'addProductToCart', { errors: ['Something went wrong'] });

    const delivered = eventsOf(page, 'cart_error');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].error_type, 'other');
    assert.ok(!('item_id' in delivered[0]), 'item_id is omitted, never empty');
    assert.ok(!('item_variant' in delivered[0]));
  });

  scenario('Cart error message falls back to resp.error, then to empty', () => {
    const page = productPage(product(), 1);
    handleError(page, 'updateCart', { error: 'Single error string' });
    handleError(page, 'updateCart', {});

    const delivered = eventsOf(page, 'cart_error');
    assert.equal(delivered.length, 2);
    assert.equal(delivered[0].error_message, 'Single error string');
    assert.equal(delivered[1].error_message || '', '');
  });

  for (const eventType of ['addProductToCart', 'updateCart', 'updateProductInCart', 'updateProductQuantityInCart']) {
    scenario('Cart error handled for eventType ' + eventType, () => {
      const page = productPage(product(), 1);
      handleError(page, eventType, { errors: ['x'] });
      assert.equal(eventsOf(page, 'cart_error').length, 1);
    });
  }

  for (const eventType of ['addToWishlist', 'updateProductList', '', undefined]) {
    scenario('Cart error ignored for eventType ' + String(eventType), () => {
      const page = productPage(product(), 1);
      handleError(page, eventType, { errors: ['x'] });
      assert.equal(eventsOf(page, 'cart_error').length, 0);
    });
  }

  scenario('Successful add to cart', () => {
    const page = productPage(product(), 1);
    page.emit('updateCart', {
      reason: { idProduct: 42, linkAction: 'add-to-cart' },
      resp: {
        success: true,
        cart: { products: [{ id_product: 42, id_product_attribute: 0, cart_quantity: 1, name: 'Mug', price_amount: 9.9 }] },
      },
    });

    assert.equal(eventsOf(page, 'cart_error').length, 0);
    assert.equal(eventsOf(page, 'add_to_cart').length, 1, 'add_to_cart behaves as before');
  });

  /* --- Voucher rejected --- */

  scenario('Unknown code', async () => {
    const page = loadFriction({ mode, pageName: 'cart', html: fixture('cart-voucher') });
    page.ready();
    submit(page, page.document.querySelector('form[data-link-action="add-voucher"]'));
    page.clock.tick(300);
    page.document.querySelector('.js-error-text').textContent = 'The voucher code is invalid.';
    await flushMutations();

    const delivered = eventsOf(page, 'voucher_rejected');
    assert.deepEqual(delivered, [{ page_type: 'cart', error_message: 'The voucher code is invalid.' }]);
    assert.ok(!JSON.stringify(delivered).includes('BADCODE42'), 'the typed code is not sent');

    page.document.querySelector('.js-error-text').textContent = 'Another text';
    await flushMutations();
    assert.equal(eventsOf(page, 'voucher_rejected').length, 1, 'emitted once per submit');
  });

  scenario('Accepted voucher', async () => {
    const page = loadFriction({ mode, pageName: 'cart', html: fixture('cart-voucher') });
    page.ready();
    submit(page, page.document.querySelector('form[data-link-action="add-voucher"]'));
    page.clock.tick(300);
    page.document.querySelector('.js-cart-voucher').appendChild(page.document.createElement('p'));
    await flushMutations();
    page.clock.tick(6000);
    await flushMutations();

    assert.equal(eventsOf(page, 'voucher_rejected').length, 0);
  });

  scenario('Voucher error text that appears after the 5 second window is ignored', async () => {
    const page = loadFriction({ mode, pageName: 'cart', html: fixture('cart-voucher') });
    page.ready();
    submit(page, page.document.querySelector('form[data-link-action="add-voucher"]'));
    page.clock.tick(5500);
    page.document.querySelector('.js-error-text').textContent = 'Too late';
    await flushMutations();

    assert.equal(eventsOf(page, 'voucher_rejected').length, 0);
  });

  scenario('Voucher error text that is cleared is not a rejection', async () => {
    const page = loadFriction({ mode, pageName: 'cart', html: fixture('cart-voucher') });
    page.document.querySelector('.js-error-text').textContent = 'old';
    page.ready();
    submit(page, page.document.querySelector('form[data-link-action="add-voucher"]'));
    page.document.querySelector('.js-error-text').textContent = '';
    await flushMutations();

    assert.equal(eventsOf(page, 'voucher_rejected').length, 0);
  });

  /* --- Form validation errors --- */

  scenario('Wrong postcode at checkout', () => {
    const page = loadFriction({
      mode,
      pageName: 'checkout',
      ec: { posted: true },
      html: fixture('checkout-addresses-step-postcode-error'),
    });
    page.ready();
    page.clock.tick(10);

    assert.deepEqual(eventsOf(page, 'form_error'), [{
      page_type: 'checkout',
      form_id: 'checkout-addresses',
      error_fields: 'postcode',
      error_count: 1,
    }]);
  });

  scenario('Two server errors: names are stripped of brackets and counted', () => {
    const page = loadFriction({
      mode,
      pageName: 'checkout',
      ec: { posted: true },
      html: fixture('checkout-addresses-step-two-errors'),
    });
    page.ready();
    page.clock.tick(10);

    const delivered = eventsOf(page, 'form_error');
    assert.equal(delivered.length, 1, 'one event per failed submit');
    assert.deepEqual(fields(delivered[0]), ['postcode', 'phone']);
    assert.equal(delivered[0].error_count, 2);
    assert.ok(String(delivered[0].error_fields).length <= 100);
  });

  scenario('Same errors after reload', () => {
    const page = loadFriction({
      mode,
      pageName: 'checkout',
      ec: { posted: false },
      html: fixture('checkout-addresses-step-postcode-error'),
    });
    page.ready();
    page.clock.tick(10);

    assert.equal(eventsOf(page, 'form_error').length, 0);
  });

  scenario('Browser blocks an empty required field', () => {
    const page = loadFriction({ mode, pageName: 'registration', html: fixture('registration-form') });
    page.ready();
    submit(page, page.document.getElementById('customer-form'));
    markInvalid(page, page.document.querySelector('[name="email"]'));
    page.clock.tick(100);

    const delivered = eventsOf(page, 'form_error');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].form_id, 'customer-form');
    assert.ok(fields(delivered[0]).includes('email'), String(delivered[0].error_fields));
    assert.ok(delivered[0].error_count >= 1);
  });

  scenario('Two blocked fields of one submit give one form_error', () => {
    const page = loadFriction({ mode, pageName: 'registration', html: fixture('registration-form') });
    page.ready();
    submit(page, page.document.getElementById('customer-form'));
    markInvalid(page, page.document.querySelector('[name="firstname"]'));
    markInvalid(page, page.document.querySelector('[name="email"]'));
    page.clock.tick(100);

    const delivered = eventsOf(page, 'form_error');
    assert.equal(delivered.length, 1);
    assert.deepEqual(fields(delivered[0]).sort(), ['email', 'firstname']);
  });

  scenario('Search form errors are never tracked', () => {
    const page = loadFriction({ mode, pageName: 'index', html: fixture('search-widget') });
    page.ready();
    markInvalid(page, page.document.querySelector('[name="s"]'));
    page.clock.tick(10);

    assert.equal(eventsOf(page, 'form_error').length, 0);
  });

  scenario('A form without id, checkout step or data-link-action is not tracked', () => {
    const page = loadFriction({
      mode,
      pageName: 'index',
      html: '<form action="/x"><input name="a" required></form>',
    });
    page.ready();
    markInvalid(page, page.document.querySelector('[name="a"]'));
    page.clock.tick(10);

    assert.equal(eventsOf(page, 'form_error').length, 0);
  });

  scenario('Failed login', () => {
    const page = loadFriction({
      mode,
      pageName: 'authentication',
      ec: { posted: true, pageErrors: { count: 1, message: 'Authentication failed.' } },
      html: fixture('login-form-failed'),
    });
    page.ready();
    page.clock.tick(10);

    const delivered = eventsOf(page, 'form_error');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].form_id, 'login-form');
    assert.equal(delivered[0].error_count, 1);
    assert.equal(eventsOf(page, 'login').length, 0);
    assert.ok(!JSON.stringify(delivered).includes('Authentication failed'), 'no message text in form_error');
  });

  /* --- Server-side page errors --- */

  scenario('Payment module returns an error', () => {
    const page = loadFriction({
      mode,
      pageName: 'checkout',
      ec: { pageErrors: { count: 1, message: 'Payment failed for jan@example.com' } },
    });
    page.ready();
    page.clock.tick(10);

    assert.deepEqual(eventsOf(page, 'shop_error'), [{
      page_type: 'checkout',
      error_count: 1,
      error_message: 'Payment failed for [redacted]',
    }]);
  });

  scenario('Page without errors', () => {
    const page = loadFriction({ mode, pageName: 'checkout', ec: { pageErrors: null } });
    page.ready();
    page.clock.tick(10);

    assert.equal(eventsOf(page, 'shop_error').length, 0);
  });

  /* --- Cap --- */

  scenario('Script-driven flood', () => {
    const page = loadFriction({
      mode,
      pageName: 'product',
      html: productDetailsHtml(product(), 1) + fixture('registration-form'),
      ec: { pageErrors: { count: 1, message: 'boom' } },
    });
    page.ready();
    for (let i = 0; i < 100; i++) {
      handleError(page, 'updateCart', { errors: ['error ' + i] });
    }
    for (let i = 0; i < 20; i++) {
      submit(page, page.document.getElementById('customer-form'));
      markInvalid(page, page.document.querySelector('[name="email"]'));
      page.clock.tick(100);
    }

    assert.equal(frictionEventsOf(page).length, 30);
  });
}

/* ---------- regression cases from the friction review ---------- */

const SEPARATED_DIGIT_CASES = [
  ['dots', 'Call 600.123.456 now', 'Call [redacted] now'],
  ['slashes', 'Call 600/123/456 now', 'Call [redacted] now'],
  ['brackets and dash', 'Call (600) 123-456 now', 'Call ([redacted] now'],
  ['international prefix', 'Call +48 600 123 456 now', 'Call +[redacted] now'],
];

for (const [label, input, expected] of SEPARATED_DIGIT_CASES) {
  test('redactMessage: digit run with ' + label, () => {
    const { hooks } = frictionHooks();
    const result = hooks.redactMessage(input);
    assert.ok(result.includes('[redacted]'), result);
    assert.ok(!/\d{3}/.test(result), result);
  });
}

test('redactMessage: a 250 character typed value is scrubbed completely', () => {
  const typed = 'q'.repeat(250);
  const page = loadFriction({ pageName: 'registration', html: fixture('registration-form') });
  typeInto(page, page.document.querySelector('#customer-form [name="firstname"]'), typed);
  page.ready();
  const hooks = page.window.__SCM_TEST__.friction;

  const result = hooks.redactMessage('Invalid ' + typed + ' value');
  assert.ok(!result.includes('qqq'), 'no part of the typed value remains: ' + result);
  assert.ok(result.includes('[redacted]'));
  assert.ok(result.length <= 100);
});

test('describeElement: digits in an id are masked as n', () => {
  assert.equal(
    describe('<article id="delivery-address-5" class="address selected"></article>'),
    'article#delivery-address-n.address.selected'
  );
});

test('describeElement: digits in class names are masked as n', () => {
  assert.equal(describe('<div class="item-12 col-3"></div>'), 'div.item-n.col-n');
});

test('form_error: digits in the form id are reported as n', () => {
  const page = loadFriction({
    pageName: 'address',
    html: '<form id="address-form-12" action="/address"><input name="postcode" required></form>',
  });
  page.ready();
  submit(page, page.document.getElementById('address-form-12'));
  markInvalid(page, page.document.querySelector('[name="postcode"]'));
  page.clock.tick(100);

  const delivered = eventsOf(page, 'form_error');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].form_id, 'address-form-n');
});

/* ---------- contract section 8: R1 and R2 (browser-blocked submits, server-rendered errors) ---------- */

const SIX_FIELD_FORM = '<form id="contact-form" action="/contact" method="post">' +
  ['f1', 'f2', 'f3', 'f4', 'f5', 'f6'].map((n) => '<input name="' + n + '" required>').join('') +
  '<button type="submit" id="send">Send</button></form>';

function sixFieldPage() {
  const page = loadFriction({ pageName: 'contact', html: SIX_FIELD_FORM });
  page.document.getElementById('send').addEventListener('click', (event) => event.preventDefault());
  page.ready();
  return page;
}

function invalidFields(page, names) {
  names.forEach((name) => markInvalid(page, page.document.querySelector('[name="' + name + '"]')));
}

test('R1 invalid events from a script checkValidity() without a submit attempt emit no form_error', () => {
  const page = loadFriction({ pageName: 'registration', html: fixture('registration-form') });
  page.ready();
  page.document.getElementById('customer-form').checkValidity();
  page.clock.tick(200);
  page.document.getElementById('customer-form').reportValidity();
  page.clock.tick(200);

  assert.equal(eventsOf(page, 'form_error').length, 0);
});

test('R1 a user submit attempt gives exactly one form_error listing all six fields', () => {
  const page = sixFieldPage();
  click(page, page.document.getElementById('send'));
  invalidFields(page, ['f1', 'f2', 'f3']);
  page.clock.tick(20);
  invalidFields(page, ['f4', 'f5', 'f6']);
  page.clock.tick(100);

  const delivered = eventsOf(page, 'form_error');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].form_id, 'contact-form');
  assert.deepEqual(fields(delivered[0]).sort(), ['f1', 'f2', 'f3', 'f4', 'f5', 'f6']);
});

for (const [how, attempt] of [
  ['submit event', (page) => submit(page, page.document.getElementById('contact-form'))],
  ['pointerdown on the submit button', (page) => pointerDown(page, page.document.getElementById('send'))],
  ['Enter keydown in a field', (page) => page.document.querySelector('[name="f1"]').dispatchEvent(
    new page.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))],
]) {
  test('R1 a user submit attempt by ' + how + ' counts', () => {
    const page = sixFieldPage();
    attempt(page);
    invalidFields(page, ['f1', 'f2']);
    page.clock.tick(100);

    assert.equal(eventsOf(page, 'form_error').length, 1);
  });
}

test('R1 an attempt older than one second does not count', () => {
  const page = sixFieldPage();
  click(page, page.document.getElementById('send'));
  page.clock.tick(1500);
  invalidFields(page, ['f1', 'f2']);
  page.clock.tick(100);

  assert.equal(eventsOf(page, 'form_error').length, 0);
});

test('R2 a checkout re-render with error markup after DOMContentLoaded adds no form_error', () => {
  const page = loadFriction({
    pageName: 'checkout',
    ec: { posted: true },
    html: fixture('checkout-addresses-step-postcode-error'),
  });
  page.ready();
  page.clock.tick(10);
  assert.equal(eventsOf(page, 'form_error').length, 1, 'the initial scan reports the posted errors once');

  page.document.body.innerHTML = fixture('checkout-addresses-step-postcode-error');
  page.emit('updatedAddressForm', {});
  page.emit('changedCheckoutStep', {});
  page.clock.tick(200);

  assert.equal(eventsOf(page, 'form_error').length, 1);
});

test('R2 error markup that appears only after an AJAX re-render is never scanned', () => {
  const page = loadFriction({ pageName: 'checkout', ec: { posted: true }, html: fixture('checkout-addresses-step') });
  page.ready();
  page.clock.tick(10);
  page.document.body.innerHTML = fixture('checkout-addresses-step-postcode-error');
  page.emit('updatedAddressForm', {});
  page.emit('changedCheckoutStep', {});
  page.clock.tick(200);

  assert.equal(eventsOf(page, 'form_error').length, 0);
});

test('R2 a GET page with error markup and a re-render emits nothing', () => {
  const page = loadFriction({
    pageName: 'checkout',
    ec: { posted: false },
    html: fixture('checkout-addresses-step-postcode-error'),
  });
  page.ready();
  page.emit('updatedAddressForm', {});
  page.emit('changedCheckoutStep', {});
  page.clock.tick(200);

  assert.equal(eventsOf(page, 'form_error').length, 0);
});

/* ---------- red-team F5 (privacy L2): Unicode and entity evasion of redaction ---------- */

const EVASION_CASES = [
  ['fullwidth at sign', 'jan＠x.pl', '[redacted]'],
  ['fullwidth digits', '１２３４５６７８', '[redacted]'],
  ['numeric entity for @ as literal text', 'Email jan&#64;example.com taken', 'Email [redacted] taken'],
  ['named entity for @ as literal text', 'Email jan&commat;example.com taken', 'Email [redacted] taken'],
  ['fullwidth e-mail inside a sentence', 'Mail jan＠example.com rejected', 'Mail [redacted] rejected'],
];

for (const [label, input, expected] of EVASION_CASES) {
  test('F5 redactMessage normalises before matching: ' + label, () => {
    const { hooks } = frictionHooks();
    assert.equal(hooks.redactMessage(input), expected);
  });
}

/* ---------- red-team F8 (privacy I1): no events without the consent bootstrap ---------- */

// The bootstrap's own gtm.js push lands at ready(); anything else is a leak.
function assertOnlyBootstrapPushedSince(page, before) {
  const added = page.dataLayer().slice(before);
  assert.ok(added.every((entry) => entry.event === 'gtm.js'), JSON.stringify(added));
}

// Production never removes SCM_GCM, but the bootstrap's own DOMContentLoaded listener (startFromStored) throws without it
// and jsdom prints the TypeError. So the bootstrap is removed whole: DOMContentLoaded registrations made while the bootstrap
// is evaluated (the first window.eval of loadStorefront) are dropped, by when they are made and not by function name,
// which the minified bootstrap mangles. Later scripts register normally. Then SCM_GCM is deleted.
function skipBootstrapStartListener(window) {
  const { document } = window;
  const addListener = document.addEventListener.bind(document);
  const evaluate = window.eval;
  window.eval = (code) => {
    window.eval = evaluate;
    document.addEventListener = (type, listener, options) => (
      type === 'DOMContentLoaded' ? undefined : addListener(type, listener, options));
    try {
      return evaluate.call(window, code);
    } finally {
      document.addEventListener = addListener;
    }
  };
}

function withoutBootstrap(opts) {
  const page = loadFriction(Object.assign({}, opts, { beforeLoad: skipBootstrapStartListener }));
  delete page.window.SCM_GCM;
  assert.equal(page.window.SCM_GCM, undefined, 'the bootstrap is gone');
  return page;
}

test('F8 a cart error without SCM_GCM pushes nothing to the dataLayer and throws nothing', () => {
  const page = withoutBootstrap({ html: productDetailsHtml(product({ quantity: 3 }), 5) });
  const before = page.dataLayer().length;
  page.ready();
  handleError(page, 'addProductToCart', { errors: [STOCK_MESSAGE_PL] });
  page.clock.tick(100);

  assert.equal(frictionEventsOf(page).length, 0);
  assertOnlyBootstrapPushedSince(page, before);
});

test('F8 a rage burst without SCM_GCM pushes nothing and throws nothing', () => {
  const page = withoutBootstrap({
    consent: ANALYTICS,
    html: '<button id="add" class="btn" type="button">Add</button>',
  });
  const before = page.dataLayer().length;
  page.ready();
  const button = page.document.getElementById('add');
  for (let i = 0; i < 4; i++) { click(page, button, 100, 100); page.clock.tick(100); }
  page.clock.tick(1500);

  assert.equal(frictionEventsOf(page).length, 0);
  assertOnlyBootstrapPushedSince(page, before);
});

test('F8 a form error without SCM_GCM pushes nothing and throws nothing', () => {
  const page = withoutBootstrap({ pageName: 'registration', html: fixture('registration-form') });
  const before = page.dataLayer().length;
  page.ready();
  submit(page, page.document.getElementById('customer-form'));
  markInvalid(page, page.document.querySelector('[name="email"]'));
  page.clock.tick(200);

  assert.equal(frictionEventsOf(page).length, 0);
  assertOnlyBootstrapPushedSince(page, before);
});

test('F8 a server-rendered shop_error without SCM_GCM pushes nothing', () => {
  const page = withoutBootstrap({
    pageName: 'checkout',
    ec: { pageErrors: { count: 1, message: 'Payment failed' } },
  });
  const before = page.dataLayer().length;
  page.ready();
  page.clock.tick(100);

  assert.equal(frictionEventsOf(page).length, 0);
  assertOnlyBootstrapPushedSince(page, before);
});
