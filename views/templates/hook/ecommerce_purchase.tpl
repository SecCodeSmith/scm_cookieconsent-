{**
 * scm_cookieconsent — GA4 purchase event (order confirmation)
 *
 * Rendered server-side by hookDisplayOrderConfirmation with real order data,
 * which is the only reliable source for transaction_id / value / items.
 * It is rendered once per order: the purchase ledger claim in the hook
 * decides, so a refresh or another browser never repeats it.
 * Delivery goes through window.SCM_GCM.purchase(): the head bootstrap holds it
 * in page memory until a consent grant, then routes it (GTM object pair, or
 * direct gtag purchase + Google Ads conversion, which needs ad_storage).
 * Falls back to the dataLayer object pair when the bootstrap is absent.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 *}
<script data-scm-gcm="purchase">
{literal}
(function () {
    window.dataLayer = window.dataLayer || [];
    var p = {/literal}{$scm_purchase nofilter}{literal};
    if (window.SCM_GCM && typeof window.SCM_GCM.purchase === 'function') {
        // Head bootstrap holds it until a grant, then routes it (GTM object pair or direct gtag + Ads conversion)
        window.SCM_GCM.purchase(p);
    } else {
        window.dataLayer.push({ ecommerce: null });
        window.dataLayer.push({ event: 'purchase', ecommerce: p });
    }
})();
{/literal}
</script>
