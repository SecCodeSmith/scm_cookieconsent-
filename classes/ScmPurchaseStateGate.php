<?php
/**
 * scm_cookieconsent — purchase order-state gate
 *
 * Pure PHP (no PrestaShop calls): decides whether an order in a given state may
 * produce the purchase event.
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPurchaseStateGate
{
    const ID_PATTERN = '/^[1-9][0-9]{0,9}$/';

    /** @var int[] */
    private $purchaseStateIds;

    public function __construct(array $purchaseStateIds)
    {
        $this->purchaseStateIds = self::parse(self::serialize($purchaseStateIds));
    }

    /** @return int[] */
    public static function parse($raw)
    {
        $ids = [];
        foreach (explode(',', (string) $raw) as $token) {
            $token = trim($token);
            if (preg_match(self::ID_PATTERN, $token) === 1) {
                $ids[] = (int) $token;
            }
        }

        return self::uniqueAscending($ids);
    }

    public static function serialize(array $ids)
    {
        $valid = [];
        foreach ($ids as $id) {
            if (is_int($id) || (is_string($id) && preg_match(self::ID_PATTERN, $id) === 1)) {
                $valid[] = (int) $id;
            }
        }

        return implode(',', array_filter(self::uniqueAscending($valid), function ($id) {
            return $id > 0;
        }));
    }

    /**
     * @param array $orderStates rows with id_order_state and paid
     * @param int[] $excludedIds
     * @return int[]
     */
    public static function defaultStateIds(array $orderStates, array $excludedIds)
    {
        $excluded = array_map('intval', $excludedIds);
        $ids = [];
        foreach ($orderStates as $state) {
            $id = (int) $state['id_order_state'];
            if ((int) $state['paid'] === 1 && !in_array($id, $excluded, true)) {
                $ids[] = $id;
            }
        }

        return self::uniqueAscending($ids);
    }

    public function allows($currentStateId)
    {
        $id = (int) $currentStateId;

        return $id > 0 && in_array($id, $this->purchaseStateIds, true);
    }

    private static function uniqueAscending(array $ids)
    {
        $ids = array_values(array_unique($ids));
        sort($ids);

        return $ids;
    }
}
