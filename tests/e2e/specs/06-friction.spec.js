// Tasks 3.4 (shop-flow errors) and 4.4 (behaviour, empty results, out of stock) - spec ga4-friction-events,
// proven on a real storefront in both Google tag modes. Scenario names are the spec scenario names.
//
// Shop data arrangements (each one is restored in afterEach/afterAll):
//   - product 6 (mug, no combinations): stock set to 5 (cart_error out_of_stock), later to 0 (view_out_of_stock);
//   - product 8: minimal_quantity 5 while a unit sits in the cart (cart_error minimum_quantity on the cart page);
//   - product 8: minimal_quantity raised to 5 while it sits in the cart -> the cart page renders the shop's own error
//     notification (server-side page error; the real payment-module redirect cannot be reproduced without a payment module);
//   - product 1: the stock of every Size L combination set to 0 (view_out_of_stock after a combination switch);
//   - voucher E2E10 exists (createVoucher).
// Not covered here (unit tests): "Event fired before tag mode is resolved", "Script-driven flood", redaction text cases.
const {
  test, expect, setMode, sql, go, goRaw, chooseConsent, createVoucher, addToCart, fillGuest, fillAddress, fillAddressFields,
  payloadOf, snapshotRows,
} = require('./helpers');

test.describe.configure({ mode: 'default' });
test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 180_000));

const PRODUCT_URL = (id) => `/index.php?id_product=${id}&controller=product`;
const SETTLE_MS = 1800;
// The demo shop's fuzzy search still finds products for the spec's example term 'zzqx', so a longer nonsense term is used.
const NO_MATCH_TERM = 'zzqxnomatch';

/** Flat delivery shape of a friction event in both modes (spec "Delivery and common parameters"). */
function expectFlat(mode, ev, name) {
  if (mode === 'gtm') {
    expect(ev.raw.event).toBe(name);
    expect(ev.raw).not.toHaveProperty('ecommerce');
  } else {
    expect(ev.raw.gtag.slice(0, 2)).toEqual(['event', name]);
  }
}

const restorers = [];
test.afterEach(() => { while (restorers.length) { restorers.pop()(); } });

function arrangeStock(productId, quantity, outOfStock) {
  restorers.push(snapshotRows('ps_stock_available', 'id_stock_available', ['quantity', 'out_of_stock'], `id_product=${Number(productId)}`));
  sql(`UPDATE ps_stock_available SET quantity=${Number(quantity)}, out_of_stock=${Number(outOfStock)} WHERE id_product=${Number(productId)}`);
}

function arrangeMinimalQuantity(productId, minimal) {
  restorers.push(snapshotRows('ps_product', 'id_product', ['minimal_quantity'], `id_product=${Number(productId)}`));
  restorers.push(snapshotRows('ps_product_shop', 'id_product', ['minimal_quantity'], `id_product=${Number(productId)}`));
  sql(`UPDATE ps_product SET minimal_quantity=${Number(minimal)} WHERE id_product=${Number(productId)}`);
  sql(`UPDATE ps_product_shop SET minimal_quantity=${Number(minimal)} WHERE id_product=${Number(productId)}`);
}

/** Ask the shop for `quantity` units without the page's own quantity refresh (the value is set silently), return the cart response. */
async function requestQuantity(page, productId, quantity) {
  await go(page, PRODUCT_URL(productId));
  await page.locator('#quantity_wanted').evaluate((el, q) => { el.value = String(q); }, quantity);
  const refused = page.waitForResponse((r) => /\/cart/.test(r.url()) && r.request().method() === 'POST');
  await page.locator('button[data-button-action="add-to-cart"]').evaluate((b) => { b.disabled = false; b.click(); });
  return (await refused).json();
}

async function toAddressStep(page, email, names) {
  await addToCart(page, 1);
  await go(page, '/order');
  await fillGuest(page, email, names);
  await page.locator('.js-address-form').first().waitFor();
}

async function clickRepeatedly(page, locator, times) {
  const box = await locator.boundingBox();
  for (let i = 0; i < times; i++) { await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); }
}

async function scrollToFraction(page, fraction) {
  await page.evaluate((f) => {
    const doc = document.documentElement;
    window.scrollTo(0, Math.max(0, doc.scrollHeight * f - window.innerHeight));
  }, fraction);
}

