'use strict';

/**
 * RED tests for views/js/scm_friction.js, part 2: consent gating, behaviour
 * friction (rage and dead clicks, scroll depth, abandoned forms), empty results,
 * out-of-stock views and Clarity mirroring.
 * Spec: specs/ga4-friction-events/spec.md; contract.md sections 1, 4, 5, 6;
 * design.md D5, D6, D8.
 *
 * Until scm_friction.js exists every test fails in loadFriction() with
 * "views/js/scm_friction.js does not exist yet" (see fixtures/friction/helpers.js).
 *
 * Interpretation notes (leader to confirm):
 *  - Scroll percent is measured at the viewport's bottom edge:
 *    (scrollY + innerHeight) / scrollHeight. Page 4000 px, viewport 800 px:
 *    scrollY 1600 is 60 %, scrollY 3200 is 100 %. The tests set scrollHeight,
 *    innerHeight and pageYOffset before the scripts load, then dispatch a
 *    bubbling `scroll` on the document and tick the fake clock past the 200 ms
 *    throttle (jsdom has no requestAnimationFrame).
 *  - Consent withdrawal is simulated with SCM_GCM.update({}), consent grant with
 *    SCM_GCM.update({3:true}) (page.grant).
 *  - Dead clicks use inline `cursor:pointer`; "opens something" is a DOM
 *    mutation right after the click (MutationObserver records arrive in a
 *    microtask, so those tests await flushMutations()).
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  ANALYTICS, MARKETING, fixture, product, productWithoutQuantity, outOfStockWithoutQuantity, productDetailsHtml, loadFriction, eventsOf,
  flushMutations, click, typeInto, pointerDown, focusAndType, submit, handleError,
} = require('./fixtures/friction/helpers');

const CLARITY_ID = 'abc12345xy';
const PAGE_HEIGHT = 4000;
const VIEWPORT_HEIGHT = 800;
const SIXTY_PERCENT_Y = 1600; // (1600 + 800) / 4000
const BOTTOM_Y = PAGE_HEIGHT - VIEWPORT_HEIGHT;

const BUTTON = '<button id="add-to-cart" class="btn btn-primary" type="button">Add to cart</button>';

function rageBurst(page, element, clicks, spacingMs, x, y) {
  for (let i = 0; i < clicks; i++) {
    click(page, element, x === undefined ? 100 : x, y === undefined ? 100 : y);
    page.clock.tick(spacingMs === undefined ? 100 : spacingMs);
  }
  page.clock.tick(1500);
}

function scrollablePage(opts) {
  const options = opts || {};
  const height = options.pageHeight || PAGE_HEIGHT;
  const viewport = options.viewportHeight || VIEWPORT_HEIGHT;
  const state = { y: 0 };
  const page = loadFriction(Object.assign({}, options, {
    beforeLoad(window) {
      const root = window.document.documentElement;
      Object.defineProperty(root, 'scrollHeight', { get: () => height, configurable: true });
      Object.defineProperty(root, 'clientHeight', { get: () => viewport, configurable: true });
      Object.defineProperty(root, 'scrollTop', { get: () => state.y, configurable: true });
      Object.defineProperty(window, 'innerHeight', { get: () => viewport, configurable: true });
      Object.defineProperty(window, 'pageYOffset', { get: () => state.y, configurable: true });
      Object.defineProperty(window, 'scrollY', { get: () => state.y, configurable: true });
    },
  }));
  page.scrollTo = (y) => {
    state.y = y;
    page.document.dispatchEvent(new page.window.Event('scroll', { bubbles: true }));
    page.clock.tick(300);
  };
  return page;
}

function percentages(page) {
  return eventsOf(page, 'scroll_depth').map((params) => params.percent_scrolled);
}

function hidePage(page) {
  page.window.dispatchEvent(new page.window.Event('pagehide'));
}

function hideTab(page) {
  Object.defineProperty(page.document, 'visibilityState', { get: () => 'hidden', configurable: true });
  Object.defineProperty(page.document, 'hidden', { get: () => true, configurable: true });
  page.document.dispatchEvent(new page.window.Event('visibilitychange'));
}

/* ---------- isRageBurst (test hook) ---------- */

