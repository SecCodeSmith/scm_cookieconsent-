// Consent records (OpenSpec change add-consent-records, specs consent-records and consent-banner-choices).
// Scenario names are the spec scenario names where one exists; the other test names are the ones of the test map
// (design.md, "Test contract", C11, rows 1.3). Red until 2.3.0 (the three tables, the consentrecord front controller,
// data-record-url / data-banner-version, the #scm-consent-id-block, the "Rejestr zgód" admin tab, the purge) exists.
//
// Binding names: design.md, section "Test contract (fixed by the team leader, 2026-11-21)", C1, C3, C5, C6, C7, C8, C10.
// Assumptions taken from that contract, recorded here because the contract does not spell them out:
//  - the shop's optional categories on a fresh install are the ids 2 (functional), 3 (analytics), 4 (marketing) and
//    5 (personalisation); id 1 is the required one, so "accept all" records granted "2,3,4,5" and "reject" records "";
//  - the categories cell of the lookup for an empty list shows "—" on that side: "Zgoda: — | Odmowa: 2, 3, 4, 5";
//  - the label of the consent ID block has no translation in the e2e shop, so it reads as the Polish source text;
//  - a wrong admin token on the delete form is only asserted by its effect (nothing deleted), not by a message,
//    because the contract fixes no text for that case;
//  - the 200 answer of an echoed consent_id carries the same ID back (C5 "the echoed one, or the new one").
//
// Every test starts with an empty rate table and an empty record table (C10); the module is installed fresh once per run
// (C10: stack uninstall, sync, install) and a worker restart after a failing test does not repeat the install.
const fs = require('fs');
const os = require('os');
const path = require('path');
const {
  test, expect, stack, sql, esc, configValue, goRaw, openAdminConfig, clearConsentRateLimits, clearConsentRecords, headVersion,
} = require('./helpers');
const { formSnapshot, postForm, getForm } = require('./admin-form');

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 180_000));

const PORT = process.env.SCM_E2E_PORT || '8088';
const BASE_URL = 'http://localhost:' + PORT;
const FOREIGN_ORIGIN = 'https://evil.example';
const RECORD_TABLE = 'ps_scm_cookie_consent_record';
const VERSION_TABLE = 'ps_scm_cookie_banner_version';
const RATE_TABLE = 'ps_scm_cookie_rate';
const RETENTION_KEY = 'SCM_COOKIE_CONSENT_RETENTION_MONTHS';
const LAST_PURGE_KEY = 'SCM_COOKIE_CONSENT_LAST_PURGE';
const DAILY_KEY = 'SCM_COOKIE_RATE_KEY';
const DAILY_KEY_DAY = 'SCM_COOKIE_RATE_KEY_DAY';
const FOUR_KEYS = [RETENTION_KEY, LAST_PURGE_KEY, DAILY_KEY, DAILY_KEY_DAY];
const LONG_AGO = '2000-01-01 00:00:00';
const CONSENT_ID_PATTERN = /^[0-9a-f]{32}$/;
// harden-privacy-and-consent-register D5: the endpoint answers the signed wire form <id32>.<tag32>; the register stores the 32 hex.
const SIGNED_ID_PATTERN = /^[0-9a-f]{32}.[0-9a-f]{32}$/;
const idPart = (wireId) => wireId.slice(0, 32);
const VERSION_PATTERN = /^[0-9a-f]{16}$/;
const OPTIONAL_CATEGORY_IDS = [2, 3, 4, 5];
const REQUIRED_CATEGORY_ID = 1;
const PER_CLIENT_LIMIT = 10;
const GLOBAL_LIMIT = 600;
const LATEST_SAFE_SECOND = 50;
const PURGE_BATCH = 1000;
const MAX_PURGE_BATCHES_PER_RUN = 2;
const OLD_ROWS = 2500;
const NEW_ROWS = 5;
const ID_LABEL = 'Identyfikator zgody:';
const ID_NOTE = 'Podaj ten identyfikator, jeśli chcesz zapytać o swoją zgodę.';

const MSG_RETENTION_RANGE = 'Okres przechowywania zgód musi być liczbą całkowitą od 13 do 72 miesięcy. Nic nie zostało zapisane.';
const MSG_RETENTION_SAVED = 'Okres przechowywania zgód został zapisany.';
const MSG_LOOKUP_FORMAT = 'Identyfikator zgody to 32 znaki szesnastkowe (0-9, a-f).';
const MSG_LOOKUP_EMPTY = 'Brak zapisów dla tego identyfikatora.';
const MSG_EXPORT_RANGE = 'Zakres eksportu musi mieć format RRRR-MM-DD i obejmować najwyżej 366 dni.';
const MSG_BAD_TOKEN = 'Nieprawidłowy token. Odśwież stronę i spróbuj ponownie.';
const MSG_DELETE_CONFIRM = 'Usunąć wszystkie zapisy tego identyfikatora zgody? Tej operacji nie można cofnąć.';
const MSG_VERSION_UNKNOWN = 'Nie znaleziono tej wersji baneru.';

const GENERIC_ERROR = { status: 'error' };

/** Default category descriptions of a fresh install (design D8 / C8), by category id and language. */
const DEFAULT_DESCRIPTIONS = {
  3: {
    pl: 'Pomagają zrozumieć, jak użytkownicy korzystają ze sklepu, abyśmy mogli go ulepszać. Dostawcy: Google Analytics 4 i Microsoft Clarity. Dane mogą być przekazywane do USA na podstawie unijno-amerykańskich ram ochrony danych osobowych (EU-US Data Privacy Framework).',
    en: 'Help us understand how visitors use the store so we can improve it. Providers: Google Analytics 4 and Microsoft Clarity. Data may be transferred to the USA under the EU-US Data Privacy Framework.',
    de: 'Helfen uns zu verstehen, wie Besucher den Shop nutzen, damit wir ihn verbessern können. Anbieter: Google Analytics 4 und Microsoft Clarity. Daten können auf Grundlage des EU-US Data Privacy Framework in die USA übermittelt werden.',
    fr: "Nous aident à comprendre comment les visiteurs utilisent la boutique afin de l'améliorer. Prestataires : Google Analytics 4 et Microsoft Clarity. Les données peuvent être transférées vers les États-Unis au titre du cadre de protection des données UE-États-Unis (EU-US Data Privacy Framework).",
  },
  4: {
    pl: 'Służą do wyświetlania spersonalizowanych reklam i mierzenia ich skuteczności. Dostawcy: Google Ads i Meta Pixel. Dane mogą być przekazywane do USA na podstawie unijno-amerykańskich ram ochrony danych osobowych (EU-US Data Privacy Framework).',
    en: 'Used to display personalised ads and measure their effectiveness. Providers: Google Ads and Meta Pixel. Data may be transferred to the USA under the EU-US Data Privacy Framework.',
    de: 'Dienen der Anzeige personalisierter Werbung und der Messung ihrer Wirksamkeit. Anbieter: Google Ads und Meta Pixel. Daten können auf Grundlage des EU-US Data Privacy Framework in die USA übermittelt werden.',
    fr: "Servent à afficher des publicités personnalisées et à mesurer leur efficacité. Prestataires : Google Ads et Meta Pixel. Les données peuvent être transférées vers les États-Unis au titre du cadre de protection des données UE-États-Unis (EU-US Data Privacy Framework).",
  },
};

/* ---------- state and SQL helpers ---------- */

const moduleVersion = () => {
  const rows = sql("SELECT version FROM ps_module WHERE name='scm_cookieconsent'");
  return rows.length ? rows[0][0] : null;
};

/** Writes a configuration row, creating it when the installed module does not know the key (yet). */
const setConfig = (name, value) => {
  if (configValue(name) === null) {
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${esc(name)}', '${esc(value)}', NOW(), NOW())`);
    return;
  }
  sql(`UPDATE ps_configuration SET value='${esc(value)}', date_upd=NOW() WHERE name='${esc(name)}'`);
};

const count = (table, where = '1=1') => Number(sql(`SELECT COUNT(*) FROM ${table} WHERE ${where}`)[0][0]);
const recordCount = () => count(RECORD_TABLE);
const recordsOf = (consentId) => sql(
  `SELECT action, granted, banner_version FROM ${RECORD_TABLE} WHERE consent_id='${esc(consentId)}' ORDER BY recorded_at ASC, id_record ASC`
);

/** One record row written by SQL (admin and purge arrangements). `at` is a SQL expression or a quoted-free datetime string. */
function insertRecord({ consentId, at, action = 'save_selection', granted = '', version = 'aaaaaaaaaaaaaaaa' }) {
  const when = /^\d{4}-\d{2}-\d{2} /.test(at) ? `'${esc(at)}'` : at;
  sql(
    `INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version) ` +
    `VALUES (1, '${esc(consentId)}', ${when}, '${action}', '${esc(granted)}', '${esc(version)}')`
  );
}

const idFor = (n) => String(n).padStart(32, '0');

/** The database clock's second: a test that fills a one-minute window starts early in the minute (C10). */
async function waitForSafeSecond() {
  for (;;) {
    const second = Number(sql('SELECT SECOND(NOW())')[0][0]);
    if (second < LATEST_SAFE_SECOND) { return; }
    await new Promise((resolve) => setTimeout(resolve, (60 - second) * 1000 + 500));
  }
}

const INSTALL_MARKER = path.join(os.tmpdir(), `scm-e2e-13-fresh-${PORT}-${process.ppid}`);

/** Fresh install once per run (C10); a worker restarted after a failing test finds the marker and keeps the install. */
function freshInstallOncePerRun() {
  if (fs.existsSync(INSTALL_MARKER) && moduleVersion() !== null) { return; }
  stack('uninstall');
  stack('sync');
  stack('install');
  fs.writeFileSync(INSTALL_MARKER, 'installed');
}

