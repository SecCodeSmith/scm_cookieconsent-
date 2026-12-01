<?php
/**
 * scm_cookieconsent — purchase value, computed once on the server for the configured basis
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPurchaseValue
{
    const DECIMALS = 2;

    const KEY_PRODUCTS_EXCL      = 'total_products_tax_excl';
    const KEY_DISCOUNTS_EXCL     = 'total_discounts_tax_excl';
    const KEY_SHIPPING_EXCL      = 'total_shipping_tax_excl';
    const KEY_SHIPPING_INCL      = 'total_shipping_tax_incl';
    const KEY_PAID_INCL          = 'total_paid_tax_incl';
    const KEY_PAID_EXCL          = 'total_paid_tax_excl';
    const KEY_FREE_SHIPPING_RULE = 'free_shipping_applied';

    /**
     * @param array  $totals order totals, keys as the KEY_* constants
     * @param string $basis  ScmPurchaseLedger::BASIS_NET_PRODUCTS or BASIS_GROSS_TOTAL
     *
     * @return array{value: float, tax: float, shipping: float}
     *
     * @throws InvalidArgumentException on an unknown basis or a missing key
     */
    public static function fromTotals(array $totals, $basis)
    {
        if ($basis === ScmPurchaseLedger::BASIS_GROSS_TOTAL) {
            return self::grossTotal($totals);
        }
        if ($basis === ScmPurchaseLedger::BASIS_NET_PRODUCTS) {
            return self::netProducts($totals);
        }

        throw new InvalidArgumentException('Unknown purchase value basis.');
    }

    private static function grossTotal(array $totals)
    {
        return [
            'value'    => self::amount($totals, self::KEY_PAID_INCL),
            'tax'      => self::orderTax($totals),
            'shipping' => self::amount($totals, self::KEY_SHIPPING_INCL),
        ];
    }

    private static function netProducts(array $totals)
    {
        $freeShipping = !empty(self::required($totals, self::KEY_FREE_SHIPPING_RULE));
        $shipping     = self::amount($totals, self::KEY_SHIPPING_EXCL);
        $discounts    = self::amount($totals, self::KEY_DISCOUNTS_EXCL);
        $products     = self::amount($totals, self::KEY_PRODUCTS_EXCL);

        $productDiscounts = $freeShipping ? max(0.0, $discounts - $shipping) : $discounts;

        return [
            'value'    => max(0.0, round($products - $productDiscounts, self::DECIMALS)),
            'tax'      => self::orderTax($totals),
            'shipping' => $freeShipping ? 0.0 : $shipping,
        ];
    }

    private static function orderTax(array $totals)
    {
        return round(self::amount($totals, self::KEY_PAID_INCL) - self::amount($totals, self::KEY_PAID_EXCL), self::DECIMALS);
    }

    private static function amount(array $totals, $key)
    {
        return (float) self::required($totals, $key);
    }

    private static function required(array $totals, $key)
    {
        if (!array_key_exists($key, $totals)) {
            throw new InvalidArgumentException('Missing order total: ' . $key);
        }

        return $totals[$key];
    }
}