for (const mode of ['gtag', 'gtm']) {
  test.describe(`friction events, tag mode ${mode}`, () => {
    test.beforeAll(() => {
      setMode(mode);
      createVoucher('E2E10', 10);
    });

    // ---------------------------------------------------------------- part 1: shop-flow errors (task 3.4)

    test(`Friction event in ${mode === 'gtm' ? 'GTM mode' : 'direct gtag.js mode'}`, async ({ page, ga }) => {
      arrangeStock(6, 5, 0);
      const body = await requestQuantity(page, 6, 9);
      expect(body.hasError).toBe(true);
      const [ev] = await ga.waitFor('cart_error');
      expectFlat(mode, ev, 'cart_error');
      expect(payloadOf(ev).page_type).toBe('product');
      if (mode === 'gtm') {
        const entries = ga.entries();
        const index = entries.indexOf(ev.raw);
        expect(entries[index - 1]).not.toEqual({ ecommerce: null });
      }
    });

    test('Quantity above stock', async ({ page, ga }) => {
      arrangeStock(6, 5, 0);
      const body = await requestQuantity(page, 6, 9);
      expect(body.hasError).toBe(true);
      await ga.waitFor('cart_error');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('cart_error')).toHaveLength(1);
      expect(payloadOf(ga.events('cart_error')[0])).toMatchObject({ error_type: 'out_of_stock', item_id: '6' });
      expect(ga.events('add_to_cart')).toHaveLength(0);
    });

    // The product page never sends a quantity below the minimum (the theme blocks it), so the refusal is provoked on the
    // cart page: product 8 gets minimal_quantity 5 while one unit sits in the cart, then the line is raised to 2.
    test('Below minimum quantity', async ({ page, ga }) => {
      await addToCart(page, 8);
      arrangeMinimalQuantity(8, 5);
      await go(page, '/cart?action=show');
      ga.clear();
      const refused = page.waitForResponse((r) => /\/cart\?update=1/.test(r.url()) && r.request().method() === 'POST');
      const line = page.locator('input.js-cart-line-product-quantity').first();
      await line.fill('2');
      await line.press('Tab');
      expect((await (await refused).json()).hasError).toBe(true);
      await ga.waitFor('cart_error');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('cart_error')).toHaveLength(1);
      expect(payloadOf(ga.events('cart_error')[0])).toMatchObject({ error_type: 'minimum_quantity', item_id: '8' });
    });

    test('Successful add to cart', async ({ page, ga }) => {
      await addToCart(page, 6);
      await ga.waitFor('add_to_cart');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('cart_error')).toHaveLength(0);
      expect(ga.events('add_to_cart')).toHaveLength(1);
    });

    test('Unknown code', async ({ page, ga }) => {
      const code = 'E2E-NO-SUCH-CODE';
      await addToCart(page, 6);
      await go(page, '/cart?action=show');
      await page.locator('a[href="#promo-code"]').click();
      await page.locator('input[name="discount_name"]').fill(code);
      await page.locator('form:has(input[name="discount_name"]) button[type="submit"]').click();
      await expect(page.locator('.js-error-text').first()).not.toBeEmpty();
      await ga.waitFor('voucher_rejected');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('voucher_rejected')).toHaveLength(1);
      const payload = payloadOf(ga.events('voucher_rejected')[0]);
      expect(payload.error_message).toBeTruthy();
      expect(JSON.stringify(ga.entries())).not.toContain(code);
    });

    test('Accepted voucher', async ({ page, ga }) => {
      await addToCart(page, 6);
      await go(page, '/cart?action=show');
      await page.locator('a[href="#promo-code"]').click();
      await page.locator('input[name="discount_name"]').fill('E2E10');
      await page.locator('form:has(input[name="discount_name"]) button[type="submit"]').click();
      await expect(page.locator('.cart-voucher, .js-discount, .promo-name').first()).toContainText(/E2E voucher/);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('voucher_rejected')).toHaveLength(0);
    });

    test('Wrong postcode at checkout', async ({ page, ga }) => {
      await toAddressStep(page, `friction-${Date.now()}@example.com`);
      await fillAddress(page, { postcode: 'ZZ-ZZZ', expectDeliveryStep: false });
      await expect(page.locator('.js-address-form .has-error, .js-address-form .is-invalid').first()).toBeVisible();
      await ga.waitFor('form_error');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('form_error')).toHaveLength(1);
      expect(payloadOf(ga.events('form_error')[0])).toMatchObject({ form_id: 'checkout-addresses', error_fields: 'postcode', error_count: 1 });
    });

    test('Failed login (and Same errors after reload)', async ({ page, ga }) => {
      await go(page, '/login');
      await page.locator('#login-form input[name="email"]').fill('nobody@example.com');
      await page.locator('#login-form input[name="password"]').fill('wrong-password-123');
      await page.locator('#submit-login').click();
      await expect(page.locator('.alert-danger, .help-block').first()).toBeVisible();
      await ga.waitFor('form_error');
      expect(payloadOf(ga.events('form_error')[0]).form_id).toBe('login-form');
      expect(ga.events('login')).toHaveLength(0);

      await page.goto('/login'); // plain GET: the shown errors are gone, nothing may repeat
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('form_error')).toHaveLength(1);
    });

    test('Browser blocks an empty required field', async ({ page, ga }) => {
      await go(page, '/registration');
      await page.locator('#customer-form footer button[type="submit"]').click();
      await ga.waitFor('form_error');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('form_error')).toHaveLength(1);
      const payload = payloadOf(ga.events('form_error')[0]);
      expect(payload.form_id).toBe('customer-form');
      expect(payload.error_fields).toContain('email');
    });

    // Arrangement for "Payment module returns an error" (accepted by the leader): no payment module can redirect with an
    // error in the demo, so the same server-rendered error notification is produced on the whitelisted cart page,
    // by raising a product's minimum quantity while a unit sits in the cart.
    test('Payment module returns an error', async ({ page, ga }) => {
      await addToCart(page, 8);
      arrangeMinimalQuantity(8, 5);
      await go(page, '/cart?action=show');
      await expect(page.locator('.alert-danger').first()).toBeVisible();
      await ga.waitFor('shop_error');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('shop_error')).toHaveLength(1);
      const payload = payloadOf(ga.events('shop_error')[0]);
      const shown = await page.locator('.alert-danger li').count();
      expect(payload).toMatchObject({ page_type: 'cart', error_count: shown || 1 });
      expect(payload.error_message.length).toBeGreaterThan(0);
      expect(payload.error_message.length).toBeLessThanOrEqual(100);
      expect(payload.error_message).not.toMatch(/\d{6,}/);
    });

    test('Page without errors', async ({ page, ga }) => {
      await addToCart(page, 6);
      await go(page, '/order');
      await ga.waitFor('begin_checkout');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('shop_error')).toHaveLength(0);
    });

    test('Payload inspected', async ({ page, ga }) => {
      const email = 'e2e.unique+tag@example.com';
      const phone = '600123456';
      const name = 'Zażółćtest';
      await toAddressStep(page, email, { firstname: name, lastname: name });
      await fillAddressFields(page, { postcode: 'ZZ-ZZZ', phone });
      await page.locator('button[name="confirm-addresses"]').click();
      await ga.waitFor('form_error');
      await page.waitForTimeout(SETTLE_MS);
      const everything = JSON.stringify(ga.entries());
      expect(everything).not.toContain('@');
      expect(everything).not.toContain(name);
      expect(everything).not.toContain(phone);
      expect(everything).not.toContain('e2e.unique');
    });

    // ---------------------------------------------------------------- part 2: behaviour and results (task 4.4)

    test('Analytics consent not given', async ({ page, ga }) => {
      await goRaw(page, PRODUCT_URL(1));
      await chooseConsent(page, ['marketing']);
      await clickRepeatedly(page, page.locator('h1').first(), 5);
      await scrollToFraction(page, 0.6);
      await page.waitForTimeout(SETTLE_MS);
      for (const name of ['rage_click', 'dead_click', 'scroll_depth', 'form_abandon']) {
        expect(ga.events(name), name).toHaveLength(0);
      }
    });

    test('Consent granted during the visit', async ({ page, ga }) => {
      await goRaw(page, '/3-clothes');
      await chooseConsent(page, ['analytics']);
      await scrollToFraction(page, 0.6);
      await expect.poll(() => ga.events('scroll_depth').length).toBeGreaterThanOrEqual(2);
      await page.waitForTimeout(SETTLE_MS);
      const percents = ga.events('scroll_depth').map((e) => payloadOf(e).percent_scrolled);
      expect(percents.sort()).toEqual([25, 50]);
      expectFlat(mode, ga.events('scroll_depth')[0], 'scroll_depth');
      expect(payloadOf(ga.events('scroll_depth')[0]).page_type).toBe('category');
    });

    test('Consent withdrawn', async ({ page, ga }) => {
      await goRaw(page, PRODUCT_URL(1));
      await chooseConsent(page, ['analytics']);
      // Reopening through the footer link scrolls the page while analytics is still granted: that is legitimate,
      // so only what is sent after the withdrawal counts.
      await chooseConsent(page, []);
      const sentBeforeWithdrawal = { rage: ga.events('rage_click').length, scroll: ga.events('scroll_depth').length };
      await clickRepeatedly(page, page.locator('h1').first(), 5);
      await scrollToFraction(page, 1);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('rage_click')).toHaveLength(sentBeforeWithdrawal.rage);
      expect(ga.events('scroll_depth')).toHaveLength(sentBeforeWithdrawal.scroll);
    });

    test('Visitor hammers a button', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      await clickRepeatedly(page, page.locator('button[data-button-action="add-to-cart"]'), 4);
      await ga.waitFor('rage_click');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('rage_click')).toHaveLength(1);
      const payload = payloadOf(ga.events('rage_click')[0]);
      expect(payload.click_count).toBe(4);
      expect(payload.element).toContain('button');
      expect(payload.element.length).toBeLessThanOrEqual(100);
      expectFlat(mode, ga.events('rage_click')[0], 'rage_click');
    });

    test('Normal double click', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      await page.locator('h1').first().dblclick();
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('rage_click')).toHaveLength(0);
    });

    // Dead-click scenarios use elements appended to the page (the demo has no plain product image without zoom).
    const IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
    async function addPlainImages(page, count) {
      await page.evaluate(({ count, src }) => {
        for (let i = 0; i < count; i++) {
          const img = document.createElement('img');
          img.id = `e2e-plain-${i}`;
          img.src = src;
          img.style.cssText = `position:fixed;top:220px;left:${20 + i * 70}px;width:40px;height:40px;z-index:99999;`;
          document.body.appendChild(img);
        }
      }, { count, src: IMAGE });
      await waitForQuietPage(page);
    }

    // The module counts any DOM change within its dead-click window as a reaction. Under load the product page can still be
    // changing itself (late scripts, lazy content) when the test clicks, so a click is made only after the page has been quiet.
    const QUIET_MS = 1500;
    async function waitForQuietPage(page) {
      const quiet = await page.evaluate((quietMs) => new Promise((resolve) => {
        let timer = setTimeout(done, quietMs);
        const giveUp = setTimeout(() => { observer.disconnect(); clearTimeout(timer); resolve(false); }, 15000);
        const observer = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(done, quietMs); });
        observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
        function done() { observer.disconnect(); clearTimeout(giveUp); resolve(true); }
      }), QUIET_MS);
      if (!quiet) { throw new Error(`the product page kept changing for 15 s; no quiet ${QUIET_MS} ms window to test a dead click in`); }
    }

    test('Click on a product image without zoom', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      await addPlainImages(page, 1);
      await page.locator('#e2e-plain-0').click();
      await ga.waitFor('dead_click');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('dead_click')).toHaveLength(1);
      expect(payloadOf(ga.events('dead_click')[0]).element).toContain('img');
    });

    test('Click that opens something', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      await page.evaluate(() => {
        const opener = document.createElement('div');
        opener.id = 'e2e-opener';
        opener.textContent = 'open';
        opener.style.cssText = 'position:fixed;top:220px;left:20px;width:80px;height:40px;cursor:pointer;z-index:99999;background:#eee;';
        opener.addEventListener('click', () => {
          const modal = document.createElement('div');
          modal.id = 'e2e-modal';
          modal.textContent = 'opened';
          document.body.appendChild(modal);
        });
        document.body.appendChild(opener);
      });
      await page.locator('#e2e-opener').click();
      await expect(page.locator('#e2e-modal')).toHaveCount(1);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('dead_click')).toHaveLength(0);
    });

    test('Many dead clicks', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      await addPlainImages(page, 8);
      for (let i = 0; i < 8; i++) {
        await page.locator(`#e2e-plain-${i}`).click();
        await page.waitForTimeout(1200); // each click gets its own 1 s "nothing happened" window
      }
      await expect.poll(() => ga.events('dead_click').length).toBeGreaterThanOrEqual(5);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('dead_click')).toHaveLength(5);
    });

    test('Read to the middle', async ({ page, ga }) => {
      await go(page, '/3-clothes');
      await scrollToFraction(page, 0.6);
      await expect.poll(() => ga.events('scroll_depth').length).toBeGreaterThanOrEqual(2);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('scroll_depth').map((e) => payloadOf(e).percent_scrolled).sort()).toEqual([25, 50]);
    });

    test('Scroll back up and down', async ({ page, ga }) => {
      await go(page, '/3-clothes');
      await scrollToFraction(page, 0.6);
      await expect.poll(() => ga.events('scroll_depth').length).toBeGreaterThanOrEqual(2);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(500);
      await scrollToFraction(page, 0.6);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('scroll_depth')).toHaveLength(2);
    });

    test('Unknown term', async ({ page, ga }) => {
      await go(page, `/search?controller=search&s=${NO_MATCH_TERM}`);
      await ga.waitFor('search_no_results');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('search')).toHaveLength(1);
      expect(ga.events('search_no_results')).toHaveLength(1);
      expect(payloadOf(ga.events('search')[0]).search_term).toBe(NO_MATCH_TERM);
      expect(payloadOf(ga.events('search_no_results')[0]).search_term).toBe(NO_MATCH_TERM);
      expectFlat(mode, ga.events('search_no_results')[0], 'search_no_results');
    });

    for (const term of ['jan.kowalski@example.com', '600 123 456']) {
      test(`Search term with an e-mail (${term.includes('@') ? 'e-mail' : 'phone number'})`, async ({ page, ga }) => {
        await go(page, `/search?controller=search&s=${encodeURIComponent(term)}`);
        await ga.waitFor('search');
        await page.waitForTimeout(SETTLE_MS);
        expect(payloadOf(ga.events('search')[0]).search_term).toBe('[redacted]');
        for (const ev of ga.events('search_no_results')) { expect(payloadOf(ev).search_term).toBe('[redacted]'); }
        const everything = JSON.stringify(ga.entries());
        expect(everything).not.toContain('@');
        expect(everything).not.toContain('600 123 456');
        expect(everything).not.toContain('kowalski');
      });
    }

    test('A normal search term passes through unchanged', async ({ page, ga }) => {
      await go(page, '/search?controller=search&s=mug');
      await ga.waitFor('search');
      expect(payloadOf(ga.events('search')[0]).search_term).toBe('mug');
    });

    test('Empty search', async ({ page, ga }) => {
      await go(page, '/search?controller=search&s=');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('search_no_results')).toHaveLength(0);
    });

    test('Term with results', async ({ page, ga }) => {
      await go(page, '/search?controller=search&s=mug');
      await ga.waitFor('search');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('search_no_results')).toHaveLength(0);
    });

    // The demo catalog has no facet combination that is both offered by the UI and empty (zero-count values are hidden),
    // so the empty combination is requested through the same `updateFacets` event a click on a facet link emits.
    test('Two facets with no match', async ({ page, ga }) => {
      await go(page, '/3-clothes');
      await ga.waitFor('view_item_list');
      await page.evaluate(() => window.prestashop.emit('updateFacets', '?q=Categories-Women/Property-Short+sleeves'));
      await expect(page.locator('.js-product-miniature')).toHaveCount(0);
      await ga.waitFor('filter_no_results');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('filter_no_results')).toHaveLength(1);
      const payload = payloadOf(ga.events('filter_no_results')[0]);
      expect(payload.item_list_id).toBe('category_3');
      expect(payload.filter_query).toContain('Women');
      expect(payload.filter_query).toContain('Short sleeves');
      expect(payload.filter_query.length).toBeLessThanOrEqual(100);
    });

    test('Filter with products', async ({ page, ga }) => {
      await go(page, '/3-clothes');
      await ga.waitFor('view_item_list');
      await page.evaluate(() => window.prestashop.emit('updateFacets', '?q=Property-Short+sleeves'));
      await expect(page.locator('.js-product-miniature')).toHaveCount(1);
      await ga.waitFor('view_item_list', 2);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('filter_no_results')).toHaveLength(0);
    });

    test('Unavailable product', async ({ page, ga }) => {
      arrangeStock(6, 0, 0);
      await go(page, PRODUCT_URL(6));
      await ga.waitFor('view_out_of_stock');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('view_out_of_stock')).toHaveLength(1);
      expect(payloadOf(ga.events('view_out_of_stock')[0])).toMatchObject({ item_id: '6', page_type: 'product' });
      expect(payloadOf(ga.events('view_out_of_stock')[0]).item_name).toBeTruthy();
    });

    test('Back-orders allowed', async ({ page, ga }) => {
      arrangeStock(6, 0, 1);
      await go(page, PRODUCT_URL(6));
      await ga.waitFor('view_item');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('view_out_of_stock')).toHaveLength(0);
    });

    test('Unavailable combination', async ({ page, ga }) => {
      const sizeLCombinations = sql(
        "SELECT pac.id_product_attribute FROM ps_product_attribute_combination pac " +
        "JOIN ps_product_attribute pa ON pa.id_product_attribute=pac.id_product_attribute AND pa.id_product=1 " +
        "JOIN ps_attribute_lang al ON al.id_attribute=pac.id_attribute AND al.id_lang=1 WHERE al.name='L'"
      ).map((r) => Number(r[0]));
      expect(sizeLCombinations.length).toBeGreaterThan(0);
      restorers.push(snapshotRows('ps_stock_available', 'id_stock_available', ['quantity'], `id_product=1 AND id_product_attribute IN (${sizeLCombinations.join(',')})`));
      sql(`UPDATE ps_stock_available SET quantity=0 WHERE id_product=1 AND id_product_attribute IN (${sizeLCombinations.join(',')})`);

      await go(page, PRODUCT_URL(1));
      await ga.waitFor('view_item');
      expect(ga.events('view_out_of_stock')).toHaveLength(0);
      await page.selectOption('#group_1', { label: 'L' });
      await ga.waitFor('view_out_of_stock');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('view_out_of_stock')).toHaveLength(1);
      expect(payloadOf(ga.events('view_out_of_stock')[0]).item_variant).toMatch(/Size: L/);
    });
  });
}