test.beforeAll(() => { freshInstallOncePerRun(); });

test.beforeEach(() => {
  clearConsentRateLimits();
  clearConsentRecords();
});

test.afterAll(() => {
  stack('sync');
  if (moduleVersion() === null) { stack('install'); }
});

/* ---------- storefront helpers ---------- */

/** Endpoint URL and banner version, read from the banner (never hard-coded, C10). */
async function bannerData(page) {
  const banner = page.locator('#scm-cookie-banner');
  return {
    url: await banner.getAttribute('data-record-url'),
    version: await banner.getAttribute('data-banner-version'),
  };
}

const consentIdOf = (page) => page.evaluate(() => (window.SCM_Consent && window.SCM_Consent.status().consentId) || null);

async function waitForConsentId(page) {
  await expect.poll(() => consentIdOf(page), { message: 'the server issued a consent ID and the banner stored it' }).toMatch(CONSENT_ID_PATTERN);
  return consentIdOf(page);
}

/** First visit: the banner is open, nothing stored. */
async function openFirstVisit(page, url = '/') {
  await goRaw(page, url);
  await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
}

async function openSettingsFromFooter(page) {
  const banner = page.locator('#scm-cookie-banner');
  // Right after a choice the banner is still playing its closing animation (data-state="closing", not yet
  // hidden): wait for the close to finish, otherwise it counts as open and the settings click races it.
  await expect(banner).not.toHaveAttribute('data-state', 'closing');
  if (!(await banner.isVisible())) {
    const link = page.locator('.scm-footer-link a.scm-reopen-link');
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await banner.waitFor({ state: 'visible' });
  }
  const settingsButton = page.locator('#scm-btn-settings');
  if (await settingsButton.isVisible()) { await settingsButton.click(); }
  await page.locator('#scm-screen-settings').waitFor({ state: 'visible' });
}

/** Switch exactly the given optional category ids on, then "Zapisz wybór". */
async function saveSelection(page, ids) {
  await openSettingsFromFooter(page);
  for (const id of OPTIONAL_CATEGORY_IDS) {
    const toggle = page.locator(`.scm-toggle[data-category-id="${id}"]`);
    if (((await toggle.getAttribute('aria-checked')) === 'true') !== ids.includes(id)) { await toggle.click(); }
  }
  await page.locator('#scm-btn-save').click();
  await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
}

/* ---------- raw endpoint helpers ---------- */

const validBody = (version, overrides = {}) => ({ action: 'save_selection', granted: [3], banner_version: version, ...overrides });

/** A raw request through page.request. Playwright sends no Origin or Referer by itself, so each case adds what it needs. */
function send(page, url, { method = 'POST', origin = BASE_URL, referer, contentType = 'application/json', body, extraHeaders = {} } = {}) {
  const headers = { ...extraHeaders };
  if (origin) { headers.Origin = origin; }
  if (referer) { headers.Referer = referer; }
  if (contentType) { headers['Content-Type'] = contentType; }
  const data = body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body));
  return page.request.fetch(url, { method, headers, data, failOnStatusCode: false });
}

/** Every refusal of checks 1-5 and 7 of C5 as [label, expected status, request]. */
const rejections = (page, { url, version }) => [
  ['GET', 405, () => send(page, url, { method: 'GET' })],
  ['foreign Origin', 403, () => send(page, url, { origin: FOREIGN_ORIGIN, body: validBody(version) })],
  ['no Origin and no Referer', 403, () => send(page, url, { origin: null, body: validBody(version) })],
  ['foreign Origin with an own Referer', 403, () => send(page, url, { origin: FOREIGN_ORIGIN, referer: BASE_URL + '/', body: validBody(version) })],
  ['text/plain', 415, () => send(page, url, { contentType: 'text/plain', body: validBody(version) })],
  ['3000 bytes', 413, () => send(page, url, { body: { ...validBody(version), pad: 'x'.repeat(3000) } })],
  ['bad JSON', 400, () => send(page, url, { body: '{"action":' })],
  ['extra key', 400, () => send(page, url, { body: { ...validBody(version), extra: 1 } })],
  ['missing key', 400, () => send(page, url, { body: { action: 'accept_all', banner_version: version } })],
  ['unknown action', 400, () => send(page, url, { body: validBody(version, { action: 'delete_everything' }) })],
  ['unknown category', 400, () => send(page, url, { body: validBody(version, { granted: [9999] }) })],
  ['required category', 400, () => send(page, url, { body: validBody(version, { granted: [REQUIRED_CATEGORY_ID] }) })],
  ['unknown banner version', 400, () => send(page, url, { body: validBody('ffffffffffffffff') })],
];

/* =====================================================================================================
   Install, version and default texts
   ===================================================================================================== */

test('the module is at the head version with the three tables and the default retention', () => {
  expect(moduleVersion()).toBe(headVersion());
  expect(configValue(RETENTION_KEY)).toBe('24');
});

test('a fresh install creates the three tables, the retention 24 and the new analytics and marketing texts in every seeded language', () => {
  [RECORD_TABLE, VERSION_TABLE, RATE_TABLE].forEach((table) => expect(sql(`SHOW TABLES LIKE '${table}'`), table + ' exists').toHaveLength(1));
  expect(configValue(RETENTION_KEY)).toBe('24');
  const rows = sql(
    'SELECT cl.id_category, l.iso_code, cl.description FROM ps_scm_cookie_categories_lang cl ' +
    'JOIN ps_lang l ON l.id_lang = cl.id_lang WHERE cl.id_category IN (3, 4) ORDER BY cl.id_category, l.iso_code'
  );
  expect(rows.length, 'analytics and marketing have texts in at least one language').toBeGreaterThanOrEqual(2);
  for (const [categoryId, iso, description] of rows) {
    const expected = DEFAULT_DESCRIPTIONS[categoryId][iso] || DEFAULT_DESCRIPTIONS[categoryId].en;
    expect(description, `category ${categoryId} in ${iso}`).toBe(expected);
  }
});

/* =====================================================================================================
   Banner attributes and the settings screen (consent-banner-choices)
   ===================================================================================================== */

test('the banner carries a 16-hex data-banner-version and the record URL', async ({ page }) => {
  await goRaw(page, '/');
  const { url, version } = await bannerData(page);
  expect(version).toMatch(VERSION_PATTERN);
  expect(url).toMatch(/^http:\/\/localhost:\d+\/.*consentrecord/);
  expect(count(VERSION_TABLE, `banner_version='${esc(version)}'`), 'the texts of this fingerprint are stored').toBeGreaterThanOrEqual(1);
});

test('First visit', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-settings').click();
  await page.locator('#scm-screen-settings').waitFor({ state: 'visible' });
  const block = page.locator('#scm-consent-id-block');
  await expect(block, 'the block exists in the banner').toHaveCount(1);
  await expect(block).toHaveAttribute('hidden', '');
  await expect(page.locator('#scm-consent-id')).toHaveText('');
  expect(await consentIdOf(page)).toBeNull();
});

test('the settings screen shows no ID before the first choice', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-settings').click();
  await page.locator('#scm-screen-settings').waitFor({ state: 'visible' });
  await expect(page.locator('#scm-consent-id-block')).toHaveCount(1);
  await expect(page.locator('#scm-consent-id-block')).toBeHidden();
  await expect(page.locator('#scm-consent-id')).not.toContainText(ID_LABEL);
});

test('Returning visitor opens settings', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-reject-all').click();
  const consentId = await waitForConsentId(page);

  await page.reload();
  await openSettingsFromFooter(page);

  await expect(page.locator('#scm-consent-id-block')).toBeVisible();
  await expect(page.locator('#scm-consent-id')).toHaveText(`${ID_LABEL} ${consentId}`);
});

test('shows Identyfikator zgody: <ID> and the note after a choice and after a reload', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-accept-all').click();
  const consentId = await waitForConsentId(page);

  await openSettingsFromFooter(page);
  await expect(page.locator('#scm-consent-id-block')).toBeVisible();
  await expect(page.locator('#scm-consent-id')).toHaveText(`${ID_LABEL} ${consentId}`);
  await expect(page.locator('#scm-consent-id-note')).toHaveText(ID_NOTE);

  await page.reload();
  await openSettingsFromFooter(page);
  await expect(page.locator('#scm-consent-id')).toHaveText(`${ID_LABEL} ${consentId}`);
  await expect(page.locator('#scm-consent-id-note')).toHaveText(ID_NOTE);
});

/* =====================================================================================================
   Every saved choice is recorded
   ===================================================================================================== */

test('accept all stores an accept_all row', async ({ page }) => {
  await openFirstVisit(page);
  const { version } = await bannerData(page);
  await page.locator('#scm-btn-accept-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toEqual([['accept_all', OPTIONAL_CATEGORY_IDS.join(','), version]]);
});

test('First choice', async ({ page }) => {
  await openFirstVisit(page);
  const { version } = await bannerData(page);
  expect(await consentIdOf(page)).toBeNull();
  await page.locator('#scm-btn-reject-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toEqual([['reject_optional', '', version]]);
  const stored = decodeURIComponent((await page.context().cookies()).find((cookie) => cookie.name === 'scm_consent').value);
  expect(JSON.parse(stored).__id, 'the signed id sits in the consent store next to the choice').toMatch(SIGNED_ID_PATTERN);
  expect(idPart(JSON.parse(stored).__id), 'its first 32 characters are the id the register stores').toBe(consentId);
});

test('reject optional stores reject_optional with every optional category denied', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-reject-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId).map(([action, granted]) => [action, granted])).toEqual([['reject_optional', '']]);
});

test('save selection stores the chosen ids', async ({ page }) => {
  await openFirstVisit(page);
  const { version } = await bannerData(page);
  await saveSelection(page, [3, 4]);
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toEqual([['save_selection', '3,4', version]]);
});

