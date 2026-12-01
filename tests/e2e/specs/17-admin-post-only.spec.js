// OpenSpec change fix-ps9-admin-token, spec admin-request-protection, requirement "Module state changes require POST and a valid
// token" (design D7, review finding H1). Scenario names are the spec scenario names where one exists.
//
// Every handler that changes stored data is attacked three ways with a request a victim's browser could be made to send:
//   - GET with a wrong token (the H1 link),
//   - GET with a VALID page token (a GET must never change data, whatever its token),
//   - POST with a wrong token (the module's own check, on 9.x and on 8.x).
// The data is read back through SQL and must be unchanged. Where the module answers, the answer must be the token error; on 8.1
// the core may refuse a wrong URL token first with its "Invalid security token" page, which is as good.
//
// A control per handler proves the payload is a valid one (otherwise "nothing changed" could be an input-validation reject):
// a form handler is saved once through its own form with the page token; the link handlers (category buttons) are driven through
// the page ("Category delete link replaced by a form").
//
// Assumptions recorded here because the contracts do not spell them out:
//  - the token error is "Nieprawidłowy token" (module) or "Invalid security token" (8.1 core);
//  - the consent-records handlers (retention save, delete) already needed POST and scm_records_token; a GET with a valid token
//    is only checked to change nothing (no error text is required from them);
//  - the category buttons keep their visible labels; the active toggle keeps `.scm-active-toggle`, the delete button `.btn-danger`;
//  - the add-category form is #scm-add-category-form and carries cat_name_<id_lang>.
const {
  test, expect, sql, esc, adminPath, openAdminConfig, configValue, setConfigRow, restoreConfigRow,
} = require('./helpers');
const { formSnapshot, postForm, actionWithToken } = require('./admin-form');

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 120_000));

const WRONG_TOKEN = 'wrongtoken0000';
const TOKEN_REFUSED = /Nieprawidłowy token|Invalid security token/;
const FIXTURE_NAME = 'E2E token fixture';
const ADDED_NAME = 'E2E token added';
const CONSENT_ID = 'e2e0e2e0e2e0e2e0e2e0e2e0e2e0e2e0';
const CATEGORY_TABLE = 'ps_scm_cookie_categories';
const CATEGORY_LANG_TABLE = 'ps_scm_cookie_categories_lang';
const RECORD_TABLE = 'ps_scm_cookie_consent_record';
const RESTORED_KEYS = [
  'SCM_COOKIE_EXPIRY_DAYS', 'SCM_COOKIE_PRIVACY_URL', 'SCM_COOKIE_COLOR_PRIMARY', 'SCM_COOKIE_GTM_ID', 'SCM_COOKIE_GCM_WAIT_MS',
  'SCM_COOKIE_VALUE_BASIS', 'SCM_COOKIE_CONSENT_RETENTION_MONTHS',
];
const savedConfig = {};
const BACKUP_SUFFIX = '_e2e_token_backup';

let admin;
let configureUrl;

/* ---------- data helpers ---------- */

const categoriesState = () => {
  const own = sql(`SELECT IFNULL(GROUP_CONCAT(CONCAT_WS('|', id_category, name, active, is_required, position) ORDER BY id_category SEPARATOR ';'), '-') FROM ${CATEGORY_TABLE}`);
  const lang = sql(`SELECT IFNULL(GROUP_CONCAT(CONCAT_WS('|', id_category, id_lang, name) ORDER BY id_category, id_lang SEPARATOR ';'), '-') FROM ${CATEGORY_LANG_TABLE}`);
  return `${own[0][0]} # ${lang[0][0]}`;
};

const fixtureId = () => {
  const rows = sql(`SELECT id_category FROM ${CATEGORY_TABLE} WHERE name='${esc(FIXTURE_NAME)}' LIMIT 1`);
  return rows.length ? Number(rows[0][0]) : null;
};

const fixtureActive = () => sql(`SELECT active FROM ${CATEGORY_TABLE} WHERE name='${esc(FIXTURE_NAME)}'`).map((r) => r[0]).join(',');

function deleteCategoriesNamed(name) {
  sql(`DELETE l FROM ${CATEGORY_LANG_TABLE} l JOIN ${CATEGORY_TABLE} c ON c.id_category=l.id_category WHERE c.name='${esc(name)}'`);
  sql(`DELETE FROM ${CATEGORY_TABLE} WHERE name='${esc(name)}'`);
}

