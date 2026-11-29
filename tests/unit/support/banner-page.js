'use strict';

/**
 * loadBanner(opts): the storefront with the head bootstrap, the banner script views/js/scm_cookieconsent.js and a
 * banner DOM that mirrors cookie_banner.tpl, after DOMContentLoaded. Reduced motion is on so that the banner hides at
 * once. Records every record POST (fetch) without answering it.
 *
 * opts: categories (default DEFAULT_CATEGORIES), expiryDays (365), consent / rawConsent / now / referrer / tags /
 * config (passed to loadStorefront), innerWidth (viewport width of the jsdom window), beforeLoad(window).
 */

const { loadStorefront, DEFAULT_CATEGORIES } = require('./load');

const RECORD_URL = 'https://shop.test/module/scm_cookieconsent/consentrecord';
const BANNER_VERSION = 'fedcba9876543210';

function toggleHtml(cat) {
  if (cat.required) {
    return '<button type="button" class="scm-toggle scm-toggle-on" aria-checked="true" disabled></button>';
  }
  return '<span class="scm-toggle-label" data-label-on="On" data-label-off="Off">Off</span>'
    + '<button type="button" class="scm-toggle" role="switch" aria-checked="false" data-category-id="' + cat.id + '"></button>';
}

function bannerHtml(categories) {
  const cards = categories.map((cat) => '<div class="scm-category" data-id="' + cat.id + '">'
    + '<div class="scm-category-header"><span class="scm-category-name">Cat ' + cat.id + '</span>'
    + '<div class="scm-toggle-wrap">' + toggleHtml(cat) + '</div></div></div>').join('');

  return '<div id="scm-overlay" hidden></div>'
    + '<div id="scm-cookie-banner" hidden data-record-url="' + RECORD_URL + '" data-banner-version="' + BANNER_VERSION + '">'
    + '<button type="button" id="scm-btn-close"></button>'
    + '<div class="scm-screen" id="scm-screen-main" data-screen="main">'
    + '<h2 id="scm-banner-title" tabindex="-1">T</h2><p id="scm-banner-desc"></p>'
    + '<div class="scm-actions">'
    + '<button type="button" id="scm-btn-accept-all">Accept</button>'
    + '<button type="button" id="scm-btn-settings">Settings</button>'
    + '<button type="button" id="scm-btn-reject-all">Reject</button></div></div>'
    + '<div class="scm-screen" id="scm-screen-settings" data-screen="settings" hidden>'
    + '<h2 id="scm-settings-title" tabindex="-1">S</h2><p id="scm-settings-desc"></p>'
    + '<div class="scm-categories">' + cards + '</div>'
    + '<div class="scm-actions scm-actions-sticky">'
    + '<button type="button" id="scm-btn-back">Back</button>'
    + '<button type="button" id="scm-btn-reject-settings">Reject</button>'
    + '<button type="button" id="scm-btn-save">Save</button>'
    + '<button type="button" id="scm-btn-accept-settings">Accept</button></div></div>'
    + '</div>'
    + '<button type="button" id="scm-reopen-widget" hidden></button>';
}

function loadBanner(opts = {}) {
  const categories = opts.categories || DEFAULT_CATEGORIES;
  const recordRequests = [];
  const errors = [];

  const env = loadStorefront(Object.assign({}, opts, {
    files: ['scm_cookieconsent.js'],
    html: bannerHtml(categories),
    categories,
    beforeLoad(window) {
      window.SCM_COOKIE_CONFIG = JSON.parse(JSON.stringify({
        categories,
        expiryDays: opts.expiryDays === undefined ? 365 : opts.expiryDays,
        position: 'bottom',
        showReopen: true,
        labels: { enabled: 'On', disabled: 'Off' },
      }));
      window.matchMedia = () => ({ matches: true });
      window.fetch = (url, options) => {
        recordRequests.push({ url, body: JSON.parse(options.body) });
        return new Promise(() => {});
      };
      window.addEventListener('error', (event) => { errors.push(event.message); });
      if (opts.innerWidth) { window.innerWidth = opts.innerWidth; }
      if (typeof opts.beforeLoad === 'function') { opts.beforeLoad(window); }
    },
  }));
  env.ready();

  const { window, document } = env;
  return {
    env,
    window,
    document,
    recordRequests,
    errors,
    banner: document.getElementById('scm-cookie-banner'),
    click(id) { document.getElementById(id).click(); },
    pressEscape() { document.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); },
    storedChoice() {
      const raw = window.localStorage.getItem('scm_consent');
      return raw === null ? null : JSON.parse(raw);
    },
    cookieChoice() {
      const match = document.cookie.match(/(?:^|;\s*)scm_consent=([^;]*)/);
      return match ? JSON.parse(decodeURIComponent(match[1])) : null;
    },
    consentUpdates() {
      return env.dataLayer().filter((e) => e.gtag && e.gtag[0] === 'consent' && e.gtag[1] === 'update');
    },
    status() { return JSON.parse(JSON.stringify(window.SCM_Consent.status())); },
  };
}

module.exports = { loadBanner, RECORD_URL, BANNER_VERSION };
