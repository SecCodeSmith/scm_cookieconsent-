// A capturing stand-in for the Google tag hosts (OpenSpec change fix-consent-gaps-and-cookieless-measurement, design D11 "Cookieless e2e").
// Never talks to Google: every request to a Google host is answered locally and recorded.
//
// What the stand-in models, so a test can assert what the MODULE caused and not what the real library does:
//  - `gtag/js` is served as a small library that replays window.dataLayer in order, keeps the Consent Mode state
//    (`consent default` / `consent update`), and answers `config` and `event` commands with a recorded request to the host the
//    real library would use (GA4: www.google-analytics.com/g/collect, Ads: googleads.g.doubleclick.net, conversion:
//    www.googleadservices.com). Every request carries `gcs=G1<ad_storage><analytics_storage>` as the real library does
//    (G100 = both denied, G101 = analytics only, G111 = both granted). The requests of one queue replay are sent after the whole
//    queue was replayed, like the real library's wait for the consent update of the same tick.
//  - the library writes Google cookies only for a granted signal (_ga, _ga_<id>, _gid for analytics_storage; _gcl_au, _gcl_aw for
//    ad_storage), as Google documents. So a Google cookie in the jar after a reject can only come from the module itself or
//    from a granted signal the module should not have given.
//  - a second load of the library is counted (window.__scmGtagStub.loads), so "one gtag/js request" is checked on the network
//    and in the page.
//  - `gtm.js` is served empty.
const GOOGLE_HOSTS = /(^|\.)(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|googleadservices\.com|doubleclick\.net|googlesyndication\.com)$/;
const GOOGLE_URL = /^https?:\/\/([^/]*\.)?(googletagmanager\.com|google-analytics\.com|analytics\.google\.com|googleadservices\.com|doubleclick\.net|googlesyndication\.com)\//;
const GOOGLE_COOKIE = /^(_ga|_ga_.+|_gid|_gcl_au|_gcl_aw|_gcl_dc)$/;

const GTAG_LIBRARY_STUB = `
(function () {
  if (window.__scmGtagStub) { window.__scmGtagStub.loads += 1; return; }
  var state = window.__scmGtagStub = { loads: 1, consent: {} };
  var dataLayer = (window.dataLayer = window.dataLayer || []);
  var configured = [];
  var replaying = true;
  var deferred = [];
  function isCommand(entry) { return Object.prototype.toString.call(entry) === '[object Arguments]'; }
  function gcs() {
    return 'G1' + (state.consent.ad_storage === 'granted' ? '1' : '0') + (state.consent.analytics_storage === 'granted' ? '1' : '0');
  }
  function writeGoogleCookies() {
    if (state.consent.analytics_storage === 'granted') {
      document.cookie = '_ga=GA1.1.1.1; path=/';
      document.cookie = '_ga_E2ETEST123=GS1.1.1; path=/';
      document.cookie = '_gid=GA1.1.1; path=/';
    }
    if (state.consent.ad_storage === 'granted') {
      document.cookie = '_gcl_au=1.1.1; path=/';
      document.cookie = '_gcl_aw=1.1.1; path=/';
    }
  }
  function send(host, path, params) {
    params.gcs = gcs();
    var query = Object.keys(params).map(function (key) { return key + '=' + encodeURIComponent(params[key]); }).join('&');
    new Image().src = 'https://' + host + path + '?' + query;
    writeGoogleCookies();
  }
  function hitsFor(command) {
    var kind = command[0];
    var hits = [];
    if (kind === 'config') {
      var id = String(command[1]);
      configured.push(id);
      if (id.indexOf('G-') === 0) { hits.push(['www.google-analytics.com', '/g/collect', { v: 2, tid: id, en: 'page_view' }]); }
      if (id.indexOf('AW-') === 0) { hits.push(['googleads.g.doubleclick.net', '/pagead/viewthroughconversion/' + id.slice(3) + '/', { en: 'config' }]); }
    } else if (kind === 'event') {
      var name = String(command[1]);
      var params = command[2] || {};
      if (name === 'conversion' && params.send_to) {
        var target = String(params.send_to).split('/');
        hits.push(['www.googleadservices.com', '/pagead/conversion/' + target[0].slice(3) + '/', {
          label: target[1] || '', value: params.value, currency_code: params.currency, oid: params.transaction_id, en: 'conversion'
        }]);
      } else {
        configured.filter(function (id) { return id.indexOf('G-') === 0; }).forEach(function (id) {
          hits.push(['www.google-analytics.com', '/g/collect', { v: 2, tid: id, en: name }]);
        });
      }
    }
    return hits;
  }
  function run(command) {
    if (command[0] === 'consent' && (command[1] === 'default' || command[1] === 'update')) {
      Object.keys(command[2] || {}).forEach(function (signal) { state.consent[signal] = command[2][signal]; });
      return;
    }
    hitsFor(command).forEach(function (hit) {
      if (replaying) { deferred.push(hit); } else { send(hit[0], hit[1], hit[2]); }
    });
  }
  var queued = dataLayer.slice();
  queued.forEach(function (entry) { if (isCommand(entry)) { run(Array.prototype.slice.call(entry)); } });
  replaying = false;
  deferred.forEach(function (hit) { send(hit[0], hit[1], hit[2]); });
  var originalPush = dataLayer.push;
  dataLayer.push = function () {
    for (var i = 0; i < arguments.length; i += 1) {
      if (isCommand(arguments[i])) { run(Array.prototype.slice.call(arguments[i])); }
    }
    return originalPush.apply(this, arguments);
  };
})();
`;