test('Later change', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-reject-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toHaveLength(1);
  const firstRow = sql(`SELECT id_record, consent_id, recorded_at, action, granted, banner_version FROM ${RECORD_TABLE} WHERE consent_id='${consentId}'`);

  await saveSelection(page, [3]);

  await expect.poll(() => recordsOf(consentId).map(([action, granted]) => [action, granted])).toEqual([['reject_optional', ''], ['save_selection', '3']]);
  expect(sql(`SELECT id_record, consent_id, recorded_at, action, granted, banner_version FROM ${RECORD_TABLE} WHERE consent_id='${consentId}' ORDER BY id_record LIMIT 1`), 'the first record is unchanged').toEqual(firstRow);
});

test('a later change from the footer adds a second row under the same ID and leaves the first', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-accept-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toHaveLength(1);

  await page.locator('.scm-footer-link a.scm-reopen-link').scrollIntoViewIfNeeded();
  await page.locator('.scm-footer-link a.scm-reopen-link').click();
  await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
  await page.locator('#scm-btn-reject-all').click();
  await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });

  await expect.poll(() => recordsOf(consentId).map(([action]) => action)).toEqual(['accept_all', 'reject_optional']);
  expect(await consentIdOf(page), 'the same ID is kept').toBe(consentId);
});

test('No personal data', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-accept-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toHaveLength(1);
  const columns = sql(`SHOW COLUMNS FROM ${RECORD_TABLE}`).map((row) => row[0]);
  expect(columns).toEqual(['id_record', 'id_shop', 'consent_id', 'recorded_at', 'action', 'granted', 'banner_version', 'choice_page']);
  const [[rowText]] = sql(`SELECT CONCAT_WS('|', id_record, id_shop, consent_id, recorded_at, action, granted, banner_version) FROM ${RECORD_TABLE}`);
  ['127.', '172.', 'Mozilla', 'Chrome', 'Edg', 'localhost', 'http', '@'].forEach((fragment) => expect(rowText).not.toContain(fragment));
});

test('the stored row has only the seven contracted columns and no address, agent or URL', async ({ page }) => {
  await openFirstVisit(page);
  await page.locator('#scm-btn-accept-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toHaveLength(1);
  const columns = sql(`SHOW COLUMNS FROM ${RECORD_TABLE}`).map((row) => row[0]);
  expect(columns.filter((name) => name !== 'id_record')).toEqual(['id_shop', 'consent_id', 'recorded_at', 'action', 'granted', 'banner_version', 'choice_page']);
  const [[rowText]] = sql(`SELECT CONCAT_WS('|', id_record, id_shop, consent_id, recorded_at, action, granted, banner_version) FROM ${RECORD_TABLE}`);
  ['127.', '172.', 'Mozilla', 'Chrome', 'localhost'].forEach((fragment) => expect(rowText).not.toContain(fragment));
});

/* =====================================================================================================
   The record endpoint
   ===================================================================================================== */

test.describe('Consent record endpoint', () => {
  let endpoint;

  test.beforeEach(async ({ page }) => {
    await goRaw(page, '/');
    endpoint = await bannerData(page);
    expect(endpoint.url, 'the banner names the record endpoint').toBeTruthy();
    expect(endpoint.version, 'the banner carries a version').toMatch(VERSION_PATTERN);
  });

  test('Wrong method', async ({ page }) => {
    const response = await send(page, endpoint.url, { method: 'GET' });
    expect(response.status()).toBe(405);
    expect(recordCount()).toBe(0);
  });

  test('GET gives 405 with Allow: POST', async ({ page }) => {
    const response = await send(page, endpoint.url, { method: 'GET' });
    expect(response.status()).toBe(405);
    expect(response.headers().allow).toBe('POST');
    expect(await response.json()).toEqual(GENERIC_ERROR);
  });

  test('HEAD, PUT and OPTIONS give 405 as well', async ({ page }) => {
    for (const method of ['HEAD', 'PUT', 'OPTIONS']) {
      const response = await send(page, endpoint.url, { method, body: method === 'PUT' ? validBody(endpoint.version) : undefined });
      expect(response.status(), method).toBe(405);
    }
    expect(recordCount()).toBe(0);
  });

  test('Foreign origin', async ({ page }) => {
    const response = await send(page, endpoint.url, { origin: FOREIGN_ORIGIN, body: validBody(endpoint.version) });
    expect(response.status()).toBe(403);
    expect(recordCount()).toBe(0);
  });

  test('a foreign Origin gives 403', async ({ page }) => {
    const response = await send(page, endpoint.url, { origin: FOREIGN_ORIGIN, body: validBody(endpoint.version) });
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(GENERIC_ERROR);
  });

  test('no Origin and no Referer gives 403', async ({ page }) => {
    const response = await send(page, endpoint.url, { origin: null, body: validBody(endpoint.version) });
    expect(response.status()).toBe(403);
    expect(await response.json()).toEqual(GENERIC_ERROR);
  });

  test('a foreign Origin with an own Referer gives 403', async ({ page }) => {
    const response = await send(page, endpoint.url, { origin: FOREIGN_ORIGIN, referer: BASE_URL + '/', body: validBody(endpoint.version) });
    expect(response.status()).toBe(403);
  });

  test('a text/plain body gives 415', async ({ page }) => {
    const response = await send(page, endpoint.url, { contentType: 'text/plain', body: validBody(endpoint.version) });
    expect(response.status()).toBe(415);
    expect(await response.json()).toEqual(GENERIC_ERROR);
  });

  test('a 3000-byte body gives 413', async ({ page }) => {
    const response = await send(page, endpoint.url, { body: { ...validBody(endpoint.version), pad: 'x'.repeat(3000) } });
    expect(response.status()).toBe(413);
    expect(await response.json()).toEqual(GENERIC_ERROR);
  });

  test('bad JSON, an extra key and a missing key give 400', async ({ page }) => {
    const badJson = await send(page, endpoint.url, { body: '{"action":' });
    const extraKey = await send(page, endpoint.url, { body: { ...validBody(endpoint.version), extra: 1 } });
    const missingKey = await send(page, endpoint.url, { body: { action: 'accept_all', banner_version: endpoint.version } });
    expect([badJson.status(), extraKey.status(), missingKey.status()]).toEqual([400, 400, 400]);
    expect(await badJson.json()).toEqual(GENERIC_ERROR);
  });

  test('Unknown category or action', async ({ page }) => {
    const unknownCategory = await send(page, endpoint.url, { body: validBody(endpoint.version, { granted: [9999] }) });
    const unknownAction = await send(page, endpoint.url, { body: validBody(endpoint.version, { action: 'delete_everything' }) });
    expect([unknownCategory.status(), unknownAction.status()]).toEqual([400, 400]);
    expect(recordCount()).toBe(0);
  });

  test('an unknown category key gives 400', async ({ page }) => {
    const response = await send(page, endpoint.url, { body: validBody(endpoint.version, { granted: [9999] }) });
    expect(response.status()).toBe(400);
    expect(await response.json()).toEqual(GENERIC_ERROR);
  });

  test('a required or inactive category key gives 400', async ({ page }) => {
    const required = await send(page, endpoint.url, { body: validBody(endpoint.version, { granted: [REQUIRED_CATEGORY_ID] }) });
    expect(required.status()).toBe(400);
    sql('UPDATE ps_scm_cookie_categories SET active=0 WHERE id_category=5');
    try {
      const inactive = await send(page, endpoint.url, { body: validBody(endpoint.version, { granted: [5] }) });
      expect(inactive.status()).toBe(400);
    } finally {
      sql('UPDATE ps_scm_cookie_categories SET active=1 WHERE id_category=5');
    }
    expect(recordCount()).toBe(0);
  });

  test('an unknown action gives 400', async ({ page }) => {
    const response = await send(page, endpoint.url, { body: validBody(endpoint.version, { action: 'delete_everything' }) });
    expect(response.status()).toBe(400);
  });

  test('an unknown banner_version gives 400', async ({ page }) => {
    const response = await send(page, endpoint.url, { body: validBody('ffffffffffffffff') });
    expect(response.status()).toBe(400);
    expect(recordCount()).toBe(0);
  });

  test('each rejection stores nothing', async ({ page }) => {
    for (const [label, status, request] of rejections(page, endpoint)) {
      const response = await request();
      expect(response.status(), label).toBe(status);
    }
    expect(recordCount()).toBe(0);
  });

  test('the checks before the rate limit create no rate row', async ({ page }) => {
    const cheapLabels = ['GET', 'foreign Origin', 'no Origin and no Referer', 'foreign Origin with an own Referer', 'text/plain', '3000 bytes', 'bad JSON', 'extra key', 'missing key'];
    const cheapChecks = rejections(page, endpoint).filter(([label]) => cheapLabels.includes(label));
    for (const [label, status, request] of cheapChecks) {
      expect((await request()).status(), label).toBe(status);
    }
    expect(count(RATE_TABLE), 'no rate row after refusals by method, origin, content type, size and shape').toBe(0);
  });

  test('the 200 body is {status:ok, consent_id} and the headers are no-store and noindex', async ({ page }) => {
    const response = await send(page, endpoint.url, { body: validBody(endpoint.version) });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(['consent_id', 'status']);
    expect(body.status).toBe('ok');
    expect(body.consent_id).toMatch(SIGNED_ID_PATTERN);
    const headers = response.headers();
    expect(headers['cache-control']).toContain('no-store');
    expect(headers['x-robots-tag']).toContain('noindex');
    expect(headers['content-type']).toContain('application/json');
    Object.keys(headers).forEach((name) => expect(name, 'no CORS header is ever sent').not.toMatch(/^access-control-/));
    expect(recordsOf(idPart(body.consent_id))).toEqual([['save_selection', '3', endpoint.version]]);

    const echoed = await send(page, endpoint.url, { body: validBody(endpoint.version, { consent_id: body.consent_id, action: 'accept_all', granted: [2, 3, 4, 5] }) });
    expect(echoed.status()).toBe(200);
    expect((await echoed.json()).consent_id, 'the signed form of the same ID is answered').toBe(body.consent_id);
    expect(recordsOf(idPart(body.consent_id))).toHaveLength(2);
  });

  test('Flood from one client', async ({ page }) => {
    await waitForSafeSecond();
    for (let i = 0; i < PER_CLIENT_LIMIT; i += 1) {
      expect((await send(page, endpoint.url, { body: validBody(endpoint.version) })).status(), `post ${i + 1}`).toBe(200);
    }
    const refused = await send(page, endpoint.url, { body: validBody(endpoint.version) });
    expect(refused.status()).toBe(429);
    expect(recordCount(), 'the 11th is not stored').toBe(PER_CLIENT_LIMIT);
  });

  // Design C14. The e2e stack is not a Cloudflare address, so the forged header must be ignored: this is a regression
  // guard that passes before and after the change.
  test('Flood from one client with a forged CF-Connecting-IP on every post', async ({ page }) => {
    await waitForSafeSecond();
    for (let i = 0; i < PER_CLIENT_LIMIT; i += 1) {
      const forged = { 'CF-Connecting-IP': `203.0.113.${i + 1}` };
      expect((await send(page, endpoint.url, { body: validBody(endpoint.version), extraHeaders: forged })).status(), `post ${i + 1}`).toBe(200);
    }
    const refused = await send(page, endpoint.url, { body: validBody(endpoint.version), extraHeaders: { 'CF-Connecting-IP': '198.51.100.99' } });
    expect(refused.status()).toBe(429);
    expect(recordCount(), 'the 11th is not stored').toBe(PER_CLIENT_LIMIT);
  });

  test('the 11th valid post in a minute gives 429 with Retry-After', async ({ page }) => {
    await waitForSafeSecond();
    for (let i = 0; i < PER_CLIENT_LIMIT; i += 1) {
      expect((await send(page, endpoint.url, { body: validBody(endpoint.version) })).status()).toBe(200);
    }
    const refused = await send(page, endpoint.url, { body: validBody(endpoint.version) });
    expect(refused.status()).toBe(429);
    expect(refused.headers()['retry-after']).toBe('60');
    expect(await refused.json()).toEqual(GENERIC_ERROR);
  });

  test('the global row at 600 gives 429', async ({ page }) => {
    await waitForSafeSecond();
    const [[windowStart]] = sql('SELECT UNIX_TIMESTAMP() - UNIX_TIMESTAMP() % 60');
    sql(`INSERT INTO ${RATE_TABLE} (bucket_key, window_start, hits) VALUES ('*', ${Number(windowStart)}, ${GLOBAL_LIMIT})`);
    const refused = await send(page, endpoint.url, { body: validBody(endpoint.version) });
    expect(refused.status()).toBe(429);
    expect(refused.headers()['retry-after']).toBe('60');
    expect(recordCount()).toBe(0);
  });

  test('the client key changes after the daily rotation', async ({ page }) => {
    await waitForSafeSecond();
    expect((await send(page, endpoint.url, { body: validBody(endpoint.version) })).status()).toBe(200);
    // Only the per-client minute keys (32 hex): the new-visitor global '*', the known ceiling and the day counters (day:, cid:, nid:) are not client keys.
    const clientKeys = () => sql(`SELECT bucket_key FROM ${RATE_TABLE} WHERE bucket_key REGEXP '^[0-9a-f]{32}$' ORDER BY bucket_key`).map((row) => row[0]);
    const [firstClientKey] = clientKeys();
    expect(firstClientKey).toMatch(CONSENT_ID_PATTERN);
    const firstDailyKey = configValue(DAILY_KEY);
    expect(firstDailyKey).toMatch(/^[0-9a-f]{64}$/);

    sql(`UPDATE ps_configuration SET value='2000-01-01' WHERE name='${DAILY_KEY_DAY}'`);
    expect((await send(page, endpoint.url, { body: validBody(endpoint.version) })).status()).toBe(200);

    const keys = clientKeys();
    expect(keys, 'the second post is counted under a new client key').toHaveLength(2);
    expect(keys.filter((key) => key !== firstClientKey)).toHaveLength(1);
    expect(configValue(DAILY_KEY)).toMatch(/^[0-9a-f]{64}$/);
    expect(configValue(DAILY_KEY)).not.toBe(firstDailyKey);
    // The module stamps the day with PHP date() in the shop time zone (PS_TIMEZONE), not the database clock
    // (UTC on the stack): around midnight the two dates differ.
    const [[shopTimeZone]] = sql("SELECT value FROM ps_configuration WHERE name='PS_TIMEZONE' LIMIT 1");
    const today = new Date().toLocaleString('sv-SE', { timeZone: shopTimeZone }).slice(0, 10);
    expect(configValue(DAILY_KEY_DAY)).toBe(today);
  });
});

/* =====================================================================================================
   Saving a choice never waits for the record
   ===================================================================================================== */

test('Record endpoint unavailable', async ({ page }) => {
  await openFirstVisit(page);
  const attempts = [];
  await page.route(/consentrecord/, (route) => { attempts.push(route.request().method()); return route.abort(); });
  await page.locator('#scm-btn-reject-all').click();
  await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
  await expect.poll(() => attempts.length, { message: 'the banner tried to send the record' }).toBe(1);
  expect((await page.context().cookies()).some((cookie) => cookie.name === 'scm_consent'), 'the choice is stored').toBe(true);
});

// harden-privacy-and-consent-register D7: a record answered 429, 5xx or lost to a network error is retried (at +5 s and +65 s);
// a page left meanwhile loses the retry, not the choice. The earlier version of this test counted exactly one attempt per record.
test('a refused record (route aborted, then 429) still closes the banner, stores the choice and shows no error', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(String(error)));
  await openFirstVisit(page);
  const attempts = [];
  const storedChoice = async () => (await page.context().cookies()).find((cookie) => cookie.name === 'scm_consent');

  await page.route(/consentrecord/, (route) => { attempts.push('aborted'); return route.abort(); });
  await page.locator('#scm-btn-reject-all').click();
  await page.locator('#scm-cookie-banner').waitFor({ state: 'hidden' });
  await expect.poll(() => attempts.length, { message: 'the first record was attempted' }).toBeGreaterThanOrEqual(1);
  expect(await storedChoice(), 'the choice is stored although the record failed').toBeTruthy();

  await page.unroute(/consentrecord/);
  await page.route(/consentrecord/, (route) => {
    attempts.push('429');
    return route.fulfill({ status: 429, contentType: 'application/json', headers: { 'Retry-After': '60' }, body: '{"status":"error"}' });
  });
  await expect.poll(() => attempts.includes('429'), { message: 'the retry reached the refusing endpoint', timeout: 30000 }).toBe(true);

  await expect(page.locator('#scm-cookie-banner')).toBeHidden();
  expect(await consentIdOf(page), 'a refused record issues no ID').toBeNull();
  expect(pageErrors).toEqual([]);
  expect(await page.locator('.scm-error, [role="alert"]').count(), 'no error is shown to the visitor').toBe(0);
  expect(recordCount()).toBe(0);

  await page.unroute(/consentrecord/);
  await page.reload();
  await saveSelection(page, [3, 4]);
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId).map(([action, granted]) => [action, granted])).toEqual([['save_selection', '3,4']]);
});

