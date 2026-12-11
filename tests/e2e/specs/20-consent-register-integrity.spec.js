// Consent register integrity (OpenSpec change harden-privacy-and-consent-register, design D5, D6, D8, D9, D11; contract E-R1..E-R8).
//
// Every request goes through page.request with a spoofed same-origin Origin header: that is what a script outside a browser can do,
// and it is the case the change defends against (the same-origin policy compares a header only).
//
// Assumptions recorded here because the contract does not spell them out:
//  - the daily budget row of E-R7 is the rate-table row bucket_key 'day:<Y-m-d>' with window_start 0 (the date is already in the key);
//    the day is the shop-time-zone date (PS_TIMEZONE), as the module stamps the daily client key;
//  - the answer to a daily-budget refusal carries Retry-After: 3600, the client and global limits Retry-After: 60 (D6);
//  - the test inserts only into the module's own table (scm_cookie_rate), through the stack's sql helper (no production hook).
//
// Red on 2.4.2 HEAD: the endpoint answers a bare 32-hex id, accepts any client-chosen id, has no daily budget, never de-duplicates,
// accepts reject_optional with granted keys and purges up to 20 batches per run.
const {
  test, expect, sql, esc, configValue, goRaw, clearConsentRateLimits, clearConsentRecords,
} = require('./helpers');

test.setTimeout(Number(process.env.SCM_E2E_TEST_TIMEOUT || 180_000));

const PORT = process.env.SCM_E2E_PORT || '8088';
const BASE_URL = 'http://localhost:' + PORT;
const RECORD_TABLE = 'ps_scm_cookie_consent_record';
const RATE_TABLE = 'ps_scm_cookie_rate';
const RETENTION_KEY = 'SCM_COOKIE_CONSENT_RETENTION_MONTHS';
const LAST_PURGE_KEY = 'SCM_COOKIE_CONSENT_LAST_PURGE';
const LONG_AGO = '2000-01-01 00:00:00';
const SIGNED_ID_PATTERN = /^[0-9a-f]{32}\.[0-9a-f]{32}$/;
const VERSION_PATTERN = /^[0-9a-f]{16}$/;
const PER_CLIENT_LIMIT = 10;
const GLOBAL_LIMIT = 600;
const DAILY_LIMIT = 20000;
const LATEST_SAFE_SECOND = 50;
const PURGE_BATCH = 1000;
const MAX_PURGE_BATCHES_PER_RUN = 2;
const EXPIRED_ROWS = 3000;
const ARRANGED_VERSION = 'aaaaaaaaaaaaaaaa';
const INVENTED_ID = '1111111111111111aaaaaaaaaaaaaaaa';
const LEGACY_ID = '2222222222222222bbbbbbbbbbbbbbbb';
const ZERO_TAG = '0'.repeat(32);
const GENERIC_ERROR = { status: 'error' };

const idPart = (wireId) => wireId.slice(0, 32);
const count = (table, where = '1=1') => Number(sql(`SELECT COUNT(*) FROM ${table} WHERE ${where}`)[0][0]);
const recordCount = () => count(RECORD_TABLE);
const rowsOf = (consentId) => sql(
  `SELECT action, granted, banner_version FROM ${RECORD_TABLE} WHERE consent_id='${esc(consentId)}' ORDER BY id_record ASC`
);
const countOf = (consentId) => count(RECORD_TABLE, `consent_id='${esc(consentId)}'`);

/** Flips the last hex digit of a tag, so the tag is well formed and wrong. */
const withWrongTag = (wireId) => {
  const last = wireId.slice(-1);
  return wireId.slice(0, -1) + (last === '0' ? '1' : '0');
};

async function waitForSafeSecond() {
  for (;;) {
    const second = Number(sql('SELECT SECOND(NOW())')[0][0]);
    if (second < LATEST_SAFE_SECOND) { return; }
    await new Promise((resolve) => setTimeout(resolve, (60 - second) * 1000 + 500));
  }
}

const currentWindowStart = () => Number(sql('SELECT UNIX_TIMESTAMP() - UNIX_TIMESTAMP() % 60')[0][0]);

/** The shop-time-zone clock as 'Y-m-d H:i:s' (the module stamps its dates with PHP date(), not the database clock). */
function shopNow() {
  const [[shopTimeZone]] = sql("SELECT value FROM ps_configuration WHERE name='PS_TIMEZONE' LIMIT 1");
  return new Date().toLocaleString('sv-SE', { timeZone: shopTimeZone, hour12: false });
}

