'use strict';

/**
 * Shared fixture of the stored-choice validity rule (change fix-consent-gaps-and-cookieless-measurement, D1).
 * Read by bootstrap-consent.test.js (the head bootstrap) and store-validity.test.js (the banner script): both must
 * give the same verdict for every case.
 *
 * Future-dated stores (design L18): a __ts more than one day ahead is invalid (a forged or badly skewed timestamp
 * cannot keep a store alive); up to one day ahead is clock skew and stays valid.
 *
 * Rule: a store is valid when it is a non-array object, its __ts (when present) parses, its age is at most
 * min(expiryDays, 365) days, and it has an own key for every optional category. A store without __ts is valid for age
 * (the banner has always treated it so). An unparsable __ts is invalid (design D1 reads "__ts parses"; the 2.3.0 banner
 * treated it as valid, so this case is red in the banner too).
 */

const { DEFAULT_CATEGORIES } = require('../support/load');

const NOW = '2026-06-01T12:00:00.000Z';
const DAY_MS = 86400000;
const MAX_LIFETIME_DAYS = 365;
const STORED_ANALYTICS_ONLY = { 2: false, 3: true, 4: false, 5: false };

const ONE_HOUR_IN_DAYS = 1 / 24;

function isoDaysBefore(days) {
  return new Date(Date.parse(NOW) - days * DAY_MS).toISOString();
}

function storeAged(days, overrides) {
  return Object.assign({}, STORED_ANALYTICS_ONLY, { __ts: isoDaysBefore(days) }, overrides);
}

function validityCase(name, valid, fields) {
  return Object.assign({ name, now: NOW, expiryDays: MAX_LIFETIME_DAYS, categories: DEFAULT_CATEGORIES, valid }, fields);
}

const withoutKey = (store, key) => {
  const copy = Object.assign({}, store);
  delete copy[key];
  return copy;
};

const CONSENT_VALIDITY_CASES = [
  validityCase('fresh complete store', true, { store: storeAged(10) }),
  validityCase('age exactly at the lifetime', true, { store: storeAged(365) }),
  validityCase('one day over the lifetime', false, { store: storeAged(366) }),
  validityCase('lifetime 30 days, age 31 days', false, { expiryDays: 30, store: storeAged(31) }),
  validityCase('lifetime 30 days, age 30 days', true, { expiryDays: 30, store: storeAged(30) }),
  validityCase('lifetime 800 days is capped to 365', false, { expiryDays: 800, store: storeAged(366) }),
  validityCase('missing __ts', true, { store: withoutKey(storeAged(10), '__ts') }),
  validityCase('__ts two days in the future', false, { store: storeAged(-2) }),
  validityCase('__ts one hour in the future (clock skew)', true, { store: storeAged(-ONE_HOUR_IN_DAYS) }),
  validityCase('unparsable __ts', false, { store: storeAged(10, { __ts: 'not-a-date' }) }),
  validityCase('missing optional category', false, { store: withoutKey(storeAged(10), 5) }),
  validityCase('extra unknown category id', true, { store: storeAged(10, { 9: true }) }),
  validityCase('required category not listed in the store', true, { store: withoutKey(storeAged(10), 1) }),
  validityCase('store is an array', false, { store: [2, 3, 4, 5] }),
  validityCase('store is a string', false, { store: 'scm' }),
  validityCase('store is null', false, { store: null }),
];

module.exports = { CONSENT_VALIDITY_CASES, NOW };
