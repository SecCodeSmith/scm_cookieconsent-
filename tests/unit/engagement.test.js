'use strict';

/**
 * Specs: specs/ga4-engagement-events/spec.md (every scenario, same names),
 * design D7 / D8. Seams: contract.md sections 2-6. Under test: the file
 * views/js/scm_engagement.js, loaded after scm_ecommerce.js.
 *
 * Contract readings these tests fix (leader confirms or changes them):
 *  - Leader-confirmed (blockwishlist ChooseList.vue): both wishlist events go
 *    through the Vue bus: WishlistEventBus.$emit('showToast', { detail: { type,
 *    message } }) and $emit('addedToWishlist', { detail: { productId,
 *    productAttributeId, listId } }).
 *  - productId / productAttributeId may be number or string. The item comes
 *    from the product page JSON when the id matches, else from SCM_ECOM.listItem(id), else it is { item_id } and `value` is
 *    omitted.
 *  - linkInfo().file_extension is lower-case ('.PDF' -> 'pdf') and only for the
 *    spec's whitelist; any other or no extension gives null.
 *  - Link URLs given to linkInfo are absolute (the code passes `a.href`).
 *  - SCM_GCM is looked up at click time. When it is absent NOTHING is pushed
 *    (red team F8: without the bootstrap there is no Consent Mode default).
 *  - Every negative test also clicks a control link and expects its
 *    contact_click, so a dead listener cannot make a negative test pass.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');

const FILES = ['scm_ecommerce.js', 'scm_engagement.js'];
const ANALYTICS = { 3: true };
const SHOP_HOST = 'shop.test';
const LEAD_ID = '0123456789ab';

const PRODUCT = {
  id_product: '42',
  id_product_attribute: '7',
  name: 'Mug',
  price_amount: 9.9,
  quantity: 5,
  attributes: { 1: { group: 'Size', name: 'M' } },
};

const CONTROL = '<footer><a id="control" href="tel:+48000000000">control</a></footer>';

function productDetails(product) {
  return '<div id="product-details" data-product=\'' + JSON.stringify(product || PRODUCT) + '\'></div>';
}

function engagementPage(opts = {}) {
  const direct = opts.mode === 'direct';
  // Since the basic-mode loader nothing is delivered before a stored grant.
  // A test whose subject is the missing grant passes `consent: null`.
  const consent = 'consent' in opts ? opts.consent : ANALYTICS;
  const page = loadStorefront(Object.assign({ pageName: 'index', testHooks: true }, opts, {
    consent,
    files: FILES,
    tags: Object.assign(direct ? { gtmId: '', ga4Id: 'G-TEST1' } : {}, opts.tags),
  }));
  page.errors = [];
  page.window.addEventListener('error', (event) => page.errors.push(event.message));
  return page;
}

function startedPage(opts) {
  const page = engagementPage(opts);
  page.ready();
  page.clock.tick(1000);
  return page;
}

function click(page, element) {
  const win = page.window;
  const outcome = { reachedWindow: false, defaultPrevented: null };
  const spy = (event) => {
    outcome.reachedWindow = true;
    outcome.defaultPrevented = event.defaultPrevented;
    event.preventDefault();
  };
  win.addEventListener('click', spy);
  element.dispatchEvent(new win.MouseEvent('click', { bubbles: true, cancelable: true }));
  win.removeEventListener('click', spy);
  return outcome;
}

function clickSelector(page, selector) {
  const element = page.document.querySelector(selector);
  assert.ok(element, 'fixture element missing: ' + selector);
  return click(page, element);
}

function gtagEvents(page, name) {
  return page.dataLayer()
    .filter((entry) => entry.gtag && entry.gtag[0] === 'event' && entry.gtag[1] === name)
    .map((entry) => entry.gtag[2]);
}

function proveListenersAttached(page) {
  const before = page.events('contact_click').length;
  clickSelector(page, '#control');
  assert.equal(page.events('contact_click').length, before + 1, 'engagement listeners are not attached');
}

function fakeWishlistBus() {
  const handlers = {};
  return {
    $on(name, fn) { (handlers[name] = handlers[name] || []).push(fn); },
    $emit(name, payload) { (handlers[name] || []).slice().forEach((fn) => fn(payload)); },
  };
}

function showToast(bus, type) {
  bus.$emit('showToast', { detail: { type, message: 'toast' } });
}

function engagementHooks(page) {
  const hooks = page.window.__SCM_TEST__ && page.window.__SCM_TEST__.engagement;
  assert.ok(hooks, '__SCM_TEST__.engagement is missing');
  return hooks;
}

function plain(value) { return JSON.parse(JSON.stringify(value)); }

/* ---------------------------------------------------------------- hooks */

const CONTACT_METHODS = [
  ['tel:+48600100200', 'phone'],
  ['mailto:jan@example.test', 'email'],
  ['sms:+48600100200?body=hi', 'sms'],
  ['https://wa.me/48600100200', 'whatsapp'],
  ['https://api.whatsapp.com/send?phone=48600100200', 'whatsapp'],
  ['https://m.me/shop', 'messenger'],
  ['https://shop.test/pl/contact', null],
  ['https://maker.example/catalog', null],
  ['https://maker.example/wa.me/1', null],
  ['https://notwa.me/1', null],
  ['https://maker.example/?next=tel:+48600100200', null],
  ['', null],
];

for (const [href, expected] of CONTACT_METHODS) {
  test('contactMethodOf(' + JSON.stringify(href) + ') = ' + expected, () => {
    const page = engagementPage();
    assert.equal(engagementHooks(page).contactMethodOf(href), expected);
  });
}