/** The shop-time-zone clock `seconds` ago, as the module writes recorded_at (PHP date() with PS_TIMEZONE, not the database clock). */
function shopTimeSecondsAgo(seconds) {
  const [[shopTimeZone]] = sql("SELECT value FROM ps_configuration WHERE name='PS_TIMEZONE' LIMIT 1");
  return new Date(Date.now() - seconds * 1000).toLocaleString('sv-SE', { timeZone: shopTimeZone, hour12: false });
}

/** The daily budget row key: the shop-time-zone date, like the module's daily client key. */
const todayBucketKey = () => 'day:' + shopNow().slice(0, 10);

const fillGlobalBucket = () => sql(
  `INSERT INTO ${RATE_TABLE} (bucket_key, window_start, hits) VALUES ('*', ${currentWindowStart()}, ${GLOBAL_LIMIT}) `
  + `ON DUPLICATE KEY UPDATE hits = ${GLOBAL_LIMIT}`
);

// Per-client minute rows go; the shop-wide day row, the new-visitor global and the per-id day rows (cid:) stay.
const forgetEveryClient = () => sql(`DELETE FROM ${RATE_TABLE} WHERE bucket_key <> '*' AND bucket_key NOT LIKE 'day:%' AND bucket_key NOT LIKE 'cid:%' AND bucket_key <> 'known'`);

const setConfig = (name, value) => {
  if (configValue(name) === null) {
    sql(`INSERT INTO ps_configuration (name, value, date_add, date_upd) VALUES ('${esc(name)}', '${esc(value)}', NOW(), NOW())`);
    return;
  }
  sql(`UPDATE ps_configuration SET value='${esc(value)}', date_upd=NOW() WHERE name='${esc(name)}'`);
};

function insertRecord(consentId, { action = 'save_selection', granted = '3', version = ARRANGED_VERSION, at = null } = {}) {
  const recordedAt = at === null ? 'NOW()' : `'${esc(at)}'`;
  sql(
    `INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version) `
    + `VALUES (1, '${esc(consentId)}', ${recordedAt}, '${action}', '${esc(granted)}', '${esc(version)}')`
  );
}

// harden-privacy-and-consent-register D29: a bare 32-hex id is accepted only for a row recorded before this install-time cutoff.
// The default of this file is a far-future cutoff, so every arranged bare-id row counts as "recorded before the signed ids existed".
const SIGNED_SINCE_KEY = 'SCM_COOKIE_CONSENT_ID_SIGNED_SINCE';
const FAR_FUTURE_CUTOFF = '2100-01-01 00:00:00';
let savedSignedSince = null;

function setSignedSince(value) {
  if (value === null) {
    sql(`DELETE FROM ps_configuration WHERE name='${SIGNED_SINCE_KEY}'`);
    return;
  }
  setConfig(SIGNED_SINCE_KEY, value);
}

/* ---------- raw endpoint helpers ---------- */

const validBody = (version, overrides = {}) => ({ action: 'save_selection', granted: [3], banner_version: version, ...overrides });

/** A request of a script that is not a browser: it sets whatever Origin it likes. */
function send(page, url, body) {
  return page.request.fetch(url, {
    method: 'POST',
    headers: { Origin: BASE_URL, 'Content-Type': 'application/json' },
    data: typeof body === 'string' ? body : JSON.stringify(body),
    failOnStatusCode: false,
  });
}

async function bannerData(page) {
  const banner = page.locator('#scm-cookie-banner');
  return {
    url: await banner.getAttribute('data-record-url'),
    version: await banner.getAttribute('data-banner-version'),
  };
}