/* =====================================================================================================
   Banner version (fingerprint)
   ===================================================================================================== */

const EDIT_MARKER = ' (zmiana testowa)';

/** The visitor saves a choice, the analytics description is edited, the visitor saves again: two fingerprints under one ID. */
async function recordsUnderTwoFingerprints(page) {
  const original = sql('SELECT id_lang, description FROM ps_scm_cookie_categories_lang WHERE id_category=3');
  expect(original.length).toBeGreaterThan(0);
  await openFirstVisit(page);
  const first = (await bannerData(page)).version;
  await page.locator('#scm-btn-reject-all').click();
  const consentId = await waitForConsentId(page);
  await expect.poll(() => recordsOf(consentId)).toHaveLength(1);
  try {
    sql(`UPDATE ps_scm_cookie_categories_lang SET description=CONCAT(description, '${esc(EDIT_MARKER)}') WHERE id_category=3`);
    await page.reload();
    const second = (await bannerData(page)).version;
    await saveSelection(page, [3]);
    await expect.poll(() => recordsOf(consentId)).toHaveLength(2);
    return { consentId, first, second };
  } finally {
    original.forEach(([idLang, description]) => sql(
      `UPDATE ps_scm_cookie_categories_lang SET description='${esc(description)}' WHERE id_category=3 AND id_lang=${Number(idLang)}`
    ));
  }
}

test('editing a category description changes the fingerprint and both versions are stored', async ({ page }) => {
  const { consentId, first, second } = await recordsUnderTwoFingerprints(page);
  expect(first).toMatch(VERSION_PATTERN);
  expect(second).toMatch(VERSION_PATTERN);
  expect(second).not.toBe(first);
  expect(recordsOf(consentId).map((row) => row[2])).toEqual([first, second]);
  expect(count(VERSION_TABLE, `banner_version IN ('${first}', '${second}')`), 'the texts of both fingerprints are stored').toBeGreaterThanOrEqual(2);
});

/* =====================================================================================================
   Admin register
   ===================================================================================================== */

