<?php
/**
 * scm_cookieconsent — purchase order-state gate
 *
 * Pure PHP (no PrestaShop calls): decides whether an order in a given state may
 * produce the purchase event. Block list: every state above zero is allowed
 * except the configured failed states (error, cancelled, refunded).
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPurchaseStateGate
{
    const ID_PATTERN = '/^[1-9][0-9]{0,9}$/';

    /** @var int[] */
    private $blockedStateIds;

    public function __construct(array $blockedStateIds)
    {
        $this->blockedStateIds = self::parse(self::serialize($blockedStateIds));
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
     * @param array $configuredIds raw Configuration values of the failed-state keys (unset reads as 0)
     * @return int[]
     */
    public static function defaultBlockedIds(array $configuredIds)
    {
        $ids = array_filter(array_map('intval', $configuredIds), function ($id) {
            return $id > 0;
        });

        return self::uniqueAscending($ids);
    }

    public function allows($currentStateId)
    {
        $id = (int) $currentStateId;

        return $id > 0 && !in_array($id, $this->blockedStateIds, true);
    }

    private static function uniqueAscending(array $ids)
    {
        $ids = array_values(array_unique($ids));
        sort($ids);

        return $ids;
    }
}
