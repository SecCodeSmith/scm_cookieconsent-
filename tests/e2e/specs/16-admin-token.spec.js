// OpenSpec change fix-ps9-admin-token, spec admin-request-protection. Scenario names are the spec scenario names.
//
// On PrestaShop 9 Tools::getAdminToken() is a Symfony CSRF token that changes on every request, so the module's own comparison
// with Tools::getAdminTokenLite() rejected the token PrestaShop had just printed into the page. Every success scenario below
// is therefore red on 9.1.5 with 2.4.0 ("Nieprawidlowy token" instead of the confirmation) and green on 8.1.7; the rejection
// scenarios must hold on both versions.
//
// Run on 9.1.5 with SCM_E2E_PS_TAG=9.1.5-apache SCM_E2E_ADMIN_DIR=admin-dev (see README.md).
//
// Assumptions recorded here because the contracts do not spell them out:
//  - the token error is the module's message "Nieprawidlowy token" (with its Polish diacritics), a module error box;
//  - a confirmation is .alert-success/.module_confirmation;
//  - the records counts table is #scm-records-counts and is absent when the token is rejected.
const {
  test, expect, openAdminConfig, configValue, setConfigRow, restoreConfigRow,
} = require('./helpers');
const { openTabWithField, formSnapshot, postForm, actionWithToken } = require('./admin-form');

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 120_000));

const BASIS_KEY = 'SCM_COOKIE_VALUE_BASIS';
const WAIT_KEY = 'SCM_COOKIE_GCM_WAIT_MS';
const NET = 'net_products';
const GROSS = 'gross_total';
const MODULE_TOKEN_ERROR = /Nieprawidłowy token/;
// The core refuses a wrong page token itself on some versions (8.1: the "Invalid security token" page) before the module runs.
const TOKEN_REFUSED = /Nieprawidłowy token|Invalid security token/;
const CONFIRMATION = '.alert-success, .module_confirmation';
const RESTORED_KEYS = [BASIS_KEY, WAIT_KEY];
const savedConfig = {};

let admin;
let configureUrl;

test.beforeAll(async ({ browser }) => {
  RESTORED_KEYS.forEach((name) => { savedConfig[name] = configValue(name); });
  ({ page: admin, configureUrl } = await openAdminConfig(browser));
});

test.afterAll(async () => {
  RESTORED_KEYS.forEach((name) => restoreConfigRow(name, savedConfig[name]));
  await admin.close();
});

test.beforeEach(() => {
  setConfigRow(BASIS_KEY, GROSS);
  setConfigRow(WAIT_KEY, '500');
});

/** The page token PrestaShop printed into the form: the form action's token (or _token) parameter. */
function pageTokenOf(snapshot) {
  const url = new URL(snapshot.action);
  return url.searchParams.get('token') || url.searchParams.get('_token');
}

/**
 * The same token with one character changed so that the decoded value always differs. A 9.x token is three base64url segments
 * joined by '.'; the last character of a segment may carry padding bits that decode to the same bytes, so a middle character of
 * the third segment is replaced. An 8.x token is hex; its first character is replaced.
 */
function withOneCharacterChanged(token) {
  const differentCharacter = (original) => (original === 'A' ? 'B' : 'A');
  const segments = token.split('.');
  if (segments.length === 3) {
    const middle = Math.floor(segments[2].length / 2);
    segments[2] = segments[2].slice(0, middle) + differentCharacter(segments[2][middle]) + segments[2].slice(middle + 1);
    return segments.join('.');
  }
  return differentCharacter(token[0]) + token.slice(1);
}

async function openConversionsTab() {
  const tab = await openTabWithField(admin, configureUrl, BASIS_KEY);
  expect(tab, `a settings tab has a field named ${BASIS_KEY}`).not.toBeNull();
}

async function openGcmTab() {
  await admin.goto(`${configureUrl}&scm_tab=gcm`);
  await expect(admin.locator(`[name="${WAIT_KEY}"]`)).toHaveCount(1);
}

async function clickSaveAndWaitForAnswer(buttonName) {
  await Promise.all([
    admin.waitForLoadState('load'),
    admin.locator(`button[name="${buttonName}"]`).click(),
  ]);
}