test.describe('Admin consent register', () => {
  const LOOKUP_ID = '0123456789abcdef0123456789abcdef';
  const OTHER_ID = 'abcdefabcdefabcdefabcdefabcdefab';
  const ARRANGED_VERSION = 'a1b2c3d4e5f60718';
  const MISSING_VERSION = 'eeeeeeeeeeeeeeee';
  const TEXTS_JSON = JSON.stringify({
    texts: { TITLE: 'Cookies' },
    categories: [
      { id: 1, required: true, name: 'Niezbędne', description: 'D1' },
      { id: 2, required: false, name: 'Funkcjonalne', description: 'D2' },
      { id: 3, required: false, name: 'Analityczne', description: 'D3' },
      { id: 4, required: false, name: 'Marketingowe', description: 'D4' },
      { id: 5, required: false, name: 'Personalizacja', description: 'D5' },
    ],
  });

  let admin;
  let configureUrl;

  test.beforeAll(async ({ browser }) => {
    ({ page: admin, configureUrl } = await openAdminConfig(browser));
  });
  test.afterAll(async () => { await admin.close(); });
  test.beforeEach(() => { setConfig(RETENTION_KEY, '24'); });

  async function openRecords() {
    await admin.goto(configureUrl);
    await admin.locator('a[data-scm-tab="records"]').first().click();
    await admin.waitForLoadState('load');
    await expect(admin.locator('#scm-records-tab')).toHaveCount(1);
  }

  const recordsToken = () => admin.locator('input[name="scm_records_token"]').first().inputValue();

  async function lookup(consentId) {
    await openRecords();
    const field = admin.locator('#scm-records-lookup-id');
    await field.fill(consentId);
    await field.evaluate((el) => { el.form.noValidate = true; });
    await admin.locator('#scm-records-lookup-submit').click();
    await admin.waitForLoadState('load');
  }

  /** The export form's action and its own fields, with the dates replaced and the token optionally replaced or dropped. */
  async function exportForm(from, to, { token } = {}) {
    await openRecords();
    const form = await admin.locator('#scm-records-export-form').evaluate((el) => {
      const fields = {};
      el.querySelectorAll('input[name]').forEach((input) => { fields[input.name] = input.value; });
      return { method: el.method, action: el.action, fields };
    });
    expect(form.method.toLowerCase()).toBe('post');
    const fields = { ...form.fields, scm_export_from: from, scm_export_to: to };
    if (token === null) { delete fields.scm_records_token; } else if (token !== undefined) { fields.scm_records_token = token; }
    return { action: form.action, fields };
  }

  /** The export submitted the way the form does: a POST of its fields to its action. */
  async function postExport(from, to, options) {
    const { action, fields } = await exportForm(from, to, options);
    return admin.request.post(action, { form: fields, failOnStatusCode: false });
  }

  const csvLines = async (response) => (await response.text()).split('\r\n');

  function arrangeLookupRecords() {
    sql(
      `INSERT INTO ${VERSION_TABLE} (banner_version, id_shop, id_lang, texts_json, first_seen_at) ` +
      `VALUES ('${ARRANGED_VERSION}', 1, 1, '${esc(TEXTS_JSON)}', '2026-11-01 09:00:00') ON DUPLICATE KEY UPDATE texts_json=VALUES(texts_json)`
    );
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 10:00:00', action: 'accept_all', granted: '2,3,4,5', version: ARRANGED_VERSION });
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 11:00:00', action: 'save_selection', granted: '3,4', version: ARRANGED_VERSION });
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 12:00:00', action: 'reject_optional', granted: '', version: ARRANGED_VERSION });
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 13:00:00', action: 'save_selection', granted: '3', version: MISSING_VERSION });
  }

  test.afterEach(() => { sql(`DELETE FROM ${VERSION_TABLE} WHERE banner_version='${ARRANGED_VERSION}'`); });

  test('the admin has a Rejestr zgód tab for the records', async () => {
    await admin.goto(configureUrl);
    const tab = admin.locator('a[data-scm-tab="records"]');
    await expect(tab).toHaveCount(1);
    await expect(tab).toContainText('Rejestr zgód');
    await expect(tab).toHaveAttribute('href', /scm_tab=records/);
  });

  test('Lookup by consent ID', async () => {
    arrangeLookupRecords();
    await lookup(LOOKUP_ID);

    const rows = admin.locator('#scm-records-result tr.scm-record-row');
    await expect(rows).toHaveCount(4);
    await expect(rows.locator('td.scm-record-time')).toHaveText(['2026-11-01 10:00:00', '2026-11-01 11:00:00', '2026-11-01 12:00:00', '2026-11-01 13:00:00']);
    await expect(rows.locator('td.scm-record-action')).toHaveText(['accept_all', 'save_selection', 'reject_optional', 'save_selection']);
    await expect(rows.locator('td.scm-record-categories')).toHaveText([
      'Zgoda: 2, 3, 4, 5 | Odmowa: —',
      'Zgoda: 3, 4 | Odmowa: 2, 5',
      'Zgoda: — | Odmowa: 2, 3, 4, 5',
      'Zgoda: 3',
    ]);
    await expect(rows.locator('td.scm-record-version')).toHaveText([ARRANGED_VERSION, ARRANGED_VERSION, ARRANGED_VERSION, MISSING_VERSION]);
    const link = rows.first().locator('a.scm-banner-version-link');
    await expect(link).toHaveAttribute('href', new RegExp(`scm_tab=records&(amp;)?scm_banner_version=${ARRANGED_VERSION}&(amp;)?scm_records_token=`));
  });

  test('lookup by consent ID lists every record with time, action, categories and version', async () => {
    arrangeLookupRecords();
    insertRecord({ consentId: OTHER_ID, at: '2026-11-02 10:00:00', action: 'accept_all', granted: '2,3,4,5', version: ARRANGED_VERSION });
    await lookup(LOOKUP_ID);
    await expect(admin.locator('#scm-records-result tr.scm-record-row')).toHaveCount(4);
    await expect(admin.locator('#scm-records-result')).not.toContainText('2026-11-02');
  });

  test('an unknown or malformed ID shows the message', async () => {
    await lookup('NOT-A-VALID-ID');
    await expect(admin.locator('.alert-danger, .module_error').first()).toContainText(MSG_LOOKUP_FORMAT);
    await expect(admin.locator('#scm-records-result')).toHaveCount(0);

    await lookup(OTHER_ID);
    await expect(admin.locator('#scm-records-empty')).toHaveText(MSG_LOOKUP_EMPTY);
    await expect(admin.locator('#scm-records-result')).toHaveCount(0);
  });

  test('the admin shows the texts of both fingerprints', async ({ page }) => {
    const { consentId, first, second } = await recordsUnderTwoFingerprints(page);
    await lookup(consentId);

    await admin.locator(`a.scm-banner-version-link:has-text("${first}")`).first().click();
    await admin.waitForLoadState('load');
    const section = admin.locator('#scm-banner-texts');
    await expect(section).toBeVisible();
    await expect(section).toContainText(DEFAULT_DESCRIPTIONS[3].en.slice(0, 40));
    await expect(section).not.toContainText(EDIT_MARKER.trim());

    await lookup(consentId);
    await admin.locator(`a.scm-banner-version-link:has-text("${second}")`).first().click();
    await admin.waitForLoadState('load');
    await expect(admin.locator('#scm-banner-texts')).toContainText(EDIT_MARKER.trim());
  });

  test('an unknown banner version shows the not-found message', async () => {
    await openRecords();
    const token = await recordsToken();
    await admin.goto(`${configureUrl}&scm_tab=records&scm_banner_version=${MISSING_VERSION}&token=${token}&scm_records_token=${token}`);
    await expect(admin.locator('#scm-records-tab')).toContainText(MSG_VERSION_UNKNOWN);
  });

  test('Export', async () => {
    insertRecord({ consentId: idFor(1), at: '2026-10-31 23:59:59', action: 'accept_all', granted: '2,3,4,5', version: ARRANGED_VERSION });
    insertRecord({ consentId: idFor(2), at: '2026-11-01 00:00:00', action: 'accept_all', granted: '2,3,4,5', version: ARRANGED_VERSION });
    insertRecord({ consentId: idFor(3), at: '2026-11-15 12:00:00', action: 'save_selection', granted: '3,4', version: ARRANGED_VERSION });
    insertRecord({ consentId: idFor(4), at: '2026-11-30 23:59:59', action: 'reject_optional', granted: '', version: ARRANGED_VERSION });
    insertRecord({ consentId: idFor(5), at: '2026-12-01 00:00:00', action: 'reject_optional', granted: '', version: ARRANGED_VERSION });

    const response = await postExport('2026-11-01', '2026-11-30');

    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers()['content-disposition']).toBe('attachment; filename="scm-consent-records-2026-11-01-2026-11-30.csv"');
    expect(response.headers()['cache-control']).toContain('no-store');
    expect(response.headers()['x-content-type-options']).toBe('nosniff');
    expect(await csvLines(response)).toEqual([
      'consent_id,recorded_at,action,granted,banner_version',
      `${idFor(2)},2026-11-01 00:00:00,accept_all,"2,3,4,5",${ARRANGED_VERSION}`,
      `${idFor(3)},2026-11-15 12:00:00,save_selection,"3,4",${ARRANGED_VERSION}`,
      `${idFor(4)},2026-11-30 23:59:59,reject_optional,,${ARRANGED_VERSION}`,
      '',
    ]);
  });

  test('export returns text/csv with the filename pattern and one row per record of the range', async () => {
    insertRecord({ consentId: idFor(1), at: '2026-11-10 10:00:00', action: 'accept_all', granted: '2,3,4,5' });
    insertRecord({ consentId: idFor(2), at: '2026-11-11 10:00:00', action: 'reject_optional', granted: '' });
    const response = await postExport('2026-11-01', '2026-11-30');
    expect(response.headers()['content-type']).toMatch(/^text\/csv/);
    expect(response.headers()['content-disposition']).toMatch(/^attachment; filename="scm-consent-records-2026-11-01-2026-11-30\.csv"$/);
    expect((await csvLines(response)).filter(Boolean)).toHaveLength(1 + 2);
  });

  test('export neutralises = + - @ cells and strips tab and CR', async () => {
    const insertRaw = (n, granted, version) => sql(
      `INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version) ` +
      `VALUES (1, '${idFor(n)}', '2026-11-05 10:00:00', 'save_selection', ${granted}, ${version})`
    );
    insertRaw(1, "'=1+1'", "'@SUM(A1)'");
    insertRaw(2, "'+1'", "'-2'");
    insertRaw(3, "CONCAT(CHAR(9), '=3')", "CONCAT(CHAR(13), '@x')");

    const response = await postExport('2026-11-01', '2026-11-30');
    const lines = (await csvLines(response)).filter(Boolean);

    expect(lines).toEqual([
      'consent_id,recorded_at,action,granted,banner_version',
      `${idFor(1)},2026-11-05 10:00:00,save_selection,'=1+1,'@SUM(A1)`,
      `${idFor(2)},2026-11-05 10:00:00,save_selection,'+1,'-2`,
      `${idFor(3)},2026-11-05 10:00:00,save_selection,'=3,'@x`,
    ]);
    lines.slice(1).forEach((line) => line.split(',').forEach((cell) => expect(cell).not.toMatch(/^[=+\-@]/)));
    expect(lines.join('')).not.toMatch(/[\t\r]/);
  });

  test('export refuses more than 366 days and a bad or missing token', async () => {
    insertRecord({ consentId: idFor(1), at: '2026-11-10 10:00:00' });
    const refused = [
      [['2025-11-21', '2026-11-22'], MSG_EXPORT_RANGE],
      [['2026-11-30', '2026-11-01'], MSG_EXPORT_RANGE],
      [['01.11.2026', '30.11.2026'], MSG_EXPORT_RANGE],
      [['2026-11-01', '2026-11-30', { token: 'wrong-token' }], MSG_BAD_TOKEN],
      [['2026-11-01', '2026-11-30', { token: null }], MSG_BAD_TOKEN],
    ];
    for (const [args, message] of refused) {
      const response = await postExport(...args);
      const label = JSON.stringify(args);
      expect(response.headers()['content-type'], label).not.toMatch(/text\/csv/);
      const body = await response.text();
      expect(body, label).toContain(message);
      expect(body, label).not.toContain('consent_id,recorded_at');
    }
  });

  test('export is POST-only: a GET with a valid token returns no CSV', async () => {
    insertRecord({ consentId: idFor(1), at: '2026-11-10 10:00:00' });
    const { action, fields } = await exportForm('2026-11-01', '2026-11-30');
    const url = new URL(action);
    Object.entries(fields).forEach(([name, value]) => url.searchParams.set(name, value));
    const response = await admin.request.get(url.toString(), { failOnStatusCode: false });
    expect(response.headers()['content-type']).not.toMatch(/text\/csv/);
    expect(response.headers()['content-disposition'] || '').not.toContain('scm-consent-records');
    const body = await response.text();
    expect(body).not.toContain('consent_id,recorded_at');
    expect(body).not.toContain(idFor(1));
  });

  test('the 366-day inclusive range is allowed', async () => {
    insertRecord({ consentId: idFor(1), at: '2026-01-10 10:00:00' });
    const response = await postExport('2025-11-21', '2026-11-21');
    expect(response.status()).toBe(200);
    expect(response.headers()['content-type']).toBe('text/csv; charset=utf-8');
    expect(response.headers()['content-disposition']).toContain('scm-consent-records-2025-11-21-2026-11-21.csv');
  });

  test('Export protects against formula injection', async () => {
    insertRecord({ consentId: idFor(1), at: '2026-11-05 10:00:00', granted: '=cmd|x', version: '+1+1' });
    const lines = (await csvLines(await postExport('2026-11-01', '2026-11-30'))).filter(Boolean);
    expect(lines[1]).toContain(",'=cmd|x,'+1+1");
  });

  async function deleteFormFor(consentId) {
    await openRecords();
    await admin.locator('#scm-records-delete-id').fill(consentId);
  }

  test('delete asks confirm() with the contracted text and removes only that ID', async () => {
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 10:00:00' });
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 11:00:00' });
    insertRecord({ consentId: OTHER_ID, at: '2026-11-01 12:00:00' });

    const messages = [];
    await deleteFormFor(LOOKUP_ID);
    admin.once('dialog', (dialog) => { messages.push(dialog.message()); return dialog.dismiss(); });
    await admin.locator('#scm-records-delete-submit').click();
    expect(messages, 'the form asks first').toEqual([MSG_DELETE_CONFIRM]);
    expect(count(RECORD_TABLE, `consent_id='${LOOKUP_ID}'`), 'a dismissed confirm deletes nothing').toBe(2);

    await deleteFormFor(LOOKUP_ID);
    admin.once('dialog', (dialog) => { messages.push(dialog.message()); return dialog.accept(); });
    await admin.locator('#scm-records-delete-submit').click();
    await admin.waitForLoadState('load');

    expect(messages).toEqual([MSG_DELETE_CONFIRM, MSG_DELETE_CONFIRM]);
    expect(count(RECORD_TABLE, `consent_id='${LOOKUP_ID}'`)).toBe(0);
    expect(count(RECORD_TABLE, `consent_id='${OTHER_ID}'`)).toBe(1);
    await expect(admin.locator('.alert-success, .module_confirmation').first()).toContainText('Usunięto zapisy zgody: 2.');
  });

  test('Delete on request', async () => {
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 10:00:00' });
    await openRecords();
    const token = await recordsToken();
    admin.once('dialog', (dialog) => dialog.accept());
    await admin.locator('#scm-records-delete-id').fill(LOOKUP_ID);
    await admin.locator('#scm-records-delete-submit').click();
    await admin.waitForLoadState('load');
    expect(count(RECORD_TABLE, `consent_id='${LOOKUP_ID}'`), 'the POST with a valid token removes the records').toBe(0);

    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 10:00:00' });
    await admin.goto(`${configureUrl}&scm_tab=records&scm_record_delete_id=${LOOKUP_ID}&submitScmDeleteConsentRecords=1&token=${token}&scm_records_token=${token}`);
    expect(count(RECORD_TABLE, `consent_id='${LOOKUP_ID}'`), 'a GET with the same token removes nothing').toBe(1);
  });

  test('a GET with a valid token deletes nothing', async () => {
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 10:00:00' });
    await openRecords();
    const token = await recordsToken();
    expect(token, 'the tab offers a token').toBeTruthy();
    await admin.goto(`${configureUrl}&scm_tab=records&scm_record_delete_id=${LOOKUP_ID}&submitScmDeleteConsentRecords=1&token=${token}&scm_records_token=${token}`);
    expect(count(RECORD_TABLE, `consent_id='${LOOKUP_ID}'`)).toBe(1);
  });

  test('a POST with a wrong token deletes nothing', async () => {
    insertRecord({ consentId: LOOKUP_ID, at: '2026-11-01 10:00:00' });
    await deleteFormFor(LOOKUP_ID);
    await admin.locator('#scm-records-delete-form input[name="scm_records_token"]').evaluate((el) => { el.value = 'wrong-token'; });
    admin.once('dialog', (dialog) => dialog.accept());
    await admin.locator('#scm-records-delete-submit').click();
    await admin.waitForLoadState('load');
    expect(count(RECORD_TABLE, `consent_id='${LOOKUP_ID}'`)).toBe(1);
    await expect(admin.locator('.alert-success, .module_confirmation')).toHaveCount(0);
  });

  async function saveRetention(value) {
    await openRecords();
    const field = admin.locator('#scm-consent-retention');
    await field.fill(value);
    await field.evaluate((el) => { el.form.noValidate = true; });
    await admin.locator('#scm-retention-form [name="submitScmConsentRetention"]').click();
    await admin.waitForLoadState('load');
  }

  test('the retention form saves 36', async () => {
    await saveRetention('36');
    expect(configValue(RETENTION_KEY)).toBe('36');
    await expect(admin.locator('.alert-success, .module_confirmation').first()).toContainText(MSG_RETENTION_SAVED);
    await expect(admin.locator('#scm-consent-retention')).toHaveValue('36');
  });

  test('Retention out of range', async () => {
    await saveRetention('6');
    expect(configValue(RETENTION_KEY)).toBe('24');
    await expect(admin.locator('.alert-danger, .module_error').first()).toContainText(MSG_RETENTION_RANGE);
  });

  test('retention 6, 73, 24.5 and empty show the Polish range message and keep the value', async () => {
    for (const value of ['6', '73', '24.5', '']) {
      await saveRetention(value);
      expect(configValue(RETENTION_KEY), `retention ${JSON.stringify(value)} is not saved`).toBe('24');
      await expect(admin.locator('.alert-danger, .module_error').first(), `message for ${JSON.stringify(value)}`).toContainText(MSG_RETENTION_RANGE);
    }
  });

  test('a GET with the retention parameters changes nothing', async () => {
    await openRecords();
    const token = await recordsToken();
    await admin.goto(`${configureUrl}&scm_tab=records&${RETENTION_KEY}=48&submitScmConsentRetention=1&token=${token}&scm_records_token=${token}`);
    expect(configValue(RETENTION_KEY)).toBe('24');
  });
});

