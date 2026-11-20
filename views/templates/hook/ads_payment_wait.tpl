{**
 * scm_cookieconsent — payment-complete Google Ads conversion waiter (order confirmation)
 *
 * Rendered by hookDisplayOrderConfirmation independently of the purchase claim.
 * It carries only the status endpoint URL and a signed, expiring token for this
 * order; scm_payment_wait.js asks the endpoint and reports the conversion once.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 *}
<div id="scm-payment-wait" hidden data-url="{$scm_payment_status_url|escape:'html':'UTF-8'}" data-token="{$scm_payment_status_token|escape:'html':'UTF-8'}"></div>
<script src="{$scm_module_dir|escape:'html':'UTF-8'}views/js/scm_payment_wait.js?v={$scm_module_version|escape:'url'}" defer></script>