const BURST_CASES = [
  ['three clicks at one spot within a second', [{ t: 0, x: 10, y: 10 }, { t: 400, x: 10, y: 10 }, { t: 800, x: 10, y: 10 }], true],
  ['three clicks within 30 px of the first', [{ t: 0, x: 100, y: 100 }, { t: 300, x: 120, y: 110 }, { t: 600, x: 125, y: 105 }], true],
  ['four clicks', [{ t: 0, x: 0, y: 0 }, { t: 100, x: 1, y: 1 }, { t: 200, x: 2, y: 2 }, { t: 300, x: 3, y: 3 }], true],
  ['two clicks (double click)', [{ t: 0, x: 10, y: 10 }, { t: 100, x: 10, y: 10 }], false],
  ['one click', [{ t: 0, x: 10, y: 10 }], false],
  ['no clicks', [], false],
  ['three clicks spread over 1.2 s', [{ t: 0, x: 10, y: 10 }, { t: 600, x: 10, y: 10 }, { t: 1200, x: 10, y: 10 }], false],
  ['three clicks far apart', [{ t: 0, x: 0, y: 0 }, { t: 100, x: 200, y: 0 }, { t: 200, x: 400, y: 0 }], false],
  ['third click outside the 30 px radius', [{ t: 0, x: 0, y: 0 }, { t: 100, x: 5, y: 5 }, { t: 200, x: 60, y: 0 }], false],
];

for (const [label, clicks, expected] of BURST_CASES) {
  test('isRageBurst: ' + label, () => {
    const page = loadFriction();
    const hooks = page.window.__SCM_TEST__ && page.window.__SCM_TEST__.friction;
    assert.ok(hooks, 'window.__SCM_TEST__.friction is not exposed');
    assert.equal(hooks.isRageBurst(clicks), expected);
  });
}

/* ---------- Behaviour listeners run only under analytics consent ---------- */

test('Analytics consent not given', () => {
  const page = loadFriction({ html: BUTTON, consent: null });
  page.ready();
  rageBurst(page, page.document.getElementById('add-to-cart'), 5, 100);

  assert.equal(eventsOf(page, 'rage_click').length, 0);
});

test('Analytics consent not given (only marketing granted)', () => {
  const page = loadFriction({ html: BUTTON, consent: MARKETING });
  page.ready();
  rageBurst(page, page.document.getElementById('add-to-cart'), 5, 100);

  assert.equal(eventsOf(page, 'rage_click').length, 0);
});

test('Analytics consent not given: dead click, scroll depth and form_abandon stay silent', async () => {
  const page = scrollablePage({
    consent: null,
    html: '<img id="cover" class="img-fluid" src="/p.jpg" alt="">' + fixture('registration-form'),
  });
  page.ready();
  click(page, page.document.getElementById('cover'), 300, 300);
  await flushMutations();
  page.clock.tick(1500);
  page.scrollTo(BOTTOM_Y);
  typeInto(page, page.document.querySelector('#customer-form [name="firstname"]'), 'Zbigniew');
  hidePage(page);

  assert.equal(eventsOf(page, 'dead_click').length, 0);
  assert.equal(eventsOf(page, 'scroll_depth').length, 0);
  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

test('Consent granted during the visit', () => {
  const page = scrollablePage({ consent: null, pageName: 'category' });
  page.ready();
  page.scrollTo(SIXTY_PERCENT_Y);
  assert.deepEqual(percentages(page), [], 'nothing before consent');

  page.grant(ANALYTICS);
  page.scrollTo(0);
  page.scrollTo(SIXTY_PERCENT_Y);

  assert.deepEqual(percentages(page), [25, 50]);
});

test('Consent granted during the visit starts rage click detection without a reload', () => {
  const page = loadFriction({ html: BUTTON, consent: null });
  page.ready();
  page.grant(ANALYTICS);
  rageBurst(page, page.document.getElementById('add-to-cart'), 4, 100);

  assert.equal(eventsOf(page, 'rage_click').length, 1);
});

test('Consent withdrawn', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  page.grant({});
  rageBurst(page, page.document.getElementById('add-to-cart'), 5, 100);

  assert.equal(eventsOf(page, 'rage_click').length, 0);
});

test('Consent withdrawn: scroll depth, dead click and form_abandon stop too', async () => {
  const page = scrollablePage({
    consent: ANALYTICS,
    html: '<img id="cover" class="img-fluid" src="/p.jpg" alt="">' + fixture('registration-form'),
  });
  page.ready();
  page.grant({});
  page.scrollTo(BOTTOM_Y);
  click(page, page.document.getElementById('cover'), 300, 300);
  await flushMutations();
  page.clock.tick(1500);
  typeInto(page, page.document.querySelector('#customer-form [name="firstname"]'), 'Zbigniew');
  hidePage(page);

  assert.deepEqual(percentages(page), []);
  assert.equal(eventsOf(page, 'dead_click').length, 0);
  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

/* ---------- Rage click ---------- */

test('Visitor hammers a button', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS, pageName: 'product' });
  page.ready();
  rageBurst(page, page.document.getElementById('add-to-cart'), 4, 100);

  assert.deepEqual(eventsOf(page, 'rage_click'), [{
    page_type: 'product',
    element: 'button#add-to-cart.btn.btn-primary',
    click_count: 4,
  }]);
});