/** One optional, active category of our own, with a row per language. */
function createFixtureCategory({ active }) {
  deleteCategoriesNamed(FIXTURE_NAME);
  sql(`INSERT INTO ${CATEGORY_TABLE} (name, description, cookie_names, is_required, gtm_event, position, active, date_add, date_upd) VALUES ('${esc(FIXTURE_NAME)}', '', '', 0, '', 90, ${active ? 1 : 0}, NOW(), NOW())`);
  sql(`INSERT INTO ${CATEGORY_LANG_TABLE} (id_category, id_lang, name, description) SELECT c.id_category, l.id_lang, '${esc(FIXTURE_NAME)}', '' FROM ${CATEGORY_TABLE} c JOIN ps_lang l WHERE c.name='${esc(FIXTURE_NAME)}'`);
}

function backUpCategories() {
  dropCategoryBackup();
  sql(`CREATE TABLE ${CATEGORY_TABLE}${BACKUP_SUFFIX} AS SELECT * FROM ${CATEGORY_TABLE}`);
  sql(`CREATE TABLE ${CATEGORY_LANG_TABLE}${BACKUP_SUFFIX} AS SELECT * FROM ${CATEGORY_LANG_TABLE}`);
}

/** The categories exactly as they were before the spec (the attacks and the buttons add, remove and switch rows). */
function restoreCategories() {
  sql(`DELETE FROM ${CATEGORY_LANG_TABLE}`);
  sql(`DELETE FROM ${CATEGORY_TABLE}`);
  sql(`INSERT INTO ${CATEGORY_TABLE} SELECT * FROM ${CATEGORY_TABLE}${BACKUP_SUFFIX}`);
  sql(`INSERT INTO ${CATEGORY_LANG_TABLE} SELECT * FROM ${CATEGORY_LANG_TABLE}${BACKUP_SUFFIX}`);
}

function dropCategoryBackup() {
  sql(`DROP TABLE IF EXISTS ${CATEGORY_TABLE}${BACKUP_SUFFIX}`);
  sql(`DROP TABLE IF EXISTS ${CATEGORY_LANG_TABLE}${BACKUP_SUFFIX}`);
}

/** The default categories back, then the last optional one removed, so a reseed has something to add. */
function removeOneDefaultCategory() {
  restoreCategories();
  const [[idOfLastDefault]] = sql(`SELECT id_category FROM ${CATEGORY_TABLE} WHERE is_required=0 ORDER BY position DESC, id_category DESC LIMIT 1`);
  sql(`DELETE FROM ${CATEGORY_LANG_TABLE} WHERE id_category=${Number(idOfLastDefault)}`);
  sql(`DELETE FROM ${CATEGORY_TABLE} WHERE id_category=${Number(idOfLastDefault)}`);
}

const recordCount = () => Number(sql(`SELECT COUNT(*) FROM ${RECORD_TABLE} WHERE consent_id='${CONSENT_ID}'`)[0][0]);

function createConsentRecord() {
  sql(`DELETE FROM ${RECORD_TABLE} WHERE consent_id='${CONSENT_ID}'`);
  sql(`INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version) VALUES (1, '${CONSENT_ID}', NOW(), 'save_selection', '3,4', 'e2e0e2e0e2e0e2e0')`);
}

/* ---------- request helpers ---------- */

const pageTokenOf = (action) => {
  const url = new URL(action);
  return url.searchParams.get('token') || url.searchParams.get('_token');
};

/** The pairs of a form with `field` set to `value`, plus its submit button. */
function pairsWith(snapshot, field, value) {
  const pairs = snapshot.pairs.filter(([name]) => name !== field);
  pairs.push([field, value]);
  if (snapshot.submitName) { pairs.push([snapshot.submitName, '1']); }
  return pairs;
}

/** The same pairs with the module's own records token replaced (the records forms carry it in a hidden field). */
const withWrongRecordsToken = (pairs) => pairs.map(([name, value]) => [name, name === 'scm_records_token' ? WRONG_TOKEN : value]);

function getUrl(action, token, pairs) {
  const url = new URL(token === null ? action : actionWithToken({ action }, token));
  pairs.forEach(([name, value]) => url.searchParams.append(name, value));
  return url.toString();
}