/* =====================================================================================================
   Retention and purge
   ===================================================================================================== */

/** `rowCount` records with distinct consent IDs (offset + 1 .. offset + rowCount), all at the SQL expression `when`. */
function insertManyRecords(offset, rowCount, when) {
  sql(
    `INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version) ` +
    `SELECT 1, LOWER(LPAD(HEX(seq + ${offset}), 32, '0')), ${when}, 'reject_optional', '', 'aaaaaaaaaaaaaaaa' FROM seq_1_to_${rowCount}`
  );
}

const OLD_AT = 'DATE_SUB(NOW(), INTERVAL 25 MONTH)';
const expiredRows = () => count(RECORD_TABLE, 'recorded_at < DATE_SUB(NOW(), INTERVAL 24 MONTH)');
const currentRows = () => count(RECORD_TABLE, 'recorded_at >= DATE_SUB(NOW(), INTERVAL 24 MONTH)');

test('Old record purged', async ({ page }) => {
  setConfig(RETENTION_KEY, '24');
  setConfig(LAST_PURGE_KEY, LONG_AGO);
  insertRecord({ consentId: idFor(1), at: OLD_AT });
  insertRecord({ consentId: idFor(2), at: 'NOW()' });

  await page.goto('/');

  await expect.poll(expiredRows, { message: 'the expired record is deleted' }).toBe(0);
  expect(currentRows(), 'the newer record is kept').toBe(1);
});

