// Task 5.4 - spec ga4-engagement-events on a real storefront, in both Google tag modes.
// Scenario names are the spec scenario names.
//
// Shop data arrangements (all restored in afterEach):
//   - PS_MAIL_METHOD=3 (the shop reports success without sending mail, so the contact and newsletter forms can succeed);
//   - CMS page 4 gets a marked block of links appended: tel:, mailto:, an outbound link with query/fragment, a PDF on
//     another host, an internal link (removed again by REPLACE on the exact block);
//   - header and footer tel: links are appended to <header>/<footer> in the page (the demo shows no phone link there);
//   - a product attachment "Data sheet" for product 1 (ps_attachment, ps_attachment_lang, ps_product_attachment,
//     ps_product.cache_has_attachments) - deleted afterwards;
//   - the external hosts maker.example / cdn.example are fulfilled locally so "the link still navigates" is provable.
const {
  test, expect, setMode, sql, go, esc, registerCustomer, payloadOf, snapshotRows,
} = require('./helpers');

test.describe.configure({ mode: 'default' });
test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 180_000));

const SETTLE_MS = 1800;
const PRODUCT_URL = (id) => `/index.php?id_product=${id}&controller=product`;
const CMS_URL = '/index.php?id_cms=4&controller=cms';

const restorers = [];
test.afterEach(() => { while (restorers.length) { restorers.pop()(); } });

function arrangeMailAccepted() {
  restorers.push(snapshotRows('ps_configuration', 'id_configuration', ['value'], "name='PS_MAIL_METHOD'"));
  sql("UPDATE ps_configuration SET value='3' WHERE name='PS_MAIL_METHOD'");
}

const CMS_BLOCK =
  '<!--e2e-start--><p>' +
  '<a id="e2e-tel" href="tel:+48600123456">Call us</a> ' +
  '<a id="e2e-mail" href="mailto:shop.owner@example.com">Mail us</a> ' +
  '<a id="e2e-out" href="https://maker.example/catalog?ref=abc#top">Maker</a> ' +
  '<a id="e2e-pdf" href="https://cdn.example/manual.pdf">Manual</a> ' +
  '<a id="e2e-in" href="/contact-us">Contact</a></p><!--e2e-end-->';

function arrangeCmsLinks() {
  sql(`UPDATE ps_cms_lang SET content=CONCAT(IFNULL(content,''), '${esc(CMS_BLOCK)}') WHERE id_cms=4`);
  restorers.push(() => sql(`UPDATE ps_cms_lang SET content=REPLACE(content, '${esc(CMS_BLOCK)}', '') WHERE id_cms=4`));
}

function arrangeAttachment() {
  restorers.push(snapshotRows('ps_product', 'id_product', ['cache_has_attachments'], 'id_product=1'));
  sql("INSERT INTO ps_attachment (file, file_name, file_size, mime) VALUES ('e2e-attachment-file', 'e2e-data-sheet.pdf', 10, 'application/pdf')");
  const [[id]] = sql("SELECT id_attachment FROM ps_attachment WHERE file='e2e-attachment-file'");
  sql(`INSERT INTO ps_attachment_lang (id_attachment, id_lang, name, description) VALUES (${Number(id)}, 1, 'Data sheet', '')`);
  sql(`INSERT INTO ps_product_attachment (id_product, id_attachment) VALUES (1, ${Number(id)})`);
  sql('UPDATE ps_product SET cache_has_attachments=1 WHERE id_product=1');
  restorers.push(() => {
    sql(`DELETE FROM ps_product_attachment WHERE id_attachment=${Number(id)}`);
    sql(`DELETE FROM ps_attachment_lang WHERE id_attachment=${Number(id)}`);
    sql(`DELETE FROM ps_attachment WHERE id_attachment=${Number(id)}`);
  });
}