test.describe('Konwersje save', () => {
  test('Konwersje save on PrestaShop 9', async () => {
    await openConversionsTab();
    await admin.locator(`[name="${BASIS_KEY}"]`).selectOption(NET);

    await clickSaveAndWaitForAnswer('submitScmConversions');

    expect(await admin.locator('body').innerText(), 'no token error').not.toMatch(MODULE_TOKEN_ERROR);
    await expect(admin.locator(CONFIRMATION).first(), 'the confirmation is shown').toBeVisible();
    expect(configValue(BASIS_KEY), 'the new value is stored').toBe(NET);
  });

  test('Altered token on PrestaShop 9', async () => {
    await openConversionsTab();
    const snapshot = await formSnapshot(admin, BASIS_KEY);
    const altered = withOneCharacterChanged(pageTokenOf(snapshot));

    const response = await postForm(admin, snapshot, BASIS_KEY, NET, actionWithToken(snapshot, altered));

    expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED);
    expect(configValue(BASIS_KEY), 'the stored value basis is unchanged').toBe(GROSS);
  });

  test('Missing token', async () => {
    await openConversionsTab();
    const snapshot = await formSnapshot(admin, BASIS_KEY);

    const response = await postForm(admin, snapshot, BASIS_KEY, NET, actionWithToken(snapshot, null));

    expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED);
    expect(configValue(BASIS_KEY), 'nothing is stored').toBe(GROSS);
  });

  test('Empty token', async () => {
    await openConversionsTab();
    const snapshot = await formSnapshot(admin, BASIS_KEY);

    const response = await postForm(admin, snapshot, BASIS_KEY, NET, actionWithToken(snapshot, ''));

    expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED);
    expect(configValue(BASIS_KEY), 'nothing is stored').toBe(GROSS);
  });
});

test.describe('Consent Mode save', () => {
  test('Consent Mode save on PrestaShop 9', async () => {
    await openGcmTab();
    await admin.locator(`[name="${WAIT_KEY}"]`).fill('700');

    await clickSaveAndWaitForAnswer('submitScmGcm');

    expect(await admin.locator('body').innerText(), 'no token error').not.toMatch(MODULE_TOKEN_ERROR);
    await expect(admin.locator(CONFIRMATION).first(), 'the confirmation is shown').toBeVisible();
    expect(configValue(WAIT_KEY), 'the values are stored').toBe('700');
  });

  test('Saves on PrestaShop 8.1', async () => {
    await openConversionsTab();
    await admin.locator(`[name="${BASIS_KEY}"]`).selectOption(NET);
    await clickSaveAndWaitForAnswer('submitScmConversions');
    await expect(admin.locator(CONFIRMATION).first(), 'Konwersje: the confirmation is shown').toBeVisible();
    expect(configValue(BASIS_KEY)).toBe(NET);

    await openGcmTab();
    await admin.locator(`[name="${WAIT_KEY}"]`).fill('650');
    await clickSaveAndWaitForAnswer('submitScmGcm');
    await expect(admin.locator(CONFIRMATION).first(), 'Consent Mode: the confirmation is shown').toBeVisible();
    expect(configValue(WAIT_KEY)).toBe('650');
  });

  test('Missing token on PrestaShop 8.1', async () => {
    await openGcmTab();
    const snapshot = await formSnapshot(admin, WAIT_KEY);

    const response = await postForm(admin, snapshot, WAIT_KEY, '900', actionWithToken(snapshot, null));

    expect(await response.text(), 'the token error is shown').toMatch(TOKEN_REFUSED);
    expect(configValue(WAIT_KEY), 'nothing is stored').toBe('500');
  });
});

test.describe('Consent records counts', () => {
  async function openRecordsTab() {
    await admin.goto(`${configureUrl}&scm_tab=records`);
    await expect(admin.locator('#scm-records-counts-form')).toHaveCount(1);
  }

  test('Consent-records action on PrestaShop 9', async () => {
    await openRecordsTab();

    await clickSaveAndWaitForAnswer('submitScmConsentCounts');

    expect(await admin.locator('body').innerText(), 'the counts are shown, not the token error').not.toMatch(MODULE_TOKEN_ERROR);
    await expect(admin.locator('#scm-records-counts'), 'the counts table is shown').toBeVisible();
  });

  test('Records field differs from the page token on PrestaShop 9', async () => {
    await openRecordsTab();
    const snapshot = await formSnapshot(admin, 'scm_records_token');
    expect(pageTokenOf(snapshot), 'control: the URL carries a page token').toBeTruthy();

    const response = await postForm(admin, snapshot, 'scm_records_token', 'a-different-token');

    const body = await response.text();
    expect(body, 'the token error is shown').toMatch(MODULE_TOKEN_ERROR);
    expect(body, 'no counts are shown').not.toContain('id="scm-records-counts"');
  });
});