const LINK_INFO = [
  {
    name: 'external link loses query and fragment',
    href: 'https://maker.example/catalog?ref=abc#top',
    expected: {
      internal: false, link_domain: 'maker.example', link_url: 'https://maker.example/catalog',
      file_extension: null, isAttachment: false,
    },
  },
  {
    name: 'shop host is internal',
    href: 'https://shop.test/pl/contact?x=1',
    expected: {
      internal: true, link_domain: 'shop.test', link_url: 'https://shop.test/pl/contact',
      file_extension: null, isAttachment: false,
    },
  },
  {
    name: 'link_url is capped at 100 characters',
    href: 'https://maker.example/' + 'a'.repeat(200),
    expected: {
      internal: false, link_domain: 'maker.example', link_url: ('https://maker.example/' + 'a'.repeat(200)).slice(0, 100),
      file_extension: null, isAttachment: false,
    },
  },
  {
    name: 'attachment through the controller parameter',
    href: 'https://shop.test/index.php?controller=attachment&id_attachment=3',
    expected: {
      internal: true, link_domain: 'shop.test', link_url: 'https://shop.test/index.php',
      file_extension: null, isAttachment: true,
    },
  },
  {
    name: 'attachment through the friendly URL',
    href: 'https://shop.test/pl/attachment?id_attachment=3',
    expected: {
      internal: true, link_domain: 'shop.test', link_url: 'https://shop.test/pl/attachment',
      file_extension: null, isAttachment: true,
    },
  },
  {
    name: 'attachment through the PrestaShop 9.2 friendly route',
    href: 'https://shop.test/pl/attachment/3-data-sheet',
    expected: {
      internal: true, link_domain: 'shop.test', link_url: 'https://shop.test/pl/attachment/3-data-sheet',
      file_extension: null, isAttachment: true,
    },
  },
  {
    name: '/attachment/ path without a numeric id is not an attachment',
    href: 'https://shop.test/pl/attachment/data-sheet',
    expected: {
      internal: true, link_domain: 'shop.test', link_url: 'https://shop.test/pl/attachment/data-sheet',
      file_extension: null, isAttachment: false,
    },
  },
  {
    name: '/attachment path without id_attachment is not an attachment',
    href: 'https://shop.test/pl/attachment',
    expected: {
      internal: true, link_domain: 'shop.test', link_url: 'https://shop.test/pl/attachment',
      file_extension: null, isAttachment: false,
    },
  },
  {
    name: 'pdf extension',
    href: 'https://cdn.example/files/manual.pdf?v=2',
    expected: {
      internal: false, link_domain: 'cdn.example', link_url: 'https://cdn.example/files/manual.pdf',
      file_extension: 'pdf', isAttachment: false,
    },
  },
  {
    name: 'extension detection is case-insensitive',
    href: 'https://cdn.example/files/MANUAL.PDF',
    expected: {
      internal: false, link_domain: 'cdn.example', link_url: 'https://cdn.example/files/MANUAL.PDF',
      file_extension: 'pdf', isAttachment: false,
    },
  },
  {
    name: 'xlsx on the shop host',
    href: 'https://shop.test/download/prices.xlsx',
    expected: {
      internal: true, link_domain: 'shop.test', link_url: 'https://shop.test/download/prices.xlsx',
      file_extension: 'xlsx', isAttachment: false,
    },
  },
  {
    name: 'no extension',
    href: 'https://cdn.example/files/readme',
    expected: {
      internal: false, link_domain: 'cdn.example', link_url: 'https://cdn.example/files/readme',
      file_extension: null, isAttachment: false,
    },
  },
  {
    name: 'extension outside the whitelist',
    href: 'https://cdn.example/img/photo.jpg',
    expected: {
      internal: false, link_domain: 'cdn.example', link_url: 'https://cdn.example/img/photo.jpg',
      file_extension: null, isAttachment: false,
    },
  },
  {
    name: 'extension only in the query string',
    href: 'https://cdn.example/download?file=manual.pdf',
    expected: {
      internal: false, link_domain: 'cdn.example', link_url: 'https://cdn.example/download',
      file_extension: null, isAttachment: false,
    },
  },
];

for (const { name, href, expected } of LINK_INFO) {
  test('linkInfo: ' + name, () => {
    const page = engagementPage();
    assert.deepEqual(plain(engagementHooks(page).linkInfo(href, SHOP_HOST)), expected);
  });
}

/* ----------------------------------------------- delivery of engagement events */

test('Lead in GTM mode', () => {
  const page = startedPage({
    pageName: 'contact',
    ec: { leads: [{ source: 'contact_form', location: '', id: LEAD_ID }] },
  });

  assert.deepEqual(page.events('generate_lead'), [
    { event: 'generate_lead', lead_source: 'contact_form', page_type: 'contact' },
  ]);
});

test('Lead in direct mode is a gtag event', () => {
  const page = startedPage({
    mode: 'direct',
    pageName: 'contact',
    ec: { leads: [{ source: 'contact_form', location: '', id: LEAD_ID }] },
  });

  assert.deepEqual(gtagEvents(page, 'generate_lead'), [
    { lead_source: 'contact_form', page_type: 'contact' },
  ]);
});

test('Wishlist in GTM mode', () => {
  const bus = fakeWishlistBus();
  const page = engagementPage({
    pageName: 'product',
    html: productDetails(),
    beforeLoad(window) { window.WishlistEventBus = bus; },
  });
  page.ready();
  page.clock.tick(1000);

  bus.$emit('addedToWishlist', { detail: { productId: 42, productAttributeId: 7, listId: 1 } });
  showToast(bus, 'success');

  const entries = page.dataLayer();
  const index = entries.findIndex((entry) => entry.event === 'add_to_wishlist');
  assert.notEqual(index, -1, 'add_to_wishlist was not pushed');
  assert.deepEqual(entries[index - 1], { ecommerce: null });
  const { ecommerce } = entries[index];
  assert.equal(ecommerce.currency, 'USD');
  assert.equal(ecommerce.value, 9.9);
  assert.equal(ecommerce.items.length, 1);
  assert.equal(Object.hasOwn(entries[index], 'items'), false, 'items live under ecommerce only');
  assert.deepEqual(Object.keys(entries[index]).sort(), ['ecommerce', 'event'], 'no top-level page_type');
  assert.equal(ecommerce.page_type, 'product');
});

