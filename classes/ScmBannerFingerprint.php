<?php
/**
 * scm_cookieconsent — short fingerprint of the banner texts and categories a visitor saw when choosing
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmBannerFingerprint
{
    const LENGTH = 16;

    const JSON_FLAGS = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES;

    private function __construct()
    {
    }

    /**
     * @param array   $texts      banner text key (without the TXT_ prefix) => text
     * @param array[] $categories list of ['id' => int, 'required' => bool, 'name' => string, 'description' => string]
     *
     * @return string the same JSON whatever the order of the input
     */
    public static function canonicalJson(array $texts, array $categories)
    {
        $texts = array_map(function ($text) {
            return is_string($text) ? $text : '';
        }, $texts);
        ksort($texts, SORT_STRING);

        $categories = array_map([self::class, 'canonicalCategory'], array_values($categories));
        usort($categories, function (array $left, array $right) {
            return $left['id'] - $right['id'];
        });

        $json = json_encode(['texts' => $texts, 'categories' => $categories], self::JSON_FLAGS);
        if ($json === false) {
            throw new RuntimeException('The banner texts are not valid UTF-8.');
        }

        return $json;
    }

    /** @return string 16 lowercase hex characters */
    public static function of(array $texts, array $categories)
    {
        return substr(hash('sha256', self::canonicalJson($texts, $categories)), 0, self::LENGTH);
    }

    private static function canonicalCategory(array $category)
    {
        return [
            'id'          => (int) $category['id'],
            'required'    => (bool) $category['required'],
            'name'        => (string) $category['name'],
            'description' => (string) $category['description'],
        ];
    }
}
