// Shared helpers for the scm_cookieconsent GA4 e2e specs.
const { test: base, expect } = require('@playwright/test');
const { execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');

const E2E_DIR = path.resolve(__dirname, '..');

/** Windows path → WSL /mnt path (the stack runs in WSL). */
function wslPath(p) {
  return p.replace(/^([A-Za-z]):\\/, (_, d) => `/mnt/${d.toLowerCase()}/`).replace(/\\/g, '/');
}

/**
 * Instance settings handed to stack.sh: environment variables do not cross from Windows into WSL,
 * so they go on the command line. Validated, because they are spliced into a shell command.
 */
function stackInstanceEnv() {
  const port = process.env.SCM_E2E_PORT || '';
  const project = process.env.SCM_E2E_PROJECT || '';
  if (port && !/^\d{2,5}$/.test(port)) { throw new Error(`SCM_E2E_PORT must be a port number, got "${port}"`); }
  if (project && !/^[a-z0-9][a-z0-9_-]*$/.test(project)) { throw new Error(`SCM_E2E_PROJECT must be a Docker project name, got "${project}"`); }
  const psTag = process.env.SCM_E2E_PS_TAG || '';
  const adminDir = process.env.SCM_E2E_ADMIN_DIR || '';
  if (psTag && !/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(psTag)) { throw new Error(`SCM_E2E_PS_TAG must be a Docker image tag, got "${psTag}"`); }
  if (adminDir && !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(adminDir)) { throw new Error(`SCM_E2E_ADMIN_DIR must be a folder name, got "${adminDir}"`); }
  return (port ? `SCM_E2E_PORT=${port} ` : '') + (project ? `SCM_E2E_PROJECT=${project} ` : '')
    + (psTag ? `SCM_E2E_PS_TAG=${psTag} ` : '') + (adminDir ? `SCM_E2E_ADMIN_DIR=${adminDir} ` : '');
}

/** The back-office URL path, with the admin folder of this stack (PrestaShop 9 images only know admin-dev). */
function adminPath() {
  return `/${process.env.SCM_E2E_ADMIN_DIR || 'admin-e2e'}/`;
}

/** The version the working tree declares in scm_cookieconsent.php: what an install or the end of an upgrade chain must report. */
function headVersion() {
  const source = fs.readFileSync(path.resolve(E2E_DIR, '../../scm_cookieconsent.php'), 'utf8');
  const match = source.match(/\$this->version\s*=\s*'(\d+\.\d+\.\d+)'/);
  if (!match) { throw new Error('scm_cookieconsent.php declares no $this->version'); }
  return match[1];
}

/** Run ./stack.sh <args...> inside WSL and return stdout. */
function stack(...args) {
  const quoted = args.map((a) => `'${String(a).replace(/'/g, `'\\''`)}'`).join(' ');
  const distro = process.env.SCM_E2E_WSL_DISTRO || 'Debian';
  const cmd = `cd '${wslPath(E2E_DIR)}' && ${stackInstanceEnv()}./stack.sh ${quoted}`;
  try {
    return execFileSync('wsl', ['-d', distro, '-e', 'bash', '-lc', cmd], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
      .replace(/\0/g, '');
  } catch (err) {
    // execFileSync's message is only "Command failed: <cmd>"; the cause (MariaDB, Docker, WSL) is the exit code and stderr.
    const stderr = String(err.stderr || '').replace(/\0/g, '').trim();
    throw new Error(`stack ${args[0]} failed (exit ${err.status}, signal ${err.signal}): ${stderr || '(no stderr)'}\n${err.message}`);
  }
}

/** Run SQL in the shop DB; returns rows as arrays of strings. */
function sql(query) {
  return stack('sql', query).trim().split('\n').filter(Boolean).map((l) => l.split('\t'));
}

/** Tag modes used by the specs. Ads settings stay empty (out of scope here). */
function setMode(mode) {
  if (mode === 'gtm') {
    stack('config', 'GTM_ID', 'GTM-E2ETEST');
    stack('config', 'GA4_ID', '');
  } else if (mode === 'gtag') {
    stack('config', 'GTM_ID', '');
    stack('config', 'GA4_ID', 'G-E2ETEST123');
  } else {
    throw new Error(`unknown mode ${mode}`);
  }
}

/**
 * Normalise one dataLayer entry: gtag() pushes an Arguments object → { gtag: [...] };
 * plain objects stay as they are.
 */
const RECORDER = () => {
  // The binding call made while the page itself unloads is dropped on some browsers (Edge 158 / Playwright 1.64.1), so an entry
  // pushed after beforeunload or pagehide is also kept in sessionStorage and handed over by the next page. Every record has an
  // id (page-load id + sequence); the fixture ignores an id it has already seen, so no entry is ever counted twice.
  const QUEUE_KEY = '__scmUnloadQueue';
  const pageId = Math.random().toString(36).slice(2) + Date.now().toString(36);
  let sequence = 0;
  let unloading = false;
  ['beforeunload', 'pagehide'].forEach((name) => window.addEventListener(name, () => { unloading = true; }, true));
  try {
    const handedOver = JSON.parse(sessionStorage.getItem(QUEUE_KEY) || '[]');
    sessionStorage.removeItem(QUEUE_KEY);
    handedOver.forEach((record) => { try { window.__scmRecord(record); } catch (err) {} });
  } catch (err) {}

  const dl = (window.dataLayer = window.dataLayer || []);
  const orig = dl.push;
  dl.push = function () {
    for (let i = 0; i < arguments.length; i++) {
      const e = arguments[i];
      let norm;
      try {
        norm = Object.prototype.toString.call(e) === '[object Arguments]'
          ? { gtag: JSON.parse(JSON.stringify(Array.prototype.slice.call(e))) }
          : JSON.parse(JSON.stringify(e));
      } catch (err) { norm = { unserialisable: String(e) }; }
      sequence += 1;
      const record = { id: pageId + ':' + sequence, url: location.href, entry: norm };
      if (unloading) {
        try {
          const queue = JSON.parse(sessionStorage.getItem(QUEUE_KEY) || '[]');
          queue.push(record);
          sessionStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
        } catch (err) {}
      }
      try { window.__scmRecord(record); } catch (err) {}
    }
    return orig.apply(this, arguments);
  };
};

const CLARITY_HOSTS = /^https?:\/\/([^/]*\.)?(clarity\.ms|bing\.com)\//;
const CLARITY_TAG_URL = /^https:\/\/www\.clarity\.ms\/tag\//;

const CLARITY_STUB_SCRIPT = `
  window.__clarityTagRuns = (window.__clarityTagRuns || 0) + 1;
  document.cookie = '_clck=stub; path=/';
  document.cookie = '_clsk=stub; path=/';
`;

/** Runs before every page script: observes window.clarity, the mask attribute and the tag script insertion. */
const CLARITY_OBSERVER = () => {
  const report = (rec) => { try { window.__scmClarityRecord(rec); } catch (e) { /* page without the binding */ } };
  let current;
  Object.defineProperty(window, 'clarity', {
    configurable: true,
    get() { return current; },
    set(fn) {
      current = typeof fn !== 'function' ? fn : new Proxy(fn, {
        apply(target, self, args) {
          const plain = Array.prototype.slice.call(args).map((a) => { try { return JSON.parse(JSON.stringify(a)); } catch (e) { return String(a); } });
          report({ kind: 'call', args: plain });
          return Reflect.apply(target, self, args);
        },
      });
    },
  });
  const origSetAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (this === document.documentElement && name === 'data-clarity-mask') { report({ kind: 'order', what: 'mask' }); }
    return origSetAttribute.call(this, name, value);
  };
  const isClarityTag = (n) => n && n.tagName === 'SCRIPT' && /clarity\.ms\/tag\//.test(n.src || '');
  ['insertBefore', 'appendChild'].forEach((method) => {
    const orig = Node.prototype[method];
    Node.prototype[method] = function (node) {
      if (isClarityTag(node)) { report({ kind: 'order', what: 'tag' }); }
      return orig.apply(this, arguments);
    };
  });
};

/**
 * Analytics / advertising hosts the module must not contact before a grant (design D9). Requests to
 * them are recorded, then answered with an empty stub script so no real hit ever leaves the machine.
 */
const TRACKING_HOSTS = [
  'googletagmanager.com', 'google-analytics.com', 'analytics.google.com', 'doubleclick.net',
  'googleadservices.com', 'googlesyndication.com', 'connect.facebook.net',
];
const TRACKING_RE = /googletagmanager\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|googleadservices\.com|googlesyndication\.com|connect\.facebook\.net/;

/**
 * Fixture `requests`: every request URL of the test, in order, across navigations.
 * `requests.toHosts()` -> list of tracking hosts requested; `requests.since(mark)` -> URLs after a
 * `requests.mark()`; `requests.tracking()` -> only the URLs aimed at a tracking host.
 * Tracking hosts are answered with an empty 200 script (a late grant sees a normal load).
 */
const withRequests = {
  requests: async ({ page }, use) => {
    const urls = [];
    page.on('request', (req) => { urls.push(req.url()); });
    await page.route(TRACKING_RE, (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
    const hostOf = (u) => { try { return new URL(u).hostname; } catch (e) { return ''; } };
    const isTracking = (u) => TRACKING_HOSTS.some((h) => hostOf(u) === h || hostOf(u).endsWith('.' + h));
    const api = {
      urls,
      mark: () => urls.length,
      since: (mark) => urls.slice(mark),
      tracking: (mark = 0) => urls.slice(mark).filter(isTracking),
      toHosts: (mark = 0) => Array.from(new Set(urls.slice(mark).filter(isTracking).map(hostOf))),
    };
    await use(api);
  },
};

/**
 * Fixture `ga`: every dataLayer push of every page in this test, in order, survives navigations.
 * Tracking requests are recorded and stubbed (fixture `requests`), so no real hits are sent.
 */
const test = base.extend({
  ...withRequests,
  ga: async ({ page, requests }, use) => { // eslint-disable-line no-unused-vars
    const log = [];
    const seenIds = new Set();
    await page.exposeFunction('__scmRecord', (rec) => {
      if (rec.id) {
        if (seenIds.has(rec.id)) { return; }
        seenIds.add(rec.id);
      }
      log.push({ url: rec.url, entry: rec.entry });
    });
    await page.addInitScript(RECORDER);
    page.on('dialog', (d) => { log.push({ url: page.url(), entry: { dialog: d.message() } }); d.dismiss(); });

    const api = {
      log,
      entries: () => log.map((r) => r.entry),
      /** Events by name, in either shape: GTM object ({event}) or gtag command ({gtag:['event', name, params]}). */
      events(name) {
        return log.filter((r) => {
          const e = r.entry;
          return (e && e.event === name) || (e && e.gtag && e.gtag[0] === 'event' && e.gtag[1] === name);
        }).map((r) => ({ url: r.url, raw: r.entry, params: r.entry.gtag ? r.entry.gtag[2] : (r.entry.ecommerce || r.entry) }));
      },
      async waitFor(name, count = 1) {
        await expect.poll(() => api.events(name).length, { message: `waiting for ${count}× ${name}` }).toBeGreaterThanOrEqual(count);
        return api.events(name);
      },
      clear() { log.length = 0; },
    };
    await use(api);
  },

  /**
   * Fixture `clarity` (task 2.5): the Microsoft Clarity tag is fulfilled with a local stub, every other
   * clarity.ms / c.bing.com request is aborted and counted. window.clarity is observed from the first
   * assignment on (init script), so calls made by the module before and after the tag "loads" are recorded
   * in order, across navigations, and still land on window.clarity.q like the real queue stub.
   * The stub sets the _clck/_clsk cookies when the tag runs; removing them is the module's job.
   * Each Clarity call is also appended to the `ga` log as { clarityCall: [...] } so its order against dataLayer pushes can be asserted.
   */
  clarity: async ({ page, ga }, use) => { // `ga` keeps Google hosts blocked
    const calls = [];
    const order = [];
    const tagRequests = [];
    const otherRequests = [];
    await page.exposeFunction('__scmClarityRecord', (rec) => {
      if (rec.kind === 'call') {
        calls.push(rec.args);
        ga.log.push({ url: page.url(), entry: { clarityCall: rec.args } }); // shared order log with the dataLayer pushes
      } else { order.push(rec.what); }
    });
    await page.addInitScript(CLARITY_OBSERVER);
    await page.route(CLARITY_HOSTS, (route) => {
      const url = route.request().url();
      if (CLARITY_TAG_URL.test(url)) {
        tagRequests.push(url);
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: CLARITY_STUB_SCRIPT });
      }
      otherRequests.push(url);
      return route.abort();
    });
    await use({
      /** Every window.clarity(...) call as a plain array, e.g. ['consentv2', {...}]. */
      calls: () => calls.slice(),
      callsNamed: (name) => calls.filter((c) => c[0] === name),
      /** 'mask' (data-clarity-mask set) and 'tag' (clarity.ms/tag script inserted), in DOM order. */
      order: () => order.slice(),
      tagRequests: () => tagRequests.slice(),
      otherRequests: () => otherRequests.slice(),
      /** All requests to any clarity.ms / c.bing.com host. */
      allRequests: () => tagRequests.concat(otherRequests),
      clear() { calls.length = 0; order.length = 0; tagRequests.length = 0; otherRequests.length = 0; },
    });
  },
});

/** Open a URL and dismiss the cookie banner when it shows (so it never blocks clicks). */
async function go(page, url) {
  await page.goto(url);
  await dismissBanner(page);
}

async function dismissBanner(page) {
  const btn = page.locator('#scm-btn-accept-all');
  try {
    await btn.waitFor({ state: 'visible', timeout: 3000 });
    await btn.click();
    await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
    // Basic mode: the tag mode is resolved by the grant, so wait for it before any test reads SCM_GCM.mode.
    await page.waitForFunction(() => window.SCM_GCM && window.SCM_GCM.ready === true, null, { timeout: 5000 }).catch(() => {});
  } catch (e) { /* banner not shown (consent already stored) */ }
}

/** Shop currency-independent SQL string escape. */
const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/'/g, "''");


/** Create (or reset) a 10% voucher with the given code, valid now, quantity 100. */
function createVoucher(code, percent = 10) {
  const c = esc(code);
  sql(`DELETE l FROM ps_cart_rule_lang l JOIN ps_cart_rule r ON r.id_cart_rule=l.id_cart_rule WHERE r.code='${c}'`);
  sql(`DELETE FROM ps_cart_rule WHERE code='${c}'`);
  sql(
    "INSERT INTO ps_cart_rule (id_customer,date_from,date_to,description,quantity,quantity_per_user,priority,partial_use,code," +
    "minimum_amount,minimum_amount_tax,minimum_amount_currency,minimum_amount_shipping,country_restriction,carrier_restriction," +
    "group_restriction,cart_rule_restriction,product_restriction,shop_restriction,free_shipping,reduction_percent,reduction_amount," +
    "reduction_tax,reduction_currency,reduction_product,reduction_exclude_special,gift_product,gift_product_attribute,highlight,active,date_add,date_upd) " +
    `VALUES (0,NOW()-INTERVAL 1 DAY,NOW()+INTERVAL 30 DAY,'e2e',100,100,1,0,'${c}',0,0,0,0,0,0,0,0,0,0,0,${percent},0,0,0,0,0,0,0,0,1,NOW(),NOW())`
  );
  sql("UPDATE ps_configuration SET value='1' WHERE name='PS_CART_RULE_FEATURE_ACTIVE'"); // vouchers UI is hidden otherwise
  sql(`INSERT INTO ps_cart_rule_lang (id_cart_rule,id_lang,name) SELECT id_cart_rule,1,'E2E voucher' FROM ps_cart_rule WHERE code='${c}'`);
}

/** Create (or reset) a voucher that only gives free shipping (no percentage, no amount). */
function createFreeShippingVoucher(code) {
  createVoucher(code, 0);
  sql(`UPDATE ps_cart_rule SET free_shipping=1 WHERE code='${esc(code)}'`);
}

/** Type a voucher code into the cart page and wait until the cart shows it. */
async function applyVoucherInCart(page, code) {
  await go(page, '/cart?action=show');
  await page.locator('a[href="#promo-code"]').click();
  await page.locator('input[name="discount_name"]').fill(code);
  await page.locator('form:has(input[name="discount_name"]) button[type="submit"]').click();
  await expect(page.locator('.cart-voucher, .js-discount, .promo-name').first()).toContainText(/E2E voucher/);
}

/** Add a product to the cart from its product page (optionally picking a size). Returns after the cart modal shows. */
async function addToCart(page, productId = 1, { size } = {}) {
  await go(page, `/index.php?id_product=${productId}&controller=product`);
  if (size) { await page.selectOption('#group_1', { label: size }); }
  const btn = page.locator('button[data-button-action="add-to-cart"]');
  await expect(btn).toBeEnabled();
  await btn.click();
  await page.locator('#blockcart-modal').waitFor({ state: 'visible' });
}

/** Fill the guest personal-information form (no password) and continue. */
async function fillGuest(page, email, { firstname = 'Jan', lastname = 'Testowy' } = {}) {
  const f = page.locator('#customer-form');
  await f.locator('input[name="id_gender"]').first().check();
  await f.locator('input[name="firstname"]').fill(firstname);
  await f.locator('input[name="lastname"]').fill(lastname);
  await f.locator('input[name="email"]').fill(email);
  await f.locator('input[name="customer_privacy"]').check();
  if (await f.locator('input[name="psgdpr"]').count()) { await f.locator('input[name="psgdpr"]').check(); }
  await f.locator('button[name="continue"]').click();
}

/**
 * Fill the address step (Poland) and continue. The address form is re-rendered by AJAX while the checkout JS attaches its
 * handlers, so a click on "continue" can be lost (the lost-click family of chooseCarrier): the click is repeated until the
 * delivery step is current. `expectDeliveryStep: false` clicks once, for an address the form must refuse.
 */
async function fillAddress(page, { postcode = '00-001', phone = '', expectDeliveryStep = true } = {}) {
  await fillAddressFields(page, { postcode, phone });
  const confirm = page.locator('button[name="confirm-addresses"]');
  if (!expectDeliveryStep) {
    await confirm.click();
    return;
  }
  // A slow address POST can take longer than one attempt; once the delivery step is current the button is gone, so no re-click.
  const deliveryStep = page.locator('#checkout-delivery-step.-current');
  await expect(async () => {
    if (!(await deliveryStep.isVisible())) { await confirm.click({ timeout: 15_000 }); }
    await expect(deliveryStep).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 40_000 });
}

/** Fill the address step (Poland) without submitting it. */
async function fillAddressFields(page, { postcode = '00-001', phone = '' } = {}) {
  const f = page.locator('.js-address-form');
  // The form defaults to another country; switching it re-renders the form via AJAX (Poland has no states).
  // The change event is sometimes lost while the checkout JS is still attaching handlers: select again until the re-render happened.
  await expect(async () => {
    await f.locator('select[name="id_country"]').selectOption({ label: 'Poland' });
    await expect(f.locator('select[name="id_state"]')).toHaveCount(0, { timeout: 3000 });
  }).toPass({ timeout: 20_000 });
  await f.locator('input[name="address1"]').fill('Testowa 1');
  await f.locator('input[name="postcode"]').fill(postcode);
  await f.locator('input[name="city"]').fill('Warszawa');
  if (phone) { await f.locator('input[name="phone"]').fill(phone); }
}

/**
 * Choose a carrier by its visible name and continue to the payment step.
 * Ticking a carrier makes the checkout re-render the delivery form by AJAX (selectDeliveryOption); a click on
 * "continue" that lands while that refresh is in flight is lost (reproduced with a 80-150 ms delayed response, with
 * and without the module's JS). So the refresh is awaited, and the click is repeated until the payment step opens.
 */
async function chooseCarrier(page, name) {
  const row = page.locator('.delivery-option', { hasText: name }).first();
  const refreshed = page.waitForResponse((r) => /action=selectDeliveryOption/.test(r.url()), { timeout: 10_000 }).catch(() => null);
  await row.locator('input[name^="delivery_option"]').check();
  await refreshed;
  await expect(async () => {
    await page.locator('button[name="confirmDeliveryOption"]').click();
    await expect(page.locator('input[name="payment-option"]').first()).toBeVisible({ timeout: 5000 });
  }).toPass({ timeout: 30_000 });
}

/** Banner toggle ids of the demo categories (ps_scm_cookie_categories): 2 functional, 3 analytics, 4 marketing, 5 personalisation. */
const CATEGORY = { functional: 2, analytics: 3, marketing: 4, personalisation: 5 };

/**
 * Make a consent choice through the real banner UI: only the named optional categories are switched on,
 * then "save" is pressed. Works on the first visit (banner open) and later (re-opens it with the widget).
 */
async function chooseConsent(page, categories = []) {
  const banner = page.locator('#scm-cookie-banner');
  if (!(await banner.isVisible())) {
    // With the footer link on (default since 1.9.0) the round button is hidden; the link is the reopen control.
    const widget = page.locator('#scm-reopen-widget');
    if (await widget.isVisible()) {
      await widget.click();
    } else {
      const link = page.locator('.scm-footer-link a.scm-reopen-link');
      await link.scrollIntoViewIfNeeded();
      await link.click();
    }
    await banner.waitFor({ state: 'visible' });
  }
  // The banner has two screens: the category switches only exist visibly on the settings screen.
  const settingsScreen = page.locator('#scm-screen-settings');
  if (!(await settingsScreen.isVisible())) {
    await page.locator('#scm-btn-settings').click();
    await settingsScreen.waitFor({ state: 'visible' });
  }
  for (const [name, id] of Object.entries(CATEGORY)) {
    const toggle = page.locator(`.scm-toggle[data-category-id="${id}"]`);
    const wanted = categories.includes(name);
    if (((await toggle.getAttribute('aria-checked')) === 'true') !== wanted) { await toggle.click(); }
  }
  await page.locator('#scm-btn-save').click();
  await banner.waitFor({ state: 'hidden' });
}

/** Open a URL without touching the banner (no consent choice made). */
async function goRaw(page, url) {
  await page.goto(url);
  await page.locator('#scm-cookie-banner').waitFor({ state: 'attached' });
}

/** Set (or clear with '') the Clarity project id; fails loudly when the module has no such setting yet. */
function setClarity(id) {
  if (configValue('SCM_COOKIE_CLARITY_ID') === null) {
    throw new Error('configuration row SCM_COOKIE_CLARITY_ID is missing (module older than 1.9.0?)');
  }
  stack('config', 'CLARITY_ID', id);
}

/** Stored value of a configuration key, or null when the row does not exist. */
function configValue(name) {
  // CONCAT keeps empty values visible: sql() drops empty output lines.
  const rows = sql(`SELECT CONCAT('=', IFNULL(value, '')) FROM ps_configuration WHERE name='${esc(name)}' LIMIT 1`);
  return rows.length ? rows[0][0].slice(1) : null;
}

/**
 * The purchase value the shop reports for an order under the configured basis (SCM_COOKIE_VALUE_BASIS): gross_total is the paid
 * total with tax; net_products is the products excluding tax after discounts, without shipping. Orders with a free-shipping rule
 * need the L13 split of the discount and are not covered here.
 */
function expectedPurchaseValue(idOrder) {
  const [[paid, products, discounts]] = sql(`SELECT total_paid_tax_incl, total_products, total_discounts_tax_excl FROM ps_orders WHERE id_order=${Number(idOrder)}`);
  if (configValue('SCM_COOKIE_VALUE_BASIS') === 'gross_total') {
    return Number(paid);
  }
  return Math.max(0, Number(products) - Number(discounts));
}

/** Event parameters without the GTM `event` key: the same payload shape in both tag modes. */
function payloadOf(ev) {
  const { event, ...rest } = ev.params;
  return rest;
}

/** Log in to the back office; returns { page, configureUrl } for the module configuration page. */
async function openAdminConfig(browser) {
  const page = await browser.newPage({ baseURL: 'http://localhost:' + (process.env.SCM_E2E_PORT || '8088'), viewport: { width: 1500, height: 1000 } });
  await page.goto(adminPath());
  await page.locator('#email').fill('e2e@example.com');
  await page.locator('#passwd').fill('e2e-Passw0rd');
  await page.locator('#submit_login').click();
  await page.waitForURL(/token=|_token=|dashboard|\/improve\/|\/sell\//);
  const href = await page.locator('a[href*="/improve/modules/manage"]').first().getAttribute('href');
  await page.goto(href);
  const cfg = page.locator('[data-tech-name="scm_cookieconsent"] a[href*="configure"], a[href*="configure/scm_cookieconsent"], a[href*="configure=scm_cookieconsent"]').first();
  await cfg.waitFor({ state: 'attached', timeout: 30_000 });
  await page.goto(await cfg.getAttribute('href'));
  await page.locator('.scm-form, .scm-tabs, a[href*="scm_tab="]').first().waitFor();
  return { page, configureUrl: page.url() };
}

/** Register a customer through the storefront form (optionally ticking the newsletter box). Leaves the customer logged in. */
async function registerCustomer(page, { email, password = 'e2e-Passw0rd-Strong!42', newsletter = false } = {}) {
  await go(page, '/registration');
  const f = page.locator('#customer-form');
  await f.locator('input[name="id_gender"]').first().check();
  await f.locator('input[name="firstname"]').fill('Anna');
  await f.locator('input[name="lastname"]').fill('Konto');
  await f.locator('input[name="email"]').fill(email);
  await f.locator('input[name="password"]').fill(password);
  if (newsletter) { await f.locator('input[name="newsletter"]').check(); }
  await f.locator('input[name="customer_privacy"]').check();
  if (await f.locator('input[name="psgdpr"]').count()) { await f.locator('input[name="psgdpr"]').check(); }
  await f.locator('footer button[type="submit"]').click();
  await page.waitForURL((u) => !/registration|create_account/.test(u.href));
}

/**
 * Snapshot rows (SELECT id-column, ...) before an arrangement and return a function that restores them.
 * `table` and `idColumn` are fixed strings of the caller; `columns` are updated back by id.
 */
function snapshotRows(table, idColumn, columns, where) {
  const rows = sql(`SELECT ${idColumn}, ${columns.join(', ')} FROM ${table} WHERE ${where}`);
  return () => rows.forEach(([id, ...values]) => {
    const set = columns.map((c, i) => `${c}='${esc(values[i])}'`).join(', ');
    sql(`UPDATE ${table} SET ${set} WHERE ${idColumn}=${Number(id)}`);
  });
}

/**
 * Guest journey with the bank-wire payment module (the order awaits payment); returns the confirmation URL and the order.
 * `emailPrefix` only labels the throwaway guest address (…@example.test). Options: `voucherCode` is applied in the cart,
 * `phone` is typed into the address form.
 */
async function placeBankWireOrder(page, emailPrefix = 'e2e-order', { voucherCode = '', phone = '' } = {}) {
  await addToCart(page, 1);
  if (voucherCode) { await applyVoucherInCart(page, voucherCode); }
  return checkoutBankWireOrder(page, emailPrefix, { phone });
}

/**
 * From a cart that already holds the product to the order confirmation page: guest, Poland, "My carrier", bank wire.
 * `beforePlacing` runs right before "Place order" (a test uses it to change the stored consent choice at that moment).
 */
async function checkoutBankWireOrder(page, emailPrefix = 'e2e-order', { phone = '', beforePlacing = null } = {}) {
  await page.goto('/cart?action=show');
  await page.locator('.cart-detailed-actions a.btn-primary, .checkout a.btn-primary').first().click();
  await page.waitForURL(/order/);
  await fillGuest(page, `${emailPrefix}-${Date.now()}@example.test`);
  await page.locator('#delivery-address').waitFor({ state: 'visible' });
  await fillAddress(page, { phone });
  await page.locator('#checkout-delivery-step.-current').waitFor();
  await chooseCarrier(page, 'My carrier');
  await page.locator('input[name="payment-option"][data-module-name="ps_wirepayment"]').check();
  await page.locator('input[id="conditions_to_approve[terms-and-conditions]"]').check();
  // The page data island and the page's own tag requests come at the end of the document; let them finish before the callback
  // reads SCM_EC or marks the request log.
  if (beforePlacing) { await page.waitForLoadState('networkidle'); await beforePlacing(); }
  await page.locator('#payment-confirmation button[type="submit"]:not([disabled]):not(.disabled)').click();
  await page.waitForURL(/order-confirmation/);
  const [row] = sql('SELECT id_order, reference, current_state FROM ps_orders ORDER BY id_order DESC LIMIT 1');
  return { confirmationUrl: page.url(), idOrder: Number(row[0]), reference: row[1], state: Number(row[2]) };
}

/** A visitor makes the banner choice ('accept' or 'reject') on a product page, then adds the product to the cart. */
async function addToCartAfterChoice(page, choice, productId = 1) {
  await goRaw(page, `/index.php?id_product=${productId}&controller=product`);
  await page.locator(choice === 'accept' ? '#scm-btn-accept-all' : '#scm-btn-reject-all').click();
  await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
  const button = page.locator('button[data-button-action="add-to-cart"]');
  await expect(button).toBeEnabled();
  await button.click();
  await page.locator('#blockcart-modal').waitFor({ state: 'visible' });
}

/** The order is paid the way a payment module records it: a history row with the shop's paid state, then current_state. */
function markOrderPaid(idOrder) {
  const paid = Number(configValue('PS_OS_PAYMENT'));
  sql(`INSERT INTO ps_order_history (id_employee, id_order, id_order_state, date_add) VALUES (0, ${Number(idOrder)}, ${paid}, NOW())`);
  sql(`UPDATE ps_orders SET current_state=${paid} WHERE id_order=${Number(idOrder)}`);
}

/**
 * Write a configuration row, creating it when the installed module does not know the key (red phase of a new setting:
 * the shop then behaves as if the setting were off, so a guard test can still run against the old code).
 */
function setConfigRow(name, value) {
  if (configValue(name) === null) {
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${esc(name)}', '${esc(value)}', NOW(), NOW())`);
    return;
  }
  sql(`UPDATE ps_configuration SET value='${esc(value)}', date_upd=NOW() WHERE name='${esc(name)}'`);
}

