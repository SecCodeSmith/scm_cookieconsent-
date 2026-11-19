// Task 6.1 / consent-mode-basic 4.1 - the upgrade chain on a real shop. Each release is installed from its
// own commit, so the test does not depend on what HEAD is:
//   1.7.0 (b7ce1d8) -> 1.8.0 (f6c76f3) -> 1.9.0 as it runs on the live shop (a18be76, consent-mode-basic)
//   -> 2.0.0 (HEAD, committed code only).
// The friction / engagement / Clarity work was first numbered 1.9.0 on its own branch; a shop that already
// runs the live 1.9.0 never re-runs a 1.9.0 script, so its upgrade steps live in upgrade-2.0.0.php.
const { test, expect, stack, sql, configValue } = require('./helpers');

test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);

const RELEASE_1_7_0 = 'b7ce1d8';
const RELEASE_1_8_0 = 'f6c76f3';
const RELEASE_1_9_0 = 'a18be76';
const HOOKS_1_8_0 = ['actionAuthentication', 'actionCustomerAccountAdd'];
const HOOK_NEWSLETTER = 'actionNewsletterRegistrationAfter';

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

let dumpBefore2_0_0;

test.afterAll(() => {
  // leave the module installed at the committed version for the other specs
  stack('reset', 'HEAD');
});

test('fresh install of 1.7.0 has none of the later hooks and no footer-link key', () => {
  stack('uninstall');
  expect(version()).toBeNull();
  stack('sync', RELEASE_1_7_0);
  stack('install');
  expect(version()).toBe('1.7.0');
  const h = hooks();
  expect(h.length).toBeGreaterThan(0);
  [...HOOKS_1_8_0, HOOK_NEWSLETTER].forEach((name) => expect(h).not.toContain(name));
  expect(configValue('SCM_COOKIE_SHOW_FOOTER_LINK')).toBeNull();
});

test('upgrade to 1.8.0 registers actionAuthentication and actionCustomerAccountAdd', () => {
  stack('sync', RELEASE_1_8_0);
  stack('upgrade');
  expect(version()).toBe('1.8.0');
  const h = hooks();
  HOOKS_1_8_0.forEach((name) => expect(h).toContain(name));
  expect(h).toContain('displayFooter');
  expect(h).not.toContain(HOOK_NEWSLETTER);
  expect(configValue('SCM_COOKIE_CLARITY_ID')).toBeNull();
});

test('upgrade to the live 1.9.0 clamps a 730-day lifetime to 365 and seeds the footer link', () => {
  stack('sql', "UPDATE ps_configuration SET value='730' WHERE name='SCM_COOKIE_EXPIRY_DAYS'");
  expect(configValue('SCM_COOKIE_EXPIRY_DAYS')).toBe('730');
  stack('sync', RELEASE_1_9_0);
  stack('upgrade');
  expect(version()).toBe('1.9.0');
  const h = hooks();
  HOOKS_1_8_0.forEach((name) => expect(h).toContain(name));
  expect(h).toContain('displayFooter');
  expect(configValue('SCM_COOKIE_EXPIRY_DAYS')).toBe('365');
  expect(configValue('SCM_COOKIE_SHOW_FOOTER_LINK')).toBe('1');
});

test('the live 1.9.0 upgrade keeps a valid lifetime (300) and an existing footer-link choice (0)', () => {
  stack('config', 'EXPIRY_DAYS', '300');
  stack('config', 'SHOW_FOOTER_LINK', '0');
  stack('sql', "UPDATE ps_module SET version='1.8.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(version()).toBe('1.9.0');
  expect(configValue('SCM_COOKIE_EXPIRY_DAYS')).toBe('300');
  expect(configValue('SCM_COOKIE_SHOW_FOOTER_LINK')).toBe('0');
});

test('upgrade from the live 1.9.0 to 2.0.0 registers the newsletter hook, creates the Clarity key, the purchase ledger, the emission start and the reviewed-states flag', () => {
  dumpBefore2_0_0 = consentSettingsDump();
  expect(dumpBefore2_0_0.categories.length).toBeGreaterThan(0);
  expect(dumpBefore2_0_0.configuration.length).toBeGreaterThan(0);
  expect(sql("SHOW TABLES LIKE 'ps_scm_cookie_purchase'")).toHaveLength(0);
  expect(hooks()).not.toContain(HOOK_NEWSLETTER);

  stack('sync', 'HEAD');
  stack('upgrade');
  expect(version()).toBe('2.0.0');
  const h = hooks();
  expect(h).toContain(HOOK_NEWSLETTER);
  HOOKS_1_8_0.forEach((name) => expect(h).toContain(name));
  expect(['', 'NULL'], 'Clarity row exists and is empty').toContain(configValue('SCM_COOKIE_CLARITY_ID'));
  expect(sql("SHOW TABLES LIKE 'ps_scm_cookie_purchase'")).toHaveLength(1);
  expect(configValue('SCM_COOKIE_EMIT_FROM')).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  expect(configValue('SCM_COOKIE_PURCHASE_STATES')).toMatch(/^[1-9][0-9]*(,[1-9][0-9]*)*$/);
  expect(configValue('SCM_COOKIE_PURCHASE_STATES_SAVED')).toBe('0');
  // the live 1.9.0 choices survive
  expect(configValue('SCM_COOKIE_EXPIRY_DAYS')).toBe('300');
  expect(configValue('SCM_COOKIE_SHOW_FOOTER_LINK')).toBe('0');
});

test('Upgrade from 1.9.0: consent categories, texts and Consent Mode settings are identical', () => {
  expect(dumpBefore2_0_0, 'the 2.0.0 upgrade test must run first').toBeDefined();
  expect(consentSettingsDump()).toEqual(dumpBefore2_0_0);
});
