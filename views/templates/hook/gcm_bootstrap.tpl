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
 * Injected into <head> via hookDisplayHeader. Consent Mode "basic": nothing optional is
 * requested before a grant. Order is critical:
 *   1. gtag() shim + Consent Mode v2 default  (before any Google tag; a dataLayer command,
 *      not a request)
 *   2. A grant (stored choice at DOMContentLoaded, or SCM_GCM.update() after a click) loads
 *      what the granted category allows, in this order: the script is requested, the consent
 *      `update` is pushed, then the tag's start commands (gtm.start / js + config), then
 *      `scm_consent_update`, then the events queued on the page:
 *        - GTM container   on any of analytics_storage / ad_storage / ad_user_data /
 *                          ad_personalization (runtime dedup: skipped when another module
 *                          already loaded a container)
 *        - gtag.js direct  fallback only (no GTM at all): analytics -> GA4 config,
 *                          advertising -> Ads config (+ conversion)
 *        - Ads-only gtag   opt-in adsForceDirect, after the advertising grant only
 *        - Meta Pixel      loaded ONLY after marketing consent
 *        - Microsoft Clarity  loaded ONLY after analytics consent; a withdrawal stops it
 *                          and deletes its cookies
 *   3. Without a grant nothing is requested and events wait in page memory (never pushed to
 *      the dataLayer); a reject or leaving the page discards them.
 *
 * Also exposes window.SCM_GCM.track(name, params[, guardKey]), .purchase(payload[, guardKey])
 * and .event(name, params[, guardKey]) (non-ecommerce GA4 events: flat dataLayer keys in GTM
 * mode). The optional guard key is a sessionStorage once-guard recorded at DELIVERY.
 * SCM_GCM.ready is true once a grant has started its tag; SCM_GCM.mode (gtm / gtag / none)
 * is resolved by that grant.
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
!function(){"use strict";var n=window.SCM_GCM_DATA.config,t=window.SCM_GCM_DATA.categories,e=window.SCM_GCM_DATA.tags;function a(){window.dataLayer.push(arguments)}window.dataLayer=window.dataLayer||[],"function"!=typeof window.gtag&&(window.gtag=a);var o=null,r=document.cookie.match(/(?:^|;)\s*scm_consent=([^;]*)/);if(r)try{o=JSON.parse(decodeURIComponent(r[1]))}catch(n){}if(!o)try{o=JSON.parse(window.localStorage.getItem("scm_consent"))}catch(n){}function c(e){var a={};return n.signals.forEach(function(n){a[n]="denied"}),t.forEach(function(n){n.signals.length&&((n.required||!(!e||!e[n.id]))&&n.signals.forEach(function(n){a[n]="granted"}))}),n.securityGranted&&(a.security_storage="granted"),a}var i=c(o),s=w(i);window.SCM_GCM={config:n,categories:t,tags:e,stored:o,mode:{ecommerce:"none",ads:"none"},ready:!1},window.SCM_GCM.granted=function(n){return"granted"===s[n]};var d=[];window.SCM_GCM.onConsent=function(n){"function"==typeof n&&d.push(n)};var u=0;function g(n,t){try{n(t)}catch(n){window.setTimeout(function(){throw n},0)}}function w(n){var t={};for(var e in n)Object.prototype.hasOwnProperty.call(n,e)&&(t[e]=n[e]);return t}if(n.enabled){var f={};if(n.signals.forEach(function(n){f[n]=i[n]}),n.waitMs&&n.waitMs>0&&(f.wait_for_update=n.waitMs),n.region&&n.region.length){a("consent","default",Object.assign({},f,{region:n.region}));var l={};n.signals.forEach(function(n){l[n]="granted"}),a("consent","default",l)}else a("consent","default",f);n.adsRedaction&&a("set","ads_data_redaction",!0),n.urlPassthrough&&a("set","url_passthrough",!0),o&&a("consent","update",i)}var m=!1;function p(n){var t,a,o,r,c,i;e.metaPixelId&&("granted"===n.ad_storage?m&&window.fbq?window.fbq("consent","grant"):!m&&e.metaPixelId&&(m=!0,t=window,a=document,o="script",t.fbq||(r=t.fbq=function(){r.callMethod?r.callMethod.apply(r,arguments):r.queue.push(arguments)},t._fbq||(t._fbq=r),r.push=r,r.loaded=!0,r.version="2.0",r.queue=[],(c=a.createElement(o)).async=!0,c.src="https://connect.facebook.net/en_US/fbevents.js",(i=a.getElementsByTagName(o)[0]).parentNode.insertBefore(c,i)),window.fbq("consent","grant"),window.fbq("init",e.metaPixelId),window.fbq("track","PageView")):m&&window.fbq&&window.fbq("consent","revoke"))}var y=["_clck","_clsk"],h=0,_="";function v(){"function"==typeof window.clarity&&window.clarity.apply(window,arguments)}function C(n){v("consentv2",{analytics_Storage:"granted",ad_Storage:_=n.ad_storage})}function M(){v("set","page_type",e.pageType||"")}function S(){(function(){for(var n=window.location.hostname.split("."),t=[""],e=0;e<n.length;e++)t.push("; domain="+n.slice(e).join("."));return t})().forEach(function(n){y.forEach(function(t){document.cookie=t+"=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/"+n})})}function I(n){e.clarityMask&&document.documentElement.setAttribute("data-clarity-mask","true");var t="function"==typeof window.clarity;t||(window.clarity=function(){(window.clarity.q=window.clarity.q||[]).push(arguments)}),C(n),M(),t||document.querySelector('script[src^="https://www.clarity.ms/tag/"]')||function(){var n=document.createElement("script");n.async=!0,n.src="https://www.clarity.ms/tag/"+encodeURIComponent(e.clarityId);var t=document.getElementsByTagName("script")[0];t.parentNode.insertBefore(n,t)}(),h=1}function b(n){e.clarityId&&("granted"===n.analytics_storage?0===h?I(n):2===h?function(n){v("start"),C(n),M(),h=1}(n):n.ad_storage!==_&&C(n):(1===h&&(v("stop"),h=2),S()))}window.SCM_GCM.clarity=function(n,t){1===h&&(v("event",n),!0===t&&v("upgrade",n))};var G=["analytics_storage","ad_storage","ad_user_data","ad_personalization"],q=[],E={},j={gtm:!1,gtagjs:!1,ga4:!1,ads:!1};function L(n,t){return"granted"===n[t]}function k(n){for(var t=0;t<G.length;t++)if(L(n,G[t]))return!0;return!1}function T(n,t){"gtag"===window.SCM_GCM.mode.ecommerce?a("event",n,t):(window.dataLayer.push({ecommerce:null}),window.dataLayer.push({event:n,ecommerce:t}))}function N(n){var t;(function(n){if(!n)return!0;try{if(window.sessionStorage)return!window.sessionStorage.getItem(n)&&(window.sessionStorage.setItem(n,"1"),!0)}catch(n){}return!E[n]&&(E[n]=!0,!0)})(n[3])&&("purchase"===n[0]?(T("purchase",t=n[1]),"gtag"===window.SCM_GCM.mode.ads&&e.adsId&&e.adsConversionLabel&&a("event","conversion",{send_to:e.adsId+"/"+e.adsConversionLabel,value:t.value,currency:t.currency,transaction_id:t.transaction_id})):"event"===n[0]?function(n,t){if("gtag"!==window.SCM_GCM.mode.ecommerce){var e={event:n};for(var o in t)Object.prototype.hasOwnProperty.call(t,o)&&(e[o]=t[o]);window.dataLayer.push(e)}else a("event",n,t)}(n[1],n[2]):T(n[1],n[2]))}function O(n){window.SCM_GCM.ready?N(n):(q.push(n),q.length>100&&q.shift())}function A(){window.SCM_GCM.ready=!0;var n=q;q=[],n.forEach(N)}function D(n){var t=document.createElement("script");t.async=!0,t.src=n;var e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(t,e)}function P(t,o){var r=[],c=window.SCM_GCM.mode;if(n.enabled&&k(t)){var i=L(t,"analytics_storage"),s=L(t,"ad_storage"),d=j.gtm||!!window.google_tag_manager||!!document.querySelector('script[src*="googletagmanager.com/gtm.js?"]');e.gtmId&&!d&&(j.gtm=!0,d=!0,D("https://www.googletagmanager.com/gtm.js?id="+encodeURIComponent(e.gtmId)),r.push(function(){window.dataLayer.push({"gtm.start":(new Date).getTime(),event:"gtm.js"})}));var u=function(n){j.gtagjs||(j.gtagjs=!0,D("https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(n)),r.push(function(){a("js",new Date)})),r.push(function(){a("config",n)})};d?(c.ecommerce="gtm",c.ads="container"):!e.ga4Id&&!e.adsId||e.gtmId||!j.gtagjs&&document.querySelector('script[src*="googletagmanager.com/gtag/js?"]')||(i&&e.ga4Id&&!j.ga4&&(j.ga4=!0,u(e.ga4Id)),s&&e.adsId&&!j.ads&&(j.ads=!0,u(e.adsId)),(j.ga4||j.ads)&&(c.ecommerce="gtag"),j.ads&&(c.ads="gtag")),s&&!j.ads&&e.adsForceDirect&&e.adsId&&(j.ads=!0,u(e.adsId),c.ads="gtag")}o&&o(),r.forEach(function(n){n()})}function B(){k(i)&&(P(i),A())}window.SCM_GCM.event=function(n,t,e){O(["event",n,t||{},e])},window.SCM_GCM.track=function(n,t,e){O(["track",n,t,e])},window.SCM_GCM.purchase=function(n,t){O(["purchase",n,null,t])},window.SCM_GCM.update=function(t){var e=c(t);s=w(e),u++;var o=k(e),r=function(){g(b,e),n.enabled&&a("consent","update",e)};o?P(e,r):r(),g(p,e),window.dataLayer.push({event:"scm_consent_update",scm_consent:e}),o?A():(window.SCM_GCM.ready=!1,q=[]),function(n){var t=u;d.slice().forEach(function(e){t===u&&g(function(){e(w(n))})})}(e)},"loading"===document.readyState?document.addEventListener("DOMContentLoaded",B):B(),p(i),b(i)}();
{/literal}
</script>