test('Wishlist in direct mode is a gtag event', () => {
  const bus = fakeWishlistBus();
  const page = engagementPage({
    mode: 'direct',
    pageName: 'product',
    html: productDetails(),
    beforeLoad(window) { window.WishlistEventBus = bus; },
  });
  page.ready();
  page.clock.tick(1000);

  bus.$emit('addedToWishlist', { detail: { productId: 42, productAttributeId: 7, listId: 1 } });
  showToast(bus, 'success');

  const sent = gtagEvents(page, 'add_to_wishlist');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].items[0].item_id, '42');
});

/* ------------------------------------------------------------- contact lead */

test('Message sent', () => {
  const page = startedPage({
    pageName: 'contact',
    ec: { posted: true, leads: [{ source: 'contact_form', location: '', id: LEAD_ID }] },
  });

  const sent = page.events('generate_lead');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].lead_source, 'contact_form');
  assert.equal(Object.hasOwn(sent[0], 'form_location'), false);
  assert.equal(JSON.stringify(sent[0]).includes('@'), false);
});

test('Message rejected', () => {
  const page = startedPage({
    pageName: 'contact',
    html: CONTROL,
    ec: { posted: true, pageErrors: { count: 1, message: 'Invalid email address.' }, leads: [] },
  });

  assert.deepEqual(page.events('generate_lead'), []);
  proveListenersAttached(page);
});

test('Contact page opened again', () => {
  const page = startedPage({ pageName: 'contact', html: CONTROL, ec: { leads: [] } });

  assert.deepEqual(page.events('generate_lead'), []);
  proveListenersAttached(page);
});

/* --------------------------------------------------------- newsletter lead */

test('New subscriber', () => {
  const page = startedPage({
    ec: { leads: [{ source: 'newsletter', location: 'footer', id: LEAD_ID }] },
  });

  assert.deepEqual(page.events('generate_lead'), [
    { event: 'generate_lead', lead_source: 'newsletter', form_location: 'footer', page_type: 'index' },
  ]);
});

test('Already subscribed', () => {
  const page = startedPage({ html: CONTROL, ec: { leads: [] } });

  assert.deepEqual(page.events('generate_lead'), []);
  proveListenersAttached(page);
});

test('Newsletter box ticked at registration', () => {
  const page = startedPage({
    pageName: 'registration',
    ec: {
      userEvent: { name: 'sign_up', id: 'abcdef012345', method: 'PrestaShop' },
      leads: [{ source: 'newsletter', location: 'registration', id: LEAD_ID }],
    },
  });

  assert.equal(page.events('sign_up').length, 1);
  assert.deepEqual(page.events('generate_lead'), [
    {
      event: 'generate_lead', lead_source: 'newsletter', form_location: 'registration',
      page_type: 'registration',
    },
  ]);
});

test('Lead with location other keeps it', () => {
  const page = startedPage({
    ec: { leads: [{ source: 'newsletter', location: 'other', id: LEAD_ID }] },
  });

  assert.equal(page.events('generate_lead')[0].form_location, 'other');
});

/* ---------------------------------------------------- lead guards, Clarity */

test('A lead id is emitted once per session', () => {
  const lead = { source: 'contact_form', location: '', id: LEAD_ID };
  const page = startedPage({ pageName: 'contact', ec: { leads: [lead, lead] } });

  assert.equal(page.events('generate_lead').length, 1);
  assert.equal(page.window.sessionStorage.getItem('scm_lead_' + LEAD_ID) !== null, true);
});

test('A lead id already in sessionStorage is not emitted again', () => {
  const page = startedPage({
    pageName: 'contact',
    html: CONTROL,
    ec: { leads: [{ source: 'contact_form', location: '', id: LEAD_ID }] },
    beforeLoad(window) { window.sessionStorage.setItem('scm_lead_' + LEAD_ID, '1'); },
  });

  assert.deepEqual(page.events('generate_lead'), []);
  proveListenersAttached(page);
});

test('Two different lead ids are two events', () => {
  const page = startedPage({
    ec: {
      leads: [
        { source: 'newsletter', location: 'footer', id: LEAD_ID },
        { source: 'newsletter', location: 'registration', id: 'ba9876543210' },
      ],
    },
  });

  assert.equal(page.events('generate_lead').length, 2);
});

test('generate_lead is mirrored to Clarity without prioritising', () => {
  const page = startedPage({
    consent: ANALYTICS,
    tags: { clarityId: 'abc12345xy' },
    pageName: 'contact',
    ec: { leads: [{ source: 'contact_form', location: '', id: LEAD_ID }] },
  });

  const calls = page.clarityCalls();
  assert.deepEqual(calls.filter((call) => call[0] === 'event'), [['event', 'generate_lead']]);
  assert.equal(calls.some((call) => call[0] === 'upgrade'), false);
});

test('Engagement events are not mirrored to Clarity', () => {
  const page = startedPage({
    consent: ANALYTICS,
    tags: { clarityId: 'abc12345xy' },
    pageName: 'product',
    html: productDetails() +
      '<a id="phone" href="tel:+48600100200">call</a>' +
      '<a id="out" href="https://maker.example/catalog">maker</a>' +
      '<a id="doc" href="https://cdn.example/manual.pdf">manual</a>' +
      '<ul class="social-sharing"><li class="facebook"><a id="share" href="https://www.facebook.com/sharer.php?u=x">f</a></li></ul>' +
      '<img class="js-thumb" id="thumb">',
  });

  ['#phone', '#out', '#doc', '#share', '#thumb'].forEach((selector) => clickSelector(page, selector));

  assert.ok(page.events('contact_click').length > 0, 'listeners are not attached');
  const calls = page.clarityCalls();
  assert.deepEqual(calls.filter((call) => call[0] === 'event' || call[0] === 'upgrade'), []);
});

