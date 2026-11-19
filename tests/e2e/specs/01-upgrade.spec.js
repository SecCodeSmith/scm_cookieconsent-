// Task 6.1 - the upgrade chain on a real shop. Each release is installed from its own commit, so the test no
// longer depends on what HEAD is: 1.7.0 (b7ce1d8) -> 1.8.0 (f6c76f3) -> 1.9.0 (38f83ce) -> 2.0.0 (HEAD, committed code only).
const { test, expect, stack, sql, configValue } = require('./helpers');

test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);

const RELEASE_1_7_0 = 'b7ce1d8';
const RELEASE_1_8_0 = 'f6c76f3';
const RELEASE_1_9_0 = '38f83ce';
const HOOKS_1_8_0 = ['actionAuthentication', 'actionCustomerAccountAdd'];
const HOOK_1_9_0 = 'actionNewsletterRegistrationAfter';

function version() {
  const rows = sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'");
  return rows.length ? rows[0][0] : null;
}

function hooks() {
  return sql(
    "SELECT h.name FROM ps_hook_module hm JOIN ps_module m ON m.id_module=hm.id_module " +
    "JOIN ps_hook h ON h.id_hook=hm.id_hook WHERE m.name='scm_cookieconsent'"
  ).map((r) => r[0]);
}

/** Every consent category row, its texts and every Consent Mode / banner text configuration row. */
function consentSettingsDump() {
  return {
    categories: sql('SELECT * FROM ps_scm_cookie_categories ORDER BY id_category'),
    categoryTexts: sql('SELECT * FROM ps_scm_cookie_categories_lang ORDER BY id_category, id_lang'),
    configuration: sql(
      "SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\\_COOKIE\\_GCM\\_%' OR name LIKE 'SCM\\_COOKIE\\_TXT\\_%' ORDER BY name"
    ),
  };
}

let dumpBefore1_9_0;

test.afterAll(() => {
  // leave the module installed at the committed version for the other specs
  stack('reset', 'HEAD');
});

test('fresh install of 1.7.0 has none of the later hooks', () => {
  stack('uninstall');
  expect(version()).toBeNull();
  stack('sync', RELEASE_1_7_0);
  stack('install');
  expect(version()).toBe('1.7.0');
  const h = hooks();
  expect(h.length).toBeGreaterThan(0);
  [...HOOKS_1_8_0, HOOK_1_9_0].forEach((name) => expect(h).not.toContain(name));
});

test('upgrade to 1.8.0 registers actionAuthentication and actionCustomerAccountAdd', () => {
  stack('sync', RELEASE_1_8_0);
  stack('upgrade');
  expect(version()).toBe('1.8.0');
  const h = hooks();
  HOOKS_1_8_0.forEach((name) => expect(h).toContain(name));
  expect(h).toContain('displayFooter');
  expect(h).not.toContain(HOOK_1_9_0);
  expect(configValue('SCM_COOKIE_CLARITY_ID')).toBeNull();
});

test('upgrade to 1.9.0 registers actionNewsletterRegistrationAfter and creates SCM_COOKIE_CLARITY_ID', () => {
  dumpBefore1_9_0 = consentSettingsDump();
  expect(dumpBefore1_9_0.categories.length).toBeGreaterThan(0);
  expect(dumpBefore1_9_0.configuration.length).toBeGreaterThan(0);

  stack('sync', RELEASE_1_9_0);
  stack('upgrade');
  expect(version()).toBe('1.9.0');
  const h = hooks();
  expect(h).toContain(HOOK_1_9_0);
  HOOKS_1_8_0.forEach((name) => expect(h).toContain(name));
  expect(['', 'NULL'], 'row exists and is empty').toContain(configValue('SCM_COOKIE_CLARITY_ID'));
});

test('Upgrade from 1.8.0: consent categories, texts and Consent Mode settings are identical', () => {
  expect(dumpBefore1_9_0, 'the 1.9.0 upgrade test must run first').toBeDefined();
  expect(consentSettingsDump()).toEqual(dumpBefore1_9_0);
});

test('upgrade to 2.0.0 creates the purchase ledger, the emission start and the reviewed-states flag; consent settings unchanged', () => {
  expect(sql("SHOW TABLES LIKE 'ps_scm_cookie_purchase'")).toHaveLength(0);
  stack('sync', 'HEAD');
  stack('upgrade');
  expect(version()).toBe('2.0.0');
  expect(sql("SHOW TABLES LIKE 'ps_scm_cookie_purchase'")).toHaveLength(1);
  expect(configValue('SCM_COOKIE_EMIT_FROM')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  expect(configValue('SCM_COOKIE_PURCHASE_STATES')).toMatch(/^[1-9][0-9]*(,[1-9][0-9]*)*$/);
  expect(configValue('SCM_COOKIE_PURCHASE_STATES_SAVED')).toBe('0');
  expect(consentSettingsDump()).toEqual(dumpBefore1_9_0);
});