// harden-privacy-and-consent-register D11: one run deletes at most 2 batches of 1000; a later run drains the rest.
test('the purge removes expired records in bounded batches over later runs and keeps newer ones', async ({ page }) => {
  setConfig(RETENTION_KEY, '24');
  insertManyRecords(0, OLD_ROWS, OLD_AT);
  insertManyRecords(OLD_ROWS, NEW_ROWS, 'NOW()');
  expect(expiredRows()).toBe(OLD_ROWS);
  expect(OLD_ROWS, 'three batches of the purge').toBeGreaterThan(2 * PURGE_BATCH);
  expect(currentRows()).toBe(NEW_ROWS);
  setConfig(LAST_PURGE_KEY, LONG_AGO);

  await page.goto('/');

  await expect.poll(expiredRows, { message: 'the first run deletes two batches', timeout: 30_000 }).toBe(OLD_ROWS - MAX_PURGE_BATCHES_PER_RUN * PURGE_BATCH);
  expect(currentRows(), 'the new records stay').toBe(NEW_ROWS);
  // The module writes the purge time with PHP date() in the shop time zone (PS_TIMEZONE); the database
  // clock may run in another zone (UTC on the stack), so "now" is taken in the shop zone here.
  const [[shopTimeZone]] = sql("SELECT value FROM ps_configuration WHERE name='PS_TIMEZONE' LIMIT 1");
  const shopNow = new Date().toLocaleString('sv-SE', { timeZone: shopTimeZone, hour12: false });
  const [[lastPurge]] = sql(`SELECT value FROM ps_configuration WHERE name='${LAST_PURGE_KEY}'`);
  const asUtcMs = (dateTime) => Date.parse(`${dateTime.replace(' ', 'T')}Z`);
  const secondsSincePurge = (asUtcMs(shopNow) - asUtcMs(lastPurge)) / 1000;
  // D11: the run left a backlog, so the stored purge time is back-dated to now - 3600 + 60 and the next run is due after
  // PURGE_CONTINUE_INTERVAL_SECONDS (60 s) instead of an hour.
  const PURGE_INTERVAL = 3600;
  const CONTINUE_INTERVAL = 60;
  expect(Math.abs(secondsSincePurge - (PURGE_INTERVAL - CONTINUE_INTERVAL)), 'the next run is due within about 60 s').toBeLessThanOrEqual(60);

  setConfig(LAST_PURGE_KEY, LONG_AGO);
  await page.goto('/');
  await expect.poll(expiredRows, { message: 'a later run drains the rest', timeout: 30_000 }).toBe(0);
  expect(currentRows(), 'the new records still stay').toBe(NEW_ROWS);
});

test('the purge runs at most once an hour', async ({ page }) => {
  setConfig(RETENTION_KEY, '24');
  setConfig(LAST_PURGE_KEY, LONG_AGO);
  insertRecord({ consentId: idFor(1), at: OLD_AT });

  await page.goto('/');
  await expect.poll(expiredRows, { message: 'the first page runs the purge' }).toBe(0);

  insertRecord({ consentId: idFor(2), at: OLD_AT });
  await page.goto('/index.php?id_product=1&controller=product');

  expect(expiredRows(), 'the purge does not run again within the hour').toBe(1);
});

/* =====================================================================================================
   Uninstall (last: it removes the tables, then the module is installed again)
   ===================================================================================================== */

test('uninstall drops the tables and deletes the four keys', async ({ page }) => {
  setConfig(LAST_PURGE_KEY, LONG_AGO);
  await goRaw(page, '/');
  const { url, version } = await bannerData(page);
  expect(url, 'the banner names the record endpoint').toBeTruthy();
  expect((await send(page, url, { body: validBody(version) })).status(), 'a record creates the daily key').toBe(200);
  FOUR_KEYS.forEach((name) => expect(configValue(name), `${name} exists before the uninstall`).not.toBeNull());

  try {
    stack('uninstall');
    [RECORD_TABLE, VERSION_TABLE, RATE_TABLE].forEach((table) => expect(sql(`SHOW TABLES LIKE '${table}'`), table + ' is dropped').toHaveLength(0));
    FOUR_KEYS.forEach((name) => expect(configValue(name), `${name} is deleted`).toBeNull());
  } finally {
    stack('sync');
    stack('install');
  }
});

/* =====================================================================================================
   choice_page and the counts table (OpenSpec change fix-consent-gaps-and-cookieless-measurement, spec consent-records, design D8)
   Red until 2.4.0 (the choice_page column, the banner field, the endpoint whitelist, the counts table).
   Scenario names are the spec scenario names.

   Assumptions recorded here because the contract does not spell them out (selectors of the counts table):
    - the counts form is #scm-records-counts-form with the date fields scm_counts_from and scm_counts_to (YYYY-MM-DD), the token
      field scm_records_token and the submit button #scm-records-counts-submit, posted like the other forms of the tab;
    - the table is #scm-records-counts with one row per action, tr.scm-count-row[data-action="accept_all|reject_optional|save_selection"],
      and the cells td.scm-count-landing, td.scm-count-later, td.scm-count-unknown (the count as text);
    - an invalid range shows an alert (.alert-danger, .module_error) that names the 366-day limit and no #scm-records-counts;
    - the default range is the last 30 days (the date fields are pre-filled, 29 to 30 days apart).
   The existing tests of this file that pin the seven record columns and the version 2.3.0 are left as they are; they have to move
   with the 2.4.0 schema (an approved test change), see the report of this task.
   ===================================================================================================== */

const FOREIGN_REFERRER = 'https://ads.example/click?gclid=e2e-test';
const RECORD_ENDPOINT_PATTERN = /consentrecord/;
const CHOICE_PAGE_COLUMN = 'choice_page';
const COUNT_ACTIONS = ['accept_all', 'reject_optional', 'save_selection'];
const RECORD_COLUMNS_BEFORE_2_4_0 = ['id_record', 'id_shop', 'consent_id', 'recorded_at', 'action', 'granted', 'banner_version'];
const DAY_MS = 86_400_000;

const choicePagesOf = (consentId) => sql(
  `SELECT IFNULL(${CHOICE_PAGE_COLUMN}, 'NULL') FROM ${RECORD_TABLE} WHERE consent_id='${esc(consentId)}' ORDER BY recorded_at ASC, id_record ASC`
).map((row) => row[0]);

async function openFirstVisitFrom(page, referer) {
  await page.goto('/', referer === undefined ? undefined : { referer });
  await page.locator('#scm-cookie-banner').waitFor({ state: 'visible' });
}

/** The JSON body of the record request that `click` causes. */
async function recordBodyOf(page, click) {
  const [request] = await Promise.all([
    page.waitForRequest((r) => RECORD_ENDPOINT_PATTERN.test(r.url()) && r.method() === 'POST'),
    click(),
  ]);
  return request.postDataJSON();
}