/* ----------------------------------------------------------- click-to-contact */

test('Phone in the header', () => {
  const page = startedPage({
    pageName: 'index',
    html: '<header><nav><a id="phone" href="tel:+48600100200">+48 600 100 200</a></nav></header>',
  });

  const outcome = clickSelector(page, '#phone');

  assert.deepEqual(page.events('contact_click'), [
    { event: 'contact_click', method: 'phone', link_location: 'header', page_type: 'index' },
  ]);
  assert.equal(outcome.defaultPrevented, false);
});

const LINK_LOCATIONS = [
  ['#header wrapper', 'index', '<div id="header"><a id="l" href="tel:+48600100200">x</a></div>', 'header'],
  ['footer element', 'index', '<footer><a id="l" href="tel:+48600100200">x</a></footer>', 'footer'],
  ['#footer wrapper', 'index', '<div id="footer"><a id="l" href="tel:+48600100200">x</a></div>', 'footer'],
  ['header on a product page wins', 'product', '<header><a id="l" href="tel:+48600100200">x</a></header>', 'header'],
  ['product page body', 'product', '<div><a id="l" href="tel:+48600100200">x</a></div>', 'product'],
  ['contact page body', 'contact', '<div><a id="l" href="tel:+48600100200">x</a></div>', 'contact_page'],
  ['anywhere else', 'category', '<div><a id="l" href="tel:+48600100200">x</a></div>', 'other'],
];

for (const [name, pageName, html, expected] of LINK_LOCATIONS) {
  test('link_location: ' + name + ' = ' + expected, () => {
    const page = startedPage({ pageName, html });
    clickSelector(page, '#l');

    assert.equal(page.events('contact_click').length, 1);
    assert.equal(page.events('contact_click')[0].link_location, expected);
  });
}

const CONTACT_LINKS = [
  ['mailto:jan@example.test', 'email'],
  ['sms:+48600100200', 'sms'],
  ['https://wa.me/48600100200', 'whatsapp'],
  ['https://api.whatsapp.com/send?phone=48600100200', 'whatsapp'],
  ['https://m.me/shop', 'messenger'],
];

for (const [href, method] of CONTACT_LINKS) {
  test('contact_click method ' + method + ' for ' + href + ', no outbound_click', () => {
    const page = startedPage({ html: '<div><a id="l" href="' + href + '">x</a></div>' });
    clickSelector(page, '#l');

    assert.equal(page.events('contact_click').length, 1);
    assert.equal(page.events('contact_click')[0].method, method);
    assert.deepEqual(page.events('outbound_click'), []);
  });
}

test('Payload inspected', () => {
  const page = startedPage({
    html: '<div><a id="mail" href="mailto:jan.kowalski@example.test?subject=Hi">write</a>' +
      '<a id="phone" href="tel:+48600100200">call</a></div>',
  });

  clickSelector(page, '#mail');
  clickSelector(page, '#phone');

  const sent = page.events('contact_click');
  assert.equal(sent.length, 2);
  for (const entry of sent) {
    const text = JSON.stringify(entry);
    assert.equal(text.includes('@'), false);
    assert.equal(text.includes('mailto'), false);
    assert.equal(text.includes('example.test'), false);
    assert.equal(text.includes('600100200'), false);
    assert.equal(Object.keys(entry).some((key) => key.startsWith('link_url')), false);
  }
});

test('A click on a child of the link is a click on the link', () => {
  const page = startedPage({ html: '<header><a href="tel:+48600100200"><span id="inner">call</span></a></header>' });
  clickSelector(page, '#inner');

  assert.equal(page.events('contact_click').length, 1);
});

/* ------------------------------------------------------------ outbound click */

test('Manufacturer website', () => {
  const page = startedPage({
    pageName: 'product',
    html: '<a id="l" href="https://maker.example/catalog?ref=abc#top">maker</a>',
  });

  const outcome = clickSelector(page, '#l');

  assert.deepEqual(page.events('outbound_click'), [
    {
      event: 'outbound_click', link_domain: 'maker.example',
      link_url: 'https://maker.example/catalog', page_type: 'product',
    },
  ]);
  assert.equal(outcome.reachedWindow, true, 'propagation was stopped');
  assert.equal(outcome.defaultPrevented, false, 'the click was cancelled');
});

test('Outbound link in direct mode is a gtag event', () => {
  const page = startedPage({
    mode: 'direct',
    html: '<a id="l" href="https://maker.example/catalog?ref=abc#top">maker</a>',
  });
  clickSelector(page, '#l');

  assert.deepEqual(gtagEvents(page, 'outbound_click'), [
    { link_domain: 'maker.example', link_url: 'https://maker.example/catalog', page_type: 'index' },
  ]);
});

test('outbound_click link_url is capped at 100 characters', () => {
  const page = startedPage({ html: '<a id="l" href="https://maker.example/' + 'a'.repeat(200) + '">maker</a>' });
  clickSelector(page, '#l');

  assert.equal(page.events('outbound_click')[0].link_url.length, 100);
});

const NO_OUTBOUND = [
  ['Internal link, relative', '/pl/12-category'],
  ['Internal link, absolute', 'https://shop.test/pl/12-category?page=2'],
  ['same-page anchor', '#top'],
  ['javascript link', 'javascript:void(0)'],
];

for (const [name, href] of NO_OUTBOUND) {
  test(name === 'Internal link, relative' ? 'Internal link' : 'Internal link: ' + name, () => {
    const page = startedPage({
      html: '<div><a id="l" href="' + href + '">go</a></div>' + CONTROL +
        '<a id="maker" href="https://maker.example/catalog">maker</a>',
    });

    clickSelector(page, '#l');
    assert.deepEqual(page.events('outbound_click'), []);
    assert.deepEqual(page.events('document_download'), []);
    proveListenersAttached(page);
    clickSelector(page, '#maker');
    assert.equal(page.events('outbound_click').length, 1, 'outbound detection is not working');
  });
}

