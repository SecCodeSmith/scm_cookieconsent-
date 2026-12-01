// Task 6.1 / consent-mode-basic 4.1 - the upgrade chain on a real shop. Each release is installed from its
// own commit, so the test does not depend on what HEAD is:
//   1.7.0 (b7ce1d8) -> 1.8.0 (f6c76f3) -> 1.9.0 as it runs on the live shop (a18be76, consent-mode-basic)
//   -> 2.0.0 as shipped (6263eaa, byte-identical to the live zip; it seeds the old allow list)
//   -> HEAD, committed code only, 2.3.0: the 2.0.1 step inverts the allow list into a block list,
//      the 2.1.0 step seeds the empty Ads checkout-start label,
//      the 2.2.0 step seeds the empty paid label, the token secret and the two paid columns of the ledger,
//      the 2.3.0 step creates the three consent-record tables and the retention setting (24 months).
// The friction / engagement / Clarity work was first numbered 1.9.0 on its own branch; a shop that already
// runs the live 1.9.0 never re-runs a 1.9.0 script, so its upgrade steps live in upgrade-2.0.0.php.
const { test, expect, stack, sql, configValue, setConfigRow, headVersion } = require('./helpers');

test.describe.configure({ mode: 'serial' });
test.setTimeout(300_000);

const RELEASE_1_7_0 = 'b7ce1d8';
const RELEASE_1_8_0 = 'f6c76f3';
const RELEASE_1_9_0 = 'a18be76';
const RELEASE_2_0_0 = '6263eaa';
const OLD_ALLOW_KEYS = ['SCM_COOKIE_PURCHASE_STATES', 'SCM_COOKIE_PURCHASE_STATES_SAVED'];
const BLOCKED_KEY = 'SCM_COOKIE_PURCHASE_BLOCKED_STATES';
const BLOCKED_SAVED_KEY = 'SCM_COOKIE_PURCHASE_BLOCKED_SAVED';
const HEAD_VERSION = headVersion();
const CHECKOUT_LABEL_KEY = 'SCM_COOKIE_ADS_CHECKOUT_LABEL';
const PURCHASE_LABEL_KEY = 'SCM_COOKIE_ADS_CONVERSION_LABEL';
const PURCHASE_LABEL = 'AbCdEfGh_123';
const KEPT_CHECKOUT_LABEL = 'ChEcK_out-1';
const LEDGER_TABLE = 'ps_scm_cookie_purchase';
const HELD_ORDER_ID = 987654;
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
let emitFromAt2_0_0;

/** Error, cancelled and refund as the shop defines them: the canonical sorted unique comma list. */
function expectedBlockedDefaults() {
  const ids = ['PS_OS_ERROR', 'PS_OS_CANCELED', 'PS_OS_REFUND'].map((name) => Number(configValue(name)));
  return [...new Set(ids)].sort((a, b) => a - b).join(',');
}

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

test('upgrade from the live 1.9.0 to the shipped 2.0.0 registers the newsletter hook, creates the Clarity key, the purchase ledger, the emission start and the reviewed-states flag', () => {
  dumpBefore2_0_0 = consentSettingsDump();
  expect(dumpBefore2_0_0.categories.length).toBeGreaterThan(0);
  expect(dumpBefore2_0_0.configuration.length).toBeGreaterThan(0);
  expect(sql("SHOW TABLES LIKE 'ps_scm_cookie_purchase'")).toHaveLength(0);
  expect(hooks()).not.toContain(HOOK_NEWSLETTER);

  stack('sync', RELEASE_2_0_0);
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
  emitFromAt2_0_0 = configValue('SCM_COOKIE_EMIT_FROM');
});

