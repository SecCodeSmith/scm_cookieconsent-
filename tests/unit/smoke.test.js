'use strict';

/**
 * Smoke test: proves the jsdom loader runs the real bootstrap and
 * scm_ecommerce.js together. Must stay green.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadStorefront } = require('./support/load');

const ITEM = { item_id: '42', item_name: 'Mug', price: 9.9, quantity: 1 };

for (const bootstrap of ['source', 'minified']) {
  test('view_item on a product page in GTM mode [' + bootstrap + ']', () => {
    const page = loadStorefront({
      bootstrap,
      consent: { 3: true },
      files: ['scm_ecommerce.js'],
      pageName: 'product',
      ec: {
        pageEvent: {
          name: 'view_item',
          idProductAttribute: 0,
          ecommerce: { currency: 'USD', value: 9.9, items: [ITEM] },
        },
      },
    });

    page.ready();

    const entries = page.dataLayer();
    const index = entries.findIndex((e) => e.event === 'view_item');
    assert.notEqual(index, -1, 'view_item was not pushed');
    assert.deepEqual(entries[index - 1], { ecommerce: null });
    assert.deepEqual(entries[index].ecommerce, { currency: 'USD', value: 9.9, items: [ITEM] });
    assert.ok(page.window.SCM_ECOM, 'SCM_ECOM seam missing');
  });
}