// Heavy checkout journeys: one tag mode is enough (the recorder shape is identical, see the loops above).
test.describe('friction events on the address step (GTM mode recorder)', () => {
  test.beforeAll(() => { setMode('gtm'); });

  test('Visitor leaves the address step', async ({ page, ga }) => {
    await toAddressStep(page, `abandon-${Date.now()}@example.com`);
    const form = page.locator('.js-address-form');
    await form.locator('input[name="firstname"]').fill('Anna');
    await form.locator('input[name="lastname"]').fill('Adres');
    await page.goto('/');
    await ga.waitFor('form_abandon');
    expect(ga.events('form_abandon')).toHaveLength(1);
    expect(payloadOf(ga.events('form_abandon')[0])).toMatchObject({ form_id: 'checkout-addresses', last_field: 'lastname', fields_filled: 2 });
    expect(JSON.stringify(ga.entries())).not.toContain('Adres');
  });

  test('Form submitted', async ({ page, ga }) => {
    await toAddressStep(page, `submitted-${Date.now()}@example.com`);
    await fillAddress(page);
    await page.locator('#checkout-delivery-step.-current, #checkout-delivery-step .delivery-option').first().waitFor();
    await page.goto('/');
    await page.waitForTimeout(SETTLE_MS);
    expect(ga.events('form_abandon')).toHaveLength(0);
  });

  test('Search box', async ({ page, ga }) => {
    await go(page, '/');
    await page.locator('#search_widget input[name="s"]').fill('mug');
    await page.goto('/3-clothes');
    await page.waitForTimeout(SETTLE_MS);
    expect(ga.events('form_abandon')).toHaveLength(0);
  });
});