/** Put a configuration row back to the value `configValue` returned before the test: restored when it existed, deleted when it did not. */
function restoreConfigRow(name, original) {
  if (original === null) {
    sql(`DELETE FROM ps_configuration WHERE name='${esc(name)}'`);
    return;
  }
  sql(`UPDATE ps_configuration SET value='${esc(original)}', date_upd=NOW() WHERE name='${esc(name)}'`);
}

/** Forget every rate-limit row of the consent record endpoint (the limiter is per client and per minute). */
function clearConsentRateLimits() {
  sql('DELETE FROM ps_scm_cookie_rate');
}

/** Forget every stored consent record. */
function clearConsentRecords() {
  sql('DELETE FROM ps_scm_cookie_consent_record');
}

module.exports = { adminPath, headVersion, expectedPurchaseValue, markOrderPaid, checkoutBankWireOrder, addToCartAfterChoice, createFreeShippingVoucher, applyVoucherInCart, setConfigRow, restoreConfigRow, clearConsentRateLimits, clearConsentRecords, placeBankWireOrder, test, expect, stack, sql, setMode, go, dismissBanner, esc, createVoucher, addToCart, fillGuest, fillAddress, fillAddressFields, chooseCarrier, CATEGORY, chooseConsent, goRaw, setClarity, configValue, payloadOf, openAdminConfig, registerCustomer, snapshotRows };