test('upgrade from the shipped 2.0.0 to HEAD (2.4.1) seeds the block list, drops the allow list, keeps the ledger and the emission start, and creates the empty checkout label', () => {
  expect(emitFromAt2_0_0, 'the 2.0.0 upgrade test must run first').toBeDefined();
  expect(configValue(BLOCKED_KEY)).toBeNull();
  expect(configValue(CHECKOUT_LABEL_KEY), 'the shipped 2.0.0 has no checkout label').toBeNull();
  stack('config', 'ADS_CONVERSION_LABEL', PURCHASE_LABEL);
  sql(
    `INSERT INTO ${LEDGER_TABLE} (id_order, order_reference, first_view_at, first_view_state, last_view_at, emitted_at, emitted_state, value_basis, value) ` +
    `VALUES (${HELD_ORDER_ID}, 'E2EHELD01', '2026-11-01 10:00:00', 1, '2026-11-01 10:00:00', '2026-11-01 10:00:00', 1, 'gross_total', 12.5)`
  );

  stack('sync', 'HEAD');
  stack('upgrade');
  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(CHECKOUT_LABEL_KEY), 'the checkout label exists and is empty').toBe('');
  expect(configValue(PURCHASE_LABEL_KEY), 'the purchase label is unchanged').toBe(PURCHASE_LABEL);
  expect(configValue(BLOCKED_KEY)).toBe(expectedBlockedDefaults());
  expect(configValue(BLOCKED_KEY)).toMatch(/^[1-9][0-9]*(,[1-9][0-9]*)*$/);
  expect(configValue(BLOCKED_SAVED_KEY)).toBe('0');
  OLD_ALLOW_KEYS.forEach((key) => expect(configValue(key), `${key} is deleted`).toBeNull());
  expect(sql(`SELECT order_reference FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`)).toEqual([['E2EHELD01']]);
  expect(configValue('SCM_COOKIE_EMIT_FROM')).toBe(emitFromAt2_0_0);
  expect(hooks()).toContain(HOOK_NEWSLETTER);
  expect(configValue('SCM_COOKIE_EXPIRY_DAYS')).toBe('300');
  expect(configValue('SCM_COOKIE_SHOW_FOOTER_LINK')).toBe('0');
});

