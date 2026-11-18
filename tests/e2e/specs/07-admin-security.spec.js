// Back-office security of the module page (red-team findings Z2, Z3).
//  Z2: an employee who may only READ the module must not change settings or categories. PrestaShop 8.1 already refuses the
//      page for them, so getContent() is called directly (php/admin_request.php) to prove the module's own gate.
//  Z3: state changes are POST + token; a GET link never changes anything.
const { test, expect, sql, stack } = require('./helpers');

test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const ADMIN = '/admin-e2e/';
const ADMIN_EMAIL = 'e2e@example.com';
const PASSWORD = 'e2e-Passw0rd'; // the test employees reuse the admin's password hash
const PROFILE_TAB_READ_ONLY = 9101;    // READ on the Module Manager tab, every right on this module
const PROFILE_MODULE_READ_ONLY = 9102; // every right on the Module Manager tab, READ on this module
const EMPLOYEE_TAB_READ_ONLY = 9101;
const EMPLOYEE_MODULE_READ_ONLY = 9102;

const q = (name) => sql(`SELECT value FROM ps_configuration WHERE name='${name}'`)[0]?.[0] ?? '';

function seedEmployee(idProfile, idEmployee, email, roles) {
  const roleList = roles.map((r) => `'${r}'`).join(',');
  sql(
    `DELETE FROM ps_access WHERE id_profile=${idProfile};` +
    `DELETE FROM ps_module_access WHERE id_profile=${idProfile};` +
    `DELETE FROM ps_employee_shop WHERE id_employee=${idEmployee};` +
    `DELETE FROM ps_employee WHERE id_employee=${idEmployee};` +
    `DELETE FROM ps_profile_lang WHERE id_profile=${idProfile};` +
    `DELETE FROM ps_profile WHERE id_profile=${idProfile};` +
    `INSERT INTO ps_profile (id_profile) VALUES (${idProfile});` +
    `INSERT INTO ps_profile_lang (id_lang,id_profile,name) SELECT id_lang,${idProfile},'e2e-${idProfile}' FROM ps_lang;` +
    `INSERT INTO ps_access (id_profile,id_authorization_role) SELECT ${idProfile},id_authorization_role FROM ps_authorization_role WHERE slug IN (${roleList});` +
    `INSERT INTO ps_module_access (id_profile,id_authorization_role) SELECT ${idProfile},id_authorization_role FROM ps_authorization_role WHERE slug IN (${roleList}) AND slug LIKE 'ROLE_MOD_MODULE_SCM_COOKIECONSENT_%';` +
    `CREATE TEMPORARY TABLE e2e_emp SELECT * FROM ps_employee WHERE email='${ADMIN_EMAIL}';` +
    `UPDATE e2e_emp SET id_employee=${idEmployee}, email='${email}', id_profile=${idProfile};` +
    `INSERT INTO ps_employee SELECT * FROM e2e_emp;` +
    `INSERT INTO ps_employee_shop (id_employee,id_shop) SELECT ${idEmployee},id_shop FROM ps_employee_shop WHERE id_employee=(SELECT id_employee FROM ps_employee WHERE email='${ADMIN_EMAIL}');`
  );
}

function dropEmployee(idProfile, idEmployee) {
  sql(
    `DELETE FROM ps_access WHERE id_profile=${idProfile};` +
    `DELETE FROM ps_module_access WHERE id_profile=${idProfile};` +
    `DELETE FROM ps_employee_shop WHERE id_employee=${idEmployee};` +
    `DELETE FROM ps_employee WHERE id_employee=${idEmployee};` +
    `DELETE FROM ps_profile_lang WHERE id_profile=${idProfile};` +
    `DELETE FROM ps_profile WHERE id_profile=${idProfile};`
  );
}

const MODULE_ROLES = ['READ', 'UPDATE', 'CREATE', 'DELETE'].map((r) => `ROLE_MOD_MODULE_SCM_COOKIECONSENT_${r}`);
const BASE_ROLES = ['ROLE_MOD_TAB_ADMINDASHBOARD_READ', 'ROLE_MOD_TAB_ADMINMODULESSF_READ', 'ROLE_MOD_TAB_ADMINMODULESMANAGE_READ', 'ROLE_MOD_TAB_ADMINMODULES_READ'];

