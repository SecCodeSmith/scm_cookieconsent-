{**
 * scm_cookieconsent — head bootstrap (minified payload)
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1 — free for SMB,
 *            paid license required for Enterprise. See the LICENSE file.
 *
 * READABLE SOURCE: views/js/src/gcm_bootstrap.src.js — edit THERE, then
 * re-minify (npx terser src.js -c -m) and paste the output below.
 *
 * Injected into <head> via hookDisplayHeader. Order is critical:
 *   1. gtag() shim + Consent Mode v2 default  (before any Google tag)
 *   2. GTM injection at DOMContentLoaded      (runtime dedup — skipped when
 *      another module already loaded a container)
 *   3. gtag.js direct                         (fallback only — no GTM at all)
 *   4. Ads-only gtag tag                      (opt-in adsForceDirect: loads
 *      gtag.js for the AW id + config, next to a container or external gtag.js)
 *   5. Meta Pixel loader                      (loaded ONLY after marketing consent)
 *   5b. Microsoft Clarity loader              (loaded ONLY after analytics consent)
 *
 * Also exposes window.SCM_GCM.track(name, params), .purchase(payload) and
 * .event(name, params) (non-ecommerce GA4 events — flat dataLayer keys in GTM mode):
 * calls made before DOMContentLoaded are queued, then dispatched in order once
 * the tag mode (gtm / gtag / none) is resolved (SCM_GCM.mode, SCM_GCM.ready).
 * Also: .granted(signal), .onConsent(fn) (consent state / change subscription)
 * and .clarity(name, prioritise) (no-op unless Clarity is running).
 *}
<script data-scm-gcm="bootstrap">
window.SCM_GCM_DATA = {ldelim}
    config:     {$scm_gcm_config nofilter},
    categories: {$scm_gcm_categories nofilter},
    tags:       {$scm_tags_config nofilter}
{rdelim};
{literal}
/**
 * scm_cookieconsent — Consent Mode v2 head bootstrap (readable source)
 * Minified output is pasted into views/templates/hook/gcm_bootstrap.tpl.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1 — free for SMB,
 *            paid license required for Enterprise. See the LICENSE file.
 */