test('the 2.0.1, 2.1.0, 2.2.0 and 2.3.0 upgrades are idempotent: a reviewed block list and a set checkout label are kept when they run again', () => {
  stack('config', 'ADS_CHECKOUT_LABEL', KEPT_CHECKOUT_LABEL);
  stack('config', 'PURCHASE_BLOCKED_STATES', '3,5');
  stack('config', 'PURCHASE_BLOCKED_SAVED', '1');
  stack('sql', "UPDATE ps_module SET version='2.0.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(CHECKOUT_LABEL_KEY)).toBe(KEPT_CHECKOUT_LABEL);
  expect(configValue(PURCHASE_LABEL_KEY)).toBe(PURCHASE_LABEL);
  expect(configValue(BLOCKED_KEY)).toBe('3,5');
  expect(configValue(BLOCKED_SAVED_KEY)).toBe('1');
  OLD_ALLOW_KEYS.forEach((key) => expect(configValue(key)).toBeNull());
  expect(sql(`SELECT COUNT(*) FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`)).toEqual([['1']]);
  expect(configValue('SCM_COOKIE_EMIT_FROM')).toBe(emitFromAt2_0_0);
  sql(`DELETE FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`);
});

// The 2.2.0 step of the same upgrade adds its own keys, which are checked by the 2.2.0 tests below.
const SETTINGS_ADDED_BY_2_2_0 = ['SCM_COOKIE_ADS_PAID_LABEL', 'SCM_COOKIE_PAYMENT_STATUS_SECRET'];
// The 2.3.0 step creates the retention setting on stores that do not have it yet.
const SETTINGS_ADDED_BY_2_3_0 = ['SCM_COOKIE_CONSENT_RETENTION_MONTHS'];

test('upgrade from 2.0.1 to HEAD (2.4.1) creates a missing checkout label empty and changes no other setting except the 2.2.0 and 2.3.0 ones', () => {
  sql(`DELETE FROM ps_configuration WHERE name='${CHECKOUT_LABEL_KEY}'`);
  expect(configValue(CHECKOUT_LABEL_KEY)).toBeNull();
  const before = sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\_COOKIE\_%' ORDER BY name");
  const addedKeys = [CHECKOUT_LABEL_KEY, ...SETTINGS_ADDED_BY_2_2_0, ...SETTINGS_ADDED_BY_2_3_0];
  sql("UPDATE ps_module SET version='2.0.1' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(CHECKOUT_LABEL_KEY)).toBe('');
  const after = sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\_COOKIE\_%' ORDER BY name").filter(([name]) => !addedKeys.includes(name));
  expect(after).toEqual(before.filter(([name]) => !addedKeys.includes(name)));
});

const PAID_LABEL_KEY = 'SCM_COOKIE_ADS_PAID_LABEL';
const SECRET_KEY = 'SCM_COOKIE_PAYMENT_STATUS_SECRET';
const KEPT_PAID_LABEL = 'PaId_done-1';
const PAID_COLUMNS = ['paid_emitted_at', 'paid_checks'];
const LEDGER_ORIGINAL_COLUMNS =
  'id_order, order_reference, first_view_at, first_view_state, last_view_at, emitted_at, emitted_state, value_basis, value, diagnostic_at';
const SECRET_FORMAT = /^[0-9a-f]{64}$/;

const ledgerColumn = (name) => sql(`SHOW COLUMNS FROM ${LEDGER_TABLE} LIKE '${name}'`);
const ledgerRowOfHeldOrder = () => sql(`SELECT ${LEDGER_ORIGINAL_COLUMNS} FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`);

/** A 2.1.0 store: no paid label, no secret, no paid ledger columns; one existing ledger row. */
function arrangeStoreAt2_1_0() {
  sql(`DELETE FROM ps_configuration WHERE name IN ('${PAID_LABEL_KEY}', '${SECRET_KEY}')`);
  PAID_COLUMNS.forEach((column) => sql(`ALTER TABLE ${LEDGER_TABLE} DROP COLUMN IF EXISTS ${column}`));
  sql(`DELETE FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`);
  sql(
    `INSERT INTO ${LEDGER_TABLE} (id_order, order_reference, first_view_at, first_view_state, last_view_at, emitted_at, emitted_state, value_basis, value) ` +
    `VALUES (${HELD_ORDER_ID}, 'E2EHELD01', '2026-11-01 10:00:00', 1, '2026-11-01 10:05:00', '2026-11-01 10:00:00', 1, 'gross_total', 12.5)`
  );
  stack('config', 'ADS_CONVERSION_LABEL', PURCHASE_LABEL);
  stack('config', 'ADS_CHECKOUT_LABEL', KEPT_CHECKOUT_LABEL);
  stack('sql', "UPDATE ps_module SET version='2.1.0' WHERE name='scm_cookieconsent'");
}

test('Store upgraded from 2.1.0: the chain ends at 2.4.1, the paid label is empty, the secret exists, the ledger has the paid columns and keeps its row', () => {
  arrangeStoreAt2_1_0();
  const rowBefore = ledgerRowOfHeldOrder();
  expect(rowBefore).toHaveLength(1);
  PAID_COLUMNS.forEach((column) => expect(ledgerColumn(column), column + ' is absent before the upgrade').toHaveLength(0));

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(PAID_LABEL_KEY), 'the paid label exists and is empty').toBe('');
  expect(configValue(SECRET_KEY)).toMatch(SECRET_FORMAT);
  expect(configValue(CHECKOUT_LABEL_KEY), 'the checkout label is unchanged').toBe(KEPT_CHECKOUT_LABEL);
  expect(configValue(PURCHASE_LABEL_KEY), 'the purchase label is unchanged').toBe(PURCHASE_LABEL);

  const [emittedAt] = ledgerColumn('paid_emitted_at');
  expect(emittedAt.slice(0, 4).map((cell) => cell.toLowerCase())).toEqual(['paid_emitted_at', 'datetime', 'yes', '']);
  expect(emittedAt[4]).toBe('NULL');
  const [checks] = ledgerColumn('paid_checks');
  expect(checks[1].toLowerCase()).toMatch(/^int(\(\d+\))? unsigned$/);
  expect(checks[2]).toBe('NO');
  expect(checks[4]).toBe('0');

  expect(ledgerRowOfHeldOrder(), 'existing ledger rows keep their values').toEqual(rowBefore);
  expect(sql(`SELECT IFNULL(paid_emitted_at, 'NULL'), paid_checks FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`)).toEqual([['NULL', '0']]);
});

test('Upgrade repeated: a set paid label and the token secret are unchanged, the ledger row and the other labels are kept', () => {
  const secret = configValue(SECRET_KEY);
  expect(secret, 'the 2.1.0 upgrade test must run first').toMatch(SECRET_FORMAT);
  stack('config', 'ADS_PAID_LABEL', KEPT_PAID_LABEL);
  sql(`UPDATE ${LEDGER_TABLE} SET paid_emitted_at='2026-11-02 11:00:00', paid_checks=7 WHERE id_order=${HELD_ORDER_ID}`);
  const rowBefore = ledgerRowOfHeldOrder();
  stack('sql', "UPDATE ps_module SET version='2.1.0' WHERE name='scm_cookieconsent'");

  stack('upgrade');
  stack('sql', "UPDATE ps_module SET version='2.1.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(PAID_LABEL_KEY)).toBe(KEPT_PAID_LABEL);
  expect(configValue(SECRET_KEY), 'the secret is not regenerated').toBe(secret);
  expect(configValue(CHECKOUT_LABEL_KEY)).toBe(KEPT_CHECKOUT_LABEL);
  expect(configValue(PURCHASE_LABEL_KEY)).toBe(PURCHASE_LABEL);
  PAID_COLUMNS.forEach((column) => expect(ledgerColumn(column), column + ' exists exactly once').toHaveLength(1));
  expect(ledgerRowOfHeldOrder()).toEqual(rowBefore);
  expect(sql(`SELECT paid_emitted_at, paid_checks FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`)).toEqual([['2026-11-02 11:00:00', '7']]);
});

test('Upgrade from 2.1.0 creates a missing paid label empty and a missing secret, and changes no other setting', () => {
  const secretBefore = configValue(SECRET_KEY);
  sql(`DELETE FROM ps_configuration WHERE name='${PAID_LABEL_KEY}'`);
  const before = sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\_COOKIE\_%' ORDER BY name");
  stack('sql', "UPDATE ps_module SET version='2.1.0' WHERE name='scm_cookieconsent'");

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(PAID_LABEL_KEY)).toBe('');
  expect(configValue(SECRET_KEY), 'an existing secret is kept').toBe(secretBefore);
  const after = sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\_COOKIE\_%' ORDER BY name").filter(([name]) => name !== PAID_LABEL_KEY && !SETTINGS_ADDED_BY_2_3_0.includes(name));
  expect(after).toEqual(before.filter(([name]) => !SETTINGS_ADDED_BY_2_3_0.includes(name)));

  sql(`DELETE FROM ps_configuration WHERE name='${SECRET_KEY}'`);
  stack('sql', "UPDATE ps_module SET version='2.1.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  expect(configValue(SECRET_KEY), 'a missing secret is created').toMatch(SECRET_FORMAT);
  expect(configValue(SECRET_KEY)).not.toBe(secretBefore);
  sql(`DELETE FROM ${LEDGER_TABLE} WHERE id_order=${HELD_ORDER_ID}`);
});

test('Upgrade from 1.9.0 through 2.0.0 to 2.1.0: consent categories, texts and Consent Mode settings are identical', () => {
  expect(dumpBefore2_0_0, 'the 2.0.0 upgrade test must run first').toBeDefined();
  expect(consentSettingsDump()).toEqual(withTheSettingsOf2_4_0(dumpBefore2_0_0));
});

/** 2.4.0 deletes the Consent Mode region key (D10) and seeds the cookieless measurement setting off; nothing else changes. */
function withTheSettingsOf2_4_0(dump) {
  const configuration = dump.configuration.filter(([name]) => name !== 'SCM_COOKIE_GCM_REGION');
  configuration.push(['SCM_COOKIE_GCM_COOKIELESS', '0']);
  configuration.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return { ...dump, configuration };
}

const CONSENT_TABLES = ['ps_scm_cookie_consent_record', 'ps_scm_cookie_banner_version', 'ps_scm_cookie_rate'];
const RETENTION_KEY = 'SCM_COOKIE_CONSENT_RETENTION_MONTHS';
const DEFAULT_RETENTION = '24';
const KEPT_RETENTION = '36';
const KEPT_CONSENT_ID = '0123456789abcdef0123456789abcdef';
const KEPT_BANNER_VERSION = 'fedcba9876543210';
const KEPT_RATE_KEY = 'fedcba9876543210fedcba9876543210';
const KEPT_RATE_WINDOW = 1700000040;
const RECORD_COLUMNS = ['id_record', 'id_shop', 'consent_id', 'recorded_at', 'action', 'granted', 'banner_version', 'choice_page'];

const tableExists = (table) => sql(`SHOW TABLES LIKE '${table}'`).length === 1;
const dropConsentTables = () => CONSENT_TABLES.forEach((table) => sql(`DROP TABLE IF EXISTS ${table}`));
const arrangeStoreAt2_2_0 = () => {
  dropConsentTables();
  sql(`DELETE FROM ps_configuration WHERE name='${RETENTION_KEY}'`);
  stack('sql', "UPDATE ps_module SET version='2.2.0' WHERE name='scm_cookieconsent'");
};
const keptRows = () => ({
  record: sql(`SELECT consent_id, recorded_at, action, granted, banner_version FROM ps_scm_cookie_consent_record WHERE consent_id='${KEPT_CONSENT_ID}'`),
  version: sql(`SELECT banner_version, id_lang, texts_json, first_seen_at FROM ps_scm_cookie_banner_version WHERE banner_version='${KEPT_BANNER_VERSION}'`),
  rate: sql(`SELECT bucket_key, window_start, hits FROM ps_scm_cookie_rate WHERE bucket_key='${KEPT_RATE_KEY}'`),
});

test('Store upgraded from 2.2.0: the chain ends at 2.4.1, the three tables exist and retention is 24', () => {
  arrangeStoreAt2_2_0();
  CONSENT_TABLES.forEach((table) => expect(tableExists(table), table + ' is absent before the upgrade').toBe(false));
  expect(configValue(RETENTION_KEY)).toBeNull();

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  CONSENT_TABLES.forEach((table) => expect(tableExists(table), table + ' exists after the upgrade').toBe(true));
  expect(sql('SHOW COLUMNS FROM ps_scm_cookie_consent_record').map((row) => row[0])).toEqual(RECORD_COLUMNS);
  expect(configValue(RETENTION_KEY)).toBe(DEFAULT_RETENTION);
  expect(configValue('SCM_COOKIE_CONSENT_LAST_PURGE'), 'the purge timestamp is created on first use, not by the upgrade').toBeNull();
  expect(configValue('SCM_COOKIE_RATE_KEY'), 'the daily key is created on first use, not by the upgrade').toBeNull();
});

test('Upgrade from 2.2.0 keeps existing records, banner versions, rate rows and a retention of 36', () => {
  expect(tableExists('ps_scm_cookie_consent_record'), 'the 2.2.0 upgrade test must run first').toBe(true);
  sql(`DELETE FROM ps_scm_cookie_consent_record WHERE consent_id='${KEPT_CONSENT_ID}'`);
  sql(
    'INSERT INTO ps_scm_cookie_consent_record (id_shop, consent_id, recorded_at, action, granted, banner_version) ' +
    `VALUES (1, '${KEPT_CONSENT_ID}', '2026-11-01 10:00:00', 'save_selection', '3,4', '${KEPT_BANNER_VERSION}')`
  );
  sql(`DELETE FROM ps_scm_cookie_banner_version WHERE banner_version='${KEPT_BANNER_VERSION}'`);
  sql(
    'INSERT INTO ps_scm_cookie_banner_version (banner_version, id_shop, id_lang, texts_json, first_seen_at) ' +
    `VALUES ('${KEPT_BANNER_VERSION}', 1, 1, '{"texts":{},"categories":[]}', '2026-11-01 10:00:00')`
  );
  sql(`DELETE FROM ps_scm_cookie_rate WHERE bucket_key='${KEPT_RATE_KEY}'`);
  sql(`INSERT INTO ps_scm_cookie_rate (bucket_key, window_start, hits) VALUES ('${KEPT_RATE_KEY}', ${KEPT_RATE_WINDOW}, 4)`);
  stack('config', 'CONSENT_RETENTION_MONTHS', KEPT_RETENTION);
  const before = keptRows();
  expect(before.record).toHaveLength(1);
  expect(before.version).toHaveLength(1);
  expect(before.rate).toHaveLength(1);
  stack('sql', "UPDATE ps_module SET version='2.2.0' WHERE name='scm_cookieconsent'");

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(keptRows()).toEqual(before);
  expect(configValue(RETENTION_KEY), 'an existing retention is not reset').toBe(KEPT_RETENTION);
});

test('the 2.3.0 step is idempotent', () => {
  expect(keptRows().record, 'the previous 2.3.0 test must run first').toHaveLength(1);
  const before = keptRows();
  const configBefore = sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\_COOKIE\_%' ORDER BY name");

  stack('sql', "UPDATE ps_module SET version='2.2.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');
  stack('sql', "UPDATE ps_module SET version='2.2.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  CONSENT_TABLES.forEach((table) => expect(tableExists(table)).toBe(true));
  expect(keptRows()).toEqual(before);
  expect(sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\_COOKIE\_%' ORDER BY name")).toEqual(configBefore);
});

test('Upgrade to 2.3.0 leaves categories, category texts and banner texts identical', () => {
  const dumpBefore = consentSettingsDump();
  expect(dumpBefore.categories.length).toBeGreaterThan(0);
  arrangeStoreAt2_2_0();

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(consentSettingsDump()).toEqual(dumpBefore);
  sql(`DELETE FROM ps_scm_cookie_consent_record WHERE consent_id='${KEPT_CONSENT_ID}'`);
  sql(`DELETE FROM ps_scm_cookie_banner_version WHERE banner_version='${KEPT_BANNER_VERSION}'`);
  sql(`DELETE FROM ps_scm_cookie_rate WHERE bucket_key='${KEPT_RATE_KEY}'`);
});

// ---------------------------------------------------------------------------------------------------------------
// The 2.4.0 step (OpenSpec change fix-consent-gaps-and-cookieless-measurement, design D10, spec google-tag-integration
// "One Consent Mode default and no region mode", google-ads-conversion-tracking "Configurable value basis",
// consent-gated-tag-loading "Cookieless measurement setting", consent-records "choice_page"):
//  - the region key is deleted,
//  - SCM_COOKIE_VALUE_BASIS is seeded gross_total and SCM_COOKIE_GCM_COOKIELESS 0, each only when absent (getIdByName),
//  - the nullable enum column choice_page is added to the consent record table when it is missing,
//  - the step is idempotent.
// Red until 2.4.0. The tests that pin the head version follow HEAD_VERSION (2.4.1, an approved test change).
// ---------------------------------------------------------------------------------------------------------------
const REGION_KEY = 'SCM_COOKIE_GCM_REGION';
const BASIS_KEY = 'SCM_COOKIE_VALUE_BASIS';
const COOKIELESS_KEY = 'SCM_COOKIE_GCM_COOKIELESS';
const RECORD_TABLE = 'ps_scm_cookie_consent_record';
const CHOICE_PAGE_COLUMN = 'choice_page';
const REGION_VALUE = 'PL,DE';
const KEPT_RECORD_ID = 'fedcba9876543210fedcba9876543210';
const NEW_SETTING_KEYS = [BASIS_KEY, COOKIELESS_KEY];

const choicePageColumn = () => sql(`SHOW COLUMNS FROM ${RECORD_TABLE} LIKE '${CHOICE_PAGE_COLUMN}'`);
const configDump = () => sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\\_COOKIE\\_%' ORDER BY name");

/** A 2.3.0 store: the region key (with a value), neither new setting, no choice_page column, one record. */
function arrangeStoreAt2_3_0() {
  setConfigRow(REGION_KEY, REGION_VALUE);
  sql(`DELETE FROM ps_configuration WHERE name IN ('${BASIS_KEY}', '${COOKIELESS_KEY}')`);
  sql(`ALTER TABLE ${RECORD_TABLE} DROP COLUMN IF EXISTS ${CHOICE_PAGE_COLUMN}`);
  sql(`DELETE FROM ${RECORD_TABLE} WHERE consent_id='${KEPT_RECORD_ID}'`);
  sql(
    `INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version) ` +
    `VALUES (1, '${KEPT_RECORD_ID}', '2026-11-01 10:00:00', 'accept_all', '2,3,4,5', '${KEPT_BANNER_VERSION}')`
  );
  stack('sql', "UPDATE ps_module SET version='2.3.0' WHERE name='scm_cookieconsent'");
}

const keptRecord = () => sql(`SELECT consent_id, recorded_at, action, granted, banner_version FROM ${RECORD_TABLE} WHERE consent_id='${KEPT_RECORD_ID}'`);

test('Store upgraded from 2.3.0: the chain ends at 2.4.1, the region key is deleted, the basis is gross_total, cookieless measurement is off and choice_page exists', () => {
  stack('sync', 'HEAD');
  arrangeStoreAt2_3_0();
  const recordBefore = keptRecord();
  expect(recordBefore).toHaveLength(1);
  expect(configValue(REGION_KEY), 'the region key is present before the upgrade').toBe(REGION_VALUE);
  expect(choicePageColumn(), 'choice_page is absent before the upgrade').toHaveLength(0);

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(REGION_KEY), 'the region key is deleted').toBeNull();
  expect(configValue(BASIS_KEY), 'an upgraded shop keeps reporting the 2.3.0 value').toBe('gross_total');
  expect(configValue(COOKIELESS_KEY), 'cookieless measurement is off').toBe('0');
  const [column] = choicePageColumn();
  expect(column.slice(0, 3).map((cell) => cell.toLowerCase())).toEqual([CHOICE_PAGE_COLUMN, "enum('landing','later')", 'yes']);
  expect(column[4], 'the default is NULL').toBe('NULL');
  expect(keptRecord(), 'an existing record keeps its values').toEqual(recordBefore);
  expect(sql(`SELECT IFNULL(${CHOICE_PAGE_COLUMN}, 'NULL') FROM ${RECORD_TABLE} WHERE consent_id='${KEPT_RECORD_ID}'`), 'and has an unknown page').toEqual([['NULL']]);
});

test('Upgrade from 2.3.0 keeps a basis and a cookieless setting that already exist', () => {
  arrangeStoreAt2_3_0();
  setConfigRow(BASIS_KEY, 'net_products');
  setConfigRow(COOKIELESS_KEY, '1');

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(configValue(BASIS_KEY), 'an existing basis is not reset').toBe('net_products');
  expect(configValue(COOKIELESS_KEY), 'an existing cookieless choice is not reset').toBe('1');
  expect(configValue(REGION_KEY)).toBeNull();
});

test('the 2.4.0 step is idempotent: a second run succeeds and changes nothing', () => {
  arrangeStoreAt2_3_0();
  stack('upgrade');
  expect(version()).toBe(HEAD_VERSION);
  const configBefore = configDump();
  const recordBefore = keptRecord();
  expect(configValue(BASIS_KEY), 'the first run created the basis').not.toBeNull();

  stack('sql', "UPDATE ps_module SET version='2.3.0' WHERE name='scm_cookieconsent'");
  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect(choicePageColumn(), 'the column exists exactly once').toHaveLength(1);
  expect(configDump()).toEqual(configBefore);
  expect(keptRecord()).toEqual(recordBefore);
  NEW_SETTING_KEYS.forEach((key) => expect(sql(`SELECT COUNT(*) FROM ps_configuration WHERE name='${key}'`), `${key} exists once`).toEqual([['1']]));
});

test('Upgrade to 2.4.0 leaves categories, category texts and banner texts identical', () => {
  const categories = () => sql('SELECT * FROM ps_scm_cookie_categories ORDER BY id_category');
  const categoryTexts = () => sql('SELECT * FROM ps_scm_cookie_categories_lang ORDER BY id_category, id_lang');
  const bannerTexts = () => sql("SELECT name, value FROM ps_configuration WHERE name LIKE 'SCM\\_COOKIE\\_TXT\\_%' ORDER BY name");
  const before = { categories: categories(), categoryTexts: categoryTexts(), bannerTexts: bannerTexts() };
  expect(before.categories.length).toBeGreaterThan(0);
  arrangeStoreAt2_3_0();

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  expect({ categories: categories(), categoryTexts: categoryTexts(), bannerTexts: bannerTexts() }).toEqual(before);
});

test('Store upgraded from 2.2.0: the chain ends at 2.4.1 with the tables, the retention, the basis and the column', () => {
  arrangeStoreAt2_2_0();
  sql(`DELETE FROM ps_configuration WHERE name IN ('${BASIS_KEY}', '${COOKIELESS_KEY}')`);

  stack('upgrade');

  expect(version()).toBe(HEAD_VERSION);
  CONSENT_TABLES.forEach((table) => expect(tableExists(table), table + ' exists').toBe(true));
  expect(configValue(RETENTION_KEY)).toBe(DEFAULT_RETENTION);
  expect(configValue(BASIS_KEY)).toBe('gross_total');
  expect(configValue(COOKIELESS_KEY)).toBe('0');
  expect(choicePageColumn()).toHaveLength(1);
});

test('Uninstall removes the two new settings', () => {
  setConfigRow(BASIS_KEY, 'net_products');
  setConfigRow(COOKIELESS_KEY, '1');

  stack('uninstall');

  NEW_SETTING_KEYS.forEach((key) => expect(configValue(key), `${key} is deleted`).toBeNull());
  expect(configValue(REGION_KEY)).toBeNull();
  expect(tableExists(RECORD_TABLE), 'the record table is dropped').toBe(false);
});