/* --------------------------------------------------------- document download */

test('Product data sheet attachment', () => {
  const page = startedPage({
    pageName: 'product',
    html: productDetails() +
      '<a id="l" href="https://shop.test/index.php?controller=attachment&id_attachment=3">Data sheet</a>',
  });

  clickSelector(page, '#l');

  assert.deepEqual(page.events('document_download'), [
    {
      event: 'document_download', file_extension: 'attachment', file_name: 'Data sheet',
      link_url: 'https://shop.test/index.php', page_type: 'product',
    },
  ]);
  assert.deepEqual(page.events('outbound_click'), []);
});

test('Product attachment through the friendly URL', () => {
  const page = startedPage({
    pageName: 'product',
    html: productDetails() + '<a id="l" href="/pl/attachment?id_attachment=3">Data sheet</a>',
  });
  clickSelector(page, '#l');

  const sent = page.events('document_download');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].file_extension, 'attachment');
  assert.equal(sent[0].link_url, 'https://shop.test/pl/attachment');
});

test('Attachment file_name is capped at 100 characters', () => {
  const page = startedPage({
    pageName: 'product',
    html: '<a id="l" href="/index.php?controller=attachment&id_attachment=3">' + 'D'.repeat(150) + '</a>',
  });
  clickSelector(page, '#l');

  assert.equal(page.events('document_download')[0].file_name.length, 100);
});

test('PDF on another host', () => {
  const page = startedPage({
    pageName: 'product',
    html: '<a id="l" href="https://cdn.example/manual.pdf?v=2#p1">Manual</a>',
  });

  const outcome = clickSelector(page, '#l');

  assert.deepEqual(page.events('document_download'), [
    {
      event: 'document_download', file_extension: 'pdf', file_name: 'manual.pdf',
      link_url: 'https://cdn.example/manual.pdf', page_type: 'product',
    },
  ]);
  assert.deepEqual(page.events('outbound_click'), []);
  assert.equal(outcome.defaultPrevented, false);
});

test('Uppercase extension is reported lower-case', () => {
  const page = startedPage({ html: '<a id="l" href="https://cdn.example/MANUAL.PDF">Manual</a>' });
  clickSelector(page, '#l');

  assert.equal(page.events('document_download')[0].file_extension, 'pdf');
});

test('Document on the shop host is a download and not outbound', () => {
  const page = startedPage({ html: '<a id="l" href="https://shop.test/files/prices.xlsx">Prices</a>' });
  clickSelector(page, '#l');

  assert.equal(page.events('document_download').length, 1);
  assert.equal(page.events('document_download')[0].file_extension, 'xlsx');
  assert.deepEqual(page.events('outbound_click'), []);
});

test('A link to an image is neither a download nor (on the shop host) outbound', () => {
  const page = startedPage({ html: '<a id="l" href="https://shop.test/img/photo.jpg">photo</a>' + CONTROL });
  clickSelector(page, '#l');

  assert.deepEqual(page.events('document_download'), []);
  assert.deepEqual(page.events('outbound_click'), []);
  proveListenersAttached(page);
});

/* ---------------------------------------------------- product media, content */

const PRODUCT_PAGE = productDetails();

test('Thumbnail clicked', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE + '<img class="js-thumb" id="t1"><img class="js-thumb" id="t2">',
  });

  clickSelector(page, '#t2');

  assert.deepEqual(page.events('select_content'), [
    {
      event: 'select_content', content_type: 'product_image', content_id: '42',
      item_id: '42', page_type: 'product',
    },
  ]);
});

test('Thumbnail pair emits once per page view', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE + '<img class="js-thumb" id="t1"><img class="js-thumb" id="t2">',
  });

  clickSelector(page, '#t1');
  clickSelector(page, '#t2');
  clickSelector(page, '#t2');

  assert.equal(page.events('select_content').length, 1);
});

test('Hummingbird thumbnail', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE + '<button data-ps-ref="product-thumbnail" id="t">thumb</button>',
  });
  clickSelector(page, '#t');

  assert.equal(page.events('select_content')[0].content_type, 'product_image');
});

const ZOOM_ATTRIBUTES = [
  'data-target="#product-modal"',
  'data-bs-target="#product-modal"',
  'class="js-product-images-modal"',
];

for (const attribute of ZOOM_ATTRIBUTES) {
  test('Zoom opened through ' + attribute, () => {
    const page = startedPage({
      pageName: 'product',
      html: PRODUCT_PAGE + '<div id="z" ' + attribute + '>zoom</div>',
    });
    clickSelector(page, '#z');

    const sent = page.events('select_content');
    assert.equal(sent.length, 1);
    assert.equal(sent[0].content_type, 'product_zoom');
    assert.equal(sent[0].item_id, '42');
  });
}

test('Product tab opened', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE +
      '<ul class="nav-tabs"><li><a data-toggle="tab" href="#description" id="d">Description</a></li>' +
      '<li><a data-toggle="tab" href="#product-details" id="p">Details</a></li></ul>',
  });
  clickSelector(page, '#d');

  assert.deepEqual(page.events('select_content'), [
    {
      event: 'select_content', content_type: 'product_tab', content_id: 'description',
      item_id: '42', page_type: 'product',
    },
  ]);
  assert.deepEqual(page.events('outbound_click'), []);
});

test('Tab opened twice', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE +
      '<ul class="nav-tabs"><li><a data-toggle="tab" href="#description" id="d">Description</a></li>' +
      '<li><a data-toggle="tab" href="#product-details" id="p">Details</a></li></ul>',
  });

  clickSelector(page, '#d');
  clickSelector(page, '#p');
  clickSelector(page, '#d');

  const description = page.events('select_content').filter((e) => e.content_id === 'description');
  assert.equal(description.length, 1);
  assert.equal(description[0].content_type, 'product_tab');
});

