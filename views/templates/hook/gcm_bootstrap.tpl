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
 *   3. Without a grant nothing is requested and events wait in page memory (never pushed to
 *      the dataLayer); a reject or leaving the page discards them.
 *
 * Also exposes window.SCM_GCM.track(name, params[, guardKey]), .purchase(payload[, guardKey])
 * and .event(name, params[, guardKey]) (non-ecommerce GA4 events: flat dataLayer keys in GTM
 * mode). The optional guard key is a sessionStorage once-guard recorded at DELIVERY.
 * SCM_GCM.ready is true once a grant has started its tag; SCM_GCM.mode (gtm / gtag / none)
 * is resolved by that grant.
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
!function(){"use strict";var e=window.SCM_GCM_DATA.config,n=window.SCM_GCM_DATA.categories,t=window.SCM_GCM_DATA.tags;if(e.scrubUrl&&(window.location.search||window.location.hash)){var a=window.location.search.replace(/^\?/,"").split("&").filter(function(e){return/^(controller|id_lang)=/.test(e)}),o=window.location.pathname+(a.length?"?"+a.join("&"):"");if(o!==window.location.pathname+window.location.search||window.location.hash)try{window.history.replaceState(window.history.state,"",o)}catch(e){}}function r(){window.dataLayer.push(arguments)}window.dataLayer=window.dataLayer||[],"function"!=typeof window.gtag&&(window.gtag=r);var i=null,d=document.cookie.match(/(?:^|;)\s*scm_consent=([^;]*)/);if(d)try{i=JSON.parse(decodeURIComponent(d[1]))}catch(e){}if(!i)try{i=JSON.parse(window.localStorage.getItem("scm_consent"))}catch(e){}function s(t){var a={};return e.signals.forEach(function(e){a[e]="denied"}),n.forEach(function(e){e.signals.length&&((e.required||!(!t||!t[e.id]))&&e.signals.forEach(function(e){a[e]="granted"}))}),e.securityGranted&&(a.security_storage="granted"),a}var c=s(i);if(window.SCM_GCM={config:e,categories:n,tags:t,stored:i,mode:{ecommerce:"none",ads:"none"},ready:!1},e.enabled){var g={};if(e.signals.forEach(function(e){g[e]=c[e]}),e.waitMs&&e.waitMs>0&&(g.wait_for_update=e.waitMs),e.region&&e.region.length){r("consent","default",Object.assign({},g,{region:e.region}));var w={};e.signals.forEach(function(e){w[e]="granted"}),r("consent","default",w)}else r("consent","default",g);e.adsRedaction&&r("set","ads_data_redaction",!0),e.urlPassthrough&&r("set","url_passthrough",!0),i&&r("consent","update",c)}var u=!1;function f(e){var n,a,o,r,i,d;t.metaPixelId&&("granted"===e.ad_storage?u&&window.fbq?window.fbq("consent","grant"):!u&&t.metaPixelId&&(u=!0,n=window,a=document,o="script",n.fbq||(r=n.fbq=function(){r.callMethod?r.callMethod.apply(r,arguments):r.queue.push(arguments)},n._fbq||(n._fbq=r),r.push=r,r.loaded=!0,r.version="2.0",r.queue=[],(i=a.createElement(o)).async=!0,i.src="https://connect.facebook.net/en_US/fbevents.js",(d=a.getElementsByTagName(o)[0]).parentNode.insertBefore(i,d)),window.fbq("consent","grant"),window.fbq("set","autoConfig",!1,t.metaPixelId),window.fbq("init",t.metaPixelId),window.fbq("track","PageView")):u&&window.fbq&&window.fbq("consent","revoke"))}var l=["analytics_storage","ad_storage","ad_user_data","ad_personalization"],m=[],h={},p={gtm:!1,gtagjs:!1,ga4:!1,ads:!1};function _(e,n){return"granted"===e[n]}function v(e){for(var n=0;n<l.length;n++)if(_(e,l[n]))return!0;return!1}function C(e,n){"gtag"===window.SCM_GCM.mode.ecommerce?r("event",e,n):(window.dataLayer.push({ecommerce:null}),window.dataLayer.push({event:e,ecommerce:n}))}function M(e){var n;(function(e){if(!e)return!0;try{if(window.sessionStorage)return!window.sessionStorage.getItem(e)&&(window.sessionStorage.setItem(e,"1"),!0)}catch(e){}return!h[e]&&(h[e]=!0,!0)})(e[3])&&("purchase"===e[0]?(C("purchase",n=e[1]),"gtag"===window.SCM_GCM.mode.ads&&t.adsId&&t.adsConversionLabel&&r("event","conversion",{send_to:t.adsId+"/"+t.adsConversionLabel,value:n.value,currency:n.currency,transaction_id:n.transaction_id})):"event"===e[0]?function(e,n){if("gtag"!==window.SCM_GCM.mode.ecommerce){var t={event:e};for(var a in n)Object.prototype.hasOwnProperty.call(n,a)&&(t[a]=n[a]);window.dataLayer.push(t)}else r("event",e,n)}(e[1],e[2]):C(e[1],e[2]))}function y(e){window.SCM_GCM.ready?M(e):(m.push(e),m.length>100&&m.shift())}function S(){window.SCM_GCM.ready=!0;var e=m;m=[],e.forEach(M)}function I(e){var n=document.createElement("script");n.async=!0,n.src=e;var t=document.getElementsByTagName("script")[0];t.parentNode.insertBefore(n,t)}function b(n,a){var o=[],i=window.SCM_GCM.mode;if(e.enabled&&v(n)){var d=_(n,"analytics_storage"),s=_(n,"ad_storage"),c=p.gtm||!!window.google_tag_manager||!!document.querySelector('script[src*="googletagmanager.com/gtm.js?"]');t.gtmId&&!c&&(p.gtm=!0,c=!0,I("https://www.googletagmanager.com/gtm.js?id="+encodeURIComponent(t.gtmId)),o.push(function(){window.dataLayer.push({"gtm.start":(new Date).getTime(),event:"gtm.js"})}));var g=function(e){p.gtagjs||(p.gtagjs=!0,I("https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(e)),o.push(function(){r("js",new Date)})),o.push(function(){r("config",e)})};c?(i.ecommerce="gtm",i.ads="container"):!t.ga4Id&&!t.adsId||t.gtmId||!p.gtagjs&&document.querySelector('script[src*="googletagmanager.com/gtag/js?"]')||(d&&t.ga4Id&&!p.ga4&&(p.ga4=!0,g(t.ga4Id)),s&&t.adsId&&!p.ads&&(p.ads=!0,g(t.adsId)),(p.ga4||p.ads)&&(i.ecommerce="gtag"),p.ads&&(i.ads="gtag")),s&&!p.ads&&t.adsForceDirect&&t.adsId&&(p.ads=!0,g(t.adsId),i.ads="gtag")}a&&a(),o.forEach(function(e){e()})}function q(){v(c)&&(b(c),S())}window.SCM_GCM.event=function(e,n,t){y(["event",e,n||{},t])},window.SCM_GCM.track=function(e,n,t){y(["track",e,n,t])},window.SCM_GCM.purchase=function(e,n){y(["purchase",e,null,n])},window.SCM_GCM.update=function(n){var t=s(n),a=v(t),o=function(){e.enabled&&r("consent","update",t)};a?b(t,o):o(),f(t),window.dataLayer.push({event:"scm_consent_update",scm_consent:t}),a?S():(window.SCM_GCM.ready=!1,m=[])},"loading"===document.readyState?document.addEventListener("DOMContentLoaded",q):q(),f(c)}();
{/literal}
</script>