test('Visitor hammers a button: the same element emits at most one per page view', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  const button = page.document.getElementById('add-to-cart');
  rageBurst(page, button, 4, 100);
  rageBurst(page, button, 4, 100);

  assert.equal(eventsOf(page, 'rage_click').length, 1);
});

test('Visitor hammers a button: a burst emits one event, not one per click', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  rageBurst(page, page.document.getElementById('add-to-cart'), 7, 50);

  const delivered = eventsOf(page, 'rage_click');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].click_count, 7);
});

test('Visitor hammers a button: the text of the element is never sent', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  rageBurst(page, page.document.getElementById('add-to-cart'), 4, 100);

  assert.ok(!JSON.stringify(eventsOf(page, 'rage_click')).includes('Add to cart'));
});

test('Normal double click', () => {
  const page = loadFriction({ html: '<p id="word">Mug</p>', consent: ANALYTICS });
  page.ready();
  rageBurst(page, page.document.getElementById('word'), 2, 80);

  assert.equal(eventsOf(page, 'rage_click').length, 0);
});

const NOT_RAGE_CASES = [
  ['three clicks spread over more than a second', 3, 600, 100, 100],
  ['three clicks that drift beyond 30 px', 3, 100, 100, 100, 40],
];

for (const [label, clicks, spacing, x, y, drift] of NOT_RAGE_CASES) {
  test('Not a rage click: ' + label, () => {
    const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
    page.ready();
    const button = page.document.getElementById('add-to-cart');
    for (let i = 0; i < clicks; i++) {
      click(page, button, x + i * (drift || 0), y);
      page.clock.tick(spacing);
    }
    page.clock.tick(1500);

    assert.equal(eventsOf(page, 'rage_click').length, 0);
  });
}

/* ---------- Dead click ---------- */

const PRODUCT_IMAGE = '<div class="product-cover"><img id="cover" class="js-qv-product-cover img-fluid" src="/img/p/1.jpg" alt="Mug"></div>';

test('Click on a product image without zoom', async () => {
  const page = loadFriction({ html: PRODUCT_IMAGE, consent: ANALYTICS, pageName: 'product' });
  page.ready();
  click(page, page.document.getElementById('cover'), 300, 300);
  await flushMutations();
  page.clock.tick(1100);
  await flushMutations();

  assert.deepEqual(eventsOf(page, 'dead_click'), [{
    page_type: 'product',
    element: 'img#cover.js-qv-product-cover.img-fluid',
  }]);
});

test('Click on an element with a pointer cursor and no handler', async () => {
  const page = loadFriction({
    html: '<div id="swatch" class="color" style="cursor:pointer"></div>',
    consent: ANALYTICS,
  });
  page.ready();
  click(page, page.document.getElementById('swatch'), 300, 300);
  await flushMutations();
  page.clock.tick(1100);

  assert.deepEqual(eventsOf(page, 'dead_click').map((p) => p.element), ['div#swatch.color']);
});

test('Click that opens something', async () => {
  const page = loadFriction({ html: PRODUCT_IMAGE, consent: ANALYTICS });
  page.ready();
  click(page, page.document.getElementById('cover'), 300, 300);
  page.clock.tick(300);
  const modal = page.document.createElement('div');
  modal.className = 'modal show';
  page.document.body.appendChild(modal);
  await flushMutations();
  page.clock.tick(1100);
  await flushMutations();

  assert.equal(eventsOf(page, 'dead_click').length, 0);
});

test('Click followed by a scroll is not dead', async () => {
  const page = scrollablePage({ html: PRODUCT_IMAGE, consent: ANALYTICS });
  page.ready();
  click(page, page.document.getElementById('cover'), 300, 300);
  await flushMutations();
  page.clock.tick(200);
  page.scrollTo(SIXTY_PERCENT_Y);
  page.clock.tick(1100);
  await flushMutations();

  assert.equal(eventsOf(page, 'dead_click').length, 0);
});

const NOT_DEAD_CASES = [
  ['image inside a link', '<a href="/product/1"><img id="target" src="/p.jpg" alt=""></a>'],
  ['image inside a button', '<button type="button"><img id="target" src="/p.jpg" alt=""></button>'],
  ['pointer element with role=button', '<div id="target" role="button" style="cursor:pointer"></div>'],
  ['pointer element inside a label', '<label><span id="target" style="cursor:pointer">Option</span></label>'],
  ['pointer element with data-toggle', '<div id="target" data-toggle="collapse" style="cursor:pointer"></div>'],
  ['plain text block without pointer cursor', '<p id="target">Some text</p>'],
  ['a button', '<button id="target" type="button">Go</button>'],
  ['a form control', '<input id="target" type="text">'],
];

