<?php
/**
 * Runs the module's getContent() as a given employee with a crafted request, bypassing PrestaShop's own
 * route checks, and prints what happened. Run through `stack.sh phpcheck php/admin_request.php <json>`.
 *
 * json: {"employee": id, "method": "GET|POST", "get": {...}, "post": {...}, "csrf": true|false}
 * Prints one line per fact: COMPANY_NAME=..., CATEGORY_ACTIVE=..., CATEGORY_COUNT=..., DENIED=0|1.
 */
require '/var/www/html/config/config.inc.php';

$request = json_decode($argv[1], true);
$context = Context::getContext();
$context->employee = new Employee((int) $request['employee']);
$context->controller = new AdminController();
$_SERVER['REQUEST_METHOD'] = $request['method'];
$_GET = $request['get'] ?? [];
$_POST = $request['post'] ?? [];
$_REQUEST = array_merge($_GET, $_POST);

$module = Module::getInstanceByName('scm_cookieconsent');
if (!empty($request['csrf']) && method_exists($module, 'csrfToken')) { // the token exists from the POST+token fix on
    $token = (new ReflectionMethod($module, 'csrfToken'));
    $token->setAccessible(true);
    $_POST['scm_csrf'] = $_REQUEST['scm_csrf'] = $token->invoke($module);
}

ob_start();
try {
    $html = $module->getContent();
} catch (Throwable $e) {
    $html = 'EXCEPTION ' . get_class($e);
}
ob_end_clean();

$db = Db::getInstance();
echo 'COMPANY_NAME=' . Configuration::get('SCM_COOKIE_COMPANY_NAME') . "\n";
echo 'PRIVACY_URL=' . Configuration::get('SCM_COOKIE_PRIVACY_URL') . "\n";
echo 'CATEGORY_ACTIVE=' . $db->getValue('SELECT active FROM ' . _DB_PREFIX_ . 'scm_cookie_categories WHERE id_category=' . (int) ($request['category'] ?? 0)) . "\n";
echo 'CATEGORY_COUNT=' . $db->getValue('SELECT COUNT(*) FROM ' . _DB_PREFIX_ . 'scm_cookie_categories') . "\n";
echo 'DENIED=' . (int) (strpos((string) $html, 'alert-danger') !== false && strpos((string) $html, 'uprawnie') !== false) . "\n";
echo 'SAVED=' . (int) (strpos((string) $html, 'alert-success') !== false) . "\n";
echo 'EXCEPTION=' . (strpos((string) $html, 'EXCEPTION') === 0 ? $html : '') . "\n";