async function fakeExternalHosts(page) {
  await page.context().route(/^https?:\/\/(maker|cdn)\.example\//, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body>external</body></html>' }));
  await page.context().route(/(facebook|twitter|pinterest)\.com/, (r) => r.abort());
}

async function sendContactForm(page, { from, message = 'Hello, a question about delivery.' }) {
  await go(page, '/contact-us');
  const form = page.locator('form[action*="contact-us"]:has(input[name="submitMessage"])');
  await form.locator('select[name="id_contact"]').selectOption({ index: 1 });
  await form.locator('input[name="from"]').fill(from);
  await form.locator('textarea[name="message"]').fill(message);
  if (await form.locator('input[name="psgdpr"]').count()) { await form.locator('input[name="psgdpr"]').check(); }
  await form.evaluate((f) => { f.noValidate = true; }); // the invalid-address case must reach the server
  await form.locator('input[name="submitMessage"]').click();
}

function footerNewsletterForm(page) {
  return page.locator('form:has(input[name="blockHookName"][value="displayFooterBefore"])').first();
}

async function submitFooterNewsletter(page, email, { action = '0' } = {}) {
  const form = footerNewsletterForm(page);
  await form.locator('input[name="email"]').fill(email);
  await form.locator('input[name="action"]').evaluate((el, v) => { el.value = v; }, action);
  await form.evaluate((f) => { f.noValidate = true; });
  await form.locator('input[name="submitNewsletter"], button[name="submitNewsletter"]').first().click();
}

const leads = (ga) => ga.events('generate_lead');

for (const mode of ['gtag', 'gtm']) {
  test.describe(`engagement events, tag mode ${mode}`, () => {
    test.beforeAll(() => { setMode(mode); });

    // ---------------------------------------------------------------- delivery and leads

    test(`Lead in ${mode === 'gtm' ? 'GTM' : 'direct gtag.js'} mode / Message sent`, async ({ page, ga }) => {
      arrangeMailAccepted();
      const sender = `contact-${Date.now()}@example.com`;
      await sendContactForm(page, { from: sender });
      await expect(page.locator('.alert-success').first()).toBeVisible();
      await ga.waitFor('generate_lead');
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(1);
      if (mode === 'gtm') {
        expect(leads(ga)[0].raw).toEqual({ event: 'generate_lead', lead_source: 'contact_form', page_type: 'contact' });
      } else {
        expect(leads(ga)[0].raw.gtag.slice(0, 2)).toEqual(['event', 'generate_lead']);
        expect(payloadOf(leads(ga)[0])).toMatchObject({ lead_source: 'contact_form', page_type: 'contact' });
      }
      expect(JSON.stringify(ga.entries())).not.toContain('@');
    });

    test('Message rejected / Contact page opened again', async ({ page, ga }) => {
      arrangeMailAccepted();
      await sendContactForm(page, { from: 'not-an-email' });
      await expect(page.locator('.alert-danger').first()).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(0);
      await go(page, '/contact-us'); // later plain GET
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(0);
    });

    test('New subscriber / Already subscribed / Unsubscribe / invalid e-mail', async ({ page, ga }) => {
      arrangeMailAccepted();
      const email = `news-${Date.now()}@example.com`;
      await go(page, '/');
      await submitFooterNewsletter(page, email);
      await expect(page.locator('.block_newsletter .alert-success, .block_newsletter .notification-success, .block_newsletter p.alert').first()).toBeVisible();
      await go(page, '/3-clothes'); // the lead is delivered on the next page view
      await ga.waitFor('generate_lead');
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(1);
      expect(payloadOf(leads(ga)[0])).toMatchObject({ lead_source: 'newsletter', form_location: 'footer' });
      expect(JSON.stringify(ga.entries())).not.toContain('@');

      // already subscribed
      await go(page, '/');
      await submitFooterNewsletter(page, email);
      await go(page, '/3-clothes');
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(1);

      // unsubscribe
      await go(page, '/');
      await submitFooterNewsletter(page, email, { action: '1' });
      await go(page, '/3-clothes');
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(1);

      // invalid e-mail
      await go(page, '/');
      await submitFooterNewsletter(page, 'not-an-email');
      await go(page, '/3-clothes');
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(1);
    });

    test('Footer form sent without a page reload', async ({ page, ga }) => {
      arrangeMailAccepted();
      await go(page, '/');
      await page.evaluate(() => { window.__e2eSamePage = true; });
      await submitFooterNewsletter(page, `ajax-${Date.now()}@example.com`);
      await expect(page.locator('.block_newsletter .alert-success, .block_newsletter .notification-success, .block_newsletter p.alert').first()).toBeVisible();
      expect(await page.evaluate(() => window.__e2eSamePage === true), 'the module answered by AJAX, the page was not reloaded').toBe(true);
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(0);

      await go(page, '/3-clothes');
      await ga.waitFor('generate_lead');
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(1);
      expect(payloadOf(leads(ga)[0])).toMatchObject({ lead_source: 'newsletter', form_location: 'footer' });
    });

    test('Newsletter box ticked at registration', async ({ page, ga }) => {
      arrangeMailAccepted();
      await registerCustomer(page, { email: `reg-${Date.now()}@example.com`, newsletter: true });
      await ga.waitFor('sign_up');
      await ga.waitFor('generate_lead');
      await page.waitForTimeout(SETTLE_MS);
      expect(leads(ga)).toHaveLength(1);
      expect(payloadOf(leads(ga)[0])).toMatchObject({ lead_source: 'newsletter', form_location: 'registration' });
      expect(ga.events('sign_up')).toHaveLength(1);
    });

    // ---------------------------------------------------------------- click-to-contact, outbound, downloads

    test('Phone in the header', async ({ page, ga }) => {
      await go(page, '/');
      await page.evaluate(() => {
        const link = document.createElement('a');
        link.id = 'e2e-header-tel';
        link.href = 'tel:+48600123456';
        link.textContent = 'Call';
        document.querySelector('header').appendChild(link);
        window.__defaultPrevented = [];
        window.addEventListener('click', (e) => window.__defaultPrevented.push(e.defaultPrevented));
      });
      await page.locator('#e2e-header-tel').click({ force: true });
      await ga.waitFor('contact_click');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('contact_click')).toHaveLength(1);
      expect(payloadOf(ga.events('contact_click')[0])).toEqual({ method: 'phone', link_location: 'header', page_type: 'index' });
      expect(JSON.stringify(ga.entries())).not.toContain('600123456');
      expect(await page.evaluate(() => window.__defaultPrevented)).toEqual([false]);
    });

    test('Payload inspected (mailto)', async ({ page, ga }) => {
      arrangeCmsLinks();
      await go(page, CMS_URL);
      await page.locator('#e2e-mail').click({ noWaitAfter: true });
      await ga.waitFor('contact_click');
      await page.waitForTimeout(SETTLE_MS);
      expect(payloadOf(ga.events('contact_click')[0])).toMatchObject({ method: 'email', link_location: 'other' });
      const everything = JSON.stringify(ga.entries());
      expect(everything).not.toContain('@');
      expect(everything).not.toContain('mailto');
      expect(ga.events('outbound_click')).toHaveLength(0);
    });

    test('Manufacturer website', async ({ page, ga }) => {
      arrangeCmsLinks();
      await fakeExternalHosts(page);
      const pageErrors = [];
      page.on('pageerror', (e) => pageErrors.push(e.message));
      await go(page, CMS_URL);
      await page.locator('#e2e-out').click();
      await page.waitForURL(/maker\.example\/catalog/);
      await ga.waitFor('outbound_click');
      expect(ga.events('outbound_click')).toHaveLength(1);
      expect(payloadOf(ga.events('outbound_click')[0])).toMatchObject({ link_domain: 'maker.example', link_url: 'https://maker.example/catalog', page_type: 'cms' });
      expect(pageErrors).toEqual([]); // Google tag is blocked by the fixture: "Ad blocker active"
    });

    test('Internal link', async ({ page, ga }) => {
      arrangeCmsLinks();
      await go(page, CMS_URL);
      await page.locator('#e2e-in').click();
      await page.waitForURL(/contact-us/);
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('outbound_click')).toHaveLength(0);
    });

    test('Phone link in a CMS page keeps working', async ({ page, ga }) => {
      arrangeCmsLinks();
      await go(page, CMS_URL);
      await page.locator('#e2e-tel').click({ noWaitAfter: true });
      await ga.waitFor('contact_click');
      expect(payloadOf(ga.events('contact_click')[0])).toMatchObject({ method: 'phone', link_location: 'other' });
    });

    test('PDF on another host', async ({ page, ga }) => {
      arrangeCmsLinks();
      await fakeExternalHosts(page);
      await go(page, CMS_URL);
      await page.locator('#e2e-pdf').click();
      await ga.waitFor('document_download');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('document_download')).toHaveLength(1);
      expect(payloadOf(ga.events('document_download')[0])).toMatchObject({ file_extension: 'pdf', file_name: 'manual.pdf', link_url: 'https://cdn.example/manual.pdf' });
      expect(ga.events('outbound_click')).toHaveLength(0);
    });

    test('Product data sheet attachment', async ({ page, ga }) => {
      arrangeAttachment();
      await go(page, PRODUCT_URL(1));
      await page.locator('.nav-tabs a[href="#attachments"]').click();
      await page.locator('#attachments a', { hasText: 'Data sheet' }).first().click({ noWaitAfter: true });
      await ga.waitFor('document_download');
      expect(ga.events('document_download')).toHaveLength(1);
      expect(payloadOf(ga.events('document_download')[0])).toMatchObject({ file_name: 'Data sheet', file_extension: 'attachment', page_type: 'product' });
      expect(ga.events('outbound_click')).toHaveLength(0);
    });

    // ---------------------------------------------------------------- product media, share, wishlist

    test('Thumbnail clicked', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      await page.locator('.js-thumb').first().click();
      await ga.waitFor('select_content');
      expect(payloadOf(ga.events('select_content')[0])).toMatchObject({ content_type: 'product_image', item_id: '1', page_type: 'product' });
    });

    test('Tab opened twice', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      const details = page.locator('.nav-tabs a[href="#product-details"]');
      const description = page.locator('.nav-tabs a[href="#description"]');
      await details.click();
      await description.click();
      await details.click();
      await ga.waitFor('select_content');
      await page.waitForTimeout(SETTLE_MS);
      const tabs = ga.events('select_content').map(payloadOf).filter((p) => p.content_type === 'product_tab' && p.content_id === 'product-details');
      expect(tabs).toHaveLength(1);
    });

    test('Quick view from a category', async ({ page, ga }) => {
      await go(page, '/3-clothes');
      const miniature = page.locator('.js-product-miniature').first();
      const id = await miniature.getAttribute('data-id-product');
      await miniature.hover();
      await miniature.locator('.quick-view').click();
      await page.locator('.modal.quickview, #quickview-modal-' + id + '-1, .modal-dialog.quickview').first().waitFor({ state: 'visible' });
      await ga.waitFor('select_content');
      const quick = ga.events('select_content').map(payloadOf).filter((p) => p.content_type === 'quick_view');
      expect(quick).toHaveLength(1);
      expect(quick[0].item_id).toBe(id);
    });

    test('Share on Facebook', async ({ page, ga }) => {
      await fakeExternalHosts(page);
      await go(page, PRODUCT_URL(1));
      await page.locator('.social-sharing li.facebook a').click({ noWaitAfter: true });
      await ga.waitFor('share');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('share')).toHaveLength(1);
      expect(payloadOf(ga.events('share')[0])).toMatchObject({ method: 'facebook', content_type: 'product', item_id: '1' });
      expect(ga.events('outbound_click')).toHaveLength(0);
    });

    test('Product added to a wishlist', async ({ page, ga }) => {
      await registerCustomer(page, { email: `wish-${Date.now()}@example.com` });
      await go(page, PRODUCT_URL(1));
      await page.locator('.wishlist-button-add').first().click();
      await page.locator('.wishlist-list-item').first().click();
      await ga.waitFor('add_to_wishlist');
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('add_to_wishlist')).toHaveLength(1);
      const ev = ga.events('add_to_wishlist')[0];
      const body = ev.params;
      expect(body.currency).toBe('EUR');
      expect(body.items).toHaveLength(1);
      expect(body.items[0].item_id).toBe('1');
      expect(typeof body.items[0].price).toBe('number');
      expect(body.items[0].item_variant).toMatch(/Size/);
      if (mode === 'gtm') {
        const entries = ga.entries();
        expect(entries[entries.indexOf(ev.raw) - 1]).toEqual({ ecommerce: null });
        expect(ev.raw.event).toBe('add_to_wishlist');
      } else {
        expect(ev.raw.gtag.slice(0, 2)).toEqual(['event', 'add_to_wishlist']);
      }
    });

    test('Guest asked to log in', async ({ page, ga }) => {
      await go(page, PRODUCT_URL(1));
      await ga.waitFor('view_item');
      await page.locator('.wishlist-button-add').first().click();
      await expect(page.locator('.wishlist-login .modal-content, .wishlist-modal.show').first()).toBeVisible();
      await page.waitForTimeout(SETTLE_MS);
      expect(ga.events('add_to_wishlist')).toHaveLength(0);
    });
  });
}