test.describe('choice_page on the record', () => {
  test('Choice on the landing page', async ({ page }) => {
    await openFirstVisitFrom(page, FOREIGN_REFERRER);

    const body = await recordBodyOf(page, () => page.locator('#scm-btn-reject-all').click());

    expect(body.choice_page).toBe('landing');
    const consentId = await waitForConsentId(page);
    await expect.poll(() => choicePagesOf(consentId)).toEqual(['landing']);
  });

  test('Choice on a later page', async ({ page }) => {
    await openFirstVisitFrom(page, `${BASE_URL}/3-clothes`);

    const body = await recordBodyOf(page, () => page.locator('#scm-btn-accept-all').click());

    expect(body.choice_page).toBe('later');
    const consentId = await waitForConsentId(page);
    await expect.poll(() => choicePagesOf(consentId)).toEqual(['later']);
  });

  test('Empty referrer', async ({ page }) => {
    await openFirstVisitFrom(page);
    expect(await page.evaluate(() => document.referrer), 'the page was opened without a referrer').toBe('');

    const body = await recordBodyOf(page, () => page.locator('#scm-btn-reject-all').click());

    expect(body.choice_page).toBe('landing');
  });

  test('the body of a record has the contracted keys and nothing that identifies the visit', async ({ page }) => {
    await openFirstVisitFrom(page, FOREIGN_REFERRER);

    const body = await recordBodyOf(page, () => page.locator('#scm-btn-reject-all').click());

    expect(Object.keys(body).sort()).toEqual(['action', 'banner_version', 'choice_page', 'granted']);
    expect(JSON.stringify(body)).not.toContain('ads.example');
  });

  test('No referrer is stored', async ({ page }) => {
    await openFirstVisitFrom(page, FOREIGN_REFERRER);
    await page.locator('#scm-btn-reject-all').click();
    const consentId = await waitForConsentId(page);
    await expect.poll(() => choicePagesOf(consentId)).toHaveLength(1);

    const columns = sql(`SHOW COLUMNS FROM ${RECORD_TABLE}`).map((row) => row[0]);
    expect(columns).toEqual([...RECORD_COLUMNS_BEFORE_2_4_0, CHOICE_PAGE_COLUMN]);
    const [[rowText]] = sql(`SELECT CONCAT_WS('|', id_record, id_shop, consent_id, recorded_at, action, granted, banner_version, choice_page) FROM ${RECORD_TABLE}`);
    ['ads.example', 'gclid', 'http', 'Mozilla', '127.', 'localhost'].forEach((fragment) => expect(rowText).not.toContain(fragment));
    const [column] = sql(`SHOW COLUMNS FROM ${RECORD_TABLE} LIKE '${CHOICE_PAGE_COLUMN}'`);
    expect(column.slice(0, 3).map((cell) => cell.toLowerCase())).toEqual([CHOICE_PAGE_COLUMN, "enum('landing','later')", 'yes']);
    expect(column[4], 'the default is NULL').toBe('NULL');
  });

  test.describe('on the endpoint', () => {
    let endpoint;

    test.beforeEach(async ({ page }) => {
      await goRaw(page, '/');
      endpoint = await bannerData(page);
      expect(endpoint.url, 'the banner names the record endpoint').toBeTruthy();
    });

    const unknownValues = [
      ['other', 'other'], ['an empty string', ''], ['the number 1', 1], ['null', null], ['a list', ['landing']],
      ['upper case', 'LANDING'], ['a quote for SQL', "landing' OR '1'='1"],
    ];
    for (const [name, value] of unknownValues) {
      test(`Unknown value: ${name} gives 400 and stores nothing`, async ({ page }) => {
        const control = await send(page, endpoint.url, { body: validBody(endpoint.version, { choice_page: 'landing' }) });
        expect(control.status(), 'control: a whitelisted value is accepted').toBe(200);
        clearConsentRecords();

        const response = await send(page, endpoint.url, { body: validBody(endpoint.version, { choice_page: value }) });

        expect(response.status()).toBe(400);
        expect(await response.json()).toEqual(GENERIC_ERROR);
        expect(recordCount()).toBe(0);
      });
    }

    for (const accepted of ['landing', 'later']) {
      test(`a record with choice_page ${accepted} is stored with it`, async ({ page }) => {
        const response = await send(page, endpoint.url, { body: validBody(endpoint.version, { choice_page: accepted }) });

        expect(response.status()).toBe(200);
        const { consent_id: consentId } = await response.json();
        expect(choicePagesOf(idPart(consentId))).toEqual([accepted]);
      });
    }

    test('Older script', async ({ page }) => {
      const response = await send(page, endpoint.url, { body: validBody(endpoint.version) });

      expect(response.status()).toBe(200);
      const { consent_id: consentId } = await response.json();
      expect(choicePagesOf(idPart(consentId)), 'stored with an unknown page').toEqual(['NULL']);
    });
  });
});

test.describe('Admin consent counts', () => {
  const FROM = '2026-11-01';
  const TO = '2026-11-30';
  const COUNTED_AT = '2026-11-10 10:00:00';
  const SAVE_SELECTION_ROW = 7;
  let admin;
  let configureUrl;

  test.beforeAll(async ({ browser }) => {
    ({ page: admin, configureUrl } = await openAdminConfig(browser));
  });
  test.afterAll(async () => { await admin.close(); });

  function insertCounted(consentNumber, action, choicePage) {
    sql(
      `INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version, ${CHOICE_PAGE_COLUMN}) ` +
      `VALUES (1, '${idFor(consentNumber)}', '${COUNTED_AT}', '${action}', '', 'aaaaaaaaaaaaaaaa', ${choicePage === null ? 'NULL' : `'${choicePage}'`})`
    );
  }

  /** The spec scenario "Counts": 3 reject on landing, 1 reject later, 2 accept rows without the field. */
  function arrangeCounts() {
    [1, 2, 3].forEach((n) => insertCounted(n, 'reject_optional', 'landing'));
    insertCounted(4, 'reject_optional', 'later');
    [5, 6].forEach((n) => insertCounted(n, 'accept_all', null));
  }

  async function openRecords() {
    await admin.goto(configureUrl);
    await admin.locator('a[data-scm-tab="records"]').first().click();
    await admin.waitForLoadState('load');
    await expect(admin.locator('#scm-records-tab')).toHaveCount(1);
  }

  async function showCounts(from, to) {
    await openRecords();
    // fill() refuses text in a date input; assigning the value reaches the server-side check, which is what is tested.
    await admin.locator('input[name="scm_counts_from"]').evaluate((input, value) => { input.value = value; }, from);
    await admin.locator('input[name="scm_counts_to"]').evaluate((input, value) => { input.value = value; }, to);
    await admin.locator('#scm-records-counts-form').evaluate((form) => { form.noValidate = true; });
    await admin.locator('#scm-records-counts-submit').click();
    await admin.waitForLoadState('load');
  }

  const cell = (action, pageKind) => admin.locator(`#scm-records-counts tr.scm-count-row[data-action="${action}"] td.scm-count-${pageKind}`);

  /** The counts form as the page offers it, with the date range replaced. */
  async function countsForm(from, to) {
    await openRecords();
    const snapshot = await formSnapshot(admin, 'scm_counts_from');
    expect(snapshot.submitName, 'the counts form has a submit button').toBeTruthy();
    const pairs = snapshot.pairs.filter(([name]) => name !== 'scm_counts_to' && name !== 'scm_counts_from');
    return { ...snapshot, pairs: [...pairs, ['scm_counts_from', from], ['scm_counts_to', to]] };
  }

  test('Counts', async () => {
    arrangeCounts();

    await showCounts(FROM, TO);

    await expect(admin.locator('#scm-records-counts')).toHaveCount(1);
    await expect(admin.locator('#scm-records-counts tr.scm-count-row')).toHaveCount(COUNT_ACTIONS.length);
    await expect(cell('reject_optional', 'landing')).toHaveText('3');
    await expect(cell('reject_optional', 'later')).toHaveText('1');
    await expect(cell('reject_optional', 'unknown')).toHaveText('0');
    await expect(cell('accept_all', 'landing')).toHaveText('0');
    await expect(cell('accept_all', 'later')).toHaveText('0');
    await expect(cell('accept_all', 'unknown')).toHaveText('2');
    await expect(cell('save_selection', 'unknown')).toHaveText('0');
  });

  test('the table shows counts only, never an individual record', async () => {
    arrangeCounts();
    insertCounted(SAVE_SELECTION_ROW, 'save_selection', 'later');

    await showCounts(FROM, TO);

    const text = await admin.locator('#scm-records-counts').innerText();
    expect(text).not.toContain(idFor(SAVE_SELECTION_ROW));
    expect(text).not.toMatch(/[0-9a-f]{32}/);
    expect(text).not.toContain(COUNTED_AT);
    await expect(cell('save_selection', 'later')).toHaveText('1');
  });

  test('a range that holds no record shows zeros', async () => {
    arrangeCounts();

    await showCounts('2026-10-01', '2026-10-31');

    for (const action of COUNT_ACTIONS) {
      for (const pageKind of ['landing', 'later', 'unknown']) { await expect(cell(action, pageKind)).toHaveText('0'); }
    }
  });

  test('the default range is the last 30 days', async () => {
    await openRecords();
    const from = await admin.locator('input[name="scm_counts_from"]').inputValue();
    const to = await admin.locator('input[name="scm_counts_to"]').inputValue();

    expect(from).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const spanDays = (Date.parse(to) - Date.parse(from)) / DAY_MS;
    expect(spanDays).toBeGreaterThanOrEqual(29);
    expect(spanDays).toBeLessThanOrEqual(30);
  });

  const invalidRanges = [
    ['the end before the start', '2026-11-30', '2026-11-01'],
    ['a span of 400 days', '2025-10-01', '2026-11-05'],
    ['a text instead of dates', 'abc', 'def'],
  ];
  for (const [name, from, to] of invalidRanges) {
    test(`Invalid range: ${name}`, async () => {
      arrangeCounts();

      await showCounts(from, to);

      await expect(admin.locator('#scm-records-counts'), 'the table is not shown').toHaveCount(0);
      await expect(admin.locator('.alert-danger, .module_error').first(), 'an error explains the limits').toContainText(/366/);
    });
  }

  test('Access: a GET, a wrong token and a missing token return no data', async () => {
    arrangeCounts();
    const form = await countsForm(FROM, TO);
    const tableMarker = 'id="scm-records-counts"';

    const control = await postForm(admin, form, 'scm_counts_from', FROM);
    expect(await control.text(), 'control: a POST with the form token shows the table').toContain(tableMarker);

    const byGet = await getForm(admin, form, 'scm_counts_from', FROM);
    expect(await byGet.text(), 'a GET shows no data').not.toContain(tableMarker);

    const wrongToken = { ...form, pairs: form.pairs.map(([name, value]) => (name === 'scm_records_token' ? [name, 'wrong-token'] : [name, value])) };
    const byWrongToken = await postForm(admin, wrongToken, 'scm_counts_from', FROM);
    expect(await byWrongToken.text(), 'a wrong form token shows no data').not.toContain(tableMarker);

    const noToken = { ...form, pairs: form.pairs.filter(([name]) => name !== 'scm_records_token') };
    const byNoToken = await postForm(admin, noToken, 'scm_counts_from', FROM);
    expect(await byNoToken.text(), 'a missing form token shows no data').not.toContain(tableMarker);
  });

  test('Output escaped: dates come from validated input only', async () => {
    arrangeCounts();
    const form = await countsForm(FROM, TO);
    const payload = '"><script>alert(1)</script>';

    const response = await postForm(admin, form, 'scm_counts_from', payload);

    const html = await response.text();
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('id="scm-records-counts"');
    expect(html).toMatch(/alert-danger|module_error/);
  });
});
