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
!function(){"use strict";var n=window.SCM_GCM_DATA.config,e=window.SCM_GCM_DATA.categories,t=window.SCM_GCM_DATA.tags;function a(){window.dataLayer.push(arguments)}window.dataLayer=window.dataLayer||[],"function"!=typeof window.gtag&&(window.gtag=a);var o=null,r=document.cookie.match(/(?:^|;)\s*scm_consent=([^;]*)/);if(r)try{o=JSON.parse(decodeURIComponent(r[1]))}catch(n){}if(!r||!r[1])try{o=JSON.parse(window.localStorage.getItem("scm_consent"))}catch(n){}var i=864e5;var c,s,d,u,w=["analytics_storage","ad_storage","ad_user_data","ad_personalization"];(c=o)&&"object"==typeof c&&!Array.isArray(c)&&(void 0===c.__ts||(s=c.__ts,d=Date.now()-Date.parse(s),u=Math.min(n.expiryDays>0?n.expiryDays:365,365),isFinite(d)&&d>=-i&&d<=u*i))&&e.every(function(n){return n.required||Object.prototype.hasOwnProperty.call(c,n.id)})&&!function(e){if(!n.cookieless||1===e.__cl)return!1;var t=f(e);return w.some(function(n){return"granted"!==t[n]})}(c)||(o=null);var g=null!==o;function f(t){var a={};return n.signals.forEach(function(n){a[n]="denied"}),e.forEach(function(n){n.signals.length&&((n.required||!(!t||!t[n.id]))&&n.signals.forEach(function(n){a[n]="granted"}))}),n.securityGranted&&(a.security_storage="granted"),a}var l=f(o),_=v(l);window.SCM_GCM={config:n,categories:e,tags:t,stored:o,mode:{ecommerce:"none",ads:"none"},ready:!1},window.SCM_GCM.granted=function(n){return"granted"===_[n]};var m=[];window.SCM_GCM.onConsent=function(n){"function"==typeof n&&m.push(n)};var p=0;function y(n,e){try{n(e)}catch(n){window.setTimeout(function(){throw n},0)}}function v(n){var e={};for(var t in n)Object.prototype.hasOwnProperty.call(n,t)&&(e[t]=n[t]);return e}if(n.enabled){var h={};n.signals.forEach(function(n){h[n]=l[n]}),n.waitMs&&n.waitMs>0&&(h.wait_for_update=n.waitMs),a("consent","default",h),n.adsRedaction&&!n.cookieless&&a("set","ads_data_redaction",!0),n.urlPassthrough&&a("set","url_passthrough",!0),o&&a("consent","update",l)}var C=!1;function M(n){var e,a,o,r,i,c;t.metaPixelId&&("granted"===n.ad_storage?C&&window.fbq?window.fbq("consent","grant"):!C&&t.metaPixelId&&(C=!0,e=window,a=document,o="script",e.fbq||(r=e.fbq=function(){r.callMethod?r.callMethod.apply(r,arguments):r.queue.push(arguments)},e._fbq||(e._fbq=r),r.push=r,r.loaded=!0,r.version="2.0",r.queue=[],(i=a.createElement(o)).async=!0,i.src="https://connect.facebook.net/en_US/fbevents.js",(c=a.getElementsByTagName(o)[0]).parentNode.insertBefore(i,c)),window.fbq("consent","grant"),window.fbq("init",t.metaPixelId),window.fbq("track","PageView")):C&&window.fbq&&window.fbq("consent","revoke"))}var S=["_clck","_clsk"],b=0,I="";function k(){"function"==typeof window.clarity&&window.clarity.apply(window,arguments)}function G(n){k("consentv2",{analytics_Storage:"granted",ad_Storage:I=n.ad_storage})}function q(){k("set","page_type",t.pageType||"")}function E(){(function(){for(var n=window.location.hostname.split("."),e=[""],t=0;t<n.length;t++)e.push("; domain="+n.slice(t).join("."));return e})().forEach(function(n){S.forEach(function(e){document.cookie=e+"=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/"+n})})}function j(n){t.clarityMask&&document.documentElement.setAttribute("data-clarity-mask","true");var e="function"==typeof window.clarity;e||(window.clarity=function(){(window.clarity.q=window.clarity.q||[]).push(arguments)}),G(n),q(),e||document.querySelector('script[src^="https://www.clarity.ms/tag/"]')||function(){var n=document.createElement("script");n.async=!0,n.src="https://www.clarity.ms/tag/"+encodeURIComponent(t.clarityId);var e=document.getElementsByTagName("script")[0];e.parentNode.insertBefore(n,e)}(),b=1}function L(n){t.clarityId&&("granted"===n.analytics_storage?0===b?j(n):2===b?function(n){k("start"),G(n),q(),b=1}(n):n.ad_storage!==I&&G(n):(1===b&&(k("stop"),b=2),E()))}window.SCM_GCM.clarity=function(n,e){1===b&&(k("event",n),!0===e&&k("upgrade",n))};var D=["analytics_storage","ad_storage","ad_user_data","ad_personalization"],O=[],A={},T={gtm:!1,gtagjs:!1,ga4:!1,ads:!1};function P(n,e){return"granted"===n[e]}function x(e){return function(n){for(var e=0;e<D.length;e++)if(P(n,D[e]))return!0;return!1}(e)||!!n.cookieless&&g}function N(n,e){"gtag"===window.SCM_GCM.mode.ecommerce?a("event",n,e):(window.dataLayer.push({ecommerce:null}),window.dataLayer.push({event:n,ecommerce:e}))}var B="scm_begin_";function F(n){if(!n||0!==n.indexOf(B))return"";var e=parseInt(n.substring(10),10);return e>0?"checkout-"+e:""}var R=[];function U(n,e){N("begin_checkout",n),t.adsId&&t.adsCheckoutLabel&&(!t.gtmId||t.adsForceDirect)&&F(e)&&(z()?H(n,e):(R.push([n,e]),R.length>100&&R.shift()))}function J(n){return P(n,"ad_storage")&&P(n,"ad_user_data")}function z(){return"gtag"===window.SCM_GCM.mode.ads&&(n.cookieless?g:J(_))}function V(n){var e=window.SCM_ECOM&&window.SCM_ECOM.checkoutValue;return"number"==typeof e&&isFinite(e)?e:n.value}function H(n,e){a("event","conversion",{send_to:t.adsId+"/"+t.adsCheckoutLabel,value:V(n),currency:n.currency,transaction_id:F(e)})}var K=["view_item","add_to_cart","begin_checkout","add_shipping_info","add_payment_info","purchase"];function Q(n){-1!==K.indexOf(n)&&window.SCM_GCM.clarity(n,!1)}function W(n){var e;(function(n){if(!n)return!0;try{if(window.sessionStorage)return!window.sessionStorage.getItem(n)&&(window.sessionStorage.setItem(n,"1"),!0)}catch(n){}return!A[n]&&(A[n]=!0,!0)})(n[3])&&("purchase"===n[0]?(N("purchase",e=n[1]),z()&&t.adsId&&t.adsConversionLabel&&a("event","conversion",{send_to:t.adsId+"/"+t.adsConversionLabel,value:e.value,currency:e.currency,transaction_id:e.transaction_id}),Q("purchase")):"event"===n[0]?function(n,e){if("gtag"!==window.SCM_GCM.mode.ecommerce){var t={event:n};for(var o in e)Object.prototype.hasOwnProperty.call(e,o)&&(t[o]=e[o]);window.dataLayer.push(t)}else a("event",n,e)}(n[1],n[2]):("begin_checkout"===n[1]?U(n[2],n[3]):N(n[1],n[2]),Q(n[1])))}function X(n){window.SCM_GCM.ready?W(n):(O.push(n),O.length>100&&O.shift())}function Y(){window.SCM_GCM.ready=!0;var n=O;O=[],n.forEach(W),function(){if(z()){var n=R;R=[],n.forEach(function(n){H(n[0],n[1])})}}()}function Z(n){var e=document.createElement("script");e.async=!0,e.src=n;var t=document.getElementsByTagName("script")[0];t.parentNode.insertBefore(e,t)}function $(e,o){var r=[],i=window.SCM_GCM.mode;if(n.enabled&&x(e)){var c=P(e,"analytics_storage")||!!n.cookieless,s=P(e,"ad_storage")||!!n.cookieless,d=!T.gtagjs&&!!document.querySelector('script[src*="googletagmanager.com/gtag/js?"]'),u=T.gtm||!!window.google_tag_manager||!!document.querySelector('script[src*="googletagmanager.com/gtm.js?"]');t.gtmId&&!u&&(T.gtm=!0,u=!0,Z("https://www.googletagmanager.com/gtm.js?id="+encodeURIComponent(t.gtmId)),r.push(function(){window.dataLayer.push({"gtm.start":(new Date).getTime(),event:"gtm.js"})}));var w=function(n){T.gtagjs||(T.gtagjs=!0,d||(Z("https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(n)),r.push(function(){a("js",new Date)}))),r.push(function(){a("config",n)})};u?(i.ecommerce="gtm",i.ads="container"):!t.ga4Id&&!t.adsId||t.gtmId||(c&&t.ga4Id&&!T.ga4&&(T.ga4=!0,w(t.ga4Id)),s&&t.adsId&&!T.ads&&(T.ads=!0,w(t.adsId)),(T.ga4||T.ads)&&(i.ecommerce="gtag"),T.ads&&(i.ads="gtag")),s&&!T.ads&&t.adsForceDirect&&t.adsId&&(T.ads=!0,w(t.adsId),i.ads="gtag")}o&&o(),r.forEach(function(n){n()})}function nn(){x(l)&&($(l),Y())}window.SCM_GCM.event=function(n,e,t){X(["event",n,e||{},t])},window.SCM_GCM.track=function(n,e,t){X(["track",n,e,t])},window.SCM_GCM.purchase=function(n,e){X(["purchase",n,null,e])},window.SCM_GCM.adsAllowed=function(){return z()},window.SCM_GCM.userDataAllowed=function(){return P(_,"ad_user_data")},window.SCM_GCM.paidConversion=function(n){return!(!(n&&t.adsId&&t.adsPaidLabel)||t.gtmId&&!t.adsForceDirect||!z())&&(a("event","conversion",{send_to:t.adsId+"/"+t.adsPaidLabel,value:n.value,currency:n.currency,transaction_id:n.transaction_id}),!0)},window.SCM_GCM.update=function(e){var t=f(e);_=v(t),p++,g=!0;var o=x(t),r=function(){y(L,t),n.enabled&&a("consent","update",t)};o?$(t,r):r(),y(M,t),window.dataLayer.push({event:"scm_consent_update",scm_consent:t}),o?Y():(window.SCM_GCM.ready=!1,O=[]),n.cookieless||J(t)||(R=[]),function(n){var e=p;m.slice().forEach(function(t){e===p&&y(function(){t(v(n))})})}(t)},"loading"===document.readyState?document.addEventListener("DOMContentLoaded",nn):nn(),M(l),L(l)}();
{/literal}
</script>