const GTM_CONTAINER_STUB = '/* gtm.js stand-in: the container has no tags */';
const PIXEL_BODY = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');

/** Answer every Google request locally and record it. `failLibraryFor` lists gtag.js ids answered with a 404. Call it after the fixtures, so this route wins over the generic stub. */
async function installGoogleStub(page, { failLibraryFor = [] } = {}) {
  const libraries = [];
  const pings = [];

  await page.route(GOOGLE_URL, (route) => {
    const url = new URL(route.request().url());
    if (url.hostname.endsWith('googletagmanager.com') && url.pathname.startsWith('/gtag/js')) {
      const id = url.searchParams.get('id');
      if (failLibraryFor.includes(id)) {
        libraries.push({ kind: 'gtag.js', url: url.href, id, status: 404 });
        return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
      }
      libraries.push({ kind: 'gtag.js', url: url.href, id, status: 200 });
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: GTAG_LIBRARY_STUB });
    }
    if (url.hostname.endsWith('googletagmanager.com') && url.pathname.startsWith('/gtm.js')) {
      libraries.push({ kind: 'gtm.js', url: url.href, id: url.searchParams.get('id') });
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: GTM_CONTAINER_STUB });
    }
    pings.push({ host: url.hostname, path: url.pathname, url: url.href, params: Object.fromEntries(url.searchParams) });
    return route.fulfill({ status: 200, contentType: 'image/gif', body: PIXEL_BODY });
  });

  return {
    libraries: () => libraries.slice(),
    gtagLibraries: () => libraries.filter((l) => l.kind === 'gtag.js'),
    failedLibraries: () => libraries.filter((l) => l.status === 404),
    gtmContainers: () => libraries.filter((l) => l.kind === 'gtm.js'),
    pings: () => pings.slice(),
    /** Pings whose host is (a sub-domain of) `hostSuffix`, optionally narrowed to the event name `en`. */
    pingsTo: (hostSuffix, en) => pings.filter((p) => (p.host === hostSuffix || p.host.endsWith('.' + hostSuffix)) && (en === undefined || p.params.en === en)),
    mark: () => ({ libraries: libraries.length, pings: pings.length }),
    since(mark) { return { libraries: libraries.slice(mark.libraries), pings: pings.slice(mark.pings) }; },
    clear() { libraries.length = 0; pings.length = 0; },
  };
}

/** The Google cookies in a browser context (the stand-in writes one only for a granted signal). */
async function googleCookies(context) {
  return (await context.cookies()).map((c) => c.name).filter((name) => GOOGLE_COOKIE.test(name));
}

/** Every `consent` command the page pushed, as { command: 'default' | 'update', state }, in order. */
function consentCommands(ga) {
  return ga.entries()
    .filter((e) => e && e.gtag && e.gtag[0] === 'consent')
    .map((e) => ({ command: e.gtag[1], state: e.gtag[2] }));
}

/** Every `config` command, as the configured id, in order. */
function configCommands(ga) {
  return ga.entries().filter((e) => e && e.gtag && e.gtag[0] === 'config').map((e) => e.gtag[1]);
}

const ALL_DENIED = {
  ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied',
};

/** True when a consent state denies every one of the four Google signals. */
function allSignalsDenied(state) {
  return Object.keys(ALL_DENIED).every((signal) => state[signal] === 'denied');
}

module.exports = {
  GOOGLE_COOKIE, GOOGLE_HOSTS, GOOGLE_URL, installGoogleStub, googleCookies, consentCommands, configCommands, allSignalsDenied, ALL_DENIED,
};