const getWithToken = (action, token, pairs) => admin.request.get(getUrl(action, token, pairs), { failOnStatusCode: false });

function postWithToken(action, token, pairs) {
  return admin.request.post(actionWithToken({ action }, token), {
    data: new URLSearchParams(pairs).toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    failOnStatusCode: false,
  });
}

async function categoriesAction() {
  await admin.goto(`${configureUrl}&scm_tab=categories`);
  return (await formSnapshot(admin, 'cat_cookie_names')).action;
}

async function snapshotOnTab(tab, field) {
  await admin.goto(`${configureUrl}&scm_tab=${tab}`);
  const snapshot = await formSnapshot(admin, field);
  expect(snapshot.submitName, `the ${tab} form has a submit button`).toBeTruthy();
  return snapshot;
}

const firstFieldNamed = async (tab, pattern) => {
  await admin.goto(`${configureUrl}&scm_tab=${tab}`);
  return admin.locator('input[name], textarea[name]').evaluateAll((els, source) => {
    const re = new RegExp(source);
    const hit = els.find((el) => re.test(el.name));
    return hit ? hit.name : null;
  }, pattern.source);
};

/* ---------- the attack matrix ---------- */

/**
 * The three hand-made requests against one handler. `getRequest` says what a request carries: `{ action, pairs }` where `action`
 * holds the valid page token. `getShowsError: false` is for the consent-records handlers, which already ignore a GET silently.
 */
function attacksOn({ describe, arrange, request, read, getShowsError = true }) {
  test.describe(describe, () => {
    test.beforeEach(arrange);

    test('GET with a wrong token changes nothing', async () => {
      const { action, pairs } = await request();
      const before = read();

      const response = await getWithToken(action, WRONG_TOKEN, pairs);

      expect(read(), 'the stored data is unchanged').toEqual(before);
      if (getShowsError) { expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED); }
    });

    test('GET with a valid token changes nothing', async () => {
      const { action, pairs } = await request();
      const before = read();

      const response = await getWithToken(action, pageTokenOf(action), pairs);

      expect(read(), 'a GET never changes data').toEqual(before);
      if (getShowsError) { expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED); }
    });

    test('POST with a wrong token changes nothing', async () => {
      const { action, pairs } = await request();
      const before = read();

      const response = await postWithToken(action, WRONG_TOKEN, withWrongRecordsToken(pairs));

      expect(read(), 'the stored data is unchanged').toEqual(before);
      expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED);
    });
  });
}

/** A form handler: its stored value is `read()`; the control saves `value` through the form and expects `read()` to equal `value`. */
function formHandler({ name, tab, field, value, read, arrange = () => {}, getShowsError = true }) {
  const request = async () => {
    const snapshot = await snapshotOnTab(tab, field);
    return { action: snapshot.action, pairs: pairsWith(snapshot, field, value), snapshot };
  };

  test.describe(`${name}: control`, () => {
    test.beforeEach(arrange);
    test('the form saves with the page token', async () => {
      const { snapshot } = await request();
      const response = await postForm(admin, snapshot, field, value);
      expect(response.status()).toBeLessThan(400);
      expect(read(), 'the page token is accepted').toEqual(value);
    });
  });
  attacksOn({ describe: name, arrange, request, read, getShowsError });
}

test.beforeAll(async ({ browser }) => {
  RESTORED_KEYS.forEach((key) => { savedConfig[key] = configValue(key); });
  backUpCategories();
  setConfigRow('SCM_COOKIE_PRIVACY_URL', '/privacy-policy');
  ({ page: admin, configureUrl } = await openAdminConfig(browser));
  admin.on('dialog', (dialog) => dialog.accept());
});

test.afterAll(async () => {
  RESTORED_KEYS.forEach((key) => restoreConfigRow(key, savedConfig[key]));
  deleteCategoriesNamed(FIXTURE_NAME);
  deleteCategoriesNamed(ADDED_NAME);
  restoreCategories();
  dropCategoryBackup();
  sql(`DELETE FROM ${RECORD_TABLE} WHERE consent_id='${CONSENT_ID}'`);
  await admin.close();
});

/* ---------- configuration forms ---------- */