test('Hummingbird accordion tab', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE +
      '<button class="accordion-button" id="a" data-bs-target="#product_description_collapse">Description</button>',
  });
  clickSelector(page, '#a');

  const sent = page.events('select_content');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].content_type, 'product_tab');
  assert.equal(sent[0].content_id, 'product_description_collapse');
});

test('An accordion button outside product tabs is ignored', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE + CONTROL +
      '<button class="accordion-button" id="a" data-bs-target="#faq_1">FAQ</button>',
  });
  clickSelector(page, '#a');

  assert.deepEqual(page.events('select_content'), []);
  proveListenersAttached(page);
});

for (const eventName of ['clickQuickView', 'clickQuickview']) {
  test('Quick view from a category (' + eventName + ')', () => {
    const page = startedPage({ pageName: 'category' });

    page.emit(eventName, { dataset: { idProduct: '77' } });

    assert.deepEqual(page.events('select_content'), [
      {
        event: 'select_content', content_type: 'quick_view', content_id: '77',
        item_id: '77', page_type: 'category',
      },
    ]);
  });
}

test('Quick view of the same product twice emits once', () => {
  const page = startedPage({ pageName: 'category' });

  page.emit('clickQuickView', { dataset: { idProduct: '77' } });
  page.emit('clickQuickview', { dataset: { idProduct: '77' } });
  page.emit('clickQuickView', { dataset: { idProduct: '78' } });

  assert.deepEqual(page.events('select_content').map((e) => e.item_id), ['77', '78']);
});

/* --------------------------------------------------------------------- share */

const SHARE_BUTTONS = [
  ['facebook', '<li class="facebook"><a id="s" href="https://www.facebook.com/sharer.php?u=x">f</a></li>'],
  ['twitter', '<li class="twitter"><a id="s" href="https://twitter.com/intent/tweet?url=x">t</a></li>'],
  ['pinterest', '<li class="pinterest icon-gray"><a id="s" href="https://pinterest.com/pin/create/button/?url=x">p</a></li>'],
  ['whatsapp', '<li class="whatsapp"><a id="s" href="https://wa.me/?text=x">w</a></li>'],
  ['linkedin', '<li><a id="s" class="linkedin" href="https://www.linkedin.com/sharing/share-offsite/?url=x">l</a></li>'],
  ['other', '<li class="mastodon"><a id="s" href="https://mastodon.example/share?text=x">m</a></li>'],
];

test('Share on Facebook', () => {
  const page = startedPage({
    pageName: 'product',
    html: PRODUCT_PAGE + '<ul class="social-sharing">' + SHARE_BUTTONS[0][1] + '</ul>',
  });

  const outcome = clickSelector(page, '#s');

  assert.deepEqual(page.events('share'), [
    { event: 'share', method: 'facebook', content_type: 'product', item_id: '42', page_type: 'product' },
  ]);
  assert.deepEqual(page.events('outbound_click'), []);
  assert.equal(outcome.defaultPrevented, false);
});

for (const [method, markup] of SHARE_BUTTONS) {
  test('share method ' + method + ', no outbound_click or contact_click', () => {
    const page = startedPage({
      pageName: 'product',
      html: PRODUCT_PAGE + '<ul class="social-sharing">' + markup + '</ul>',
    });
    clickSelector(page, '#s');

    assert.equal(page.events('share').length, 1);
    assert.equal(page.events('share')[0].method, method);
    assert.deepEqual(page.events('outbound_click'), []);
    assert.deepEqual(page.events('contact_click'), []);
  });
}

test('Share takes the product id from the hidden input when there is no product JSON', () => {
  const page = startedPage({
    pageName: 'product',
    html: '<input type="hidden" name="id_product" value="42">' +
      '<ul class="social-sharing">' + SHARE_BUTTONS[0][1] + '</ul>',
  });
  clickSelector(page, '#s');

  assert.equal(page.events('share')[0].item_id, '42');
});

/* ------------------------------------------------------------------ wishlist */

test('Product added to a wishlist', () => {
  const bus = fakeWishlistBus();
  const page = engagementPage({
    pageName: 'product',
    html: productDetails(),
    beforeLoad(window) { window.WishlistEventBus = bus; },
  });
  page.ready();
  page.clock.tick(1000);

  bus.$emit('addedToWishlist', { detail: { productId: 42, productAttributeId: 7, listId: 1 } });
  page.clock.tick(300);
  showToast(bus, 'success');

  const sent = page.events('add_to_wishlist');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].ecommerce.items[0].item_id, '42');
  assert.equal(sent[0].ecommerce.items[0].price, 9.9);
  assert.equal(sent[0].ecommerce.items[0].item_variant, 'Size: M');
  assert.equal(sent[0].ecommerce.currency, 'USD');
  assert.equal(sent[0].ecommerce.value, 9.9);
  assert.equal(sent[0].ecommerce.page_type, 'product');
  assert.equal(Object.hasOwn(sent[0], 'page_type'), false, 'page_type lives inside ecommerce');
});

test('Wishlist bus announced after DOMContentLoaded', () => {
  const page = startedPage({ pageName: 'product', html: productDetails() });
  const bus = fakeWishlistBus();

  page.window.WishlistEventBus = bus;
  page.emit('wishlistEventBusInit');
  bus.$emit('addedToWishlist', { detail: { productId: 42, productAttributeId: 7, listId: 1 } });
  showToast(bus, 'success');

  assert.equal(page.events('add_to_wishlist').length, 1);
});

