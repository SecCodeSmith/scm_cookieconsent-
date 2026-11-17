// 1.9.2 - a banner text that is stored empty must never render as an empty button or heading
// (the 1.9.0 upgrade could leave the settings/back texts empty). Runtime fallback: the default text of the
// shop language (English for a language without defaults).
const { test, expect, stack } = require('./helpers');

test.setTimeout(120_000);

const PRODUCT = '/index.php?id_product=1&controller=product';
const TEXT_KEYS = [
  'TITLE', 'INTRO', 'BTN_ACCEPT', 'BTN_REJECT', 'BTN_SAVE', 'BTN_SETTINGS', 'BTN_BACK',
  'SETTINGS_TITLE', 'SETTINGS_INTRO', 'REOPEN', 'ALWAYS_ON', 'ENABLED', 'DISABLED', 'PRIVACY_LINK',
  'CONTROLLER', 'CLOSE', 'LEGAL',
];
const BACKUP = 'zz_scm_txt_backup';
const ALL_TEXTS = "c.name LIKE 'SCM_COOKIE_TXT\_%'";

const setTextValue = (key, value) => stack(
  'sql',
  `UPDATE ps_configuration_lang cl JOIN ps_configuration c ON c.id_configuration=cl.id_configuration ` +
  `SET cl.value='${value}' WHERE c.name='SCM_COOKIE_TXT_${key}'`
);
const setAllTexts = (value) => stack(
  'sql',
  `UPDATE ps_configuration_lang cl JOIN ps_configuration c ON c.id_configuration=cl.id_configuration ` +
  `SET cl.value='${value}' WHERE ${ALL_TEXTS}`
);

test.beforeAll(() => {
  stack('sql', `DROP TABLE IF EXISTS ${BACKUP}`);
  stack('sql',
    `CREATE TABLE ${BACKUP} AS SELECT cl.id_configuration, cl.id_lang, cl.value FROM ps_configuration_lang cl ` +
    `JOIN ps_configuration c ON c.id_configuration=cl.id_configuration WHERE ${ALL_TEXTS}`);
  stack('config', 'COMPANY_NAME', 'E2E Company');
});
test.afterAll(() => {
  stack('sql',
    `UPDATE ps_configuration_lang cl JOIN ${BACKUP} b ON b.id_configuration=cl.id_configuration AND b.id_lang=cl.id_lang ` +
    `SET cl.value=b.value`);
  stack('sql', `DROP TABLE IF EXISTS ${BACKUP}`);
  stack('config', 'COMPANY_NAME', '');
});
test.beforeEach(() => {
  stack('sql',
    `UPDATE ps_configuration_lang cl JOIN ${BACKUP} b ON b.id_configuration=cl.id_configuration AND b.id_lang=cl.id_lang ` +
    `SET cl.value=b.value`);
});

/** Every label of the banner, on both screens, read from the DOM (hidden screen included). */
async function labels(page) {
  await page.goto(PRODUCT);
  await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
  return page.evaluate(() => {
    const text = (sel) => (document.querySelector(sel) || {}).textContent;
    const out = {
      title: text('#scm-banner-title'), intro: text('#scm-banner-desc'),
      accept: text('#scm-btn-accept-all'), settings: text('#scm-btn-settings'), reject: text('#scm-btn-reject-all'),
      settingsTitle: text('#scm-settings-title'), settingsDesc: text('#scm-settings-desc'),
      back: text('#scm-btn-back'), rejectSettings: text('#scm-btn-reject-settings'),
      save: text('#scm-btn-save'), acceptSettings: text('#scm-btn-accept-settings'),
      legal: text('.scm-legal p'), closeLabel: document.querySelector('#scm-btn-close').getAttribute('aria-label'),
      alwaysOn: text('.scm-always-active-label'), toggleOff: text('.scm-toggle-label'),
      toggleOnData: (document.querySelector('.scm-toggle-label') || { dataset: {} }).dataset.labelOn,
    };
    Object.keys(out).forEach((k) => { out[k] = (out[k] || '').replace(/\s+/g, ' ').trim(); });
    return out;
  });
}

function expectAllFilled(l) {
  Object.keys(l).forEach((k) => expect(l[k], `label ${k}`).not.toBe(''));
}

test('every text stored empty renders the default of the shop language on both screens', async ({ page }) => {
  setAllTexts('');
  const l = await labels(page);
  expectAllFilled(l);
  expect(l.settings).toBe('Cookie settings');
  expect(l.back).toBe('Back');
  expect(l.settingsTitle).toBe('Cookie settings');
  expect(l.settingsDesc).toMatch(/^Below you can see what each category is for/);
  expect(l.title).toBe('We use cookies');
});

for (const key of TEXT_KEYS) {
  test(`only ${key} stored empty: the banner stays complete`, async ({ page }) => {
    setTextValue(key, '');
    expectAllFilled(await labels(page));
  });
}

test('whitespace-only texts count as empty', async ({ page }) => {
  setAllTexts('   ');
  const l = await labels(page);
  expectAllFilled(l);
  expect(l.settings).toBe('Cookie settings');
  expect(l.back).toBe('Back');
});

test('a text without any language row (key exists, nothing stored for the language) renders the default', async ({ page }) => {
  stack('sql',
    "DELETE cl FROM ps_configuration_lang cl JOIN ps_configuration c ON c.id_configuration=cl.id_configuration " +
    "WHERE c.name IN ('SCM_COOKIE_TXT_BTN_SETTINGS','SCM_COOKIE_TXT_BTN_BACK','SCM_COOKIE_TXT_SETTINGS_TITLE','SCM_COOKIE_TXT_SETTINGS_INTRO')");
  const l = await labels(page);
  expectAllFilled(l);
  expect(l.settings).toBe('Cookie settings');
  expect(l.back).toBe('Back');
});

test('texts the owner has set stay exactly as set, also when others are empty', async ({ page }) => {
  setAllTexts('');
  setTextValue('BTN_SETTINGS', 'Moje ustawienia');
  setTextValue('BTN_BACK', 'Wstecz');
  const l = await labels(page);
  expectAllFilled(l);
  expect(l.settings).toBe('Moje ustawienia');
  expect(l.back).toBe('Wstecz');
  expect(l.title).toBe('We use cookies');
});

test('the settings screen opens and a category expands to a non-empty description when the language row is empty', async ({ page }) => {
  const catBackup = 'zz_scm_cat_backup';
  stack('sql', `DROP TABLE IF EXISTS ${catBackup}`);
  stack('sql', `CREATE TABLE ${catBackup} AS SELECT * FROM ps_scm_cookie_categories_lang`);
  try {
    setAllTexts('');
    stack('sql', "UPDATE ps_scm_cookie_categories_lang SET description=''");
    await page.goto(PRODUCT);
    await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
    await page.locator('#scm-btn-settings').click();
    await expect(page.locator('#scm-screen-settings')).toBeVisible();
    const toggle = page.locator('.scm-cat-toggle[aria-controls]').first();
    await toggle.click();
    const desc = page.locator('#' + (await toggle.getAttribute('aria-controls')));
    await expect(desc).toBeVisible();
    expect((await desc.textContent()).trim().length).toBeGreaterThan(10);
  } finally {
    stack('sql', `UPDATE ps_scm_cookie_categories_lang l JOIN ${catBackup} b ON b.id_category=l.id_category AND b.id_lang=l.id_lang SET l.description=b.description`);
    stack('sql', `DROP TABLE IF EXISTS ${catBackup}`);
  }
});
