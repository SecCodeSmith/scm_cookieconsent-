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
{if $scm_secret_page}<meta name="referrer" content="origin">
{/if}<script data-scm-gcm="bootstrap">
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
!function(){"use strict";var e=window.SCM_GCM_DATA.config,n=window.SCM_GCM_DATA.categories,t=window.SCM_GCM_DATA.tags,a="";if(e.scrubUrl){var o=window.location.search.replace(/^\?/,"").split("&").filter(function(e){return/^(controller|id_lang)=/.test(e)});a=window.location.protocol+"//"+window.location.host+window.location.pathname+(o.length?"?"+o.join("&"):"")}var r=["key","secure_key","token","reset_token","order_reference","email"];var i,s=(i=document.referrer,String(i||"").split("#")[0].split("?").slice(1).join("?").split(/[&;]/).some(function(e){var n=e.split("=")[0];try{n=decodeURIComponent(n)}catch(e){}return n=n.toLowerCase(),r.indexOf(n)>-1||/_client_secret$/.test(n)})),d=s?document.referrer.split(/[?#]/)[0]:"";function c(){window.dataLayer.push(arguments)}window.dataLayer=window.dataLayer||[],"function"!=typeof window.gtag&&(window.gtag=c),a&&c("set",{page_location:a}),s&&c("set",{page_referrer:d});var g=null,u=document.cookie.match(/(?:^|;)\s*scm_consent=([^;]*)/);if(u)try{g=JSON.parse(decodeURIComponent(u[1]))}catch(e){}if(!g)try{g=JSON.parse(window.localStorage.getItem("scm_consent"))}catch(e){}function w(t){var a={};return e.signals.forEach(function(e){a[e]="denied"}),n.forEach(function(e){e.signals.length&&((e.required||!(!t||!t[e.id]))&&e.signals.forEach(function(e){a[e]="granted"}))}),e.securityGranted&&(a.security_storage="granted"),a}var f=w(g);if(window.SCM_GCM={config:e,categories:n,tags:t,stored:g,mode:{ecommerce:"none",ads:"none"},ready:!1},e.enabled){var l={};if(e.signals.forEach(function(e){l[e]=f[e]}),e.waitMs&&e.waitMs>0&&(l.wait_for_update=e.waitMs),e.region&&e.region.length){c("consent","default",Object.assign({},l,{region:e.region}));var m={};e.signals.forEach(function(e){m[e]="granted"}),c("consent","default",m)}else c("consent","default",l);e.adsRedaction&&c("set","ads_data_redaction",!0),e.urlPassthrough&&c("set","url_passthrough",!0),g&&c("consent","update",f)}var p=!1;function _(e){var n,o,r,i,d,c;t.metaPixelId&&("granted"===e.ad_storage?p&&window.fbq?window.fbq("consent","grant"):p||!t.metaPixelId||a||s||(p=!0,n=window,o=document,r="script",n.fbq||(i=n.fbq=function(){i.callMethod?i.callMethod.apply(i,arguments):i.queue.push(arguments)},n._fbq||(n._fbq=i),i.push=i,i.loaded=!0,i.version="2.0",i.queue=[],(d=o.createElement(r)).async=!0,d.src="https://connect.facebook.net/en_US/fbevents.js",(c=o.getElementsByTagName(r)[0]).parentNode.insertBefore(d,c)),window.fbq("consent","grant"),window.fbq("set","autoConfig",!1,t.metaPixelId),window.fbq("init",t.metaPixelId),window.fbq("track","PageView")):p&&window.fbq&&window.fbq("consent","revoke"))}var h=["analytics_storage","ad_storage","ad_user_data","ad_personalization"],v=[],C={},M={gtm:!1,gtagjs:!1,ga4:!1,ads:!1};function y(e,n){return"granted"===e[n]}function S(e){for(var n=0;n<h.length;n++)if(y(e,h[n]))return!0;return!1}function I(e,n){"gtag"===window.SCM_GCM.mode.ecommerce?c("event",e,n):(window.dataLayer.push({ecommerce:null}),window.dataLayer.push({event:e,ecommerce:n}))}function b(e){var n;(function(e){if(!e)return!0;try{if(window.sessionStorage)return!window.sessionStorage.getItem(e)&&(window.sessionStorage.setItem(e,"1"),!0)}catch(e){}return!C[e]&&(C[e]=!0,!0)})(e[3])&&("purchase"===e[0]?(I("purchase",n=e[1]),"gtag"===window.SCM_GCM.mode.ads&&t.adsId&&t.adsConversionLabel&&c("event","conversion",{send_to:t.adsId+"/"+t.adsConversionLabel,value:n.value,currency:n.currency,transaction_id:n.transaction_id})):"event"===e[0]?function(e,n){if("gtag"!==window.SCM_GCM.mode.ecommerce){var t={event:e};for(var a in n)Object.prototype.hasOwnProperty.call(n,a)&&(t[a]=n[a]);window.dataLayer.push(t)}else c("event",e,n)}(e[1],e[2]):I(e[1],e[2]))}function q(e){window.SCM_GCM.ready?b(e):(v.push(e),v.length>100&&v.shift())}function G(){window.SCM_GCM.ready=!0;var e=v;v=[],e.forEach(b)}function j(e){var n=document.createElement("script");n.async=!0,n.src=e;var t=document.getElementsByTagName("script")[0];t.parentNode.insertBefore(n,t)}function L(n,a){var o=[],r=window.SCM_GCM.mode;if(e.enabled&&S(n)){var i=y(n,"analytics_storage"),s=y(n,"ad_storage"),d=M.gtm||!!window.google_tag_manager||!!document.querySelector('script[src*="googletagmanager.com/gtm.js?"]');t.gtmId&&!d&&(M.gtm=!0,d=!0,j("https://www.googletagmanager.com/gtm.js?id="+encodeURIComponent(t.gtmId)),o.push(function(){window.dataLayer.push({"gtm.start":(new Date).getTime(),event:"gtm.js"})}));var g=function(e){M.gtagjs||(M.gtagjs=!0,j("https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(e)),o.push(function(){c("js",new Date)})),o.push(function(){c("config",e)})};d?(r.ecommerce="gtm",r.ads="container"):!t.ga4Id&&!t.adsId||t.gtmId||!M.gtagjs&&document.querySelector('script[src*="googletagmanager.com/gtag/js?"]')||(i&&t.ga4Id&&!M.ga4&&(M.ga4=!0,g(t.ga4Id)),s&&t.adsId&&!M.ads&&(M.ads=!0,g(t.adsId)),(M.ga4||M.ads)&&(r.ecommerce="gtag"),M.ads&&(r.ads="gtag")),s&&!M.ads&&t.adsForceDirect&&t.adsId&&(M.ads=!0,g(t.adsId),r.ads="gtag")}a&&a(),o.forEach(function(e){e()})}function E(){S(f)&&(L(f),G())}window.SCM_GCM.event=function(e,n,t){q(["event",e,n||{},t])},window.SCM_GCM.track=function(e,n,t){q(["track",e,n,t])},window.SCM_GCM.purchase=function(e,n){q(["purchase",e,null,n])},window.SCM_GCM.update=function(n){var t=w(n),a=S(t),o=function(){e.enabled&&c("consent","update",t)};a?L(t,o):o(),_(t),window.dataLayer.push({event:"scm_consent_update",scm_consent:t}),a?G():(window.SCM_GCM.ready=!1,v=[])},"loading"===document.readyState?document.addEventListener("DOMContentLoaded",E):E(),_(f)}();
{/literal}
</script>