formHandler({
  name: 'Settings save',
  tab: 'settings',
  field: 'SCM_COOKIE_EXPIRY_DAYS',
  value: '123',
  arrange: () => { setConfigRow('SCM_COOKIE_EXPIRY_DAYS', '180'); },
  read: () => configValue('SCM_COOKIE_EXPIRY_DAYS'),
});

formHandler({
  name: 'Appearance save',
  tab: 'appearance',
  field: 'SCM_COOKIE_COLOR_PRIMARY',
  value: '#123456',
  arrange: () => { setConfigRow('SCM_COOKIE_COLOR_PRIMARY', '#654321'); },
  read: () => configValue('SCM_COOKIE_COLOR_PRIMARY'),
});

formHandler({
  name: 'Integrations save',
  tab: 'integrations',
  field: 'SCM_COOKIE_GTM_ID',
  value: 'GTM-H1TEST',
  arrange: () => { setConfigRow('SCM_COOKIE_GTM_ID', ''); },
  read: () => configValue('SCM_COOKIE_GTM_ID'),
});

formHandler({
  name: 'Consent Mode save',
  tab: 'gcm',
  field: 'SCM_COOKIE_GCM_WAIT_MS',
  value: '777',
  arrange: () => { setConfigRow('SCM_COOKIE_GCM_WAIT_MS', '500'); },
  read: () => configValue('SCM_COOKIE_GCM_WAIT_MS'),
});

formHandler({
  name: 'Konwersje save',
  tab: 'conversions',
  field: 'SCM_COOKIE_VALUE_BASIS',
  value: 'net_products',
  arrange: () => { setConfigRow('SCM_COOKIE_VALUE_BASIS', 'gross_total'); },
  read: () => configValue('SCM_COOKIE_VALUE_BASIS'),
});

const TEXT_FIELD = /^SCM_COOKIE_TXT_.+_\d+$/;
const textParts = (fieldName) => { const [, key, idLang] = fieldName.match(/^(SCM_COOKIE_TXT_.+)_(\d+)$/); return { key, idLang: Number(idLang) }; };
const textStored = (fieldName) => {
  const { key, idLang } = textParts(fieldName);
  const rows = sql(`SELECT IFNULL(cl.value, '') FROM ps_configuration c JOIN ps_configuration_lang cl ON cl.id_configuration=c.id_configuration WHERE c.name='${esc(key)}' AND cl.id_lang=${idLang}`);
  return rows.length ? rows[0][0] : null;
};
const setTextStored = (fieldName, value) => {
  const { key, idLang } = textParts(fieldName);
  sql(`UPDATE ps_configuration_lang cl JOIN ps_configuration c ON c.id_configuration=cl.id_configuration SET cl.value='${esc(value)}' WHERE c.name='${esc(key)}' AND cl.id_lang=${idLang}`);
};

test.describe('Texts save', () => {
  let fieldName;
  let original;
  test.beforeAll(async () => {
    fieldName = await firstFieldNamed('texts', TEXT_FIELD);
    expect(fieldName, 'the texts tab has a text field').not.toBeNull();
    original = textStored(fieldName) || '';
  });
  test.afterAll(() => { setTextStored(fieldName, original); });
  test.beforeEach(() => { setTextStored(fieldName, original); });
  test('control: the form saves with the page token', async () => {
    const snapshot = await snapshotOnTab('texts', fieldName);
    const response = await postForm(admin, snapshot, fieldName, 'E2E control text');
    expect(response.status()).toBeLessThan(400);
    expect(textStored(fieldName)).toBe('E2E control text');
  });
  attacksOn({
    describe: 'Texts save: attacks',
    arrange: () => {},
    request: async () => {
      const snapshot = await snapshotOnTab('texts', fieldName);
      return { action: snapshot.action, pairs: [[fieldName, 'E2E attacker text'], [snapshot.submitName, '1']] };
    },
    read: () => textStored(fieldName),
  });
});

/* ---------- the H1 link, exactly as reproduced ---------- */

