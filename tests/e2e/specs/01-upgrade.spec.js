// Task 6.1 / consent-mode-basic 4.1 - install the 1.7.0 module (pinned commit), upgrade to the working
// tree (1.9.3) and check the hooks added in 1.8.0, the 365-day lifetime clamp and the footer-link key.
const { test, expect, stack, sql } = require('./helpers');

test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);

// Last commit whose module version is 1.7.0 (HEAD itself already carries 1.8.0 or later).
const PREVIOUS_REF = 'b7ce1d8';
const NEW_HOOKS = ['actionAuthentication', 'actionCustomerAccountAdd'];

function version() {
  const rows = sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'");
  return rows.length ? rows[0][0] : null;
}

function config(name) {
  const rows = sql(`SELECT value FROM ps_configuration WHERE name='${name}' LIMIT 1`);
  return rows.length ? rows[0][0] : null;
}

function hooks() {
  return sql(
    "SELECT h.name FROM ps_hook_module hm JOIN ps_module m ON m.id_module=hm.id_module " +
    "JOIN ps_hook h ON h.id_hook=hm.id_hook WHERE m.name='scm_cookieconsent'"
  ).map((r) => r[0]);
}

test.afterAll(() => {
  // leave the module installed at the working-tree version for the other specs
  stack('reset');
});

test('fresh install of 1.7.0 has no 1.8.0 hooks and no footer-link key', () => {
  stack('uninstall');
  expect(version()).toBeNull();
  stack('sync', PREVIOUS_REF);
  stack('install');
  expect(version()).toBe('1.7.0');
  const h = hooks();
  expect(h.length).toBeGreaterThan(0);
  NEW_HOOKS.forEach((name) => expect(h).not.toContain(name));
  expect(config('SCM_COOKIE_SHOW_FOOTER_LINK')).toBeNull();
});

test('upgrade to 1.9.3 registers the 1.8.0 hooks, clamps a 730-day lifetime to 365 and seeds the footer link', () => {
  stack('sql', "UPDATE ps_configuration SET value='730' WHERE name='SCM_COOKIE_EXPIRY_DAYS'");
  expect(config('SCM_COOKIE_EXPIRY_DAYS')).toBe('730');
  stack('sync');
  stack('upgrade');
  expect(version()).toBe('1.9.3');
  const h = hooks();
  NEW_HOOKS.forEach((name) => expect(h).toContain(name));
  // previously registered hooks are kept
  expect(h).toContain('displayFooter');
  expect(config('SCM_COOKIE_EXPIRY_DAYS')).toBe('365');
  expect(config('SCM_COOKIE_SHOW_FOOTER_LINK')).toBe('1');
});

test('upgrade keeps a valid lifetime (300) and an existing footer-link choice (0)', () => {
  stack('config', 'EXPIRY_DAYS', '300');
  stack('config', 'SHOW_FOOTER_LINK', '0');
  stack('sql', "UPDATE ps_module SET version='1.8.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(version()).toBe('1.9.3');
  expect(config('SCM_COOKIE_EXPIRY_DAYS')).toBe('300');
  expect(config('SCM_COOKIE_SHOW_FOOTER_LINK')).toBe('0');
});

// 1.9.2: the four texts of the two-screen banner were added under 1.9.0 after an earlier 1.9.0 build was
// installed, so such a shop kept them empty and 1.9.1 had no upgrade script to seed them.
const SEEDED_TEXTS = ['BTN_SETTINGS', 'BTN_BACK', 'SETTINGS_TITLE', 'SETTINGS_INTRO'];
const storedText = (key) => {
  const rows = sql(
    "SELECT cl.value FROM ps_configuration_lang cl JOIN ps_configuration c ON c.id_configuration=cl.id_configuration " +
    `WHERE c.name='SCM_COOKIE_TXT_${key}' ORDER BY cl.id_lang`
  );
  return rows.map((r) => r[0]);
};
const setStoredText = (key, value) => stack(
  'sql',
  "UPDATE ps_configuration_lang cl JOIN ps_configuration c ON c.id_configuration=cl.id_configuration " +
  `SET cl.value='${value}' WHERE c.name='SCM_COOKIE_TXT_${key}'`
);

test('upgrade to 1.9.3 seeds the four empty texts, keeps a custom text, and is idempotent', () => {
  SEEDED_TEXTS.forEach((key) => setStoredText(key, ''));
  setStoredText('TITLE', 'Moj wlasny tytul');
  setStoredText('BTN_BACK', 'Wstecz');
  stack('sql', "UPDATE ps_module SET version='1.9.1' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(version()).toBe('1.9.3');
  expect(storedText('BTN_SETTINGS')).toEqual(['Cookie settings']);
  expect(storedText('SETTINGS_TITLE')).toEqual(['Cookie settings']);
  expect(storedText('SETTINGS_INTRO')[0]).toMatch(/^Below you can see what each category is for/);
  expect(storedText('BTN_BACK')).toEqual(['Wstecz']);
  expect(storedText('TITLE')).toEqual(['Moj wlasny tytul']);

  // a second run changes nothing
  stack('sql', "UPDATE ps_module SET version='1.9.1' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(storedText('BTN_SETTINGS')).toEqual(['Cookie settings']);
  expect(storedText('BTN_BACK')).toEqual(['Wstecz']);
  expect(storedText('TITLE')).toEqual(['Moj wlasny tytul']);
});

test('upgrade to 1.9.3 re-creates a text that has no language row at all', () => {
  stack('sql',
    "DELETE cl FROM ps_configuration_lang cl JOIN ps_configuration c ON c.id_configuration=cl.id_configuration " +
    "WHERE c.name='SCM_COOKIE_TXT_BTN_SETTINGS'");
  expect(storedText('BTN_SETTINGS')).toEqual([]);
  stack('sql', "UPDATE ps_module SET version='1.9.1' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(storedText('BTN_SETTINGS')).toEqual(['Cookie settings']);
});