test('Wishlist of a listed product uses the list item', () => {
  const bus = fakeWishlistBus();
  const page = engagementPage({
    pageName: 'category',
    ec: {
      list: {
        id: 'category_12', name: 'Mugs',
        items: [{ item_id: '99', item_name: 'Tee', price: 5, quantity: 1 }],
      },
    },
    beforeLoad(window) { window.WishlistEventBus = bus; },
  });
  page.ready();
  page.clock.tick(1000);

  bus.$emit('addedToWishlist', { detail: { productId: '99', productAttributeId: 0, listId: 1 } });
  showToast(bus, 'success');

  const { ecommerce } = page.events('add_to_wishlist')[0];
  assert.equal(ecommerce.items[0].item_id, '99');
  assert.equal(ecommerce.items[0].item_name, 'Tee');
  assert.equal(ecommerce.items[0].price, 5);
  assert.equal(ecommerce.value, 5);
});

test('Wishlist of an unknown product is { item_id } and has no value', () => {
  const bus = fakeWishlistBus();
  const page = engagementPage({
    pageName: 'category',
    beforeLoad(window) { window.WishlistEventBus = bus; },
  });
  page.ready();
  page.clock.tick(1000);

  bus.$emit('addedToWishlist', { detail: { productId: 55, productAttributeId: 0, listId: 1 } });
  showToast(bus, 'success');

  const { ecommerce } = page.events('add_to_wishlist')[0];
  assert.deepEqual(ecommerce.items, [{ item_id: '55' }]);
  assert.equal(Object.hasOwn(ecommerce, 'value'), false);
});

function wishlistPageWithControl() {
  const bus = fakeWishlistBus();
  const page = engagementPage({
    pageName: 'product',
    html: productDetails() + CONTROL,
    beforeLoad(window) { window.WishlistEventBus = bus; },
  });
  page.ready();
  page.clock.tick(1000);
  return { page, bus };
}

test('Guest asked to log in', () => {
  const { page, bus } = wishlistPageWithControl();

  showToast(bus, 'error');
  page.clock.tick(6000);

  assert.deepEqual(page.events('add_to_wishlist'), []);
  proveListenersAttached(page);
});

test('A failed add (error toast after addedToWishlist) emits nothing', () => {
  const { page, bus } = wishlistPageWithControl();

  bus.$emit('addedToWishlist', { detail: { productId: 42, productAttributeId: 7, listId: 1 } });
  showToast(bus, 'error');

  assert.deepEqual(page.events('add_to_wishlist'), []);
  proveListenersAttached(page);
});

test('A success toast without addedToWishlist emits nothing', () => {
  const { page, bus } = wishlistPageWithControl();

  showToast(bus, 'success');

  assert.deepEqual(page.events('add_to_wishlist'), []);
  proveListenersAttached(page);
});

test('A success toast more than 5 seconds after addedToWishlist emits nothing', () => {
  const { page, bus } = wishlistPageWithControl();

  bus.$emit('addedToWishlist', { detail: { productId: 42, productAttributeId: 7, listId: 1 } });
  page.clock.tick(5001);
  showToast(bus, 'success');

  assert.deepEqual(page.events('add_to_wishlist'), []);
  proveListenersAttached(page);
});

test('One confirmed add emits once even with two success toasts', () => {
  const { page, bus } = wishlistPageWithControl();

  bus.$emit('addedToWishlist', { detail: { productId: 42, productAttributeId: 7, listId: 1 } });
  showToast(bus, 'success');
  showToast(bus, 'success');

  assert.equal(page.events('add_to_wishlist').length, 1);
});

const ADD_42 = { detail: { productId: 42, productAttributeId: 7, listId: 1 } };

test('Toast before add (real module order)', () => {
  const { page, bus } = wishlistPageWithControl();

  showToast(bus, 'success');
  bus.$emit('addedToWishlist', ADD_42);

  const sent = page.events('add_to_wishlist');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].ecommerce.items[0].item_id, '42');
  assert.equal(sent[0].ecommerce.items[0].price, 9.9);
  assert.equal(sent[0].ecommerce.items[0].item_variant, 'Size: M');
});

test('Failed add (error toast first)', () => {
  const { page, bus } = wishlistPageWithControl();

  showToast(bus, 'error');
  bus.$emit('addedToWishlist', ADD_42);
  page.clock.tick(1000);
  showToast(bus, 'success');

  assert.deepEqual(page.events('add_to_wishlist'), []);
  proveListenersAttached(page);
});

test('Stale success toast', () => {
  const { page, bus } = wishlistPageWithControl();

  showToast(bus, 'success');
  page.clock.tick(6000);
  bus.$emit('addedToWishlist', ADD_42);

  assert.deepEqual(page.events('add_to_wishlist'), []);
  proveListenersAttached(page);
});

test('One add, one event', () => {
  const { page, bus } = wishlistPageWithControl();

  showToast(bus, 'success');
  bus.$emit('addedToWishlist', ADD_42);
  page.clock.tick(1000);
  showToast(bus, 'success');

  assert.equal(page.events('add_to_wishlist').length, 1);
});

test('A store without the wishlist module emits nothing', () => {
  const page = startedPage({ pageName: 'product', html: productDetails() + CONTROL });
  const bus = fakeWishlistBus();

  showToast(bus, 'success');

  assert.deepEqual(page.events('add_to_wishlist'), []);
  proveListenersAttached(page);
});

/* ------------------------------------------------------------- ad blocker */

test('Ad blocker active', () => {
  const page = engagementPage({
    pageName: 'product',
    html: '<a id="l" href="https://maker.example/catalog?ref=abc">maker</a>',
  });
  page.ready();
  page.clock.tick(1000);
  delete page.window.SCM_GCM;
  const before = page.dataLayer().length;

  const outcome = clickSelector(page, '#l');

  assert.equal(outcome.reachedWindow, true, 'propagation was stopped');
  assert.equal(outcome.defaultPrevented, false, 'the click was cancelled');
  assert.deepEqual(page.errors, []);
  assert.deepEqual(page.events('outbound_click'), [], 'no event without the consent bootstrap (F8)');
  assert.equal(page.dataLayer().length, before);
});