/** Log in as `email` in its own context and return the page opened on the module configuration. */
async function openConfigureAs(browser, email) {
  const context = await browser.newContext({ baseURL: 'http://localhost:' + (process.env.SCM_E2E_PORT || '8088'), viewport: { width: 1500, height: 1000 } });
  const page = await context.newPage();
  await page.goto(ADMIN);
  await page.locator('#email').fill(email);
  await page.locator('#passwd').fill(PASSWORD);
  await page.locator('#submit_login').click();
  await page.waitForURL(/token=|_token=|dashboard|\/improve\/|\/sell\//);
  const href = await page.locator('a[href*="/improve/modules/manage"]').first().getAttribute('href');
  await page.goto(href);
  // A read-only employee gets no "Configure" button, but the page itself is reachable by URL.
  const token = new URL(href, page.url()).searchParams.get('_token');
  await page.goto(`/admin-e2e/index.php/improve/modules/manage/action/configure/scm_cookieconsent?_token=${token}`);
  const risk = page.getByRole('link', { name: 'I understand the risk' }); // token is per URL: PrestaShop offers the signed one
  if (await risk.count()) { await risk.click(); }
  await page.locator('.scm-form, .scm-tabs, a[href*="scm_tab="]').first().waitFor();
  return { context, page, configureUrl: page.url() };
}

const withTab = (url, tab, extra = '') => `${url}${url.includes('?') ? '&' : '?'}scm_tab=${tab}${extra}`;

const SETTINGS_FORM = {
  SCM_COOKIE_COMPANY_NAME: 'ATTACK-NAME',
  SCM_COOKIE_COMPANY_ADDRESS: 'x',
  SCM_COOKIE_COMPANY_EMAIL: '',
  SCM_COOKIE_PRIVACY_URL: '/privacy-policy',
  SCM_COOKIE_EXPIRY_DAYS: '180',
  SCM_COOKIE_POSITION: 'bottom',
  submitScmSettings: '1',
};

let categoryId;
let adminId;
let companyNameBefore;

test.beforeAll(() => {
  adminId = sql(`SELECT id_employee FROM ps_employee WHERE email='${ADMIN_EMAIL}'`)[0][0];
  seedEmployee(PROFILE_TAB_READ_ONLY, EMPLOYEE_TAB_READ_ONLY, 'e2e-tab-read@example.com', [...BASE_ROLES, ...MODULE_ROLES]);
  categoryId = sql('SELECT id_category FROM ps_scm_cookie_categories WHERE is_required=0 ORDER BY id_category LIMIT 1')[0][0];
  seedEmployee(PROFILE_MODULE_READ_ONLY, EMPLOYEE_MODULE_READ_ONLY, 'e2e-mod-read@example.com',
    [...BASE_ROLES, ...['CREATE', 'UPDATE', 'DELETE'].map((r) => `ROLE_MOD_TAB_ADMINMODULESSF_${r}`), 'ROLE_MOD_MODULE_SCM_COOKIECONSENT_READ']);
  companyNameBefore = q('SCM_COOKIE_COMPANY_NAME');
  sql("UPDATE ps_configuration SET value='ORIGINAL-NAME' WHERE name='SCM_COOKIE_COMPANY_NAME'");
});

test.afterAll(() => {
  dropEmployee(PROFILE_TAB_READ_ONLY, EMPLOYEE_TAB_READ_ONLY);
  dropEmployee(PROFILE_MODULE_READ_ONLY, EMPLOYEE_MODULE_READ_ONLY);
  sql(`UPDATE ps_configuration SET value='${companyNameBefore}' WHERE name='SCM_COOKIE_COMPANY_NAME'`); // leave the shop as found
});

/** getContent() as employee `employee` with a crafted request; returns the facts printed by php/admin_request.php. */
function adminRequest(employee, request) {
  const out = stack('phpcheck', 'php/admin_request.php', JSON.stringify({ employee, category: categoryId, ...request }));
  return Object.fromEntries(out.split(/\r?\n/).filter((l) => l.includes('=')).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]));
}