test.describe('Link with a wrong token on PrestaShop 9', () => {
  test.beforeEach(() => { setConfigRow('SCM_COOKIE_GTM_ID', ''); });

  test('the H1 link does not store the GTM id', async () => {
    const port = process.env.SCM_E2E_PORT || '8088';
    const link = `http://localhost:${port}${adminPath()}index.php?controller=AdminModules&configure=scm_cookieconsent&token=${WRONG_TOKEN}&submitScmIntegrations=1&SCM_COOKIE_GTM_ID=GTM-H1TEST`;

    const response = await admin.request.get(link, { failOnStatusCode: false });

    expect(configValue('SCM_COOKIE_GTM_ID'), 'the stored GTM id is unchanged').toBe('');
    expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED);
  });
});

/* ---------- categories ---------- */

const ADD_FIELD = /^cat_name_\d+$/;

test.describe('Add category', () => {
  let fieldName;
  const addedRows = () => sql(`SELECT COUNT(*) FROM ${CATEGORY_TABLE} WHERE name='${esc(ADDED_NAME)}'`)[0][0];
  test.beforeAll(async () => { fieldName = await firstFieldNamed('categories', ADD_FIELD); expect(fieldName, 'the add form has a name field').not.toBeNull(); });
  test.afterEach(() => { deleteCategoriesNamed(ADDED_NAME); });

  test('control: the form adds a category with the page token', async () => {
    const snapshot = await snapshotOnTab('categories', fieldName);
    const response = await postForm(admin, snapshot, fieldName, ADDED_NAME);
    expect(response.status()).toBeLessThan(400);
    expect(addedRows()).toBe('1');
  });
  attacksOn({
    describe: 'Add category: attacks',
    arrange: () => { deleteCategoriesNamed(ADDED_NAME); },
    request: async () => {
      const snapshot = await snapshotOnTab('categories', fieldName);
      return { action: snapshot.action, pairs: pairsWith(snapshot, fieldName, ADDED_NAME) };
    },
    read: addedRows,
  });
});

test.describe('Edit category', () => {
  let fieldName;
  const nameOfCategory = (id) => sql(`SELECT name FROM ${CATEGORY_TABLE} WHERE id_category=${id}`)[0][0];
  const editSnapshot = async () => {
    await admin.goto(`${configureUrl}&scm_tab=categories&scm_edit_category=${fixtureId()}`);
    return formSnapshot(admin, fieldName);
  };
  test.beforeAll(async () => { fieldName = await firstFieldNamed('categories', ADD_FIELD); });
  test.beforeEach(() => { createFixtureCategory({ active: true }); });

  test('control: the edit form saves with the page token', async () => {
    const id = fixtureId();
    const snapshot = await editSnapshot();
    expect(snapshot.pairs.some(([name]) => name === 'id_category'), 'control: the form edits the fixture').toBe(true);
    const response = await postForm(admin, snapshot, fieldName, 'E2E renamed');
    expect(response.status()).toBeLessThan(400);
    expect(nameOfCategory(id)).toBe('E2E renamed');
  });
  attacksOn({
    describe: 'Edit category: attacks',
    arrange: () => { createFixtureCategory({ active: true }); },
    request: async () => {
      const snapshot = await editSnapshot();
      return { action: snapshot.action, pairs: pairsWith(snapshot, fieldName, 'E2E renamed by attacker') };
    },
    read: categoriesState,
  });
});

/** The link handlers: what the category buttons send today, as parameters on the module URL. */
function linkHandler({ name, arrange, parameters }) {
  attacksOn({
    describe: name,
    arrange,
    request: async () => ({ action: await categoriesAction(), pairs: parameters() }),
    read: categoriesState,
  });
}

linkHandler({
  name: 'Category delete',
  arrange: () => { createFixtureCategory({ active: true }); },
  parameters: () => [['scm_tab', 'categories'], ['scm_delete_category', String(fixtureId())]],
});

linkHandler({
  name: 'Category active toggle',
  arrange: () => { createFixtureCategory({ active: true }); },
  parameters: () => [['scm_tab', 'categories'], ['scm_toggle_active', String(fixtureId())]],
});

linkHandler({
  name: 'Reseed of default categories',
  arrange: () => { removeOneDefaultCategory(); createFixtureCategory({ active: true }); },
  parameters: () => [['scm_tab', 'categories'], ['scm_reseed_defaults', '1']],
});

linkHandler({
  name: 'Bulk enable',
  arrange: () => { createFixtureCategory({ active: false }); },
  parameters: () => [['scm_tab', 'categories'], ['scm_bulk_enable', '1']],
});