for (const [label, html] of NOT_DEAD_CASES) {
  test('Not a dead click: ' + label, async () => {
    const page = loadFriction({ html, consent: ANALYTICS });
    page.ready();
    click(page, page.document.getElementById('target'), 300, 300);
    await flushMutations();
    page.clock.tick(1100);
    await flushMutations();

    assert.equal(eventsOf(page, 'dead_click').length, 0);
  });
}

test('Many dead clicks', async () => {
  let images = '';
  for (let i = 1; i <= 8; i++) { images += '<img id="img' + i + '" class="thumb" src="/p' + i + '.jpg" alt="">'; }
  const page = loadFriction({ html: images, consent: ANALYTICS });
  page.ready();
  for (let i = 1; i <= 8; i++) {
    click(page, page.document.getElementById('img' + i), i * 100, 300);
    await flushMutations();
    page.clock.tick(1500);
    await flushMutations();
  }

  assert.equal(eventsOf(page, 'dead_click').length, 5);
});

/* ---------- Scroll depth ---------- */

test('Read to the middle', () => {
  const page = scrollablePage({ consent: ANALYTICS, pageName: 'category' });
  page.ready();
  page.scrollTo(SIXTY_PERCENT_Y);

  assert.deepEqual(eventsOf(page, 'scroll_depth'), [
    { page_type: 'category', percent_scrolled: 25 },
    { page_type: 'category', percent_scrolled: 50 },
  ]);
});

test('Scroll back up and down', () => {
  const page = scrollablePage({ consent: ANALYTICS });
  page.ready();
  page.scrollTo(SIXTY_PERCENT_Y);
  page.scrollTo(0);
  page.scrollTo(SIXTY_PERCENT_Y);

  assert.deepEqual(percentages(page), [25, 50]);
});

test('Scrolling to the bottom reaches every threshold once, as numbers', () => {
  const page = scrollablePage({ consent: ANALYTICS });
  page.ready();
  page.scrollTo(BOTTOM_Y);

  assert.deepEqual(percentages(page), [25, 50, 75, 100]);
});

test('A page no taller than the viewport emits nothing', () => {
  const page = scrollablePage({ consent: ANALYTICS, pageHeight: VIEWPORT_HEIGHT });
  page.ready();
  page.scrollTo(0);
  page.scrollTo(VIEWPORT_HEIGHT);

  assert.deepEqual(percentages(page), []);
});

/* ---------- Abandoned form ---------- */

const LEAVING = [
  ['pagehide', hidePage],
  ['tab hidden', hideTab],
];

for (const [how, leave] of LEAVING) {
  test('Visitor leaves the address step (' + how + ')', () => {
    const page = loadFriction({
      html: fixture('checkout-addresses-step'),
      consent: ANALYTICS,
      pageName: 'checkout',
    });
    page.ready();
    focusAndType(page, page.document.querySelector('[name="firstname"]'), 'Zbigniew');
    focusAndType(page, page.document.querySelector('[name="lastname"]'), 'Nowak');
    leave(page);

    assert.deepEqual(eventsOf(page, 'form_abandon'), [{
      page_type: 'checkout',
      form_id: 'checkout-addresses',
      last_field: 'lastname',
      fields_filled: 2,
    }]);
    assert.ok(!JSON.stringify(eventsOf(page, 'form_abandon')).includes('Zbigniew'), 'no values are sent');
  });
}

test('Visitor leaves the address step: re-typing a field does not count twice and leaving twice emits once', () => {
  const page = loadFriction({ html: fixture('checkout-addresses-step'), consent: ANALYTICS });
  page.ready();
  const firstname = page.document.querySelector('[name="firstname"]');
  focusAndType(page, firstname, 'Z');
  focusAndType(page, firstname, 'Zb');
  hidePage(page);
  hidePage(page);

  const delivered = eventsOf(page, 'form_abandon');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].fields_filled, 1);
  assert.equal(delivered[0].last_field, 'firstname');
});

