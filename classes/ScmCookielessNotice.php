<?php
/**
 * scm_cookieconsent — where the cookieless measurement sentence goes in the banner
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmCookielessNotice
{
    const AD_STORAGE_SIGNAL = 'ad_storage';

    /**
     * The sentence goes on every optional category that names ad_storage; when none does, on the first optional
     * category, so a visitor who chooses always sees the notice. A required category never gets it.
     *
     * @param array[] $categories rows with 'gtm_event', 'required' and 'description'
     * @param string  $sentence
     *
     * @return array[] the same rows and keys, descriptions extended
     */
    public static function applyTo(array $categories, $sentence)
    {
        $targets = [];
        foreach ($categories as $key => $category) {
            if (!self::isRequired($category) && self::namesAdStorage($category)) {
                $targets[] = $key;
            }
        }
        if ($targets === []) {
            foreach ($categories as $key => $category) {
                if (!self::isRequired($category)) {
                    $targets = [$key];
                    break;
                }
            }
        }

        foreach ($targets as $key) {
            $description = isset($categories[$key]['description']) ? trim((string) $categories[$key]['description']) : '';
            $categories[$key]['description'] = $description === '' ? $sentence : $description . ' ' . $sentence;
        }

        return $categories;
    }

    private static function isRequired(array $category)
    {
        return !empty($category['required']);
    }

    private static function namesAdStorage(array $category)
    {
        $signals = array_map('trim', explode(',', isset($category['gtm_event']) ? (string) $category['gtm_event'] : ''));

        return in_array(self::AD_STORAGE_SIGNAL, $signals, true);
    }
}