for (const [label, employee] of [['READ only on the Module Manager tab', EMPLOYEE_TAB_READ_ONLY], ['READ only on the module', EMPLOYEE_MODULE_READ_ONLY]]) {
  test(`Z2: an employee with ${label} cannot save settings or touch categories`, () => {
    const settings = adminRequest(employee, { method: 'POST', post: { ...SETTINGS_FORM }, csrf: true });
    expect(settings.EXCEPTION, 'getContent() threw').toBe('');
    expect(settings.COMPANY_NAME).toBe('ORIGINAL-NAME');
    expect(settings.SAVED).toBe('0');
    expect(settings.DENIED).toBe('1');

    const activeBefore = adminRequest(employee, { method: 'GET' }).CATEGORY_ACTIVE;
    const toggled = adminRequest(employee, { method: 'POST', post: { submitScmToggleActive: String(categoryId), scm_toggle_active: String(categoryId) }, get: { scm_toggle_active: String(categoryId) }, csrf: true });
    expect(toggled.CATEGORY_ACTIVE).toBe(activeBefore);
    const deleted = adminRequest(employee, { method: 'GET', get: { scm_delete_category: String(categoryId) } });
    expect(deleted.CATEGORY_COUNT).toBe(adminRequest(employee, { method: 'GET' }).CATEGORY_COUNT);
    expect(deleted.DENIED).toBe('1');
  });
}

// N5: opening the page re-asserts the hook position (a write), so it only happens for an employee who may change settings.
test.describe('N5: the hook position is only re-asserted for an employee who may change settings', () => {
  const headerPosition = () => sql("SELECT hm.position FROM ps_hook_module hm JOIN ps_hook h ON h.id_hook=hm.id_hook JOIN ps_module m ON m.id_module=hm.id_module WHERE h.name='displayHeader' AND m.name='scm_cookieconsent'")[0][0];
  const putModuleAt = (position) => sql(`UPDATE ps_hook_module hm JOIN ps_hook h ON h.id_hook=hm.id_hook JOIN ps_module m ON m.id_module=hm.id_module SET hm.position=${position} WHERE h.name='displayHeader' AND m.name='scm_cookieconsent'`);
  test.afterEach(() => { putModuleAt(1); });

  for (const [label, employee] of [['READ only on the Module Manager tab', EMPLOYEE_TAB_READ_ONLY], ['READ only on the module', EMPLOYEE_MODULE_READ_ONLY]]) {
    test(`an employee with ${label} does not move the hook`, () => {
      putModuleAt(7);
      adminRequest(employee, { method: 'GET' });
      expect(headerPosition()).toBe('7');
    });
  }

  test('an employee with every right still gets the hook back to position 1', () => {
    putModuleAt(7);
    adminRequest(adminId, { method: 'GET' });
    expect(headerPosition()).toBe('1');
  });
});

test('Z2: an employee with every right on the module can still save settings', () => {
  const saved = adminRequest(adminId, { method: 'POST', post: { ...SETTINGS_FORM, SCM_COOKIE_COMPANY_NAME: 'ALLOWED-NAME' }, csrf: true });
  expect(saved.EXCEPTION).toBe('');
  expect(saved.COMPANY_NAME).toBe('ALLOWED-NAME');
  sql("UPDATE ps_configuration SET value='ORIGINAL-NAME' WHERE name='SCM_COOKIE_COMPANY_NAME'");
});