linkHandler({
  name: 'Bulk disable',
  arrange: () => { createFixtureCategory({ active: true }); },
  parameters: () => [['scm_tab', 'categories'], ['scm_bulk_disable', '1']],
});

/* ---------- the category buttons still work ---------- */

test.describe('Category delete link replaced by a form', () => {
  test.beforeEach(async () => { admin.removeAllListeners('dialog'); admin.on('dialog', (dialog) => dialog.accept()); });

  const openCategories = () => admin.goto(`${configureUrl}&scm_tab=categories`);
  const clickAndWait = async (locator) => { await Promise.all([admin.waitForNavigation({ waitUntil: 'load' }), locator.click()]); };
  const toolbarButton = (label) => admin.locator('a, button').filter({ hasText: label }).first();
  const fixtureRow = () => admin.locator('tr', { hasText: FIXTURE_NAME });

  test('Bulk enable works through the page', async () => {
    createFixtureCategory({ active: false });
    await openCategories();

    await clickAndWait(toolbarButton(/^\s*Włącz wszystkie/));

    await expect(admin.locator('.alert-success, .module_confirmation').first()).toBeVisible();
    expect(fixtureActive()).toBe('1');
  });

  test('Bulk disable works through the page', async () => {
    createFixtureCategory({ active: true });
    await openCategories();

    await clickAndWait(toolbarButton(/^\s*Wyłącz wszystkie/));

    await expect(admin.locator('.alert-success, .module_confirmation').first()).toBeVisible();
    expect(fixtureActive()).toBe('0');
  });

  test('Reseed works through the page', async () => {
    removeOneDefaultCategory();
    createFixtureCategory({ active: true });
    const before = Number(sql(`SELECT COUNT(*) FROM ${CATEGORY_TABLE}`)[0][0]);
    await openCategories();

    await clickAndWait(toolbarButton(/^\s*Załaduj typowe cookies/));

    await expect(admin.locator('.alert-success, .module_confirmation').first()).toBeVisible();
    expect(Number(sql(`SELECT COUNT(*) FROM ${CATEGORY_TABLE}`)[0][0]), 'the missing default category is back').toBe(before + 1);
  });

  test('Active toggle works through the page', async () => {
    createFixtureCategory({ active: true });
    await openCategories();

    await clickAndWait(fixtureRow().locator('.scm-active-toggle'));

    expect(fixtureActive()).toBe('0');
    await expect(admin.locator('.alert-danger, .module_error')).toHaveCount(0);
  });

  test('Delete works through the page, after the confirm dialog', async () => {
    createFixtureCategory({ active: true });
    await openCategories();
    const confirmations = [];
    admin.removeAllListeners('dialog');
    admin.on('dialog', (dialog) => { confirmations.push(dialog.type()); dialog.accept(); });

    await clickAndWait(fixtureRow().locator('.btn-danger'));

    expect(confirmations, 'the confirm dialog was shown').toEqual(['confirm']);
    expect(fixtureId(), 'the category is gone').toBeNull();
  });
});

/* ---------- consent records ---------- */

formHandler({
  name: 'Consent records retention',
  tab: 'records',
  field: 'SCM_COOKIE_CONSENT_RETENTION_MONTHS',
  value: '30',
  arrange: () => { setConfigRow('SCM_COOKIE_CONSENT_RETENTION_MONTHS', '24'); },
  read: () => configValue('SCM_COOKIE_CONSENT_RETENTION_MONTHS'),
  getShowsError: false,
});

test.describe('Consent records delete', () => {
  const request = async () => {
    const snapshot = await snapshotOnTab('records', 'scm_record_delete_id');
    return { action: snapshot.action, pairs: pairsWith(snapshot, 'scm_record_delete_id', CONSENT_ID), snapshot };
  };

  test('control: the delete form removes the record with the page token', async () => {
    createConsentRecord();
    const { snapshot } = await request();
    const response = await postForm(admin, snapshot, 'scm_record_delete_id', CONSENT_ID);
    expect(response.status()).toBeLessThan(400);
    expect(recordCount()).toBe(0);
  });
  attacksOn({
    describe: 'Consent records delete: attacks',
    arrange: createConsentRecord,
    request,
    read: recordCount,
    getShowsError: false,
  });
});