test('Form abandoned: a form that was never typed into emits nothing', () => {
  const page = loadFriction({ html: fixture('checkout-addresses-step'), consent: ANALYTICS });
  page.ready();
  hidePage(page);

  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

test('Form submitted', () => {
  const page = loadFriction({ html: fixture('checkout-addresses-step'), consent: ANALYTICS });
  page.ready();
  focusAndType(page, page.document.querySelector('[name="firstname"]'), 'Zbigniew');
  focusAndType(page, page.document.querySelector('[name="lastname"]'), 'Nowak');
  submit(page, page.document.querySelector('#checkout-addresses-step form'));
  hidePage(page);

  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

test('Search box', () => {
  const page = loadFriction({ html: fixture('search-widget'), consent: ANALYTICS });
  page.ready();
  focusAndType(page, page.document.querySelector('[name="s"]'), 'mug');
  hidePage(page);
  hideTab(page);

  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

/* ---------- Search with no results ---------- */

test('Unknown term', () => {
  const page = loadFriction({ pageName: 'search', ec: { search: 'zzqx', searchEmpty: true } });
  page.ready();

  assert.equal(eventsOf(page, 'search').length, 1);
  assert.equal(eventsOf(page, 'search')[0].search_term, 'zzqx');
  assert.deepEqual(eventsOf(page, 'search_no_results'), [{ page_type: 'search', search_term: 'zzqx' }]);
});

test('Term with results', () => {
  const page = loadFriction({ pageName: 'search', ec: { search: 'mug', searchEmpty: false } });
  page.ready();

  assert.equal(eventsOf(page, 'search').length, 1);
  assert.equal(eventsOf(page, 'search_no_results').length, 0);
});

/* ---------- Filter with no results ---------- */

const CATEGORY_LIST = {
  id: 'category-3',
  name: 'Home',
  items: [{ item_id: '1', item_name: 'Mug', price: 9.9, quantity: 1 }],
};

function categoryPage() {
  const page = loadFriction({ pageName: 'category', ec: { list: CATEGORY_LIST } });
  page.ready();
  return page;
}

const FACET_URLS = [
  ['slash encoded', 'https://shop.test/3-home?q=Size-XL%2FColor-Pink'],
  ['slash plain', 'https://shop.test/3-home?q=Size-XL/Color-Pink'],
  ['q is not the first parameter', 'https://shop.test/3-home?order=product.price.asc&q=Size-XL%2FColor-Pink'],
];

for (const [label, url] of FACET_URLS) {
  test('Two facets with no match (' + label + ')', () => {
    const page = categoryPage();
    page.emit('updateProductList', { products: [], current_url: url });

    const delivered = eventsOf(page, 'filter_no_results');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].item_list_id, 'category-3');
    assert.equal(delivered[0].page_type, 'category');
    assert.ok(delivered[0].filter_query.includes('Size-XL'), delivered[0].filter_query);
    assert.ok(delivered[0].filter_query.includes('Color-Pink'), delivered[0].filter_query);
  });
}

test('Two facets with no match: filter_query is at most 100 characters', () => {
  const page = categoryPage();
  page.emit('updateProductList', { products: [], current_url: 'https://shop.test/3-home?q=Size-' + 'X'.repeat(300) });

  assert.equal(eventsOf(page, 'filter_no_results')[0].filter_query.length, 100);
});

test('Filter with products', () => {
  const page = categoryPage();
  page.emit('updateProductList', {
    products: [{ id_product: 1, id_product_attribute: 0, name: 'Mug', price_amount: 9.9 }],
    current_url: 'https://shop.test/3-home?q=Size-XL',
  });

  assert.equal(eventsOf(page, 'filter_no_results').length, 0);
  assert.equal(eventsOf(page, 'view_item_list').length, 2, 'initial list + updated list, as before');
});

/* ---------- Out-of-stock product viewed ---------- */

const UNAVAILABLE_ITEM = { item_id: '42', item_name: 'Mug', price: 9.9, quantity: 1 };

test('Unavailable product', () => {
  const page = loadFriction({ pageName: 'product', ec: { unavailable: { item: UNAVAILABLE_ITEM } } });
  page.ready();

  assert.deepEqual(eventsOf(page, 'view_out_of_stock'), [{
    page_type: 'product', item_id: '42', item_name: 'Mug',
  }]);
});

test('Unavailable product with a combination carries item_variant', () => {
  const item = Object.assign({ item_variant: 'Size: XL' }, UNAVAILABLE_ITEM);
  const page = loadFriction({ pageName: 'product', ec: { unavailable: { item } } });
  page.ready();

  assert.equal(eventsOf(page, 'view_out_of_stock')[0].item_variant, 'Size: XL');
});

function combination(idAttribute, quantity, allowOosp) {
  return product({
    id_product_attribute: idAttribute,
    quantity,
    allow_oosp: allowOosp,
    attributes: { 1: { group: 'Size', name: idAttribute === 8 ? 'XL' : 'S' } },
  });
}

function switchTo(page, productData) {
  page.document.getElementById('product-details').setAttribute('data-product', JSON.stringify(productData));
  page.emit('updatedProduct', {});
}

test('Unavailable combination', () => {
  const page = loadFriction({ pageName: 'product', html: productDetailsHtml(combination(1, 5, 0), 1) });
  page.ready();
  switchTo(page, combination(8, 0, 0));

  assert.deepEqual(eventsOf(page, 'view_out_of_stock'), [{
    page_type: 'product', item_id: '42', item_name: 'Mug', item_variant: 'Size: XL',
  }]);
});

test('Unavailable combination: once per combination per page view', () => {
  const page = loadFriction({ pageName: 'product', html: productDetailsHtml(combination(1, 5, 0), 1) });
  page.ready();
  switchTo(page, combination(8, 0, 0));
  switchTo(page, combination(1, 5, 0));
  switchTo(page, combination(8, 0, 0));
  assert.equal(eventsOf(page, 'view_out_of_stock').length, 1);

  switchTo(page, combination(9, 0, 0));
  assert.equal(eventsOf(page, 'view_out_of_stock').length, 2);
});

test('Back-orders allowed', () => {
  const page = loadFriction({
    pageName: 'product',
    ec: { unavailable: null },
    html: productDetailsHtml(combination(1, 5, 0), 1),
  });
  page.ready();
  switchTo(page, combination(8, 0, 1));
  switchTo(page, combination(9, 0, true));

  assert.equal(eventsOf(page, 'view_out_of_stock').length, 0);
});

test('Combination in stock emits nothing', () => {
  const page = loadFriction({ pageName: 'product', html: productDetailsHtml(combination(1, 5, 0), 1) });
  page.ready();
  switchTo(page, combination(8, 3, 0));

  assert.equal(eventsOf(page, 'view_out_of_stock').length, 0);
});

/* PrestaShop 9 prints no quantity in the product data when stock display is off (design D9). */

function combinationWithoutQuantity(idAttribute, outOfStock, overrides) {
  const make = outOfStock ? outOfStockWithoutQuantity : productWithoutQuantity;
  return make(Object.assign({
    id_product_attribute: idAttribute,
    attributes: { 1: { group: 'Size', name: idAttribute === 8 ? 'XL' : 'S' } },
  }, overrides));
}

test('Unavailable combination without a quantity in the product data', () => {
  const page = loadFriction({ pageName: 'product', html: productDetailsHtml(combinationWithoutQuantity(1, false), 1) });
  page.ready();
  switchTo(page, combinationWithoutQuantity(8, true));

  assert.deepEqual(eventsOf(page, 'view_out_of_stock'), [{
    page_type: 'product', item_id: '42', item_name: 'Mug', item_variant: 'Size: XL',
  }]);
});

test('Unavailable combination without a quantity: once per combination per page view', () => {
  const page = loadFriction({ pageName: 'product', html: productDetailsHtml(combinationWithoutQuantity(1, false), 1) });
  page.ready();
  switchTo(page, combinationWithoutQuantity(8, true));
  switchTo(page, combinationWithoutQuantity(1, false));
  switchTo(page, combinationWithoutQuantity(8, true));

  assert.equal(eventsOf(page, 'view_out_of_stock').length, 1);
});

test('Wanting more than the stock without a quantity in the product data emits nothing', () => {
  // PrestaShop 9 also says "unavailable" when the wanted quantity exceeds the stock (OOSP off); the product itself can be ordered.
  const page = loadFriction({ pageName: 'product', html: productDetailsHtml(combinationWithoutQuantity(1, false), 1) });
  page.ready();
  switchTo(page, combinationWithoutQuantity(1, true, { quantity_wanted: 3, minimal_quantity: 1 }));

  assert.equal(eventsOf(page, 'view_out_of_stock').length, 0);
});

test('Available combination without a quantity emits nothing', () => {
  const page = loadFriction({ pageName: 'product', html: productDetailsHtml(combinationWithoutQuantity(1, false), 1) });
  page.ready();
  switchTo(page, combinationWithoutQuantity(8, false));

  assert.equal(eventsOf(page, 'view_out_of_stock').length, 0);
});

test('Back-orders allowed without a quantity in the product data', () => {
  const page = loadFriction({ pageName: 'product', ec: { unavailable: null }, html: productDetailsHtml(combinationWithoutQuantity(1, false), 1) });
  page.ready();
  switchTo(page, combinationWithoutQuantity(8, true, { allow_oosp: 1 }));
  switchTo(page, combinationWithoutQuantity(9, true, { allow_oosp: true }));

  assert.equal(eventsOf(page, 'view_out_of_stock').length, 0);
});

/* ---------- Clarity mirroring (design D8, contract section 1 and 4) ---------- */

function clarityPage(opts) {
  return loadFriction(Object.assign({ tags: { clarityId: CLARITY_ID } }, opts));
}

function mirroredCalls(page) {
  return page.clarityCalls().filter((call) => call[0] === 'event' || call[0] === 'upgrade');
}

test('Friction event while Clarity is running is mirrored and prioritised', () => {
  const page = clarityPage({
    consent: ANALYTICS,
    pageName: 'checkout',
    ec: { pageErrors: { count: 1, message: 'Payment failed' } },
  });
  page.ready();
  page.clock.tick(10);

  assert.equal(eventsOf(page, 'shop_error').length, 1);
  assert.deepEqual(mirroredCalls(page), [['event', 'shop_error'], ['upgrade', 'shop_error']]);
});

test('Behaviour friction is mirrored too (rage_click)', () => {
  const page = clarityPage({ consent: ANALYTICS, html: BUTTON });
  page.ready();
  rageBurst(page, page.document.getElementById('add-to-cart'), 4, 100);

  assert.deepEqual(mirroredCalls(page), [['event', 'rage_click'], ['upgrade', 'rage_click']]);
});

test('Friction event while Clarity is not running is not mirrored', () => {
  const page = clarityPage({
    consent: MARKETING,
    pageName: 'checkout',
    ec: { pageErrors: { count: 1, message: 'Payment failed' } },
  });
  page.ready();
  page.clock.tick(10);

  assert.equal(eventsOf(page, 'shop_error').length, 1, 'the GA4 event is still delivered');
  assert.deepEqual(page.clarityCalls(), []);
});

test('Friction event without a Clarity id is not mirrored', () => {
  const page = loadFriction({
    consent: ANALYTICS,
    pageName: 'checkout',
    ec: { pageErrors: { count: 1, message: 'Payment failed' } },
  });
  page.ready();
  page.clock.tick(10);

  assert.equal(eventsOf(page, 'shop_error').length, 1);
  assert.deepEqual(page.clarityCalls(), []);
});

test('Friction event after consent is withdrawn is neither delivered nor mirrored to Clarity', () => {
  const page = clarityPage({ consent: ANALYTICS, html: productDetailsHtml(product(), 1) });
  page.ready();
  page.grant({});
  handleError(page, 'updateCart', { errors: ['Not enough stock'] });

  // Consent Mode basic (live 1.9.0): with no grant left, an event waits in page memory and is never delivered.
  assert.equal(eventsOf(page, 'cart_error').length, 0, 'no GA4 event after the withdrawal');
  assert.deepEqual(mirroredCalls(page), []);
});

/* ---------- contract section 8: R3 to R6 ---------- */

test('R3 a rage burst in progress when consent is withdrawn emits nothing', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  const button = page.document.getElementById('add-to-cart');
  click(page, button, 100, 100);
  page.clock.tick(100);
  click(page, button, 100, 100);
  page.clock.tick(100);
  page.grant({});
  click(page, button, 100, 100);
  page.clock.tick(1500);

  assert.equal(eventsOf(page, 'rage_click').length, 0);
});

test('R3 a burst finished before withdrawal drops its event when the timer fires after it', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  const button = page.document.getElementById('add-to-cart');
  for (let i = 0; i < 4; i++) { click(page, button, 100, 100); page.clock.tick(100); }
  page.grant({});
  page.clock.tick(1500);

  assert.equal(eventsOf(page, 'rage_click').length, 0);
});

test('R3 a dead-click watch armed before withdrawal emits nothing when its timer fires', async () => {
  const page = loadFriction({ html: PRODUCT_IMAGE, consent: ANALYTICS });
  page.ready();
  click(page, page.document.getElementById('cover'), 300, 300);
  await flushMutations();
  page.grant({});
  page.clock.tick(1500);
  await flushMutations();

  assert.equal(eventsOf(page, 'dead_click').length, 0);
});

const DISABLED_BUTTON = '<button id="buy" class="btn btn-primary" type="button" disabled>Buy</button>';

test('R4 four pointerdown events on a disabled button give one rage_click with click_count 4', () => {
  const page = loadFriction({ html: DISABLED_BUTTON, consent: ANALYTICS });
  page.ready();
  const button = page.document.getElementById('buy');
  for (let i = 0; i < 4; i++) { pointerDown(page, button, 100, 100); page.clock.tick(100); }
  page.clock.tick(1500);

  const delivered = eventsOf(page, 'rage_click');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].click_count, 4);
});

