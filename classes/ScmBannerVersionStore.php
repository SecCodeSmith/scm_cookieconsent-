<?php
/**
 * scm_cookieconsent — keeps the banner texts of each fingerprint once, so a record can be read against what the visitor saw
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmBannerVersionStore
{
    /** @var ScmSqlRowsExecutor */
    private $sql;
    /** @var string */
    private $table;
    /** @var callable */
    private $clock;

    public function __construct(ScmSqlRowsExecutor $sql, $table, callable $clock)
    {
        $this->sql   = $sql;
        $this->table = $table;
        $this->clock = $clock;
    }

    /**
     * Stores the texts only when this fingerprint is new for the shop and language: an unchanged page view costs one SELECT.
     *
     * @throws InvalidArgumentException on a malformed fingerprint
     * @throws RuntimeException when the insert fails
     */
    public function remember($bannerVersion, $idShop, $idLang, $textsJson)
    {
        $this->assertBannerVersion($bannerVersion);

        $known = $this->sql->fetchRow(
            'SELECT `banner_version` FROM `' . $this->table . '`'
            . ' WHERE `banner_version` = ' . $this->sql->quote($bannerVersion)
            . ' AND `id_shop` = ' . (int) $idShop
            . ' AND `id_lang` = ' . (int) $idLang
        );
        if ($known !== null) {
            return;
        }

        $inserted = $this->sql->execute(
            'INSERT IGNORE INTO `' . $this->table . '` (`banner_version`, `id_shop`, `id_lang`, `texts_json`, `first_seen_at`)'
            . ' VALUES (' . $this->sql->quote($bannerVersion)
            . ', ' . (int) $idShop
            . ', ' . (int) $idLang
            . ', ' . $this->sql->quote($textsJson)
            . ', ' . $this->sql->quote(date('Y-m-d H:i:s', (int) call_user_func($this->clock))) . ')'
        );
        if (!$inserted) {
            throw new RuntimeException('The banner version could not be stored.');
        }
    }

    /** @return bool true when the fingerprint is stored for the shop in any language */
    public function exists($bannerVersion, $idShop)
    {
        $this->assertBannerVersion($bannerVersion);

        return $this->sql->fetchRow(
            'SELECT `banner_version` FROM `' . $this->table . '`'
            . ' WHERE `banner_version` = ' . $this->sql->quote($bannerVersion)
            . ' AND `id_shop` = ' . (int) $idShop
        ) !== null;
    }

    /** @return array[] list of ['id_lang' => int, 'texts_json' => string, 'first_seen_at' => string] */
    public function textsFor($bannerVersion, $idShop)
    {
        $this->assertBannerVersion($bannerVersion);

        $rows = $this->sql->fetchAll(
            'SELECT `id_lang`, `texts_json`, `first_seen_at` FROM `' . $this->table . '`'
            . ' WHERE `banner_version` = ' . $this->sql->quote($bannerVersion)
            . ' AND `id_shop` = ' . (int) $idShop
            . ' ORDER BY `id_lang` ASC'
        );

        return array_map(function (array $row) {
            return [
                'id_lang'       => (int) $row['id_lang'],
                'texts_json'    => (string) $row['texts_json'],
                'first_seen_at' => (string) $row['first_seen_at'],
            ];
        }, $rows);
    }

    private function assertBannerVersion($bannerVersion)
    {
        if (!is_string($bannerVersion) || !preg_match(ScmConsentRecordStore::BANNER_VERSION_PATTERN, $bannerVersion)) {
            throw new InvalidArgumentException('The banner version must be 16 lowercase hex characters.');
        }
    }
}