test('Listeners never cancel or stop the click', () => {
  const page = startedPage({
    pageName: 'product',
    html: productDetails() +
      '<a id="phone" href="tel:+48600100200">call</a>' +
      '<a id="doc" href="https://cdn.example/manual.pdf">manual</a>' +
      '<ul class="social-sharing"><li class="facebook"><a id="share" href="https://www.facebook.com/sharer.php?u=x">f</a></li></ul>' +
      '<img class="js-thumb" id="thumb">',
  });

  const outcomes = ['#phone', '#doc', '#share', '#thumb'].map((selector) => clickSelector(page, selector));

  assert.ok(page.events('contact_click').length > 0, 'listeners are not attached');
  for (const outcome of outcomes) {
    assert.equal(outcome.reachedWindow, true);
    assert.equal(outcome.defaultPrevented, false);
  }
  assert.deepEqual(page.errors, []);
});

/* ---------------------------------------- red team F9: sensitive pages */

const CARRIER_URL = 'https://tracking.carrier.example/parcel/PL123456789012/jan%40x.pl';
const CUSTOMER_FILE = '/upload/Jan_Kowalski_ID_card.pdf';

function sensitivePage(mask) {
  return startedPage({
    pageName: 'order-detail',
    tags: { clarityMask: mask },
    html: '<a id="carrier" href="' + CARRIER_URL + '">track</a>' +
      '<a id="file" href="' + CUSTOMER_FILE + '">ID card</a>',
  });
}

test('Carrier tracking link on the order detail page', () => {
  const page = sensitivePage(true);
  clickSelector(page, '#carrier');

  assert.deepEqual(page.events('outbound_click'), [
    { event: 'outbound_click', link_domain: 'tracking.carrier.example', page_type: 'order-detail' },
  ]);
  assert.equal(JSON.stringify(page.dataLayer()).includes('PL123456789012'), false);
});

test('Customer file on the order page', () => {
  const page = sensitivePage(true);
  clickSelector(page, '#file');

  assert.deepEqual(page.events('document_download'), [
    { event: 'document_download', file_extension: 'pdf', page_type: 'order-detail' },
  ]);
  assert.equal(JSON.stringify(page.dataLayer()).includes('Kowalski'), false);
});

test('The same links keep their details on a normal page', () => {
  const page = sensitivePage(false);
  clickSelector(page, '#carrier');
  clickSelector(page, '#file');

  assert.deepEqual(page.events('outbound_click'), [
    {
      event: 'outbound_click', link_domain: 'tracking.carrier.example',
      link_url: 'https://tracking.carrier.example/parcel/PL123456789012/jan%40x.pl',
      page_type: 'order-detail',
    },
  ]);
  assert.deepEqual(page.events('document_download'), [
    {
      event: 'document_download', file_extension: 'pdf', file_name: 'Jan_Kowalski_ID_card.pdf',
      link_url: 'https://shop.test/upload/Jan_Kowalski_ID_card.pdf', page_type: 'order-detail',
    },
  ]);
});

/* ------------------------------------------- red team F10: event cap */

const ENGAGEMENT_EVENT_CAP = 30;
const ENGAGEMENT_NAMES = [
  'contact_click', 'outbound_click', 'document_download', 'select_content', 'share', 'generate_lead',
];

function engagementCount(page) {
  return ENGAGEMENT_NAMES.reduce((sum, name) => sum + page.events(name).length, 0);
}

test('Click-to-contact hammered', () => {
  const page = startedPage({ html: '<footer><a id="l" href="tel:+48600100200">call</a></footer>' });

  for (let i = 0; i < 100; i += 1) { clickSelector(page, '#l'); }

  assert.equal(page.events('contact_click').length, ENGAGEMENT_EVENT_CAP);
});

test('The cap counts all engagement events together', () => {
  const page = startedPage({
    html: '<a id="phone" href="tel:+48600100200">call</a><a id="out" href="https://maker.example/catalog">m</a>',
  });

  for (let i = 0; i < 40; i += 1) {
    clickSelector(page, '#phone');
    clickSelector(page, '#out');
  }

  assert.equal(engagementCount(page), ENGAGEMENT_EVENT_CAP);
});

test('generate_lead counts toward the cap', () => {
  const page = startedPage({
    html: '<a id="phone" href="tel:+48600100200">call</a>',
    ec: {
      leads: [
        { source: 'newsletter', location: 'footer', id: LEAD_ID },
        { source: 'newsletter', location: 'other', id: 'ba9876543210' },
      ],
    },
  });

  for (let i = 0; i < 100; i += 1) { clickSelector(page, '#phone'); }

  assert.equal(page.events('generate_lead').length, 2);
  assert.equal(engagementCount(page), ENGAGEMENT_EVENT_CAP);
});

test('Capped engagement events are not mirrored to Clarity', () => {
  const leads = [];
  for (let i = 0; i < 32; i += 1) {
    leads.push({ source: 'newsletter', location: 'footer', id: String(i).padStart(12, '0') });
  }
  const page = startedPage({
    consent: ANALYTICS,
    tags: { clarityId: 'abc12345xy' },
    ec: { leads },
  });

  assert.equal(page.events('generate_lead').length, 30);
  const mirrored = page.clarityCalls().filter((call) => call[0] === 'event' && call[1] === 'generate_lead');
  assert.equal(mirrored.length, 30, 'a lead dropped by the cap must not reach Clarity');
});

test('A capped lead keeps its once-key unset', () => {
  const page = engagementPage({
    html: '<a id="phone" href="tel:+48600100200">call</a>',
    ec: { leads: [{ source: 'newsletter', location: 'footer', id: LEAD_ID }] },
  });

  for (let i = 0; i < ENGAGEMENT_EVENT_CAP; i += 1) { clickSelector(page, '#phone'); }
  page.ready();
  page.clock.tick(1000);

  assert.equal(page.events('contact_click').length, ENGAGEMENT_EVENT_CAP);
  assert.deepEqual(page.events('generate_lead'), []);
  assert.equal(page.window.sessionStorage.getItem('scm_lead_' + LEAD_ID), null);
});