test.describe('Z3: GET never changes state, POST needs the token', () => {
  let page; let context; let configureUrl;

  test.beforeAll(async ({ browser }) => {
    ({ context, page, configureUrl } = await openConfigureAs(browser, ADMIN_EMAIL));
  });
  test.afterAll(async () => { await context.close(); });

  const categoryState = () => sql(`SELECT active, is_required FROM ps_scm_cookie_categories WHERE id_category=${categoryId}`)[0].join('/');
  const categoryCount = () => sql('SELECT COUNT(*) FROM ps_scm_cookie_categories')[0][0];

  test('GET toggle, delete, bulk and reseed links change nothing', async () => {
    const state = categoryState();
    const count = categoryCount();
    for (const extra of [`&scm_toggle_active=${categoryId}`, `&scm_delete_category=${categoryId}`, '&scm_bulk_disable=1', '&scm_bulk_enable=1', '&scm_reseed_defaults=1']) {
      await page.request.get(withTab(configureUrl, 'categories', extra));
    }
    expect(categoryState()).toBe(state);
    expect(categoryCount()).toBe(count);
  });

  test('POST without the form token changes nothing', async () => {
    const state = categoryState();
    await page.request.post(withTab(configureUrl, 'categories'), { form: { submitScmToggleActive: categoryId, scm_toggle_active: categoryId } });
    await page.request.post(withTab(configureUrl, 'settings'), { form: SETTINGS_FORM });
    expect(categoryState()).toBe(state);
    expect(q('SCM_COOKIE_COMPANY_NAME')).toBe('ORIGINAL-NAME');
  });

  // N7: the form token is bound to the back-office session (cookie session_id), on PrestaShop 8 and 9 alike.
  test('a form token taken from another login session of the same employee is refused', async ({ browser }) => {
    const other = await openConfigureAs(browser, ADMIN_EMAIL);
    try {
      await other.page.goto(withTab(other.configureUrl, 'categories'));
      const foreignToken = await other.page.locator('input[name="scm_csrf"]').first().inputValue();
      await page.goto(withTab(configureUrl, 'categories'));
      const ownToken = await page.locator('input[name="scm_csrf"]').first().inputValue();
      expect(foreignToken, 'two sessions must not share a form token').not.toBe(ownToken);

      const state = categoryState();
      await page.request.post(withTab(configureUrl, 'categories'), { form: { scm_csrf: foreignToken, submitScmToggleActive: categoryId, scm_toggle_active: categoryId } });
      expect(categoryState(), 'the foreign token changed nothing').toBe(state);
      await page.request.post(withTab(configureUrl, 'categories'), { form: { scm_csrf: ownToken, submitScmToggleActive: categoryId, scm_toggle_active: categoryId } });
      expect(categoryState(), 'the own token still works').not.toBe(state);
      await page.request.post(withTab(configureUrl, 'categories'), { form: { scm_csrf: ownToken, submitScmToggleActive: categoryId, scm_toggle_active: categoryId } });
      expect(categoryState()).toBe(state);
    } finally { await other.context.close(); }
  });

  test('the toggle button on the page (POST with token) still works', async () => {
    await page.goto(withTab(configureUrl, 'categories'));
    const before = categoryState();
    await page.locator(`form:has(input[name="scm_toggle_active"][value="${categoryId}"]) button`).first().click();
    await page.waitForLoadState('load');
    expect(categoryState()).not.toBe(before);
    await page.locator(`form:has(input[name="scm_toggle_active"][value="${categoryId}"]) button`).first().click();
    await page.waitForLoadState('load');
    expect(categoryState()).toBe(before);
  });
});

// Z4 / I2: the privacy policy URL is printed as an href on every page, so only http(s) URLs and site paths may be stored.
test.describe('Z4: privacy policy URL validation', () => {
  const REFUSED = [
    'javascript:alert(document.domain)',
    'JaVaScRiPt:alert(1)',
    '  javascript:alert(1)',
    'vbscript:msgbox(1)',
    'data:text/html,<script>alert(1)</script>',
    '//evil.example/policy',
    '/\\evil.example/policy',
    'https://',
    'https://exa mple.com/x',
    'ftp://example.com/policy',
  ];
  const ACCEPTED = ['https://example.com/privacy', 'http://example.com/privacy?lang=pl#section', '/polityka-prywatnosci', '/privacy?x=1#a'];

  const saveWith = (url) => adminRequest(adminId, { method: 'POST', post: { ...SETTINGS_FORM, SCM_COOKIE_PRIVACY_URL: url }, csrf: true });

  test.beforeEach(() => { sql("UPDATE ps_configuration SET value='/start' WHERE name='SCM_COOKIE_PRIVACY_URL'"); });
  test.afterAll(() => { sql("UPDATE ps_configuration SET value='' WHERE name='SCM_COOKIE_PRIVACY_URL'"); });

  for (const url of REFUSED) {
    test(`refuses ${JSON.stringify(url)}`, () => {
      const result = saveWith(url);
      expect(result.PRIVACY_URL).toBe('/start');
      expect(result.SAVED).toBe('0');
    });
  }

  for (const url of ACCEPTED) {
    test(`accepts ${JSON.stringify(url)}`, () => {
      const result = saveWith(url);
      expect(result.PRIVACY_URL).toBe(url);
      expect(result.SAVED).toBe('1');
    });
  }
});

test('Z3: a wrong token, or a valid token sent with GET, changes nothing', () => {
  const before = adminRequest(adminId, { method: 'GET' }).CATEGORY_ACTIVE;
  const form = { submitScmToggleActive: '1', scm_toggle_active: String(categoryId) };
  const wrong = adminRequest(adminId, { method: 'POST', post: { ...form, scm_csrf: 'wrong-token' } });
  expect(wrong.CATEGORY_ACTIVE).toBe(before);
  const viaGet = adminRequest(adminId, { method: 'GET', get: form, csrf: true });
  expect(viaGet.CATEGORY_ACTIVE).toBe(before);
});