!function(){"use strict";var e=window.SCM_GCM_DATA.config,n=window.SCM_GCM_DATA.categories,t=window.SCM_GCM_DATA.tags;function a(){window.dataLayer.push(arguments)}window.dataLayer=window.dataLayer||[],"function"!=typeof window.gtag&&(window.gtag=a);var o=null,c=document.cookie.match(/(?:^|;)\s*scm_consent=([^;]*)/);if(c)try{o=JSON.parse(decodeURIComponent(c[1]))}catch(e){}if(!o)try{o=JSON.parse(window.localStorage.getItem("scm_consent"))}catch(e){}function r(t){var a={};return e.signals.forEach(function(e){a[e]="denied"}),n.forEach(function(e){e.signals.length&&((e.required||!(!t||!t[e.id]))&&e.signals.forEach(function(e){a[e]="granted"}))}),e.securityGranted&&(a.security_storage="granted"),a}var i=r(o),d=g(i);window.SCM_GCM={config:e,categories:n,tags:t,stored:o,mode:{ecommerce:"none",ads:"none"},ready:!1},window.SCM_GCM.granted=function(e){return"granted"===d[e]};var s=[];window.SCM_GCM.onConsent=function(e){"function"==typeof e&&s.push(e)};var u=0;function w(e,n){try{e(n)}catch(e){window.setTimeout(function(){throw e},0)}}function g(e){var n={};for(var t in e)Object.prototype.hasOwnProperty.call(e,t)&&(n[t]=e[t]);return n}if(e.enabled){var f={};if(e.signals.forEach(function(e){f[e]=i[e]}),e.waitMs&&e.waitMs>0&&(f.wait_for_update=e.waitMs),e.region&&e.region.length){a("consent","default",Object.assign({},f,{region:e.region}));var m={};e.signals.forEach(function(e){m[e]="granted"}),a("consent","default",m)}else a("consent","default",f);e.adsRedaction&&a("set","ads_data_redaction",!0),e.urlPassthrough&&a("set","url_passthrough",!0),o&&a("consent","update",i)}var l=!1;function p(e){var n,a,o,c,r,i;t.metaPixelId&&("granted"===e.ad_storage?l&&window.fbq?window.fbq("consent","grant"):!l&&t.metaPixelId&&(l=!0,n=window,a=document,o="script",n.fbq||(c=n.fbq=function(){c.callMethod?c.callMethod.apply(c,arguments):c.queue.push(arguments)},n._fbq||(n._fbq=c),c.push=c,c.loaded=!0,c.version="2.0",c.queue=[],(r=a.createElement(o)).async=!0,r.src="https://connect.facebook.net/en_US/fbevents.js",(i=a.getElementsByTagName(o)[0]).parentNode.insertBefore(r,i)),window.fbq("consent","grant"),window.fbq("init",t.metaPixelId),window.fbq("track","PageView")):l&&window.fbq&&window.fbq("consent","revoke"))}var y=["_clck","_clsk"],h=0,_="";function v(){"function"==typeof window.clarity&&window.clarity.apply(window,arguments)}function C(e){v("consentv2",{analytics_Storage:"granted",ad_Storage:_=e.ad_storage})}function M(){v("set","page_type",t.pageType||"")}function S(){(function(){for(var e=window.location.hostname.split("."),n=[""],t=0;t<e.length;t++)n.push("; domain="+e.slice(t).join("."));return n})().forEach(function(e){y.forEach(function(n){document.cookie=n+"=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/"+e})})}function I(e){t.clarityMask&&document.documentElement.setAttribute("data-clarity-mask","true");var n="function"==typeof window.clarity;n||(window.clarity=function(){(window.clarity.q=window.clarity.q||[]).push(arguments)}),C(e),M(),n||document.querySelector('script[src^="https://www.clarity.ms/tag/"]')||function(){var e=document.createElement("script");e.async=!0,e.src="https://www.clarity.ms/tag/"+encodeURIComponent(t.clarityId);var n=document.getElementsByTagName("script")[0];n.parentNode.insertBefore(e,n)}(),h=1}function b(e){t.clarityId&&("granted"===e.analytics_storage?0===h?I(e):2===h?function(e){v("start"),C(e),M(),h=1}(e):e.ad_storage!==_&&C(e):(1===h&&(v("stop"),h=2),S()))}window.SCM_GCM.clarity=function(e,n){1===h&&(v("event",e),!0===n&&v("upgrade",e))},window.SCM_GCM.update=function(n){var t=r(n);d=g(t),u++,w(b,t),e.enabled&&a("consent","update",t),w(p,t),window.dataLayer.push({event:"scm_consent_update",scm_consent:t}),function(e){var n=u;s.slice().forEach(function(t){n===u&&w(function(){t(g(e))})})}(t)};var G=[];function q(e,n){"gtag"===window.SCM_GCM.mode.ecommerce?a("event",e,n):(window.dataLayer.push({ecommerce:null}),window.dataLayer.push({event:e,ecommerce:n}))}function E(e){q("purchase",e),"gtag"===window.SCM_GCM.mode.ads&&t.adsId&&t.adsConversionLabel&&a("event","conversion",{send_to:t.adsId+"/"+t.adsConversionLabel,value:e.value,currency:e.currency,transaction_id:e.transaction_id})}function L(e,n){if("gtag"!==window.SCM_GCM.mode.ecommerce){var t={event:e};for(var o in n)Object.prototype.hasOwnProperty.call(n,o)&&(t[o]=n[o]);window.dataLayer.push(t)}else a("event",e,n)}function T(e){window.SCM_GCM.mode=e,window.SCM_GCM.ready=!0;var n=G;G=[],n.forEach(function(e){"purchase"===e[0]?E(e[1]):"event"===e[0]?L(e[1],e[2]):q(e[1],e[2])})}function j(e){var n=document.createElement("script");n.async=!0,n.src="https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(e);var t=document.getElementsByTagName("script")[0];t.parentNode.insertBefore(n,t),a("js",new Date)}function k(){var n={ecommerce:"none",ads:"none"};if(e.enabled){var o=!!window.google_tag_manager||!!document.querySelector('script[src*="googletagmanager.com/gtm.js?"]'),c=!!document.querySelector('script[src*="googletagmanager.com/gtag/js?"]'),r=!1;t.gtmId&&!o&&(!function(e,n,t,a,o){e[a]=e[a]||[],e[a].push({"gtm.start":(new Date).getTime(),event:"gtm.js"});var c=n.getElementsByTagName(t)[0],r=n.createElement(t);r.async=!0,r.src="https://www.googletagmanager.com/gtm.js?id="+encodeURIComponent(o),c.parentNode.insertBefore(r,c)}(window,document,"script","dataLayer",t.gtmId),o=!0),o?(n.ecommerce="gtm",n.ads="container"):!t.ga4Id&&!t.adsId||t.gtmId||c||(j(t.ga4Id||t.adsId),t.ga4Id&&a("config",t.ga4Id),t.adsId&&a("config",t.adsId),r=!0,n.ecommerce="gtag",n.ads=t.adsId?"gtag":"none"),!r&&t.adsForceDirect&&t.adsId&&(j(t.adsId),a("config",t.adsId),n.ads="gtag"),T(n)}else T(n)}window.SCM_GCM.event=function(e,n){n=n||{},window.SCM_GCM.ready?L(e,n):G.push(["event",e,n])},window.SCM_GCM.track=function(e,n){window.SCM_GCM.ready?q(e,n):G.push(["track",e,n])},window.SCM_GCM.purchase=function(e){window.SCM_GCM.ready?E(e):G.push(["purchase",e])},"loading"===document.readyState?document.addEventListener("DOMContentLoaded",k):k(),p(i),b(i)}();
{/literal}
</script>
