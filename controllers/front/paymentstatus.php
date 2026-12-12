<?php
/**
 * scm_cookieconsent — payment status endpoint for the Google Ads payment-complete conversion
 *
 * POST only, signed token required. Answers pending / paid / done / stop for the one order the
 * token names; every check is counted per order and the paid claim is spent once.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

class Scm_CookieconsentPaymentstatusModuleFrontController extends ModuleFrontController
{
    const STATUS_STOP    = ScmPaymentStatusDecision::STOP;
    const STATUS_ERROR   = 'error';

    const HTTP_OK                 = 200;
    const HTTP_FORBIDDEN          = 403;
    const HTTP_METHOD_NOT_ALLOWED = 405;

    const JSON_FLAGS = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;

    public $ajax = true;

    /** @var int order id taken from the verified token */
    private $idOrder = 0;

    /** Method and token are checked before the storefront initialisation, so a bad request costs no queries. */
    public function init()
    {
        if (!$this->isPostRequest()) {
            $this->sendJson(self::HTTP_METHOD_NOT_ALLOWED, ['status' => self::STATUS_ERROR], ['Allow: POST']);
        }

        $this->idOrder = $this->verifiedOrderId();
        if ($this->idOrder === 0) {
            $this->forbidden();
        }

        parent::init();
    }

    /** Every path ends in sendJson(), so no template is ever rendered. */
    public function postProcess()
    {
        try {
            $this->answerForOrder($this->idOrder);
        } catch (Throwable $e) {
            PrestaShopLogger::addLog('scm_cookieconsent: payment status failed (' . get_class($e) . ')', 3);
            $this->sendJson(self::HTTP_OK, ['status' => self::STATUS_STOP]);
        }
    }

    private function verifiedOrderId()
    {
        $tokenValue = isset($_POST['token']) ? $_POST['token'] : null;

        try {
            return $this->module->paymentStatusToken()->verify(is_string($tokenValue) ? $tokenValue : null);
        } catch (InvalidArgumentException $e) {
            // Not logged: an anonymous client would add a ps_log row per request; the missing secret is logged where tokens are issued.
            return 0;
        }
    }

    private function isPostRequest()
    {
        return isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'POST';
    }

    private function forbidden()
    {
        $this->sendJson(self::HTTP_FORBIDDEN, ['status' => self::STATUS_ERROR]);
    }

    private function answerForOrder($idOrder)
    {
        $order  = new Order($idOrder);
        $ledger = $this->module->purchaseLedger();
        $row    = Validate::isLoadedObject($order) ? $ledger->find($idOrder) : null;

        $answer = ScmPaymentStatusDecision::decide([
            'token_valid'          => $this->idOrder > 0 && $this->idOrder === (int) $idOrder,
            'ledger_row_exists'    => $row !== null,
            'sending'              => $this->module->sendsPaymentCompleteConversion(),
            'window'               => ScmPurchaseEmission::window((string) $order->date_add, $this->module->emissionStart(), date(Scm_Cookieconsent::DATE_TIME_FORMAT)),
            'paid_already_emitted' => $row !== null && !empty($row['paid_emitted_at']),
            'state_allowed'        => $this->module->purchaseStateGate()->allows((int) $order->current_state),
            'has_been_paid'        => (bool) $order->hasBeenPaid(),
        ], function () use ($ledger, $idOrder) {
            return $ledger->countPaidCheck($idOrder, ScmPurchaseLedger::MAX_PAID_CHECKS);
        });

        $this->sendAnswer($answer, $order, $row);
    }

    private function sendAnswer($answer, Order $order, ?array $ledgerRow)
    {
        if ($answer === ScmPaymentStatusDecision::FORBIDDEN) {
            $this->forbidden();
        }
        if ($answer !== ScmPaymentStatusDecision::PAID) {
            $this->answer($answer);
        }

        $conversion = $this->conversionOf($order, $ledgerRow);
        if (!$this->module->purchaseLedger()->claimPaid((int) $order->id, date(Scm_Cookieconsent::DATE_TIME_FORMAT))) {
            $this->answer(ScmPaymentStatusDecision::DONE);
        }

        $this->answer(ScmPaymentStatusDecision::PAID, ['conversion' => $conversion]);
    }

    /** The basis recorded when the purchase was claimed, so the paid conversion equals purchase.value even if the setting changed since. */
    private function conversionOf(Order $order, array $ledgerRow)
    {
        $currency = new Currency((int) $order->id_currency);
        $basis    = isset($ledgerRow['value_basis']) && ScmPurchaseLedger::isBasis($ledgerRow['value_basis'])
            ? $ledgerRow['value_basis']
            : $this->module->configuredValueBasis();
        $amounts  = $this->module->purchaseValueOf($order, $basis);

        return [
            'value'          => round($amounts['value'], ScmPurchaseValue::DECIMALS),
            'currency'       => (string) $currency->iso_code,
            'transaction_id' => (string) $order->reference,
        ];
    }

    private function answer($status, array $extra = [])
    {
        $this->sendJson(self::HTTP_OK, array_merge(['status' => $status], $extra));
    }

    private function sendJson($httpCode, array $body, array $extraHeaders = [])
    {
        http_response_code($httpCode);
        header('Content-Type: application/json');
        header('Cache-Control: no-store');
        header('X-Robots-Tag: noindex');
        foreach ($extraHeaders as $header) {
            header($header);
        }

        die(json_encode($body, self::JSON_FLAGS));
    }
}