test.describe('Consent register integrity', () => {
  test.beforeAll(() => { savedSignedSince = configValue(SIGNED_SINCE_KEY); });
  test.afterAll(() => { setSignedSince(savedSignedSince); });

  let endpoint;

  test.beforeEach(async ({ page }) => {
    setSignedSince(FAR_FUTURE_CUTOFF);
    clearConsentRateLimits();
    clearConsentRecords();
    await goRaw(page, '/');
    endpoint = await bannerData(page);
    expect(endpoint.url, 'the banner names the record endpoint').toBeTruthy();
    expect(endpoint.version, 'the banner carries a version').toMatch(VERSION_PATTERN);
  });

  /** A first record: the server issues the id. Returns the signed wire id. */
  async function issuedId(page, overrides = {}) {
    const response = await send(page, endpoint.url, validBody(endpoint.version, overrides));
    expect(response.status(), 'control: a first record is accepted').toBe(200);
    return (await response.json()).consent_id;
  }

  test('E-R1 a first record is answered with a signed id and stored under its 32 hex', async ({ page }) => {
    const response = await send(page, endpoint.url, validBody(endpoint.version));

    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(['consent_id', 'status']);
    expect(body.status).toBe('ok');
    expect(body.consent_id).toMatch(SIGNED_ID_PATTERN);
    expect(rowsOf(idPart(body.consent_id))).toEqual([['save_selection', '3', endpoint.version]]);
    expect(recordCount()).toBe(1);
  });

  test('E-R1 two first records get two different ids', async ({ page }) => {
    const first = await issuedId(page);
    const second = await issuedId(page, { action: 'reject_optional', granted: [] });

    expect(idPart(first)).not.toBe(idPart(second));
  });

  for (const [label, wrongTagOf] of [
    ['an id nobody issued', () => `${INVENTED_ID}.${ZERO_TAG}`],
    ['a real id of another visitor, tag flipped', null],
  ]) {
    test(`E-R2 an id with a wrong tag is not trusted: ${label}`, async ({ page }) => {
      const victim = await issuedId(page);
      const sentId = wrongTagOf ? wrongTagOf() : withWrongTag(victim);
      expect(sentId).toMatch(SIGNED_ID_PATTERN);

      const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: sentId, action: 'accept_all', granted: [2, 3, 4, 5] }));

      expect(response.status()).toBe(200);
      const answered = (await response.json()).consent_id;
      expect(answered).toMatch(SIGNED_ID_PATTERN);
      expect(idPart(answered), 'a new id is issued, the sent one is not adopted').not.toBe(idPart(sentId));
      expect(countOf(idPart(sentId)), wrongTagOf ? 'the invented id has no row' : 'the victim keeps exactly its own row').toBe(wrongTagOf ? 0 : 1);
      expect(rowsOf(idPart(answered))).toEqual([['accept_all', '2,3,4,5', endpoint.version]]);
    });
  }

  test('E-R2 a signed id from a truncated or reshaped tag is a 400, never a row', async ({ page }) => {
    const signed = await issuedId(page);
    for (const sentId of [signed.slice(0, -1), signed + '0', signed.replace('.', '-'), idPart(signed) + '.']) {
      const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: sentId }));
      expect(response.status(), sentId).toBe(400);
      expect(await response.json()).toEqual(GENERIC_ERROR);
    }
    expect(recordCount(), 'only the control record exists').toBe(1);
  });

  test('E-R3 an invented legacy 32-hex id without a row is not stored under that id', async ({ page }) => {
    const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: INVENTED_ID }));

    expect(response.status()).toBe(200);
    const answered = (await response.json()).consent_id;
    expect(answered).toMatch(SIGNED_ID_PATTERN);
    expect(idPart(answered)).not.toBe(INVENTED_ID);
    expect(countOf(INVENTED_ID), 'the client-chosen id has no row').toBe(0);
    expect(countOf(idPart(answered))).toBe(1);
  });

  test('E-R4 a legacy id that has a row is accepted and answered with its signed form', async ({ page }) => {
    insertRecord(LEGACY_ID);

    const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, action: 'reject_optional', granted: [] }));

    expect(response.status()).toBe(200);
    const answered = (await response.json()).consent_id;
    expect(answered).toMatch(SIGNED_ID_PATTERN);
    expect(idPart(answered), 'the same id, now signed').toBe(LEGACY_ID);
    expect(rowsOf(LEGACY_ID).map((row) => row[0])).toEqual(['save_selection', 'reject_optional']);
  });

  test('E-R4 the signed form of a legacy id is then accepted as a known visitor', async ({ page }) => {
    insertRecord(LEGACY_ID);
    const upgraded = (await (await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, action: 'reject_optional', granted: [] }))).json()).consent_id;

    const again = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: upgraded, action: 'accept_all', granted: [2, 3, 4, 5] }));

    expect(again.status()).toBe(200);
    expect((await again.json()).consent_id).toBe(upgraded);
    expect(countOf(LEGACY_ID)).toBe(3);
  });

  test('E-R5 a full global bucket never refuses a known signed id, only a first record', async ({ page }) => {
    await waitForSafeSecond();
    const signed = await issuedId(page);
    forgetEveryClient();
    fillGlobalBucket();

    const known = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, action: 'reject_optional', granted: [] }));
    expect(known.status(), 'a known visitor still gets its proof stored').toBe(200);
    expect((await known.json()).consent_id).toBe(signed);
    expect(countOf(idPart(signed))).toBe(2);

    const first = await send(page, endpoint.url, validBody(endpoint.version, { action: 'accept_all', granted: [2, 3, 4, 5] }));
    expect(first.status(), 'a first record meets the global limit').toBe(429);
    expect(first.headers()['retry-after']).toBe('60');
    expect(await first.json()).toEqual(GENERIC_ERROR);
    expect(recordCount(), 'the refused first record stored nothing').toBe(2);
  });

  test('E-R5 a legacy id and an unsigned guess are first records and meet the global limit', async ({ page }) => {
    await waitForSafeSecond();
    insertRecord(LEGACY_ID);
    fillGlobalBucket();

    const legacy = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, action: 'reject_optional', granted: [] }));
    const guess = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: `${INVENTED_ID}.${ZERO_TAG}` }));

    expect(legacy.status()).toBe(429);
    expect(guess.status()).toBe(429);
    expect(countOf(LEGACY_ID), 'only the arranged row exists').toBe(1);
  });

  test('E-R5 a script with a spoofed Origin is still limited to ten first records a minute', async ({ page }) => {
    await waitForSafeSecond();
    for (let post = 1; post <= PER_CLIENT_LIMIT; post += 1) {
      expect((await send(page, endpoint.url, validBody(endpoint.version))).status(), `post ${post}`).toBe(200);
    }

    const refused = await send(page, endpoint.url, validBody(endpoint.version));

    expect(refused.status()).toBe(429);
    expect(refused.headers()['retry-after']).toBe('60');
    expect(recordCount()).toBe(PER_CLIENT_LIMIT);
  });

  test('E-R6 an identical record within ten minutes is answered 200 and stores no second row', async ({ page }) => {
    const signed = await issuedId(page);

    const duplicate = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed }));

    expect(duplicate.status()).toBe(200);
    expect(await duplicate.json()).toEqual({ status: 'ok', consent_id: signed });
    expect(countOf(idPart(signed)), 'one row, not two').toBe(1);
  });

  test('E-R6 a different record of the same id is stored', async ({ page }) => {
    const signed = await issuedId(page);

    const changed = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: [3, 4] }));

    expect(changed.status()).toBe(200);
    expect(countOf(idPart(signed))).toBe(2);
  });

  test('E-R6 an identical record older than ten minutes (620 s) is stored again', async ({ page }) => {
    const signed = await issuedId(page);
    sql(`UPDATE ${RECORD_TABLE} SET recorded_at = '${shopTimeSecondsAgo(620)}' WHERE consent_id='${esc(idPart(signed))}'`);

    const later = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed }));

    expect(later.status()).toBe(200);
    expect(countOf(idPart(signed))).toBe(2);
  });

  test('E-R6 an identical record 570 seconds old is still a duplicate', async ({ page }) => {
    const signed = await issuedId(page);
    sql(`UPDATE ${RECORD_TABLE} SET recorded_at = '${shopTimeSecondsAgo(570)}' WHERE consent_id='${esc(idPart(signed))}'`);

    const later = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed }));

    expect(later.status()).toBe(200);
    expect(countOf(idPart(signed))).toBe(1);
  });

  for (const [label, overrides] of [
    ['reject_optional with granted [3]', { action: 'reject_optional', granted: [3] }],
    ['accept_all with an empty granted list', { action: 'accept_all', granted: [] }],
  ]) {
    test(`E-R6 action and granted must agree: ${label} gives 400`, async ({ page }) => {
      const signed = await issuedId(page);
      const before = recordCount();

      const first = await send(page, endpoint.url, validBody(endpoint.version, overrides));
      const known = await send(page, endpoint.url, validBody(endpoint.version, { ...overrides, consent_id: signed }));

      expect(first.status()).toBe(400);
      expect(known.status()).toBe(400);
      expect(await known.json()).toEqual(GENERIC_ERROR);
      expect(recordCount(), 'nothing was stored').toBe(before);
    });
  }

  test('E-R7 a used-up daily budget refuses first records with Retry-After 3600 and keeps known ids working', async ({ page }) => {
    const signed = await issuedId(page);
    insertRecord(LEGACY_ID);
    const key = todayBucketKey();
    sql(
      `INSERT INTO ${RATE_TABLE} (bucket_key, window_start, hits) VALUES ('${key}', 0, ${DAILY_LIMIT}) `
      + `ON DUPLICATE KEY UPDATE hits = ${DAILY_LIMIT}`
    );
    forgetEveryClient();
    const before = recordCount();

    const first = await send(page, endpoint.url, validBody(endpoint.version, { action: 'accept_all', granted: [2, 3, 4, 5] }));
    expect(first.status()).toBe(429);
    expect(first.headers()['retry-after']).toBe('3600');
    expect(await first.json()).toEqual(GENERIC_ERROR);
    expect(recordCount(), 'the refused first record stored nothing').toBe(before);

    const known = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, action: 'reject_optional', granted: [] }));
    expect(known.status(), 'a signed id is not counted against the daily budget').toBe(200);
    expect(known.headers()['retry-after']).toBeUndefined();

    const legacy = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, action: 'reject_optional', granted: [] }));
    expect(legacy.status(), 'a legacy id that already has rows does not use the daily budget').toBe(200);
    expect(recordCount()).toBe(before + 2);
  });

  test('E-R7 the daily budget counts one unit per brand-new id', async ({ page }) => {
    await issuedId(page);
    const key = todayBucketKey();

    const [[hits]] = sql(`SELECT hits FROM ${RATE_TABLE} WHERE bucket_key='${key}'`);
    expect(Number(hits)).toBe(1);

    await issuedId(page, { action: 'reject_optional', granted: [] });
    const [[afterSecond]] = sql(`SELECT hits FROM ${RATE_TABLE} WHERE bucket_key='${key}'`);
    expect(Number(afterSecond)).toBe(2);
  });

  // harden-privacy-and-consent-register D29 (S2 M1): a bare 32-hex id is only accepted when the register holds a row for it that was
  // recorded BEFORE SCM_COOKIE_CONSENT_ID_SIGNED_SINCE. Otherwise anyone who learned (or guessed) a bare id after the upgrade could
  // obtain its signed form and then write under it.
  const CUTOFF = '2026-06-01 00:00:00';
  const BEFORE_CUTOFF = '2026-01-01 00:00:00';
  const AFTER_CUTOFF = '2026-12-01 00:00:00';
  const reject = { action: 'reject_optional', granted: [] };

  test('E-R10 a bare id with a row recorded before the cutoff is accepted and answered with its signed form', async ({ page }) => {
    setSignedSince(CUTOFF);
    insertRecord(LEGACY_ID, { at: BEFORE_CUTOFF });

    const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, ...reject }));

    expect(response.status()).toBe(200);
    const answered = (await response.json()).consent_id;
    expect(answered).toMatch(SIGNED_ID_PATTERN);
    expect(idPart(answered)).toBe(LEGACY_ID);
    expect(countOf(LEGACY_ID)).toBe(2);
  });

  test('E-R10 a bare id whose only row was recorded after the cutoff is treated as new: a fresh id, no row under it', async ({ page }) => {
    setSignedSince(CUTOFF);
    insertRecord(LEGACY_ID, { at: AFTER_CUTOFF });

    const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, ...reject }));

    expect(response.status()).toBe(200);
    const answered = (await response.json()).consent_id;
    expect(answered).toMatch(SIGNED_ID_PATTERN);
    expect(idPart(answered), 'a fresh id is issued').not.toBe(LEGACY_ID);
    expect(countOf(LEGACY_ID), 'nothing is written under the bare id').toBe(1);
    expect(countOf(idPart(answered))).toBe(1);
  });

  test('E-R10 a bare id with rows on both sides of the cutoff is accepted (the old row counts)', async ({ page }) => {
    setSignedSince(CUTOFF);
    insertRecord(LEGACY_ID, { at: BEFORE_CUTOFF });
    insertRecord(LEGACY_ID, { at: AFTER_CUTOFF, action: 'accept_all', granted: '2,3,4,5' });

    const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, ...reject }));

    expect(idPart((await response.json()).consent_id)).toBe(LEGACY_ID);
  });

  test('E-R10 without the cutoff key no bare id is accepted, even one with an old row', async ({ page }) => {
    setSignedSince(null);
    insertRecord(LEGACY_ID, { at: BEFORE_CUTOFF });

    const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: LEGACY_ID, ...reject }));

    expect(response.status()).toBe(200);
    const answered = (await response.json()).consent_id;
    expect(idPart(answered)).not.toBe(LEGACY_ID);
    expect(countOf(LEGACY_ID)).toBe(1);
  });

  test('E-R10 a signed id never depends on the cutoff', async ({ page }) => {
    const signed = await issuedId(page);
    setSignedSince(null);

    const response = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, ...reject }));

    expect(response.status()).toBe(200);
    expect((await response.json()).consent_id).toBe(signed);
  });

  // harden-privacy-and-consent-register D34 (S2 H1 re-check): the 3000/min ceiling of known visitors (rate row 'known') counts STORED
  // records only. Junk bodies with one valid id (invalid, disagreeing, duplicate, refused by the per-id cap) used to take a unit each,
  // so a few hundred networks could keep the ceiling full and every real returning visitor got 429.
  const knownUnits = () => Number(sql(`SELECT IFNULL(SUM(hits), 0) FROM ${RATE_TABLE} WHERE bucket_key='known'`)[0][0]);
  const fillKnownCeiling = () => sql(
    `INSERT INTO ${RATE_TABLE} (bucket_key, window_start, hits) VALUES ('known', ${currentWindowStart()}, 3000) `
    + 'ON DUPLICATE KEY UPDATE hits = 3000'
  );

  test('E-R11 junk bodies, duplicates and per-id-capped records take no unit of the known ceiling; a stored record takes one', async ({ page }) => {
    await waitForSafeSecond();
    const signed = await issuedId(page, { granted: [3] });
    const before = knownUnits();

    forgetEveryClient();
    const invalid = await send(page, endpoint.url, validBody('ffffffffffffffff', { consent_id: signed }));
    forgetEveryClient();
    const disagreeing = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, action: 'reject_optional', granted: [3] }));
    forgetEveryClient();
    const duplicate = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: [3] }));
    expect([invalid.status(), disagreeing.status(), duplicate.status()]).toEqual([400, 400, 200]);
    expect(knownUnits(), 'junk and a duplicate took no unit').toBe(before);

    forgetEveryClient();
    const stored = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: [4] }));
    expect(stored.status()).toBe(200);
    expect(knownUnits(), 'a stored record takes exactly one').toBe(before + 1);
  });

  test('E-R11 a record refused by the per-id cap takes no unit of the known ceiling', async ({ page }) => {
    await waitForSafeSecond();
    const signed = await issuedId(page, { granted: [3] });
    for (let record = 1; record < 10; record += 1) {
      forgetEveryClient();
      expect((await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: OPTIONAL_SUBSETS[record] }))).status()).toBe(200);
    }
    const before = knownUnits();

    forgetEveryClient();
    const capped = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: OPTIONAL_SUBSETS[10] }));

    expect(capped.status()).toBe(429);
    expect(knownUnits(), 'the refused record took no unit').toBe(before);
  });

  test('E-R11 with the known ceiling full, junk still gets its own answer and the next stored known record gets 429', async ({ page }) => {
    await waitForSafeSecond();
    const signed = await issuedId(page, { granted: [3] });
    fillKnownCeiling();

    forgetEveryClient();
    const invalid = await send(page, endpoint.url, validBody('ffffffffffffffff', { consent_id: signed }));
    forgetEveryClient();
    const duplicate = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: [3] }));
    forgetEveryClient();
    const stored = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: [4] }));

    expect(invalid.status(), 'junk is a 400, not a 429').toBe(400);
    expect(duplicate.status(), 'a duplicate is still answered').toBe(200);
    expect(stored.status(), 'the next stored known record meets the ceiling').toBe(429);
    expect(stored.headers()['retry-after']).toBe('60');
    expect(countOf(idPart(signed)), 'nothing was stored past the ceiling').toBe(1);
  });

  // harden-privacy-and-consent-register D28 (S2 H1): a valid signed id is not a free pass. One id, rotated over many networks, used to
  // store records without any volume limit. The test forgets the per-client minute rows before every request, so only the per-id
  // daily cap can refuse. Assumption: the first record, which issues the id, counts as the first stored record of that id.
  const OPTIONAL_SUBSETS = [[3], [4], [5], [2], [3, 4], [3, 5], [4, 5], [2, 3], [2, 4], [2, 5], [2, 3, 4], [2, 3, 5], [2, 4, 5], [3, 4, 5]];

  test('E-R9 the 11th stored record of one signed id in a day is refused 429, a different id is unaffected', async ({ page }) => {
    const signed = await issuedId(page, { granted: OPTIONAL_SUBSETS[0] });
    for (let record = 1; record < 10; record += 1) {
      forgetEveryClient();
      const stored = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: OPTIONAL_SUBSETS[record] }));
      expect(stored.status(), 'stored record #' + (record + 1)).toBe(200);
    }
    expect(countOf(idPart(signed))).toBe(10);

    forgetEveryClient();
    const eleventh = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: OPTIONAL_SUBSETS[10] }));

    expect(eleventh.status(), 'one id may store ten records a day').toBe(429);
    expect(await eleventh.json()).toEqual(GENERIC_ERROR);
    expect(countOf(idPart(signed)), 'the refused record stored nothing').toBe(10);

    forgetEveryClient();
    const other = await issuedId(page, { granted: [4] });
    forgetEveryClient();
    const otherRecord = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: other, granted: [5] }));
    expect(otherRecord.status(), 'another id has its own budget').toBe(200);
  });

  test('E-R9 an identical record that is only a duplicate does not use up the per-id budget', async ({ page }) => {
    const signed = await issuedId(page, { granted: OPTIONAL_SUBSETS[0] });
    for (let repeat = 0; repeat < 12; repeat += 1) {
      forgetEveryClient();
      const duplicate = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: OPTIONAL_SUBSETS[0] }));
      expect(duplicate.status(), 'duplicate #' + (repeat + 1)).toBe(200);
    }
    expect(countOf(idPart(signed))).toBe(1);

    forgetEveryClient();
    const changed = await send(page, endpoint.url, validBody(endpoint.version, { consent_id: signed, granted: OPTIONAL_SUBSETS[1] }));
    expect(changed.status(), 'a real change is still stored').toBe(200);
  });

  test('E-R8 one storefront request deletes at most two batches of expired rows', async ({ page }) => {
    setConfig(RETENTION_KEY, '24');
    sql(
      `INSERT INTO ${RECORD_TABLE} (id_shop, consent_id, recorded_at, action, granted, banner_version) `
      + `SELECT 1, LOWER(LPAD(HEX(seq + 100), 32, '0')), DATE_SUB(NOW(), INTERVAL 25 MONTH), 'reject_optional', '', '${ARRANGED_VERSION}' FROM seq_1_to_${EXPIRED_ROWS}`
    );
    const expiredRows = () => count(RECORD_TABLE, 'recorded_at < DATE_SUB(NOW(), INTERVAL 24 MONTH)');
    expect(expiredRows()).toBe(EXPIRED_ROWS);
    setConfig(LAST_PURGE_KEY, LONG_AGO);

    await page.goto('/');

    await expect.poll(expiredRows, { message: 'the run deletes two batches', timeout: 30_000 }).toBe(EXPIRED_ROWS - MAX_PURGE_BATCHES_PER_RUN * PURGE_BATCH);
    await page.waitForTimeout(2000);
    expect(expiredRows(), 'a single request never deletes more than two batches').toBe(EXPIRED_ROWS - MAX_PURGE_BATCHES_PER_RUN * PURGE_BATCH);
  });

  test('E-R8 the purge leaves no per-request delete in the rate table: an old window row survives a record request', async ({ page }) => {
    setConfig(LAST_PURGE_KEY, shopNow());
    sql(`INSERT INTO ${RATE_TABLE} (bucket_key, window_start, hits) VALUES ('${'c'.repeat(32)}', 1000, 1)`);

    await issuedId(page);

    expect(count(RATE_TABLE, `bucket_key='${'c'.repeat(32)}' AND window_start = 1000`), 'the request path no longer deletes ended windows').toBe(1);
  });
});