test('R4 a pointerdown followed by its click counts once per press', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  const button = page.document.getElementById('add-to-cart');
  for (let i = 0; i < 4; i++) {
    pointerDown(page, button, 100, 100);
    click(page, button, 100, 100);
    page.clock.tick(100);
  }
  page.clock.tick(1500);

  const delivered = eventsOf(page, 'rage_click');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].click_count, 4);
});

test('R4 two presses with pointerdown and click are not a rage burst', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  const button = page.document.getElementById('add-to-cart');
  for (let i = 0; i < 2; i++) {
    pointerDown(page, button, 100, 100);
    click(page, button, 100, 100);
    page.clock.tick(100);
  }
  page.clock.tick(1500);

  assert.equal(eventsOf(page, 'rage_click').length, 0);
});

test('R4 click-only (synthetic) clicks still count', () => {
  const page = loadFriction({ html: BUTTON, consent: ANALYTICS });
  page.ready();
  rageBurst(page, page.document.getElementById('add-to-cart'), 3, 100);

  assert.equal(eventsOf(page, 'rage_click').length, 1);
});

for (const [label, facetUrl] of [
  ['plain slash', '?q=Size-XL/Color-Pink'],
  ['full url, encoded slash', 'https://shop.test/3-clothes?q=Size-XL%2FColor-Pink'],
]) {
  test('R5 filter_query comes from the updateFacets url (' + label + ')', () => {
    const page = categoryPage();
    page.emit('updateFacets', facetUrl);
    page.emit('updateProductList', { products: [], current_url: '/3-clothes' });

    const delivered = eventsOf(page, 'filter_no_results');
    assert.equal(delivered.length, 1);
    assert.equal(delivered[0].filter_query, 'Size-XL/Color-Pink');
  });
}

