// Generator of tests/php/fixtures/purchase-gross-2.3.0.json (OpenSpec change fix-consent-gaps-and-cookieless-measurement, task 1.1).
//
// Run it against the UNCHANGED 2.3.0 module on the e2e stack (`stack.sh reset` from the 2.3.0 commit, never from 2.4.0 code):
//   npx playwright test -c tools/playwright.tools.config.js
// It places three guest bank-wire orders (plain, 10 % voucher, free-shipping voucher) and records, per order,
//  - `purchase`: the exact `purchase` event parameters the 2.3.0 page pushed to the dataLayer, and
//  - `totals`: the order totals as the shop stored them (the input of ScmPurchaseValue::fromTotals).
// Nothing in the fixture is hand-written; the order references and e-mail addresses are throwaway test data.
const fs = require('fs');
const path = require('path');
const {
  test, expect, sql, setMode, createVoucher, createFreeShippingVoucher, placeBankWireOrder,
} = require('../specs/helpers');

test.setTimeout(240_000);

const OUTPUT = path.resolve(__dirname, '../../php/fixtures/purchase-gross-2.3.0.json');
const SCENARIOS = [
  { name: 'plain', voucherCode: '' },
  { name: 'voucher', voucherCode: 'E2E10' },
  { name: 'free_shipping', voucherCode: 'E2EFREESHIP' },
];

function orderTotals(idOrder) {
  const [row] = sql(
    'SELECT total_products, total_discounts_tax_excl, total_shipping_tax_excl, total_shipping_tax_incl, total_paid_tax_incl, total_paid_tax_excl ' +
    `FROM ps_orders WHERE id_order=${Number(idOrder)}`
  );
  const [[freeShippingRules]] = sql(`SELECT COUNT(*) FROM ps_order_cart_rule WHERE id_order=${Number(idOrder)} AND free_shipping=1`);
  return {
    total_products_tax_excl: Number(row[0]),
    total_discounts_tax_excl: Number(row[1]),
    total_shipping_tax_excl: Number(row[2]),
    total_shipping_tax_incl: Number(row[3]),
    total_paid_tax_incl: Number(row[4]),
    total_paid_tax_excl: Number(row[5]),
    free_shipping_applied: Number(freeShippingRules) > 0,
  };
}

test('record the 2.3.0 purchase payload and order totals of a plain, a voucher and a free-shipping order', async ({ page, ga }) => {
  expect(sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'"), 'the generator needs the unchanged 2.3.0 module').toEqual([['2.3.0']]);
  setMode('gtag');
  createVoucher('E2E10', 10);
  createFreeShippingVoucher('E2EFREESHIP');

  const orders = {};
  for (const { name, voucherCode } of SCENARIOS) {
    ga.clear();
    const order = await placeBankWireOrder(page, `fixture-${name}`, { voucherCode });
    const [purchase] = await ga.waitFor('purchase');
    expect(ga.events('purchase')).toHaveLength(1);
    orders[name] = { totals: orderTotals(order.idOrder), purchase: purchase.params };
    await page.context().clearCookies();
  }

  const fixture = {
    produced_by: 'tests/e2e/tools/purchase-gross-2.3.0.generate.js, run against the unchanged module 2.3.0 on the e2e stack (PrestaShop 8.1, EUR, bank wire, demo product 1)',
    note: 'purchase = the `purchase` event parameters pushed on the confirmation page; totals = the order row the page was built from',
    orders,
  };
  fs.writeFileSync(OUTPUT, JSON.stringify(fixture, null, 2) + '\n');
});