test('R5 a remembered facet url is used once, then the next list falls back to current_url', () => {
  const page = categoryPage();
  page.emit('updateFacets', '?q=Size-XL');
  page.emit('updateProductList', { products: [{ id_product: 1, name: 'Mug', price_amount: 1 }], current_url: '/3-clothes' });
  page.emit('updateProductList', { products: [], current_url: '/3-clothes?q=Color-Pink' });

  const delivered = eventsOf(page, 'filter_no_results');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].filter_query, 'Color-Pink');
});

const ADDRESS_FORM = '<form id="address-form" action="/address" method="post">' +
  '<select id="id_country" name="id_country"><option value="1">Poland</option><option value="2">Germany</option></select>' +
  '<input name="city"><input name="postcode"></form>';

function addressPage() {
  const page = loadFriction({ html: ADDRESS_FORM, consent: ANALYTICS, pageName: 'address' });
  page.ready();
  return page;
}

test('R6 a programmatic change on an unfocused select gives no form_abandon', () => {
  const page = addressPage();
  const select = page.document.getElementById('id_country');
  select.value = '2';
  select.dispatchEvent(new page.window.Event('change', { bubbles: true }));
  hidePage(page);

  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

test('R6 a programmatic input event on an unfocused field gives no form_abandon', () => {
  const page = addressPage();
  typeInto(page, page.document.querySelector('[name="city"]'), 'Warszawa');
  hidePage(page);

  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

test('R6 focusin and input on two fields count both', () => {
  const page = addressPage();
  focusAndType(page, page.document.querySelector('[name="city"]'), 'Warszawa');
  focusAndType(page, page.document.querySelector('[name="postcode"]'), '00-001');
  hidePage(page);

  const delivered = eventsOf(page, 'form_abandon');
  assert.equal(delivered.length, 1);
  assert.equal(delivered[0].fields_filled, 2);
  assert.equal(delivered[0].last_field, 'postcode');
});

test('R6 a form submitted earlier in the page view never reports form_abandon', () => {
  const page = addressPage();
  focusAndType(page, page.document.querySelector('[name="city"]'), 'Warszawa');
  submit(page, page.document.getElementById('address-form'));
  focusAndType(page, page.document.querySelector('[name="postcode"]'), '00-001');
  hidePage(page);

  assert.equal(eventsOf(page, 'form_abandon').length, 0);
});

/* ---------- red-team F7 (abuse L1): scroll_depth is mirrored but never prioritised ---------- */

test('F7 scroll_depth while Clarity runs is mirrored as an event without an upgrade', () => {
  const page = scrollablePage({ consent: ANALYTICS, tags: { clarityId: CLARITY_ID } });
  page.ready();
  page.scrollTo(SIXTY_PERCENT_Y);

  assert.deepEqual(percentages(page), [25, 50]);
  assert.deepEqual(mirroredCalls(page), [['event', 'scroll_depth'], ['event', 'scroll_depth']]);
});

test('F7 form_error while Clarity runs still gets event and upgrade', () => {
  const page = clarityPage({ consent: ANALYTICS, pageName: 'registration', html: fixture('registration-form') });
  page.ready();
  submit(page, page.document.getElementById('customer-form'));
  page.document.querySelector('[name="email"]').dispatchEvent(new page.window.Event('invalid', { cancelable: true }));
  page.clock.tick(200);

  assert.equal(eventsOf(page, 'form_error').length, 1);
  assert.deepEqual(mirroredCalls(page), [['event', 'form_error'], ['upgrade', 'form_error']]);
});

test('F7 form_abandon while Clarity runs still gets event and upgrade', () => {
  const page = clarityPage({ consent: ANALYTICS, html: ADDRESS_FORM, pageName: 'address' });
  page.ready();
  focusAndType(page, page.document.querySelector('[name="city"]'), 'Warszawa');
  hidePage(page);

  assert.equal(eventsOf(page, 'form_abandon').length, 1);
  assert.deepEqual(mirroredCalls(page), [['event', 'form_abandon'], ['upgrade', 'form_abandon']]);
});
