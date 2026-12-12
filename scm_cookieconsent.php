<?php
/**
 * scm_cookieconsent — RODO/GDPR Cookie Consent Banner + Google Consent Mode v2
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1 — free for SMB,
 *            paid license required for Enterprise. See the LICENSE file.
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

require_once dirname(__FILE__) . '/classes/ScmPurchaseStateGate.php';
require_once dirname(__FILE__) . '/classes/ScmSqlExecutor.php';
require_once dirname(__FILE__) . '/classes/ScmSqlRowsExecutor.php';
require_once dirname(__FILE__) . '/classes/ScmSettings.php';
require_once dirname(__FILE__) . '/classes/ScmPrestaShopSqlExecutor.php';
require_once dirname(__FILE__) . '/classes/ScmPrestaShopSettings.php';
require_once dirname(__FILE__) . '/classes/ScmConsentRecordStore.php';
require_once dirname(__FILE__) . '/classes/ScmBannerFingerprint.php';
require_once dirname(__FILE__) . '/classes/ScmBannerVersionStore.php';
require_once dirname(__FILE__) . '/classes/ScmClientKey.php';
require_once dirname(__FILE__) . '/classes/ScmClientAddress.php';
require_once dirname(__FILE__) . '/classes/ScmDailyRateKey.php';
require_once dirname(__FILE__) . '/classes/ScmRateLimiter.php';
require_once dirname(__FILE__) . '/classes/ScmNewIdBudget.php';
require_once dirname(__FILE__) . '/classes/ScmConsentIdSigner.php';
require_once dirname(__FILE__) . '/classes/ScmConsentRecordDecision.php';
require_once dirname(__FILE__) . '/classes/ScmConsentRecordOutcome.php';
require_once dirname(__FILE__) . '/classes/ScmConsentRecordFlow.php';
require_once dirname(__FILE__) . '/classes/ScmConsentRecordExportTooLarge.php';
require_once dirname(__FILE__) . '/classes/ScmConsentCsv.php';
require_once dirname(__FILE__) . '/classes/ScmConsentRecordRequest.php';
require_once dirname(__FILE__) . '/classes/ScmSameOriginPolicy.php';
require_once dirname(__FILE__) . '/classes/ScmPurchaseLedger.php';
require_once dirname(__FILE__) . '/classes/ScmPurchaseValue.php';
require_once dirname(__FILE__) . '/classes/ScmBinaryFlag.php';
require_once dirname(__FILE__) . '/classes/ScmCookielessNotice.php';
require_once dirname(__FILE__) . '/classes/ScmPaymentStatusToken.php';
require_once dirname(__FILE__) . '/classes/ScmPrestaShop9TokenCheck.php';
require_once dirname(__FILE__) . '/classes/ScmAdminToken.php';
require_once dirname(__FILE__) . '/classes/ScmPrivacyUrl.php';
require_once dirname(__FILE__) . '/classes/ScmPurchaseEmission.php';
require_once dirname(__FILE__) . '/classes/ScmPaymentStatusDecision.php';

class Scm_Cookieconsent extends Module
{
    const TABLE          = 'scm_cookie_categories';
    const TABLE_LANG     = 'scm_cookie_categories_lang';
    const TABLE_PURCHASE = 'scm_cookie_purchase';
    const CONFIG_PREFIX  = 'SCM_COOKIE_';
    const PURCHASE_BLOCKED_STATES_KEY = 'SCM_COOKIE_PURCHASE_BLOCKED_STATES';
    const PURCHASE_BLOCKED_SAVED_KEY = 'SCM_COOKIE_PURCHASE_BLOCKED_SAVED';
    const EMIT_FROM_KEY = 'SCM_COOKIE_EMIT_FROM';
    const VALUE_BASIS_KEY = 'SCM_COOKIE_VALUE_BASIS';
    const GCM_COOKIELESS_KEY = 'SCM_COOKIE_GCM_COOKIELESS';
    /** Never rendered, logged or exported: it signs the payment-status tokens. */
    const PAYMENT_STATUS_SECRET_KEY = 'SCM_COOKIE_PAYMENT_STATUS_SECRET';
    const PAYMENT_STATUS_SECRET_BYTES = 32;
    const DATE_TIME_FORMAT = 'Y-m-d H:i:s';
    const INVALID_TOKEN_MESSAGE = 'Nieprawidłowy token. Odśwież stronę i spróbuj ponownie.';
    const TABLE_CONSENT_RECORD = 'scm_cookie_consent_record';
    const TABLE_BANNER_VERSION = 'scm_cookie_banner_version';
    const TABLE_RATE = 'scm_cookie_rate';
    const CONSENT_RETENTION_MONTHS_KEY = 'SCM_COOKIE_CONSENT_RETENTION_MONTHS';
    const CONSENT_LAST_PURGE_KEY = 'SCM_COOKIE_CONSENT_LAST_PURGE';
    /** Never rendered or exported: it keys the per-client rate buckets for one day. */
    const RATE_DAILY_KEY = 'SCM_COOKIE_RATE_KEY';
    const RATE_DAILY_KEY_DAY = 'SCM_COOKIE_RATE_KEY_DAY';
    const CONSENT_ID_SECRET_KEY = ScmConsentIdSigner::SECRET_SETTING;
    const CONSENT_ID_SIGNED_SINCE_KEY = ScmConsentIdSigner::SIGNED_SINCE_SETTING;

    /**
     * Guards renderBannerAndEcommerce() so the banner is emitted exactly once
     * per request even though it is registered on three different hooks.
     */
    private $bannerRendered = false;

    /** Per-request lookups for GA4 item building (category names, variants, base names). */
    private $ga4Cache = ['category' => [], 'variant' => [], 'name' => []];

    /** Context-cookie key holding a pending GA4 account event (login / sign_up). */
    const GA4_PENDING_COOKIE = 'scm_ga4_evt';

    /** Context-cookie key holding pending GA4 generate_lead tokens (comma list). */
    const GA4_LEAD_COOKIE = 'scm_ga4_lead';

    /** ps_emailsubscription's NEWSLETTER_SUBSCRIPTION action, as posted (string). */
    const NEWSLETTER_SUBSCRIBE_ACTION = '0';

    /** Clarity project IDs: lower-case letters and digits, defensive 8-12 range. */
    const CLARITY_ID_PATTERN = '/^[a-z0-9]{8,12}\z/';

    const REDACTED = '[redacted]';

    /** Longest page error message handed to the storefront; generous so the JS scrub of typed values sees the whole text before its own 100-character cut. */
    const PAGE_ERROR_MAX_LENGTH = 2000;

    /** Pending lead tokens a cookie may carry: token => [source, location]. */
    private static $GA4_LEAD_TOKENS = [
        'newsletter:footer'       => ['newsletter', 'footer'],
        'newsletter:other'        => ['newsletter', 'other'],
        'newsletter:registration' => ['newsletter', 'registration'],
    ];

    /** Pages (php_self) where Clarity must mask everything: account, checkout, auth. */
    private static $CLARITY_SENSITIVE_PAGES = [
        'order', 'order-confirmation', 'authentication', 'registration', 'password',
        'my-account', 'identity', 'address', 'addresses', 'history', 'order-detail',
        'order-slip', 'discount', 'guest-tracking', 'order-follow', 'order-return',
        'contact', 'cart',
    ];

    /** Pages (php_self) whose controller errors are reported as shop_error. */
    private static $GA4_ERROR_PAGES = [
        'cart', 'order', 'order-confirmation', 'authentication', 'registration',
        'password', 'address', 'identity', 'contact',
    ];

    /** Listing controllers (php_self) that emit view_item_list. */
    private static $GA4_LIST_PAGES = ['category', 'search', 'manufacturer', 'supplier', 'new-products', 'best-sales', 'prices-drop'];

    public function __construct()
    {
        $this->name          = 'scm_cookieconsent';
        $this->tab           = 'front_office_features';
        $this->version       = '2.4.2';
        $this->author        = 'SCM Jakub Berechowski';
        $this->need_instance = 0;
        $this->bootstrap     = true;

        parent::__construct();

        $this->displayName = $this->l('SCM Cookie Consent (RODO/GDPR + Consent Mode v2)');
        $this->description = $this->l('Profesjonalny baner zgody na pliki cookie zgodny z RODO i Google Consent Mode v2.');
        $this->ps_versions_compliancy = ['min' => '8.1.0.0', 'max' => _PS_VERSION_];
    }

    /* ============================================================== */
    /*  Default texts — PL / EN / DE / FR (fallback: EN)               */
    /* ============================================================== */

    public static function getDefaultTexts($iso)
    {
        static $texts = [
            'pl' => [
                'TITLE'        => 'Korzystamy z ciasteczek',
                'INTRO'        => 'Używamy plików cookie, aby sklep działał poprawnie. Za Twoją zgodą użyjemy ich też do analizy ruchu i reklam. Zdecyduj, na co się zgadzasz.',
                'BTN_ACCEPT'   => 'Akceptuję wszystkie',
                'BTN_REJECT'   => 'Odrzuć opcjonalne',
                'BTN_SETTINGS' => 'Ustawienia cookies',
                'BTN_BACK'     => 'Wróć',
                'SETTINGS_TITLE' => 'Ustawienia ciasteczek',
                'SETTINGS_INTRO' => 'Poniżej sprawdzisz, do czego służy każda kategoria. Niezbędne działają zawsze, pozostałe włączasz sam. Wybór możesz zmienić w każdej chwili.',
                'BTN_SAVE'     => 'Zapisz wybór',
                'REOPEN'       => 'Zmień ustawienia cookies',
                'ALWAYS_ON'    => 'Zawsze aktywne',
                'ENABLED'      => 'Włączone',
                'DISABLED'     => 'Wyłączone',
                'PRIVACY_LINK' => 'Polityka prywatności',
                'CONTROLLER'   => 'Administrator danych:',
                'CLOSE'        => 'Zamknij',
                'LEGAL'        => 'Podstawa prawna: art. 6 ust. 1 lit. a RODO (Rozporządzenie Parlamentu Europejskiego i Rady (UE) 2016/679) — Twoja zgoda. Masz prawo dostępu do swoich danych, ich sprostowania, usunięcia, ograniczenia przetwarzania, przenoszenia oraz wniesienia sprzeciwu. Możesz w każdej chwili wycofać zgodę (nie wpływa to na zgodność z prawem przetwarzania dokonanego przed jej wycofaniem). Przysługuje Ci również prawo wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych (UODO) z siedzibą w Warszawie.',
            ],
            'en' => [
                'TITLE'        => 'We use cookies',
                'INTRO'        => 'We use cookies so the store works properly. With your consent we also use them to analyse traffic and for advertising. Decide what you agree to.',
                'BTN_ACCEPT'   => 'Accept all',
                'BTN_REJECT'   => 'Reject optional',
                'BTN_SETTINGS' => 'Cookie settings',
                'BTN_BACK'     => 'Back',
                'SETTINGS_TITLE' => 'Cookie settings',
                'SETTINGS_INTRO' => 'Below you can see what each category is for. Necessary cookies always work, you switch on the others yourself. You can change your choice at any time.',
                'BTN_SAVE'     => 'Save my choice',
                'REOPEN'       => 'Change cookie settings',
                'ALWAYS_ON'    => 'Always active',
                'ENABLED'      => 'Enabled',
                'DISABLED'     => 'Disabled',
                'PRIVACY_LINK' => 'Privacy Policy',
                'CONTROLLER'   => 'Data controller:',
                'CLOSE'        => 'Close',
                'LEGAL'        => 'Legal basis: art. 6(1)(a) GDPR (Regulation (EU) 2016/679) — your consent. You have the right to access, rectify and erase your data, to restrict processing, to data portability and to object. You may withdraw your consent at any time (this does not affect the lawfulness of processing carried out before the withdrawal). You also have the right to lodge a complaint with your data protection supervisory authority.',
            ],
            'de' => [
                'TITLE'        => 'Wir verwenden Cookies',
                'INTRO'        => 'Wir verwenden Cookies, damit der Shop richtig funktioniert. Mit Ihrer Einwilligung nutzen wir sie auch zur Verkehrsanalyse und für Werbung. Entscheiden Sie, was Sie erlauben.',
                'BTN_ACCEPT'   => 'Alle akzeptieren',
                'BTN_REJECT'   => 'Optionale ablehnen',
                'BTN_SETTINGS' => 'Cookie-Einstellungen',
                'BTN_BACK'     => 'Zurück',
                'SETTINGS_TITLE' => 'Cookie-Einstellungen',
                'SETTINGS_INTRO' => 'Hier sehen Sie, wofür jede Kategorie dient. Notwendige Cookies sind immer aktiv, die übrigen schalten Sie selbst ein. Sie können Ihre Wahl jederzeit ändern.',
                'BTN_SAVE'     => 'Auswahl speichern',
                'REOPEN'       => 'Cookie-Einstellungen ändern',
                'ALWAYS_ON'    => 'Immer aktiv',
                'ENABLED'      => 'Aktiviert',
                'DISABLED'     => 'Deaktiviert',
                'PRIVACY_LINK' => 'Datenschutzerklärung',
                'CONTROLLER'   => 'Verantwortlicher:',
                'CLOSE'        => 'Schließen',
                'LEGAL'        => 'Rechtsgrundlage: Art. 6 Abs. 1 lit. a DSGVO (Verordnung (EU) 2016/679) — Ihre Einwilligung. Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Sie können Ihre Einwilligung jederzeit widerrufen (die Rechtmäßigkeit der bis zum Widerruf erfolgten Verarbeitung bleibt unberührt). Ihnen steht außerdem das Recht zu, Beschwerde bei der zuständigen Datenschutzaufsichtsbehörde einzulegen.',
            ],
            'fr' => [
                'TITLE'        => 'Nous utilisons des cookies',
                'INTRO'        => 'Nous utilisons des cookies pour que la boutique fonctionne correctement. Avec votre accord, nous les utilisons aussi pour analyser le trafic et pour la publicité. Décidez de ce que vous acceptez.',
                'BTN_ACCEPT'   => 'Tout accepter',
                'BTN_REJECT'   => 'Refuser les optionnels',
                'BTN_SETTINGS' => 'Paramètres des cookies',
                'BTN_BACK'     => 'Retour',
                'SETTINGS_TITLE' => 'Paramètres des cookies',
                'SETTINGS_INTRO' => 'Voici à quoi sert chaque catégorie. Les cookies nécessaires sont toujours actifs, vous activez les autres vous-même. Vous pouvez modifier votre choix à tout moment.',
                'BTN_SAVE'     => 'Enregistrer mon choix',
                'REOPEN'       => 'Modifier les paramètres des cookies',
                'ALWAYS_ON'    => 'Toujours actifs',
                'ENABLED'      => 'Activés',
                'DISABLED'     => 'Désactivés',
                'PRIVACY_LINK' => 'Politique de confidentialité',
                'CONTROLLER'   => 'Responsable du traitement :',
                'CLOSE'        => 'Fermer',
                'LEGAL'        => 'Base juridique : art. 6, par. 1, point a) du RGPD (Règlement (UE) 2016/679) — votre consentement. Vous disposez d\'un droit d\'accès, de rectification, d\'effacement, de limitation du traitement, de portabilité et d\'opposition. Vous pouvez retirer votre consentement à tout moment (sans affecter la licéité du traitement effectué avant ce retrait). Vous avez également le droit d\'introduire une réclamation auprès de l\'autorité de contrôle compétente.',
            ],
        ];

        $iso = strtolower((string) $iso);

        return isset($texts[$iso]) ? $texts[$iso] : $texts['en'];
    }

    /**
     * Text colour for a filled button of the given background: white, or near black when white would
     * fall below the WCAG AA contrast (4.5:1) on that background.
     */
    public static function readableOn($hex)
    {
        $hex = ltrim((string) $hex, '#');
        if (strlen($hex) !== 6 || !ctype_xdigit($hex)) {
            return '#ffffff';
        }
        $lin = function ($c) {
            $c = $c / 255;

            return $c <= 0.03928 ? $c / 12.92 : pow(($c + 0.055) / 1.055, 2.4);
        };
        $l = 0.2126 * $lin(hexdec(substr($hex, 0, 2))) + 0.7152 * $lin(hexdec(substr($hex, 2, 2))) + 0.0722 * $lin(hexdec(substr($hex, 4, 2)));

        return (1.05 / ($l + 0.05)) >= 4.5 ? '#ffffff' : '#1a1a1a';
    }

    /** All TXT_* configuration suffixes (stored per language). */
    public static function getTextKeys()
    {
        return ['TITLE', 'INTRO', 'BTN_ACCEPT', 'BTN_REJECT', 'BTN_SAVE', 'BTN_SETTINGS', 'BTN_BACK',
                'SETTINGS_TITLE', 'SETTINGS_INTRO', 'REOPEN',
                'ALWAYS_ON', 'ENABLED', 'DISABLED', 'PRIVACY_LINK', 'CONTROLLER', 'CLOSE', 'LEGAL'];
    }

    /* ============================================================== */
    /*  Install / Uninstall                                            */
    /* ============================================================== */

    public function install()
    {
        $ok = parent::install()
            && $this->registerHook('displayHeader')
            // Banner rendering is registered on THREE candidate "end of page"
            // hooks, not just one — not every theme calls the same one (see
            // renderBannerAndEcommerce() for why). All three are harmless to
            // have registered even on themes that only call one of them.
            && $this->registerHook('displayBeforeBodyClosingTag')
            && $this->registerHook('displayFooter')
            && $this->registerHook('displayFooterAfter')
            && $this->registerHook('displayOrderConfirmation')
            // GA4 login / sign_up events (see hookActionAuthentication)
            && $this->registerHook('actionAuthentication')
            && $this->registerHook('actionCustomerAccountAdd')
            // GA4 generate_lead for newsletter sign-ups (see hookActionNewsletterRegistrationAfter)
            && $this->registerHook('actionNewsletterRegistrationAfter')
            // Customer deletion removes the purchase ledger rows (see hookActionDeleteGDPRCustomer)
            && $this->registerHook('actionDeleteGDPRCustomer')
            && $this->registerHook('actionObjectCustomerDeleteAfter')
            && $this->createTable()
            && $this->createPurchaseTable()
            && $this->createConsentTables()
            && $this->seedDefaults()
            && $this->installConfig();

        if ($ok) {
            $this->ensureFirstOnHeaderHook();
        }

        return $ok;
    }

    /**
     * The Consent Mode v2 default MUST be emitted before any other module
     * (GTM/marketing integrations) prints its tag snippet in <head> — move
     * this module to position 1 on displayHeader.
     */
    private function ensureFirstOnHeaderHook()
    {
        $idHook = (int) Hook::getIdByName('displayHeader');
        if (!$idHook || !$this->id) {
            return;
        }

        $position = (int) Db::getInstance()->getValue(
            'SELECT position FROM `' . _DB_PREFIX_ . 'hook_module`
             WHERE id_hook = ' . $idHook . ' AND id_module = ' . (int) $this->id
        );

        if ($position > 1) {
            $this->updatePosition($idHook, 0, 1);
        }
    }

    /**
     * A module that stays installed keeps its data. Once it is unregistered, every step runs even when an earlier one
     * failed, so a failed DROP never leaves the settings (and the secrets) behind.
     */
    public function uninstall()
    {
        if (!parent::uninstall()) {
            return false;
        }
        $steps = [
            'tables'        => $this->dropTables(),
            'configuration' => $this->uninstallConfig(),
        ];
        $failedSteps = array_keys(array_filter($steps, function ($succeeded) {
            return !$succeeded;
        }));
        if ($failedSteps !== []) {
            PrestaShopLogger::addLog('scm_cookieconsent: uninstall steps failed: ' . implode(', ', $failedSteps), 3);
        }

        return $failedSteps === [];
    }

    private function createTable()
    {
        $sql = 'CREATE TABLE IF NOT EXISTS `' . _DB_PREFIX_ . self::TABLE . '` (
            `id_category`  INT(10) UNSIGNED NOT NULL AUTO_INCREMENT,
            `name`         VARCHAR(128)     NOT NULL,
            `description`  TEXT,
            `cookie_names` TEXT,
            `is_required`  TINYINT(1)       NOT NULL DEFAULT 0,
            `gtm_event`    VARCHAR(64)      NOT NULL DEFAULT \'\',
            `position`     INT(10)          NOT NULL DEFAULT 0,
            `active`       TINYINT(1)       NOT NULL DEFAULT 1,
            `date_add`     DATETIME         NOT NULL,
            `date_upd`     DATETIME         NOT NULL,
            PRIMARY KEY (`id_category`)
        ) ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4;';

        $sqlLang = 'CREATE TABLE IF NOT EXISTS `' . _DB_PREFIX_ . self::TABLE_LANG . '` (
            `id_category`  INT(10) UNSIGNED NOT NULL,
            `id_lang`      INT(10) UNSIGNED NOT NULL,
            `name`         VARCHAR(128)     NOT NULL,
            `description`  TEXT,
            PRIMARY KEY (`id_category`, `id_lang`)
        ) ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4;';

        return Db::getInstance()->execute($sql)
            && Db::getInstance()->execute($sqlLang);
    }

    /** Purchase ledger table; also created by upgrade-2.0.0.php, so the SQL lives in one public place. */
    public static function purchaseTableSql()
    {
        return 'CREATE TABLE IF NOT EXISTS `' . _DB_PREFIX_ . self::TABLE_PURCHASE . '` (
            `id_order`         INT UNSIGNED NOT NULL,
            `order_reference`  VARCHAR(32) NOT NULL,
            `first_view_at`    DATETIME NOT NULL,
            `first_view_state` INT UNSIGNED NOT NULL,
            `last_view_at`     DATETIME NOT NULL,
            `emitted_at`       DATETIME NULL DEFAULT NULL,
            `emitted_state`    INT UNSIGNED NULL DEFAULT NULL,
            `value_basis`      VARCHAR(16) NULL DEFAULT NULL,
            `value`            DECIMAL(20,6) NULL DEFAULT NULL,
            `diagnostic_at`    DATETIME NULL DEFAULT NULL,
            `paid_emitted_at`  DATETIME NULL DEFAULT NULL,
            `paid_checks`      INT UNSIGNED NOT NULL DEFAULT 0,
            PRIMARY KEY (`id_order`)
        ) ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4';
    }

    private function createPurchaseTable()
    {
        return Db::getInstance()->execute(self::purchaseTableSql());
    }

    /**
     * The consent register, the stored banner texts and the rate buckets; also run by upgrade-2.3.0.php,
     * so the SQL lives in one public place.
     *
     * @return string[]
     */
    public static function consentTablesSql()
    {
        $tail = ') ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4';

        return [
            'CREATE TABLE IF NOT EXISTS `' . _DB_PREFIX_ . self::TABLE_CONSENT_RECORD . '` (
            `id_record`      BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            `id_shop`        INT UNSIGNED NOT NULL DEFAULT 1,
            `consent_id`     CHAR(32) NOT NULL,
            `recorded_at`    DATETIME NOT NULL,
            `action`         ENUM(\'accept_all\',\'reject_optional\',\'save_selection\') NOT NULL,
            `granted`        VARCHAR(255) NOT NULL DEFAULT \'\',
            `banner_version` CHAR(16) NOT NULL,
            ' . "`choice_page`    ENUM('landing','later') NULL DEFAULT NULL," . '
            PRIMARY KEY (`id_record`),
            KEY `idx_consent` (`id_shop`, `consent_id`),
            KEY `idx_recorded` (`id_shop`, `recorded_at`),
            KEY `idx_counts` (`id_shop`, `recorded_at`, `action`, `choice_page`)
            ' . $tail,
            'CREATE TABLE IF NOT EXISTS `' . _DB_PREFIX_ . self::TABLE_BANNER_VERSION . '` (
            `banner_version` CHAR(16) NOT NULL,
            `id_shop`        INT UNSIGNED NOT NULL DEFAULT 1,
            `id_lang`        INT UNSIGNED NOT NULL,
            `texts_json`     MEDIUMTEXT NOT NULL,
            `first_seen_at`  DATETIME NOT NULL,
            PRIMARY KEY (`banner_version`, `id_shop`, `id_lang`)
            ' . $tail,
            'CREATE TABLE IF NOT EXISTS `' . _DB_PREFIX_ . self::TABLE_RATE . '` (
            `bucket_key`   VARCHAR(32) NOT NULL,
            `window_start` INT UNSIGNED NOT NULL,
            `hits`         INT UNSIGNED NOT NULL DEFAULT 0,
            PRIMARY KEY (`bucket_key`, `window_start`),
            KEY `idx_window` (`window_start`)
            ' . $tail,
        ];
    }

    private function createConsentTables()
    {
        foreach (self::consentTablesSql() as $statement) {
            if (!Db::getInstance()->execute($statement)) {
                return false;
            }
        }

        return true;
    }

    /** Drops every table of the module; a failing DROP does not stop the others. */
    private function dropTables()
    {
        $allDropped = true;
        foreach ([
            self::TABLE,
            self::TABLE_LANG,
            self::TABLE_PURCHASE,
            self::TABLE_CONSENT_RECORD,
            self::TABLE_BANNER_VERSION,
            self::TABLE_RATE,
        ] as $table) {
            $allDropped = Db::getInstance()->execute('DROP TABLE IF EXISTS `' . _DB_PREFIX_ . $table . '`') && $allDropped;
        }

        return $allDropped;
    }

    /**
     * Comprehensive default cookie categories — based on common PrestaShop
     * deployments + Google / Meta / Microsoft / TikTok / Pinterest tracking.
     * Name + description are translated (PL/EN/DE/FR, fallback EN).
     */
    public static function getDefaultCategoryData()
    {
        return [
            [
                'cookie_names' => 'PrestaShop-*, ps_*, PHPSESSID, id_cart, id_customer, id_guest, cart, checkout, customer_visitor, iqitcookielaw, iqit_*',
                'is_required'  => 1,
                'gtm_event'    => 'security_storage',
                'position'     => 1,
                'trans'        => [
                    'pl' => ['name' => 'Niezbędne', 'description' => 'Pliki cookie niezbędne do prawidłowego działania sklepu — obsługa sesji, koszyka, logowania, walut i języka. Nie można ich wyłączyć (RODO art. 6 ust. 1 lit. f — uzasadniony interes).'],
                    'en' => ['name' => 'Essential', 'description' => 'Cookies required for the store to work properly — session handling, cart, login, currency and language. They cannot be disabled (GDPR art. 6(1)(f) — legitimate interest).'],
                    'de' => ['name' => 'Notwendige', 'description' => 'Cookies, die für den ordnungsgemäßen Betrieb des Shops erforderlich sind — Sitzung, Warenkorb, Login, Währung und Sprache. Sie können nicht deaktiviert werden (Art. 6 Abs. 1 lit. f DSGVO — berechtigtes Interesse).'],
                    'fr' => ['name' => 'Nécessaires', 'description' => 'Cookies nécessaires au bon fonctionnement de la boutique — session, panier, connexion, devise et langue. Ils ne peuvent pas être désactivés (art. 6, par. 1, point f) du RGPD — intérêt légitime).'],
                ],
            ],
            [
                'cookie_names' => 'currency, language, viewed_products, compared_products, wishlist_*, ps_favicon_*, displayCartLayer',
                'is_required'  => 0,
                'gtm_event'    => 'functionality_storage',
                'position'     => 2,
                'trans'        => [
                    'pl' => ['name' => 'Funkcjonalne', 'description' => 'Zapamiętują Twoje preferencje (język, waluta, ostatnio oglądane produkty), aby zapewnić wygodniejsze korzystanie ze sklepu.'],
                    'en' => ['name' => 'Functional', 'description' => 'Remember your preferences (language, currency, recently viewed products) for a more convenient shopping experience.'],
                    'de' => ['name' => 'Funktionale', 'description' => 'Speichern Ihre Präferenzen (Sprache, Währung, zuletzt angesehene Produkte) für ein komfortableres Einkaufserlebnis.'],
                    'fr' => ['name' => 'Fonctionnels', 'description' => 'Mémorisent vos préférences (langue, devise, produits récemment consultés) pour une expérience d\'achat plus confortable.'],
                ],
            ],
            [
                'cookie_names' => '_ga, _ga_*, _gid, _gat, _gat_*, _gtag_*, __utma, __utmb, __utmc, __utmt, __utmz, AMP_TOKEN',
                'is_required'  => 0,
                'gtm_event'    => 'analytics_storage',
                'position'     => 3,
                'trans'        => [
                    'pl' => ['name' => 'Analityczne (Google Analytics)', 'description' => 'Pomagają zrozumieć, jak użytkownicy korzystają ze sklepu, abyśmy mogli go ulepszać. Dostawcy: Google Analytics 4 i Microsoft Clarity. Dane mogą być przekazywane do USA na podstawie unijno-amerykańskich ram ochrony danych osobowych (EU-US Data Privacy Framework).'],
                    'en' => ['name' => 'Analytics (Google Analytics)', 'description' => 'Help us understand how visitors use the store so we can improve it. Providers: Google Analytics 4 and Microsoft Clarity. Data may be transferred to the USA under the EU-US Data Privacy Framework.'],
                    'de' => ['name' => 'Analyse (Google Analytics)', 'description' => 'Helfen uns zu verstehen, wie Besucher den Shop nutzen, damit wir ihn verbessern können. Anbieter: Google Analytics 4 und Microsoft Clarity. Daten können auf Grundlage des EU-US Data Privacy Framework in die USA übermittelt werden.'],
                    'fr' => ['name' => 'Analytiques (Google Analytics)', 'description' => 'Nous aident à comprendre comment les visiteurs utilisent la boutique afin de l\'améliorer. Prestataires : Google Analytics 4 et Microsoft Clarity. Les données peuvent être transférées vers les États-Unis au titre du cadre de protection des données UE-États-Unis (EU-US Data Privacy Framework).'],
                ],
            ],
            [
                'cookie_names' => '_fbp, _fbc, fr, tr, _gcl_*, _gac_*, _gcl_au, IDE, DSID, NID, FPGCLAW, FPGCLDC, _ttp, _pin_unauth, _pinterest_*, _uetsid, _uetvid, MUID, ANONCHK',
                'is_required'  => 0,
                'gtm_event'    => 'ad_storage,ad_user_data,ad_personalization',
                'position'     => 4,
                'trans'        => [
                    'pl' => ['name' => 'Marketingowe (Google Ads, Meta, TikTok)', 'description' => 'Służą do wyświetlania spersonalizowanych reklam i mierzenia ich skuteczności. Dostawcy: Google Ads i Meta Pixel. Dane mogą być przekazywane do USA na podstawie unijno-amerykańskich ram ochrony danych osobowych (EU-US Data Privacy Framework).'],
                    'en' => ['name' => 'Marketing (Google Ads, Meta, TikTok)', 'description' => 'Used to display personalised ads and measure their effectiveness. Providers: Google Ads and Meta Pixel. Data may be transferred to the USA under the EU-US Data Privacy Framework.'],
                    'de' => ['name' => 'Marketing (Google Ads, Meta, TikTok)', 'description' => 'Dienen der Anzeige personalisierter Werbung und der Messung ihrer Wirksamkeit. Anbieter: Google Ads und Meta Pixel. Daten können auf Grundlage des EU-US Data Privacy Framework in die USA übermittelt werden.'],
                    'fr' => ['name' => 'Marketing (Google Ads, Meta, TikTok)', 'description' => 'Servent à afficher des publicités personnalisées et à mesurer leur efficacité. Prestataires : Google Ads et Meta Pixel. Les données peuvent être transférées vers les États-Unis au titre du cadre de protection des données UE-États-Unis (EU-US Data Privacy Framework).'],
                ],
            ],
            [
                'cookie_names' => 'personalization_id, _gcl_dc, _gcl_gb, _gcl_gf, _gcl_ha, test_cookie',
                'is_required'  => 0,
                'gtm_event'    => 'personalization_storage',
                'position'     => 5,
                'trans'        => [
                    'pl' => ['name' => 'Personalizacja i remarketing', 'description' => 'Umożliwiają dopasowanie treści i ofert do Twoich zainteresowań na innych stronach (remarketing).'],
                    'en' => ['name' => 'Personalisation and remarketing', 'description' => 'Allow content and offers to be tailored to your interests on other websites (remarketing).'],
                    'de' => ['name' => 'Personalisierung und Remarketing', 'description' => 'Ermöglichen die Anpassung von Inhalten und Angeboten an Ihre Interessen auf anderen Websites (Remarketing).'],
                    'fr' => ['name' => 'Personnalisation et remarketing', 'description' => 'Permettent d\'adapter les contenus et les offres à vos centres d\'intérêt sur d\'autres sites (remarketing).'],
                ],
            ],
        ];
    }

    /** Pick the translation for the given ISO code (fallback: EN). */
    private static function localizeCategory(array $data, $iso)
    {
        $iso = strtolower((string) $iso);

        return isset($data['trans'][$iso]) ? $data['trans'][$iso] : $data['trans']['en'];
    }

    private function seedDefaults()
    {
        $now        = date('Y-m-d H:i:s');
        $languages  = Language::getLanguages(false);
        $defaultIso = Language::getIsoById((int) Configuration::get('PS_LANG_DEFAULT')) ?: 'en';

        foreach (self::getDefaultCategoryData() as $data) {
            $base = self::localizeCategory($data, $defaultIso);

            Db::getInstance()->insert(self::TABLE, [
                'name'         => pSQL($base['name']),
                'description'  => pSQL($base['description']),
                'cookie_names' => pSQL($data['cookie_names']),
                'is_required'  => (int) $data['is_required'],
                'gtm_event'    => pSQL($data['gtm_event']),
                'position'     => (int) $data['position'],
                'active'       => 1,
                'date_add'     => $now,
                'date_upd'     => $now,
            ]);

            $this->insertCategoryLangRows((int) Db::getInstance()->Insert_ID(), $languages, $data);
        }

        return true;
    }

    private function insertCategoryLangRows($idCategory, array $languages, array $data)
    {
        foreach ($languages as $lang) {
            $t = self::localizeCategory($data, $lang['iso_code']);
            Db::getInstance()->insert(self::TABLE_LANG, [
                'id_category' => (int) $idCategory,
                'id_lang'     => (int) $lang['id_lang'],
                'name'        => pSQL($t['name']),
                'description' => pSQL($t['description']),
            ]);
        }
    }

    /**
     * Re-seed default categories — adds only categories whose name (in any of
     * the bundled translations) does not already exist, so the user's custom
     * ones are preserved.
     */
    private function reseedDefaults()
    {
        $existing = Db::getInstance()->executeS(
            'SELECT name FROM `' . _DB_PREFIX_ . self::TABLE . '`
             UNION SELECT name FROM `' . _DB_PREFIX_ . self::TABLE_LANG . '`'
        );
        $existingNames = array_map(function ($r) { return mb_strtolower($r['name']); }, (array) $existing);

        $now        = date('Y-m-d H:i:s');
        $languages  = Language::getLanguages(false);
        $defaultIso = Language::getIsoById((int) Configuration::get('PS_LANG_DEFAULT')) ?: 'en';
        $added      = 0;

        foreach (self::getDefaultCategoryData() as $data) {
            $defaultNames = array_map(function ($t) { return mb_strtolower($t['name']); }, $data['trans']);
            if (array_intersect($defaultNames, $existingNames)) {
                continue;
            }

            $base = self::localizeCategory($data, $defaultIso);
            Db::getInstance()->insert(self::TABLE, [
                'name'         => pSQL($base['name']),
                'description'  => pSQL($base['description']),
                'cookie_names' => pSQL($data['cookie_names']),
                'is_required'  => (int) $data['is_required'],
                'gtm_event'    => pSQL($data['gtm_event']),
                'position'     => (int) $data['position'],
                'active'       => 1,
                'date_add'     => $now,
                'date_upd'     => $now,
            ]);

            $this->insertCategoryLangRows((int) Db::getInstance()->Insert_ID(), $languages, $data);
            $added++;
        }

        return $added;
    }

    /**
     * Guarantee a consent category controls the advertising signals. Without one,
     * ad_storage / ad_user_data / ad_personalization can never be granted, so
     * Google Ads conversion tracking + remarketing stay permanently denied even
     * when the visitor accepts everything. Inserts the default Marketing category
     * only when no existing category already maps an ad_* signal — custom setups
     * are left untouched. Returns true when a category was added.
     */
    public function ensureAdsConsentCategory()
    {
        $hasAds = (int) Db::getInstance()->getValue(
            'SELECT COUNT(*) FROM `' . _DB_PREFIX_ . self::TABLE . "`
             WHERE gtm_event LIKE '%ad_storage%'
                OR gtm_event LIKE '%ad_user_data%'
                OR gtm_event LIKE '%ad_personalization%'"
        );
        if ($hasAds > 0) {
            return false;
        }

        $marketing = null;
        foreach (self::getDefaultCategoryData() as $data) {
            if (strpos((string) $data['gtm_event'], 'ad_storage') !== false) {
                $marketing = $data;
                break;
            }
        }
        if (!$marketing) {
            return false;
        }

        $now        = date('Y-m-d H:i:s');
        $languages  = Language::getLanguages(false);
        $defaultIso = Language::getIsoById((int) Configuration::get('PS_LANG_DEFAULT')) ?: 'en';
        $base       = self::localizeCategory($marketing, $defaultIso);

        Db::getInstance()->insert(self::TABLE, [
            'name'         => pSQL($base['name']),
            'description'  => pSQL($base['description']),
            'cookie_names' => pSQL($marketing['cookie_names']),
            'is_required'  => (int) $marketing['is_required'],
            'gtm_event'    => pSQL($marketing['gtm_event']),
            'position'     => (int) $marketing['position'],
            'active'       => 1,
            'date_add'     => $now,
            'date_upd'     => $now,
        ]);
        $this->insertCategoryLangRows((int) Db::getInstance()->Insert_ID(), $languages, $marketing);

        return true;
    }

    /** Plain (non-multilang) configuration keys, without the CONFIG_PREFIX. */
    private static function configKeys()
    {
        return [
            'COMPANY_NAME', 'COMPANY_ADDRESS', 'COMPANY_EMAIL', 'PRIVACY_URL',
            'EXPIRY_DAYS', 'POSITION', 'COLOR_PRIMARY', 'COLOR_ACCENT', 'SHOW_REOPEN', 'SHOW_FOOTER_LINK',
            'GCM_ENABLED', 'GCM_WAIT_MS', 'GCM_URL_PASSTHROUGH', 'GCM_ADS_REDACTION', 'GCM_COOKIELESS', 'GCM_SECURITY_GRANTED',
            'GTM_ID', 'GA4_ID', 'ADS_ID', 'META_PIXEL_ID', 'CLARITY_ID', 'ADS_CONVERSION_LABEL', 'ADS_CHECKOUT_LABEL', 'ADS_PAID_LABEL', 'ADS_FORCE_DIRECT',
            'PURCHASE_BLOCKED_STATES', 'PURCHASE_BLOCKED_SAVED', 'EMIT_FROM', 'VALUE_BASIS',
            'CONSENT_RETENTION_MONTHS',
        ];
    }

    private function installConfig()
    {
        $defaults = [
            'COMPANY_NAME'    => Configuration::get('PS_SHOP_NAME') ?: '',
            'COMPANY_ADDRESS' => '',
            'COMPANY_EMAIL'   => Configuration::get('PS_SHOP_EMAIL') ?: '',
            'PRIVACY_URL'     => '',
            'EXPIRY_DAYS'     => 365,
            'POSITION'        => 'bottom',
            'COLOR_PRIMARY'   => '#2fb5d2',
            'COLOR_ACCENT'    => '#69b92d',
            'SHOW_REOPEN'     => 1,
            'SHOW_FOOTER_LINK' => 1,

            // Google Consent Mode v2
            'GCM_ENABLED'         => 1,
            'GCM_WAIT_MS'         => 500,
            'GCM_URL_PASSTHROUGH' => 1,
            'GCM_ADS_REDACTION'   => 1,
            'GCM_COOKIELESS'      => 0,
            'GCM_SECURITY_GRANTED'=> 1,

            // Tag integrations (empty = disabled)
            'GTM_ID'        => '',
            'GA4_ID'        => '',
            'ADS_ID'        => '',
            'ADS_CONVERSION_LABEL' => '',
            'ADS_CHECKOUT_LABEL' => '',
            'ADS_PAID_LABEL' => '',
            'ADS_FORCE_DIRECT'     => 0,
            'META_PIXEL_ID' => '',
            'CLARITY_ID'    => '',

            // Conversions: purchase is sent for every order except these failed states
            'PURCHASE_BLOCKED_STATES' => $this->defaultBlockedPurchaseStates(),
            'PURCHASE_BLOCKED_SAVED'  => '0',
            'EMIT_FROM'             => date(self::DATE_TIME_FORMAT),
            'VALUE_BASIS'           => 'net_products',

            'CONSENT_RETENTION_MONTHS' => ScmConsentRecordStore::DEFAULT_RETENTION_MONTHS,
        ];

        foreach ($defaults as $key => $value) {
            Configuration::updateValue(self::CONFIG_PREFIX . $key, $value, true);
        }
        Configuration::updateGlobalValue(self::PAYMENT_STATUS_SECRET_KEY, self::newPaymentStatusSecret());
        Configuration::updateGlobalValue(self::CONSENT_ID_SECRET_KEY, ScmConsentIdSigner::newSecret());
        if (!Configuration::getGlobalValue(self::CONSENT_ID_SIGNED_SINCE_KEY)) {
            Configuration::updateGlobalValue(self::CONSENT_ID_SIGNED_SINCE_KEY, date(self::DATE_TIME_FORMAT));
        }

        // Banner texts — stored per language (defaults: PL/EN/DE/FR, fallback EN)
        $languages = Language::getLanguages(false);

        foreach (self::getTextKeys() as $textKey) {
            $values = [];
            foreach ($languages as $lang) {
                $defaultsForLang = self::getDefaultTexts($lang['iso_code']);
                $values[(int) $lang['id_lang']] = $defaultsForLang[$textKey];
            }
            Configuration::updateValue(self::CONFIG_PREFIX . 'TXT_' . $textKey, $values, true);
        }

        return true;
    }

    private function uninstallConfig()
    {
        $keys = self::configKeys();

        foreach (self::getTextKeys() as $textKey) {
            $keys[] = 'TXT_' . $textKey;
        }

        foreach ($keys as $key) {
            Configuration::deleteByName(self::CONFIG_PREFIX . $key);
        }
        foreach ([self::PAYMENT_STATUS_SECRET_KEY, self::CONSENT_ID_SECRET_KEY, self::CONSENT_ID_SIGNED_SINCE_KEY, self::CONSENT_LAST_PURGE_KEY, self::RATE_DAILY_KEY, self::RATE_DAILY_KEY_DAY] as $name) {
            Configuration::deleteByName($name);
        }

        return true;
    }

    /* ============================================================== */
    /*  Back-office controller                                          */
    /* ============================================================== */

    public function getContent()
    {
        $output = '';

        // Upgrades/installed marketing modules can reshuffle hook order —
        // re-assert that the GCM bootstrap is printed first in <head>.
        $this->ensureFirstOnHeaderHook();

        $externalMods = $this->getExternalTagModules();
        if ($externalMods) {
            $hasOwnGoogleTags = trim((string) Configuration::get(self::CONFIG_PREFIX . 'GTM_ID')) !== ''
                || trim((string) Configuration::get(self::CONFIG_PREFIX . 'GA4_ID')) !== ''
                || trim((string) Configuration::get(self::CONFIG_PREFIX . 'ADS_ID')) !== '';

            if ($hasOwnGoogleTags) {
                $output .= $this->displayWarning(sprintf(
                    $this->l('Wykryto zainstalowany moduł marketingowy (%s). Jeżeli on również wstrzykuje kontener GTM na froncie, moduł wykryje to w przeglądarce i nie załaduje drugiego kontenera. Upewnij się jednak, że te same tagi nie są skonfigurowane w obu miejscach (ryzyko podwójnego zliczania).'),
                    implode(', ', $externalMods)
                ));
            }
        }

        $output .= $this->canConfigure()
            ? $this->handleRequestActions()
            : $this->displayError($this->l('Brak uprawnień do konfiguracji tego modułu.'));

        $activeTab = Tools::getValue('scm_tab', 'settings');
        $editId    = (int) Tools::getValue('scm_edit_category');

        // Per-language banner texts for the Texts tab
        $languages = Language::getLanguages(false);
        $texts     = [];
        foreach ($languages as $lang) {
            foreach (self::getTextKeys() as $textKey) {
                $texts[(int) $lang['id_lang']]['TXT_' . $textKey] =
                    Configuration::get(self::CONFIG_PREFIX . 'TXT_' . $textKey, (int) $lang['id_lang']);
            }
        }

        $this->context->smarty->assign([
            'scm_module_dir'     => $this->_path,
            'scm_active_tab'     => $activeTab,
            'scm_edit_id'        => $editId,
            'scm_config'         => $this->getAllConfig(),
            'scm_languages'      => $languages,
            'scm_default_lang'   => (int) Configuration::get('PS_LANG_DEFAULT'),
            'scm_texts'          => $texts,
            'scm_categories'     => $this->getAllCategories(),
            'scm_order_states'   => $this->getOrderStatesForEmployee(),
            'scm_blocked_state_ids' => ScmPurchaseStateGate::parse(Configuration::get(self::PURCHASE_BLOCKED_STATES_KEY)),
            'scm_edit_category'  => $editId ? $this->getCategory($editId) : null,
            'scm_records_token'  => $this->recordsToken(),
            'scm_records'        => $this->recordsViewWithDefaults(),
            'scm_form_action'    => AdminController::$currentIndex . '&configure=' . $this->name . '&token=' . Tools::getAdminTokenLite('AdminModules'),
            'scm_position_options' => [
                'bottom'      => $this->l('Pasek na dole (pełna szerokość)'),
                'center'      => $this->l('Centrum ekranu (modal)'),
                'bottom-left' => $this->l('Panel w lewym dolnym rogu'),
            ],
        ]);

        $output .= $this->display(__FILE__, 'views/templates/admin/configure.tpl');

        return $output;
    }

    const STATE_CHANGING_SUBMITS = array(
        'submitScmSettings', 'submitScmTexts', 'submitScmAppearance', 'submitScmGcm', 'submitScmIntegrations',
        'submitScmConversions', 'submitScmAddCategory', 'submitScmEditCategory',
        'submitScmConsentRetention', 'submitScmDeleteConsentRecords',
    );
    const STATE_CHANGING_PARAMETERS = array(
        'scm_delete_category', 'scm_toggle_active', 'scm_reseed_defaults', 'scm_bulk_enable', 'scm_bulk_disable',
    );

    /** Runs the save, delete, toggle and bulk actions of the current request; returns their messages. */
    private function handleRequestActions()
    {
        if ($this->requestAsksForStateChange()) {
            if (!$this->requestIsPost() || !$this->adminPageTokenIsValid()) {
                return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
            }

            return $this->runStateChangingActions() . $this->handleRecordsActions();
        }

        return $this->handleRecordsActions();
    }

    private function requestAsksForStateChange()
    {
        foreach (self::STATE_CHANGING_SUBMITS as $submit) {
            if (Tools::isSubmit($submit)) {
                return true;
            }
        }
        foreach (self::STATE_CHANGING_PARAMETERS as $parameter) {
            $value = Tools::getValue($parameter);
            if ($value !== false && $value !== '') {
                return true;
            }
        }

        return false;
    }

    private function runStateChangingActions()
    {
        $output = '';

        if (Tools::isSubmit('submitScmSettings'))   { $output .= $this->saveSettings(); }
        if (Tools::isSubmit('submitScmTexts'))      { $output .= $this->saveTexts(); }
        if (Tools::isSubmit('submitScmAppearance')) { $output .= $this->saveAppearance(); }
        if (Tools::isSubmit('submitScmGcm'))        { $output .= $this->saveGcm(); }
        if (Tools::isSubmit('submitScmIntegrations')){ $output .= $this->saveIntegrations(); }
        if (Tools::isSubmit('submitScmConversions')) { $output .= $this->saveConversions(); }
        if (Tools::isSubmit('submitScmAddCategory')){ $output .= $this->saveNewCategory(); }
        if (Tools::isSubmit('submitScmEditCategory')){ $output .= $this->saveEditCategory(); }

        if (Tools::getValue('scm_delete_category'))    { $output .= $this->deleteCategory((int) Tools::getValue('scm_delete_category')); }
        if (Tools::getValue('scm_toggle_active') !== false && Tools::getValue('scm_toggle_active') !== '') {
            $output .= $this->toggleCategoryActive((int) Tools::getValue('scm_toggle_active'));
        }
        if (Tools::getValue('scm_reseed_defaults')) {
            $added = $this->reseedDefaults();
            $output .= $added > 0
                ? $this->displayConfirmation(sprintf($this->l('Dodano %d brakujących kategorii domyślnych.'), $added))
                : $this->displayConfirmation($this->l('Wszystkie kategorie domyślne są już obecne.'));
        }
        if (Tools::getValue('scm_bulk_enable'))  { $output .= $this->bulkSetActive(1); }
        if (Tools::getValue('scm_bulk_disable')) { $output .= $this->bulkSetActive(0); }

        return $output;
    }

    /* -------- consent register (tab "Rejestr zgód") -------- */

    const RECORDS_TOKEN_FIELD = 'scm_records_token';
    const CONSENT_ID_ADMIN_PATTERN = '/^[0-9a-f]{32}\z/';
    const BANNER_VERSION_ADMIN_PATTERN = '/^[0-9a-f]{16}\z/';
    const EXPORT_DATE_PATTERN = '/^\d{4}-\d{2}-\d{2}\z/';

    const EMPTY_LIST_MARK = "\xE2\x80\x94";
    const COUNTS_DEFAULT_DAYS = 30;

    /** @var ScmAdminToken|null */
    private $adminToken;

    /** @var array what the records tab shows besides the messages: 'lookup' and 'banner' parts */
    private $recordsView = ['lookup' => null, 'banner' => null, 'counts' => null];

    /**
     * Every records action needs the configure right and the module's own token (validated by ScmAdminToken:
     * the page token is enforced by the core on some PrestaShop versions only). Deletion and the retention
     * save also need POST, because Tools::isSubmit() reads GET parameters as well.
     */
    private function handleRecordsActions()
    {
        if (!$this->canConfigure()) {
            return '';
        }

        try {
            $output = '';
            $output .= $this->saveRetention();
            $output .= $this->deleteConsentRecords();
            $output .= $this->lookupConsentRecords();
            $output .= $this->showBannerVersion();
            $output .= $this->showConsentCounts();
            $output .= $this->exportConsentRecords();

            return $output;
        } catch (RuntimeException $e) {
            return $this->displayError($this->l('Nie udało się odczytać rejestru zgód.'));
        }
    }

    private function recordsToken()
    {
        return Tools::getAdminTokenLite('AdminModules');
    }

    private function recordsTokenIsValid()
    {
        return $this->adminToken()->accepts(Tools::getValue(self::RECORDS_TOKEN_FIELD));
    }

    /** The core checks the page token on some PrestaShop versions only, so the settings saves check it themselves. */
    private function adminPageTokenIsValid()
    {
        return $this->adminToken()->accepts(Tools::getValue('token'));
    }

    /** PrestaShop 9 randomises its back-office token per request, so it is validated, not compared with a printed copy. */
    private function adminToken()
    {
        if ($this->adminToken === null) {
            $this->adminToken = ScmAdminToken::forBackOffice();
        }

        return $this->adminToken;
    }

    private function postedString($name)
    {
        $value = Tools::getValue($name);

        return is_string($value) ? $value : '';
    }

    private function saveRetention()
    {
        if (!$this->requestIsPost() || !Tools::isSubmit('submitScmConsentRetention')) {
            return '';
        }
        if (!$this->recordsTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $months = $this->postedString(self::CONSENT_RETENTION_MONTHS_KEY);
        if (!ScmConsentRecordStore::isValidRetention($months)) {
            return $this->displayError($this->l('Okres przechowywania zgód musi być liczbą całkowitą od 13 do 72 miesięcy. Nic nie zostało zapisane.'));
        }
        if (!Configuration::updateValue(self::CONSENT_RETENTION_MONTHS_KEY, (int) $months)) {
            return $this->displayError($this->l('Nie udało się zapisać okresu przechowywania zgód.'));
        }

        return $this->displayConfirmation($this->l('Okres przechowywania zgód został zapisany.'));
    }

    private function deleteConsentRecords()
    {
        if (!$this->requestIsPost() || !Tools::isSubmit('submitScmDeleteConsentRecords')) {
            return '';
        }
        if (!$this->recordsTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $consentId = $this->postedString('scm_record_delete_id');
        if (preg_match(self::CONSENT_ID_ADMIN_PATTERN, $consentId) !== 1) {
            return $this->displayError($this->l('Identyfikator zgody to 32 znaki szesnastkowe (0-9, a-f).'));
        }

        $deleted = $this->consentRecordStore()->deleteByConsentId($consentId, (int) $this->context->shop->id);

        return $this->displayConfirmation(sprintf($this->l('Usunięto zapisy zgody: %d.'), $deleted));
    }

    private function lookupConsentRecords()
    {
        if (!Tools::getIsset('scm_record_lookup')) {
            return '';
        }
        if (!$this->recordsTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $consentId = $this->postedString('scm_record_lookup');
        if (preg_match(self::CONSENT_ID_ADMIN_PATTERN, $consentId) !== 1) {
            return $this->displayError($this->l('Identyfikator zgody to 32 znaki szesnastkowe (0-9, a-f).'));
        }

        $idShop = (int) $this->context->shop->id;
        $rows   = [];
        $optionalByVersion = [];
        foreach ($this->consentRecordStore()->findByConsentId($consentId, $idShop) as $record) {
            $version = (string) $record['banner_version'];
            if (!array_key_exists($version, $optionalByVersion)) {
                $optionalByVersion[$version] = $this->optionalIdsOfVersion($version, $idShop);
            }
            $rows[] = [
                'time'       => (string) $record['recorded_at'],
                'action'     => (string) $record['action'],
                'categories' => $this->categoriesCell((string) $record['granted'], $optionalByVersion[$version]),
                'version'    => $version,
            ];
        }
        $this->recordsView['lookup'] = ['consent_id' => $consentId, 'rows' => $rows];

        return '';
    }

    /** @return int[]|null optional category ids of that banner version, null when it is unknown */
    private function optionalIdsOfVersion($bannerVersion, $idShop)
    {
        if (preg_match(self::BANNER_VERSION_ADMIN_PATTERN, $bannerVersion) !== 1) {
            return null;
        }
        $stored = $this->bannerVersionStore()->textsFor($bannerVersion, $idShop);
        if ($stored === []) {
            return null;
        }

        $decoded = json_decode((string) $stored[0]['texts_json'], true);
        $ids     = [];
        foreach (isset($decoded['categories']) && is_array($decoded['categories']) ? $decoded['categories'] : [] as $category) {
            if (is_array($category) && isset($category['id']) && empty($category['required'])) {
                $ids[] = (int) $category['id'];
            }
        }
        sort($ids);

        return $ids;
    }

    /** "Zgoda: 3, 4 | Odmowa: 2, 5"; the denied side only when the banner version is known. */
    private function categoriesCell($granted, $optionalIds)
    {
        $grantedIds = $granted === '' ? [] : array_map('intval', explode(',', $granted));
        $cell       = $this->l('Zgoda:') . ' ' . $this->idList($grantedIds);
        if ($optionalIds === null) {
            return $cell;
        }

        return $cell . ' | ' . $this->l('Odmowa:') . ' ' . $this->idList(array_values(array_diff($optionalIds, $grantedIds)));
    }

    private function idList(array $ids)
    {
        return $ids === [] ? self::EMPTY_LIST_MARK : implode(', ', $ids);
    }

    private function showBannerVersion()
    {
        if (!Tools::getIsset('scm_banner_version')) {
            return '';
        }
        if (!$this->recordsTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $version   = $this->postedString('scm_banner_version');
        $languages = [];
        if (preg_match(self::BANNER_VERSION_ADMIN_PATTERN, $version) === 1) {
            foreach ($this->bannerVersionStore()->textsFor($version, (int) $this->context->shop->id) as $stored) {
                $languages[] = $this->bannerTextsView($stored);
            }
        }
        $this->recordsView['banner'] = ['version' => $version, 'languages' => $languages];

        return '';
    }

    /** Plain strings only: nothing of the stored JSON reaches the template as markup. */
    private function bannerTextsView(array $stored)
    {
        $decoded = json_decode((string) $stored['texts_json'], true);
        $decoded = is_array($decoded) ? $decoded : [];
        $idLang  = (int) $stored['id_lang'];
        $lang    = Language::getLanguage($idLang);

        $texts = [];
        foreach (isset($decoded['texts']) && is_array($decoded['texts']) ? $decoded['texts'] : [] as $key => $value) {
            $texts[] = ['key' => (string) $key, 'value' => is_scalar($value) ? (string) $value : ''];
        }
        $categories = [];
        foreach (isset($decoded['categories']) && is_array($decoded['categories']) ? $decoded['categories'] : [] as $category) {
            if (!is_array($category)) {
                continue;
            }
            $categories[] = [
                'name'        => isset($category['name']) && is_scalar($category['name']) ? (string) $category['name'] : '',
                'description' => isset($category['description']) && is_scalar($category['description']) ? (string) $category['description'] : '',
                'required'    => !empty($category['required']),
            ];
        }

        return [
            'language'      => is_array($lang) && isset($lang['name']) ? (string) $lang['name'] : '#' . $idLang,
            'first_seen_at' => (string) $stored['first_seen_at'],
            'texts'         => $texts,
            'categories'    => $categories,
        ];
    }

    /** @return array the records tab view, with the last 30 days in the counts form unless a valid range was posted */
    private function recordsViewWithDefaults()
    {
        $view = $this->recordsView;
        if ($view['counts'] === null) {
            $view['counts'] = [
                'from' => date('Y-m-d', strtotime('-' . (self::COUNTS_DEFAULT_DAYS - 1) . ' days')),
                'to'   => date('Y-m-d'),
                'rows' => null,
            ];
        }

        return $view;
    }

    /** Counts of choices per action and page, for a posted date range: POST only, with the records token. */
    private function showConsentCounts()
    {
        if (!$this->requestIsPost() || !Tools::isSubmit('submitScmConsentCounts')) {
            return '';
        }
        if (!$this->recordsTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $from = $this->postedString('scm_counts_from');
        $to   = $this->postedString('scm_counts_to');
        try {
            if (preg_match(self::EXPORT_DATE_PATTERN, $from) !== 1 || preg_match(self::EXPORT_DATE_PATTERN, $to) !== 1) {
                throw new InvalidArgumentException('Counts dates must be Y-m-d.');
            }
            $counts = $this->consentRecordStore()->countByActionAndPage((int) $this->context->shop->id, $from, $to);
        } catch (InvalidArgumentException $e) {
            return $this->displayError($this->l('Zakres musi mieć format RRRR-MM-DD i obejmować najwyżej 366 dni.'));
        }

        $this->recordsView['counts'] = ['from' => $from, 'to' => $to, 'rows' => $this->countRowsView($counts)];

        return '';
    }

    /** @return array[] one row per action with its label and the three counts */
    private function countRowsView(array $counts)
    {
        $labels = [
            ScmConsentRecordStore::ACTION_ACCEPT_ALL      => $this->l('Zaakceptuj wszystko'),
            ScmConsentRecordStore::ACTION_REJECT_OPTIONAL => $this->l('Odrzuć opcjonalne'),
            ScmConsentRecordStore::ACTION_SAVE_SELECTION  => $this->l('Zapisz wybór'),
        ];

        $rows = [];
        foreach ($counts as $action => $byPage) {
            $rows[] = array_merge(['action' => $action, 'label' => $labels[$action]], $byPage);
        }

        return $rows;
    }

    /**
     * Sends the CSV and ends the request, or returns the error to show on the page. POST plus the records token, like every
     * records action. The rows are spooled batch by batch into php://temp (memory up to 2 MB, then a temporary file), so a
     * range over the row guard is refused before any byte of the file is sent.
     */
    private function exportConsentRecords()
    {
        if (!Tools::getIsset('scm_records_export')) {
            return '';
        }
        if (!$this->requestIsPost() || !$this->recordsTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $from = $this->postedString('scm_export_from');
        $to   = $this->postedString('scm_export_to');
        $csv  = fopen('php://temp', 'w+b');
        if ($csv === false) {
            return $this->displayError($this->l('Eksport nie jest teraz możliwy. Spróbuj ponownie później.'));
        }
        try {
            if (preg_match(self::EXPORT_DATE_PATTERN, $from) !== 1 || preg_match(self::EXPORT_DATE_PATTERN, $to) !== 1) {
                throw new InvalidArgumentException('Export dates must be Y-m-d.');
            }
            fwrite($csv, ScmConsentCsv::header());
            $this->consentRecordStore()->streamBetween((int) $this->context->shop->id, $from, $to, function (array $batch) use ($csv) {
                fwrite($csv, ScmConsentCsv::rows($batch));
            });
        } catch (InvalidArgumentException $e) {
            fclose($csv);

            return $this->displayError($this->l('Zakres eksportu musi mieć format RRRR-MM-DD i obejmować najwyżej 366 dni.'));
        } catch (ScmConsentRecordExportTooLarge $e) {
            fclose($csv);

            return $this->displayError(sprintf(
                $this->l('Zakres zawiera zbyt wiele rekordów na jeden plik. Pierwszy dzień, który się nie zmieścił: %s. Wybierz krótszy zakres.'),
                $e->firstDateNotFitting()
            ));
        }

        rewind($csv);
        while (ob_get_level() > 0) {
            ob_end_clean();
        }
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="scm-consent-records-' . $from . '-' . $to . '.csv"');
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        fpassthru($csv);
        fclose($csv);
        exit;
    }

    /** Core 1.7 and 8 check the module configure right; 9.x does not, so check it here. */
    private function canConfigure()
    {
        return (bool) $this->getPermission('configure');
    }

    /* -------- save handlers -------- */

    private function saveSettings()
    {
        $errors = [];
        $expiry = (int) Tools::getValue(self::CONFIG_PREFIX . 'EXPIRY_DAYS');
        $pos    = Tools::getValue(self::CONFIG_PREFIX . 'POSITION');
        $email  = trim(Tools::getValue(self::CONFIG_PREFIX . 'COMPANY_EMAIL'));
        $url    = trim(Tools::getValue(self::CONFIG_PREFIX . 'PRIVACY_URL'));

        if ($expiry < 1 || $expiry > 365) {
            $errors[] = $this->l('Czas ważności zgody musi być w zakresie 1–365 dni (maksymalnie 365 dni).');
        }

        if (!in_array($pos, ['bottom', 'center', 'bottom-left'], true)) {
            $errors[] = $this->l('Nieprawidłowa pozycja banera.');
        }

        if ($email !== '' && !Validate::isEmail($email)) {
            $errors[] = $this->l('Nieprawidłowy adres e-mail administratora danych.');
        }

        if (!ScmPrivacyUrl::isAcceptable($url)) {
            $errors[] = $this->l('Nieprawidłowy adres URL polityki prywatności.');
        }

        if ($errors) {
            return $this->displayError(implode('<br>', $errors));
        }

        $fields = ['COMPANY_NAME', 'COMPANY_ADDRESS', 'COMPANY_EMAIL', 'PRIVACY_URL', 'EXPIRY_DAYS', 'POSITION', 'SHOW_REOPEN', 'SHOW_FOOTER_LINK'];
        foreach ($fields as $f) {
            Configuration::updateValue(self::CONFIG_PREFIX . $f, Tools::getValue(self::CONFIG_PREFIX . $f), true);
        }

        return $this->displayConfirmation($this->l('Ustawienia ogólne zostały zapisane.'));
    }

    private function saveTexts()
    {
        $languages = Language::getLanguages(false);

        foreach (self::getTextKeys() as $textKey) {
            $values = [];
            foreach ($languages as $lang) {
                $idLang = (int) $lang['id_lang'];
                $values[$idLang] = Tools::getValue(self::CONFIG_PREFIX . 'TXT_' . $textKey . '_' . $idLang, '');
            }
            Configuration::updateValue(self::CONFIG_PREFIX . 'TXT_' . $textKey, $values, true);
        }

        return $this->displayConfirmation($this->l('Teksty banera zostały zapisane.'));
    }

    private function saveAppearance()
    {
        $primary = Tools::getValue(self::CONFIG_PREFIX . 'COLOR_PRIMARY');
        $accent  = Tools::getValue(self::CONFIG_PREFIX . 'COLOR_ACCENT');

        if (!preg_match('/^#[0-9a-fA-F]{6}$/', $primary) || !preg_match('/^#[0-9a-fA-F]{6}$/', $accent)) {
            return $this->displayError($this->l('Kolory muszą być w formacie HEX (#RRGGBB).'));
        }

        Configuration::updateValue(self::CONFIG_PREFIX . 'COLOR_PRIMARY', $primary, true);
        Configuration::updateValue(self::CONFIG_PREFIX . 'COLOR_ACCENT',  $accent,  true);

        return $this->displayConfirmation($this->l('Wygląd banera został zapisany.'));
    }

    private function saveGcm()
    {
        if (!$this->adminPageTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $wait = (int) Tools::getValue(self::CONFIG_PREFIX . 'GCM_WAIT_MS');
        if ($wait < 0 || $wait > 10000) {
            return $this->displayError($this->l('Czas oczekiwania (wait_for_update) musi być w zakresie 0–10000 ms.'));
        }

        try {
            $values = [
                'GCM_ENABLED'          => ScmBinaryFlag::fromPosted($this->postedString(self::CONFIG_PREFIX . 'GCM_ENABLED')),
                'GCM_URL_PASSTHROUGH'  => ScmBinaryFlag::fromPosted($this->postedString(self::CONFIG_PREFIX . 'GCM_URL_PASSTHROUGH')),
                'GCM_ADS_REDACTION'    => ScmBinaryFlag::fromPosted($this->postedString(self::CONFIG_PREFIX . 'GCM_ADS_REDACTION')),
                'GCM_SECURITY_GRANTED' => ScmBinaryFlag::fromPosted($this->postedString(self::CONFIG_PREFIX . 'GCM_SECURITY_GRANTED')),
                'GCM_COOKIELESS'       => ScmBinaryFlag::fromPosted($this->postedString(self::CONFIG_PREFIX . 'GCM_COOKIELESS')),
            ];
        } catch (InvalidArgumentException $e) {
            return $this->displayError($this->l('Przełączniki Consent Mode przyjmują tylko wartości TAK lub NIE. Nic nie zostało zapisane.'));
        }

        $values['GCM_WAIT_MS'] = $wait;
        foreach ($values as $key => $value) {
            Configuration::updateValue(self::CONFIG_PREFIX . $key, $value, true);
        }

        return $this->displayConfirmation($this->l('Ustawienia Google Consent Mode v2 zostały zapisane.'));
    }

    private function saveConversions()
    {
        if (!$this->adminPageTokenIsValid()) {
            return $this->displayError($this->l(self::INVALID_TOKEN_MESSAGE));
        }

        $emitFrom = self::postedText(self::EMIT_FROM_KEY);
        if (!self::isValidDateTime($emitFrom)) {
            return $this->displayError($this->l('Nieprawidłowa data rozpoczęcia wysyłki zakupów. Użyj formatu RRRR-MM-DD GG:MM:SS; nic nie zostało zapisane.'));
        }

        $valueBasis = $this->postedString(self::VALUE_BASIS_KEY);
        if (!ScmPurchaseLedger::isBasis($valueBasis)) {
            return $this->displayError($this->l('Podstawa wartości zamówienia musi być jedną z: wartość netto produktów, kwota brutto zamówienia. Nic nie zostało zapisane.'));
        }

        $submitted = Tools::getValue(self::PURCHASE_BLOCKED_STATES_KEY);
        $submitted = is_array($submitted) ? array_map('intval', $submitted) : [];
        $knownIds  = array_map('intval', array_column($this->getOrderStatesForEmployee(), 'id_order_state'));

        $stateList = ScmPurchaseStateGate::serialize(array_values(array_intersect($submitted, $knownIds)));
        // An empty list is stored as '' (PrestaShop saves NULL); readers treat both as empty.
        $saved = Configuration::updateValue(self::PURCHASE_BLOCKED_STATES_KEY, $stateList)
            && Configuration::updateValue(self::EMIT_FROM_KEY, $emitFrom)
            && Configuration::updateValue(self::VALUE_BASIS_KEY, $valueBasis)
            && Configuration::updateValue(self::PURCHASE_BLOCKED_SAVED_KEY, '1');
        if (!$saved) {
            return $this->displayError($this->l('Nie udało się zapisać ustawień konwersji.'));
        }

        return $this->displayConfirmation($this->l('Ustawienia konwersji zostały zapisane.'));
    }

    private static function isValidDateTime($value)
    {
        if (!is_string($value) || preg_match('/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/', $value) !== 1) {
            return false;
        }
        $parsed = DateTime::createFromFormat(self::DATE_TIME_FORMAT, $value);

        return $parsed !== false && $parsed->format(self::DATE_TIME_FORMAT) === $value;
    }

    /** Order states (id and name) in the back-office employee's language. */
    private function getOrderStatesForEmployee()
    {
        return OrderState::getOrderStates((int) $this->context->language->id);
    }

    /**
     * Payment error, cancelled and refunded states: the purchase is never sent for them.
     * Seeds the block list at install and upgrade; public for the upgrade script.
     *
     * @return string canonical comma-separated state ids
     */
    public function defaultBlockedPurchaseStates()
    {
        $configured = [];
        foreach (['PS_OS_ERROR', 'PS_OS_CANCELED', 'PS_OS_REFUND'] as $stateKey) {
            $configured[] = Configuration::get($stateKey);
        }

        return ScmPurchaseStateGate::serialize(ScmPurchaseStateGate::defaultBlockedIds($configured));
    }

    /** A posted field as trimmed text; arrays (name[]=x) and missing fields give '' so validation reports them. */
    private static function postedText($field)
    {
        $value = Tools::getValue($field);

        return is_scalar($value) ? trim((string) $value) : '';
    }

    private function saveIntegrations()
    {
        $gtm  = strtoupper(self::postedText(self::CONFIG_PREFIX . 'GTM_ID'));
        $ga4  = strtoupper(self::postedText(self::CONFIG_PREFIX . 'GA4_ID'));
        $ads  = strtoupper(self::postedText(self::CONFIG_PREFIX . 'ADS_ID'));
        $meta = self::postedText(self::CONFIG_PREFIX . 'META_PIXEL_ID');
        $clarity = Tools::strtolower(self::postedText(self::CONFIG_PREFIX . 'CLARITY_ID'));
        // Conversion labels are case-sensitive — never uppercase them.
        $label = self::postedText(self::CONFIG_PREFIX . 'ADS_CONVERSION_LABEL');
        $checkoutLabel = self::postedText(self::CONFIG_PREFIX . 'ADS_CHECKOUT_LABEL');
        $paidLabel = self::postedText(self::CONFIG_PREFIX . 'ADS_PAID_LABEL');
        $force = (int) Tools::getValue(self::CONFIG_PREFIX . 'ADS_FORCE_DIRECT') ? 1 : 0;

        $errors = [];

        if ($gtm !== '' && !preg_match('/^GTM-[A-Z0-9]{4,10}$/', $gtm)) {
            $errors[] = $this->l('Identyfikator Google Tag Managera musi mieć format GTM-XXXXXXX.');
        }
        if ($ga4 !== '' && !preg_match('/^G-[A-Z0-9]{4,14}$/', $ga4)) {
            $errors[] = $this->l('Identyfikator Google Analytics 4 musi mieć format G-XXXXXXXXXX.');
        }
        if ($ads !== '' && !preg_match('/^AW-[0-9]{6,12}$/', $ads)) {
            $errors[] = $this->l('Identyfikator konwersji Google Ads musi mieć format AW-XXXXXXXXX.');
        }
        if ($meta !== '' && !preg_match('/^[0-9]{5,20}$/', $meta)) {
            $errors[] = $this->l('Identyfikator Meta Pixel musi składać się wyłącznie z cyfr (5–20 znaków).');
        }
        if ($clarity !== '' && !preg_match(self::CLARITY_ID_PATTERN, $clarity)) {
            $errors[] = $this->l('Identyfikator projektu Microsoft Clarity musi składać się z małych liter i cyfr (8–12 znaków), np. 3t0wlogvdz.');
        }
        if ($label !== '' && !preg_match('/^[A-Za-z0-9_-]{4,40}$/', $label)) {
            $errors[] = $this->l('Etykieta konwersji Google Ads może zawierać tylko litery, cyfry, „_” i „-” (4–40 znaków) — wpisz część po ukośniku z send_to, np. AbCdEfGh_123.');
        }
        if ($label !== '' && $ads === '') {
            $errors[] = $this->l('Etykieta konwersji wymaga podania identyfikatora konwersji Google Ads (AW-…).');
        }
        if ($checkoutLabel !== '' && !preg_match('/^[A-Za-z0-9_-]{4,40}$/', $checkoutLabel)) {
            $errors[] = $this->l('Etykieta konwersji (rozpoczęcie zakupu) może zawierać tylko litery, cyfry, „_” i „-” (4–40 znaków) — wpisz część po ukośniku z send_to, np. AbCdEfGh_123.');
        }
        if ($checkoutLabel !== '' && $ads === '') {
            $errors[] = $this->l('Etykieta konwersji (rozpoczęcie zakupu) wymaga podania identyfikatora konwersji Google Ads (AW-…).');
        }
        if ($paidLabel !== '' && !preg_match('/^[A-Za-z0-9_-]{4,40}$/', $paidLabel)) {
            $errors[] = $this->l('Etykieta konwersji (płatność zakończona) może zawierać tylko litery, cyfry, „_” i „-” (4–40 znaków) — wpisz część po ukośniku z send_to, np. AbCdEfGh_123.');
        }
        if ($paidLabel !== '' && $ads === '') {
            $errors[] = $this->l('Etykieta konwersji (płatność zakończona) wymaga podania identyfikatora konwersji Google Ads (AW-…).');
        }

        if ($errors) {
            return $this->displayError(implode('<br>', $errors));
        }

        Configuration::updateValue(self::CONFIG_PREFIX . 'GTM_ID',        $gtm);
        Configuration::updateValue(self::CONFIG_PREFIX . 'GA4_ID',        $ga4);
        Configuration::updateValue(self::CONFIG_PREFIX . 'ADS_ID',        $ads);
        Configuration::updateValue(self::CONFIG_PREFIX . 'META_PIXEL_ID', $meta);
        Configuration::updateValue(self::CONFIG_PREFIX . 'CLARITY_ID', $clarity);
        Configuration::updateValue(self::CONFIG_PREFIX . 'ADS_CONVERSION_LABEL', $label);
        Configuration::updateValue(self::CONFIG_PREFIX . 'ADS_CHECKOUT_LABEL', $checkoutLabel);
        Configuration::updateValue(self::CONFIG_PREFIX . 'ADS_PAID_LABEL', $paidLabel);
        Configuration::updateValue(self::CONFIG_PREFIX . 'ADS_FORCE_DIRECT', $force);

        $output = $this->displayConfirmation($this->l('Ustawienia integracji zostały zapisane.'));

        if (($gtm !== '' || $ga4 !== '' || $ads !== '') && !(int) Configuration::get(self::CONFIG_PREFIX . 'GCM_ENABLED')) {
            $output .= $this->displayWarning($this->l('Tagi Google nie będą ładowane, dopóki Google Consent Mode v2 jest wyłączony (zakładka Consent Mode v2). Jest to celowe zabezpieczenie RODO.'));
        }
        if ($gtm !== '' && ($ga4 !== '' || $ads !== '')) {
            $output .= $this->displayWarning($this->l('Skonfigurowano GTM oraz bezpośrednie tagi gtag.js. Upewnij się, że GA4/Google Ads nie są również wdrożone w kontenerze GTM — grozi to podwójnym zliczaniem.'));
        }
        if ($ads !== '' && $label === '' && ($gtm === '' || $force)) {
            $output .= $this->displayWarning($this->l('Podano identyfikator Google Ads bez etykiety konwersji — konwersje NIE będą rejestrowane, dopóki nie wpiszesz etykiety (zakup).'));
        }
        if ($gtm !== '' && $force) {
            $output .= $this->displayWarning($this->l('Włączono bezpośrednie wysyłanie konwersji Google Ads przy aktywnym GTM. Upewnij się, że tagi konwersji Google Ads (zakup, rozpoczęcie zakupu oraz płatność zakończona) NIE są również skonfigurowane w kontenerze GTM — inaczej konwersje będą liczone podwójnie.'));
        }
        if ($force && $ads === '') {
            $output .= $this->displayInformation($this->l('Opcja bezpośredniego wysyłania konwersji nie ma efektu bez identyfikatora Google Ads.'));
        }
        if ($clarity !== '') {
            $output .= $this->displayInformation($this->l('Microsoft Clarity: wymień Microsoft Clarity oraz pliki cookie _clck i _clsk w kategorii analitycznej i w polityce prywatności, ustaw w panelu Clarity maskowanie treści na „Strict” oraz pamiętaj, że Clarity nie może być używane w serwisach skierowanych do osób poniżej 18. roku życia. Moduł nie zmienia kategorii ani tekstów zgód.'));
        }

        return $output;
    }

    private function saveNewCategory()
    {
        $defaultLang = (int) Configuration::get('PS_LANG_DEFAULT');
        $name        = trim(Tools::getValue('cat_name_' . $defaultLang, ''));

        if ($name === '') {
            return $this->displayError($this->l('Nazwa kategorii (w języku domyślnym) jest wymagana.'));
        }

        $now = date('Y-m-d H:i:s');
        Db::getInstance()->insert(self::TABLE, [
            'name'         => pSQL($name),
            'description'  => pSQL(trim(Tools::getValue('cat_description_' . $defaultLang, ''))),
            'cookie_names' => pSQL(trim(Tools::getValue('cat_cookie_names'))),
            'is_required'  => (int) Tools::getValue('cat_is_required'),
            'gtm_event'    => pSQL(trim(Tools::getValue('cat_gtm_event'))),
            'position'     => (int) Tools::getValue('cat_position', 10),
            'active'       => (int) Tools::getValue('cat_active', 1),
            'date_add'     => $now,
            'date_upd'     => $now,
        ]);

        $this->saveCategoryLangRows((int) Db::getInstance()->Insert_ID(), $defaultLang);

        return $this->displayConfirmation($this->l('Kategoria została dodana.'));
    }

    private function saveEditCategory()
    {
        $id          = (int) Tools::getValue('id_category');
        $defaultLang = (int) Configuration::get('PS_LANG_DEFAULT');
        $name        = trim(Tools::getValue('cat_name_' . $defaultLang, ''));

        if (!$id) {
            return $this->displayError($this->l('Nieprawidłowy identyfikator kategorii.'));
        }
        if ($name === '') {
            return $this->displayError($this->l('Nazwa kategorii (w języku domyślnym) jest wymagana.'));
        }

        Db::getInstance()->update(self::TABLE, [
            'name'         => pSQL($name),
            'description'  => pSQL(trim(Tools::getValue('cat_description_' . $defaultLang, ''))),
            'cookie_names' => pSQL(trim(Tools::getValue('cat_cookie_names'))),
            'is_required'  => (int) Tools::getValue('cat_is_required'),
            'gtm_event'    => pSQL(trim(Tools::getValue('cat_gtm_event'))),
            'position'     => (int) Tools::getValue('cat_position', 10),
            'active'       => (int) Tools::getValue('cat_active', 1),
            'date_upd'     => date('Y-m-d H:i:s'),
        ], 'id_category = ' . $id);

        $this->saveCategoryLangRows($id, $defaultLang);

        return $this->displayConfirmation($this->l('Kategoria została zaktualizowana.'));
    }

    /**
     * Persist per-language name/description from POST (cat_name_<id_lang>,
     * cat_description_<id_lang>). Empty fields fall back to the default
     * language values so no language ever shows a blank category.
     */
    private function saveCategoryLangRows($idCategory, $defaultLang)
    {
        $defaultName = trim(Tools::getValue('cat_name_' . (int) $defaultLang, ''));
        $defaultDesc = trim(Tools::getValue('cat_description_' . (int) $defaultLang, ''));

        Db::getInstance()->delete(self::TABLE_LANG, 'id_category = ' . (int) $idCategory);

        foreach (Language::getLanguages(false) as $lang) {
            $idLang = (int) $lang['id_lang'];
            $name   = trim(Tools::getValue('cat_name_' . $idLang, ''));
            $desc   = trim(Tools::getValue('cat_description_' . $idLang, ''));

            Db::getInstance()->insert(self::TABLE_LANG, [
                'id_category' => (int) $idCategory,
                'id_lang'     => $idLang,
                'name'        => pSQL($name !== '' ? $name : $defaultName),
                'description' => pSQL($desc !== '' ? $desc : $defaultDesc),
            ]);
        }
    }

    private function deleteCategory($id)
    {
        $row = Db::getInstance()->getRow(
            'SELECT is_required FROM `' . _DB_PREFIX_ . self::TABLE . '` WHERE id_category = ' . (int) $id
        );

        if (!$row) {
            return $this->displayError($this->l('Nie znaleziono kategorii.'));
        }
        if ($row['is_required']) {
            return $this->displayError($this->l('Kategorie wymagane nie mogą zostać usunięte.'));
        }

        Db::getInstance()->delete(self::TABLE, 'id_category = ' . (int) $id);
        Db::getInstance()->delete(self::TABLE_LANG, 'id_category = ' . (int) $id);
        return $this->displayConfirmation($this->l('Kategoria została usunięta.'));
    }

    /**
     * Bulk-set the active flag for all categories.
     * When disabling, required categories are SKIPPED so essentials never go offline.
     */
    private function bulkSetActive($active)
    {
        $active = (int) $active ? 1 : 0;

        if ($active === 0) {
            // Disable all OPTIONAL categories — keep required ones untouched
            $affected = (int) Db::getInstance()->getValue(
                'SELECT COUNT(*) FROM `' . _DB_PREFIX_ . self::TABLE . '`
                 WHERE is_required = 0 AND active = 1'
            );
            Db::getInstance()->update(self::TABLE, [
                'active'   => 0,
                'date_upd' => date('Y-m-d H:i:s'),
            ], 'is_required = 0');

            return $this->displayConfirmation(sprintf(
                $this->l('Wyłączono %d kategorii opcjonalnych. Kategorie wymagane pozostały aktywne.'),
                $affected
            ));
        }

        // Enable all categories
        $affected = (int) Db::getInstance()->getValue(
            'SELECT COUNT(*) FROM `' . _DB_PREFIX_ . self::TABLE . '` WHERE active = 0'
        );
        Db::getInstance()->update(self::TABLE, [
            'active'   => 1,
            'date_upd' => date('Y-m-d H:i:s'),
        ], '1');

        return $this->displayConfirmation(sprintf(
            $this->l('Włączono %d kategorii.'),
            $affected
        ));
    }

    private function toggleCategoryActive($id)
    {
        $row = Db::getInstance()->getRow(
            'SELECT active FROM `' . _DB_PREFIX_ . self::TABLE . '` WHERE id_category = ' . (int) $id
        );

        if (!$row) {
            return $this->displayError($this->l('Nie znaleziono kategorii.'));
        }

        Db::getInstance()->update(self::TABLE, [
            'active'   => $row['active'] ? 0 : 1,
            'date_upd' => date('Y-m-d H:i:s'),
        ], 'id_category = ' . (int) $id);

        return $this->displayConfirmation($this->l('Status kategorii został zmieniony.'));
    }

    /* -------- data helpers -------- */

    /**
     * Detect enabled marketing/tag modules that inject GTM or gtag.js on
     * their own (TagConcierge GTM, PS Marketing with Google, GA modules…).
     * When present, this module must not load a second container — consent
     * defaults/updates from the bootstrap still govern the external tags.
     */
    private function getExternalTagModules()
    {
        $rows = Db::getInstance()->executeS(
            'SELECT name FROM `' . _DB_PREFIX_ . 'module` WHERE active = 1'
        );

        $found = [];
        foreach ((array) $rows as $row) {
            if ($row['name'] === $this->name) {
                continue;
            }
            if (preg_match('/gtm|tag_?concierge|tagmanager|googleanalytics|ganalytics|psxmarketing/i', $row['name'])) {
                $found[] = $row['name'];
            }
        }

        return $found;
    }

    /**
     * All configuration values. TXT_* keys are multilang — returned in the
     * given language (default: current context language).
     */
    private function getAllConfig($idLang = null)
    {
        if ($idLang === null) {
            $idLang = (int) $this->context->language->id;
        }

        $keys = self::configKeys();

        $out = [];
        foreach ($keys as $k) {
            $out[$k] = Configuration::get(self::CONFIG_PREFIX . $k);
        }
        foreach (self::getTextKeys() as $textKey) {
            $out['TXT_' . $textKey] = Configuration::get(self::CONFIG_PREFIX . 'TXT_' . $textKey, $idLang);
        }
        return $out;
    }

    /** Categories with name/description in the given language (fallback: base row). */
    private function getCategoriesLocalized($idLang, $activeOnly = false)
    {
        return Db::getInstance()->executeS(
            'SELECT c.*,
                    COALESCE(NULLIF(l.name, \'\'), c.name) AS name,
                    COALESCE(NULLIF(l.description, \'\'), c.description) AS description
             FROM `' . _DB_PREFIX_ . self::TABLE . '` c
             LEFT JOIN `' . _DB_PREFIX_ . self::TABLE_LANG . '` l
                    ON l.id_category = c.id_category AND l.id_lang = ' . (int) $idLang . '
             ' . ($activeOnly ? 'WHERE c.active = 1' : '') . '
             ORDER BY c.position ASC, c.id_category ASC'
        );
    }

    private function getAllCategories()
    {
        return $this->getCategoriesLocalized((int) $this->context->language->id);
    }

    private function getCategory($id)
    {
        $cat = Db::getInstance()->getRow(
            'SELECT * FROM `' . _DB_PREFIX_ . self::TABLE . '` WHERE id_category = ' . (int) $id
        );

        if ($cat) {
            $cat['trans'] = [];
            $rows = Db::getInstance()->executeS(
                'SELECT id_lang, name, description FROM `' . _DB_PREFIX_ . self::TABLE_LANG . '`
                 WHERE id_category = ' . (int) $id
            );
            foreach ((array) $rows as $row) {
                $cat['trans'][(int) $row['id_lang']] = ['name' => $row['name'], 'description' => $row['description']];
            }
        }

        return $cat;
    }

    /* ============================================================== */
    /*  Front-office hooks                                              */
    /* ============================================================== */

    /** All 7 Google Consent Mode v2 signals */
    private static $GCM_V2_SIGNALS = [
        'ad_storage', 'ad_user_data', 'ad_personalization',
        'analytics_storage', 'functionality_storage',
        'personalization_storage', 'security_storage',
    ];

    /**
     * Build categories array for JS — includes signals array and cookie patterns.
     */
    private function buildJsCategories(array $categories)
    {
        $out = [];
        foreach ($categories as $cat) {
            $signals = [];
            if (!empty($cat['gtm_event'])) {
                foreach (explode(',', $cat['gtm_event']) as $s) {
                    $s = trim($s);
                    if ($s !== '' && in_array($s, self::$GCM_V2_SIGNALS, true)) {
                        $signals[] = $s;
                    }
                }
            }

            $patterns = [];
            if (!empty($cat['cookie_names'])) {
                foreach (explode(',', $cat['cookie_names']) as $p) {
                    $p = trim($p);
                    if ($p !== '') { $patterns[] = $p; }
                }
            }

            $out[] = [
                'id'           => (int) $cat['id_category'],
                'required'     => (bool) $cat['is_required'],
                'signals'      => $signals,
                'cookieNames'  => $patterns,
            ];
        }
        return $out;
    }

    public function hookDisplayHeader($params)
    {
        $this->purgeConsentRecordsWhenDue();

        // Modern asset API (PS 1.7+ themes, required for PS 9) with legacy fallback.
        // Minified JS build — readable source: views/js/scm_cookieconsent.js
        //
        // Do NOT append a `?v=` cache-buster to these paths: PrestaShop's
        // registerStylesheet()/registerJavascript() (and addCSS()/addJS())
        // run file_exists() against the literal path string and do not
        // strip query strings first, so a query string here makes the
        // check fail and the asset silently never registers at all (no
        // error — the CSS/JS just vanish from <head>, confirmed live on
        // hialumed.pl in 1.6.3). Cache staleness after an update must be
        // handled operationally (clear Preferences > Performance cache),
        // not via the asset URL.
        $controller = $this->context->controller;
        if (method_exists($controller, 'registerStylesheet')) {
            $controller->registerStylesheet(
                'module-scm_cookieconsent-css',
                'modules/' . $this->name . '/views/css/scm_cookieconsent.css',
                ['media' => 'all', 'priority' => 150]
            );
            $controller->registerJavascript(
                'module-scm_cookieconsent-js',
                'modules/' . $this->name . '/views/js/scm_cookieconsent.min.js',
                ['position' => 'head', 'priority' => 150]
            );
            $controller->registerJavascript(
                'module-scm_cookieconsent-ecommerce',
                'modules/' . $this->name . '/views/js/scm_ecommerce.js',
                ['position' => 'head', 'priority' => 160]
            );
            $controller->registerJavascript(
                'module-scm_cookieconsent-friction',
                'modules/' . $this->name . '/views/js/scm_friction.js',
                ['position' => 'head', 'priority' => 170]
            );
            $controller->registerJavascript(
                'module-scm_cookieconsent-engagement',
                'modules/' . $this->name . '/views/js/scm_engagement.js',
                ['position' => 'head', 'priority' => 180]
            );
        } else {
            $controller->addCSS($this->_path . 'views/css/scm_cookieconsent.css');
            $controller->addJS($this->_path . 'views/js/scm_cookieconsent.min.js');
            $controller->addJS($this->_path . 'views/js/scm_ecommerce.js');
            $controller->addJS($this->_path . 'views/js/scm_friction.js');
            $controller->addJS($this->_path . 'views/js/scm_engagement.js');
        }

        // CRITICAL: emit GCM v2 bootstrap inline in <head>, BEFORE GTM/gtag.js can load.
        // hookDisplayHeader return value is injected into the <head> by PrestaShop.
        // The bootstrap is rendered even with GCM disabled — it also hosts the
        // consent-gated Meta Pixel loader and the SCM_GCM.update() API.
        $cfg = $this->getAllConfig();

        $categories = $this->getCategoriesLocalized((int) $this->context->language->id, true);

        $jsCats = $this->buildJsCategories($categories);

        $gcmConfig = [
            'enabled'         => (bool) (int) $cfg['GCM_ENABLED'],
            'signals'         => self::$GCM_V2_SIGNALS,
            'waitMs'          => (int) $cfg['GCM_WAIT_MS'] ?: 500,
            'urlPassthrough'  => (bool) $cfg['GCM_URL_PASSTHROUGH'],
            'adsRedaction'    => (bool) $cfg['GCM_ADS_REDACTION'],
            'securityGranted' => (bool) $cfg['GCM_SECURITY_GRANTED'],
            'cookieless'      => (bool) (int) $cfg['GCM_COOKIELESS'],
            'expiryDays'      => (int) $cfg['EXPIRY_DAYS'] ?: 365,
        ];

        $pageType = $this->currentPageType();

        $tagsConfig = [
            'gtmId'       => trim((string) $cfg['GTM_ID']),
            'ga4Id'       => trim((string) $cfg['GA4_ID']),
            'adsId'       => trim((string) $cfg['ADS_ID']),
            'metaPixelId' => trim((string) $cfg['META_PIXEL_ID']),
            'adsConversionLabel' => trim((string) $cfg['ADS_CONVERSION_LABEL']),
            'adsCheckoutLabel'   => trim((string) $cfg['ADS_CHECKOUT_LABEL']),
            'adsPaidLabel'       => trim((string) $cfg['ADS_PAID_LABEL']),
            'adsForceDirect'     => (bool) (int) $cfg['ADS_FORCE_DIRECT'],
            'clarityId'          => trim((string) $cfg['CLARITY_ID']),
            'clarityMask'        => self::clarityMaskApplies($pageType, $this->context->controller),
            'pageType'           => $pageType,
        ];

        $this->context->smarty->assign([
            'scm_gcm_config'     => $this->jsonForScript($gcmConfig),
            'scm_gcm_categories' => $this->jsonForScript($jsCats),
            'scm_tags_config'    => $this->jsonForScript($tagsConfig),
        ]);

        return $this->display(__FILE__, 'views/templates/hook/gcm_bootstrap.tpl');
    }

    /**
     * Banner rendering is deliberately NOT tied to a single "end of page" hook.
     * displayHeader (used for CSS/JS + the Consent Mode bootstrap) is the only
     * hook essentially every PrestaShop theme calls — but themes vary widely on
     * which "before the page ends" hook they fire, and some (custom/minimal
     * themes in particular) skip displayBeforeBodyClosingTag entirely, which
     * used to mean the banner — and therefore the whole consent mechanism —
     * silently never appeared. To be theme-independent, this same rendering is
     * now invoked from THREE candidate hooks (hookDisplayBeforeBodyClosingTag,
     * hookDisplayFooter, hookDisplayFooterAfter); whichever one the active
     * theme actually calls first wins. $bannerRendered stops it from being
     * printed twice (and creating duplicate DOM ids) on themes that call more
     * than one of them.
     */
    private function renderBannerAndEcommerce()
    {
        if ($this->bannerRendered) {
            return '';
        }
        $this->bannerRendered = true;

        $cfg = $this->getAllConfig();

        $categories = $this->getCategoriesLocalized((int) $this->context->language->id, true);
        if ((int) $cfg['GCM_COOKIELESS'] === 1) {
            $categories = $this->withCookielessSentence($categories);
            $cfg['TXT_INTRO'] = trim(trim((string) $cfg['TXT_INTRO']) . ' ' . $this->cookielessSentence());
        }

        $jsCategories = $this->buildJsCategories($categories);

        $this->context->smarty->assign([
            'scm_module_dir'    => $this->_path,
            'scm_categories'    => $categories,
            'scm_position'      => $cfg['POSITION'] ?: 'bottom',
            'scm_privacy_url'   => $this->acceptablePrivacyUrl($cfg['PRIVACY_URL']),
            'scm_company_name'  => $cfg['COMPANY_NAME'],
            'scm_company_addr'  => $cfg['COMPANY_ADDRESS'],
            'scm_company_email' => $cfg['COMPANY_EMAIL'],
            'scm_expiry_days'   => (int) $cfg['EXPIRY_DAYS'] ?: 365,
            'scm_show_reopen'   => (bool) $cfg['SHOW_REOPEN'],
            'scm_show_footer_link' => (bool) $cfg['SHOW_FOOTER_LINK'],
            'scm_color_primary' => $cfg['COLOR_PRIMARY'] ?: '#2fb5d2',
            'scm_color_accent'  => $cfg['COLOR_ACCENT']  ?: '#69b92d',
            'scm_color_on_primary' => self::readableOn($cfg['COLOR_PRIMARY'] ?: '#2fb5d2'),
            'scm_txt_title'     => $cfg['TXT_TITLE'],
            'scm_txt_intro'     => $cfg['TXT_INTRO'],
            'scm_txt_accept'    => $cfg['TXT_BTN_ACCEPT'],
            'scm_txt_reject'    => $cfg['TXT_BTN_REJECT'],
            'scm_txt_save'      => $cfg['TXT_BTN_SAVE'],
            'scm_txt_settings'  => $cfg['TXT_BTN_SETTINGS'],
            'scm_txt_back'      => $cfg['TXT_BTN_BACK'],
            'scm_txt_settings_title' => $cfg['TXT_SETTINGS_TITLE'],
            'scm_txt_settings_intro' => $cfg['TXT_SETTINGS_INTRO'],
            'scm_txt_reopen'    => $cfg['TXT_REOPEN'],
            'scm_txt_always_on' => $cfg['TXT_ALWAYS_ON'],
            'scm_txt_enabled'   => $cfg['TXT_ENABLED'],
            'scm_txt_disabled'  => $cfg['TXT_DISABLED'],
            'scm_position_json' => $this->jsonForScript($cfg['POSITION'] ?: 'bottom'),
            'scm_txt_enabled_json'  => $this->jsonForScript($cfg['TXT_ENABLED']),
            'scm_txt_disabled_json' => $this->jsonForScript($cfg['TXT_DISABLED']),
            'scm_txt_privacy'   => $cfg['TXT_PRIVACY_LINK'],
            'scm_txt_controller'=> $cfg['TXT_CONTROLLER'],
            'scm_txt_close'     => $cfg['TXT_CLOSE'],
            'scm_txt_legal'     => $cfg['TXT_LEGAL'],
            'scm_js_categories' => $this->jsonForScript($jsCategories),
            'scm_banner_version' => $this->rememberBannerVersion($cfg, $categories),
            'scm_record_url'    => $this->context->link->getModuleLink($this->name, 'consentrecord'),
        ]);

        $banner = $this->display(__FILE__, 'views/templates/hook/cookie_banner.tpl');

        // Per-page GA4 payload (currency, view_item, list, checkout, account and search data).
        $this->context->smarty->assign('scm_ec', $this->jsonForScript($this->buildEcommercePageData()));

        return $banner . $this->display(__FILE__, 'views/templates/hook/ecommerce_data.tpl');
    }

    /** The one translated sentence the first screen and the advertising card both show while cookieless measurement is on. */
    private function cookielessSentence()
    {
        return $this->l('Odmowa nadal wysyła do Google pomiar bez plików cookie.');
    }

    /**
     * Appended when the banner is rendered, not stored, so the banner version of new consent records changes
     * with the setting and switching it off restores the stored text.
     *
     * @param array[] $categories rows of getCategoriesLocalized()
     *
     * @return array[]
     */
    private function withCookielessSentence(array $categories)
    {
        $rows = [];
        foreach ($categories as $index => $category) {
            $rows[$index] = $category + ['required' => $category['is_required']];
        }

        $noticed = ScmCookielessNotice::applyTo($rows, $this->cookielessSentence());
        foreach ($noticed as $index => $category) {
            $categories[$index]['description'] = $category['description'];
        }

        return $categories;
    }

    /**
     * Fingerprint of the banner the visitor sees, with its texts stored once per language.
     * Any failure leaves the version empty, so the banner sends no record.
     *
     * @return string 16 hex characters, or '' when it could not be stored
     */
    private function rememberBannerVersion(array $cfg, array $categories)
    {
        try {
            $texts = [];
            foreach (self::getTextKeys() as $key) {
                $texts[$key] = (string) $cfg['TXT_' . $key];
            }
            $categoryList = [];
            foreach ($categories as $category) {
                $categoryList[] = [
                    'id'          => (int) $category['id_category'],
                    'required'    => (bool) $category['is_required'],
                    'name'        => (string) $category['name'],
                    'description' => (string) $category['description'],
                ];
            }

            $version = ScmBannerFingerprint::of($texts, $categoryList);
            $this->bannerVersionStore()->remember(
                $version,
                (int) $this->context->shop->id,
                (int) $this->context->language->id,
                ScmBannerFingerprint::canonicalJson($texts, $categoryList)
            );

            return $version;
        } catch (Throwable $e) {
            PrestaShopLogger::addLog('scm_cookieconsent: banner version failed (' . get_class($e) . ')', 3);

            return '';
        }
    }

    /**
     * At most once an hour, or a minute after a run that left a backlog; the write comes first so a parallel request skips,
     * and GET_LOCK makes a parallel run impossible. Bounded: two consent batches and the stale rate rows per run.
     * Never breaks the page.
     */
    private function purgeConsentRecordsWhenDue()
    {
        $lockTaken = false;
        try {
            $lastPurge = (string) Configuration::get(self::CONSENT_LAST_PURGE_KEY);
            if (!ScmConsentRecordStore::purgeIsDue($lastPurge, time())) {
                return;
            }
            $lockTaken = (int) Db::getInstance()->getValue("SELECT GET_LOCK('scm_cookie_purge', 0)", false) === 1;
            if (!$lockTaken) {
                return;
            }
            if (!Configuration::updateValue(self::CONSENT_LAST_PURGE_KEY, date(self::DATE_TIME_FORMAT))) {
                return;
            }

            $retention = Configuration::get(self::CONSENT_RETENTION_MONTHS_KEY);
            $months    = ScmConsentRecordStore::isValidRetention($retention) ? (int) $retention : ScmConsentRecordStore::DEFAULT_RETENTION_MONTHS;
            $deleted   = $this->consentRecordStore()->purgeExpired((int) $this->context->shop->id, $months);
            $rateBacklog = $this->consentRateLimiter()->purgeStale();
            $ledgerDeleted = $this->purchaseLedger()->purgeOlderThan(
                date(self::DATE_TIME_FORMAT, time() - ScmPurchaseEmission::MAX_ORDER_AGE_DAYS * 86400)
            );
            if ($ledgerDeleted === false) {
                PrestaShopLogger::addLog('scm_cookieconsent: purchase ledger purge failed', 3);
            }
            if ($rateBacklog) {
                $this->scheduleEarlyPurgeContinuation();
            }
            if (ScmConsentRecordStore::purgeBacklogRemains($deleted) || $ledgerDeleted === ScmPurchaseLedger::PURGE_BATCH_SIZE) {
                $this->scheduleEarlyPurgeContinuation();
            }
        } catch (Throwable $e) {
            PrestaShopLogger::addLog('scm_cookieconsent: consent purge failed (' . get_class($e) . ')', 3);
        } finally {
            if ($lockTaken) {
                Db::getInstance()->getValue("SELECT RELEASE_LOCK('scm_cookie_purge')", false);
            }
        }
    }

    /** Back-dates the last purge so the next run is due after PURGE_CONTINUE_INTERVAL_SECONDS instead of an hour. */
    private function scheduleEarlyPurgeContinuation()
    {
        $dueIn = ScmConsentRecordStore::PURGE_CONTINUE_INTERVAL_SECONDS;
        Configuration::updateValue(
            self::CONSENT_LAST_PURGE_KEY,
            date(self::DATE_TIME_FORMAT, time() - ScmConsentRecordStore::PURGE_INTERVAL_SECONDS + $dueIn)
        );
    }

    public function consentRecordStore()
    {
        return new ScmConsentRecordStore(new ScmPrestaShopSqlExecutor(), _DB_PREFIX_ . self::TABLE_CONSENT_RECORD, 'time');
    }

    public function bannerVersionStore()
    {
        return new ScmBannerVersionStore(new ScmPrestaShopSqlExecutor(), _DB_PREFIX_ . self::TABLE_BANNER_VERSION, 'time');
    }

    public function consentRateLimiter()
    {
        return new ScmRateLimiter(new ScmPrestaShopSqlExecutor(), _DB_PREFIX_ . self::TABLE_RATE, 'time');
    }

    public function newIdBudget()
    {
        return new ScmNewIdBudget(new ScmPrestaShopSqlExecutor(), _DB_PREFIX_ . self::TABLE_RATE, 'time');
    }

    public function consentIdSigner()
    {
        return ScmConsentIdSigner::fromSettings(new ScmPrestaShopSettings());
    }

    public function dailyRateKey()
    {
        return new ScmDailyRateKey(new ScmPrestaShopSettings(), 'time');
    }

    public function clientAddress()
    {
        return ScmClientAddress::cloudflare();
    }

    /** Ids a visitor may grant: active categories that are not required. */
    public function optionalCategoryIds()
    {
        $rows = (new ScmPrestaShopSqlExecutor())->fetchAll(
            'SELECT `id_category` FROM `' . _DB_PREFIX_ . self::TABLE . '` WHERE `active` = 1 AND `is_required` = 0'
        );

        return array_map('intval', array_column($rows, 'id_category'));
    }

    public function hookDisplayBeforeBodyClosingTag($params)
    {
        return $this->renderBannerAndEcommerce();
    }

    /** Fallback entry point — see renderBannerAndEcommerce(). */
    public function hookDisplayFooter($params)
    {
        return $this->renderBannerAndEcommerce();
    }

    /** Fallback entry point — see renderBannerAndEcommerce(). */
    public function hookDisplayFooterAfter($params)
    {
        return $this->renderBannerAndEcommerce();
    }

    /* ============================================================== */
    /*  GA4 ecommerce dataLayer (universal — replaces TagConcierge)    */
    /* ============================================================== */

    /** The stored address is checked again at render: a javascript: value saved by an older version renders no link. */
    private function acceptablePrivacyUrl($storedUrl)
    {
        $url = trim((string) $storedUrl);

        return ScmPrivacyUrl::isAcceptable($url) ? $url : '';
    }

    /**
     * JSON that is safe to print inside a <script> block. Visitor-controlled
     * values (the search term) end up here, so <, >, &, ' and " are emitted as
     * \u00XX escapes — a value can never close the script element.
     */
    private function jsonForScript($value)
    {
        $flags = JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE;
        if (defined('JSON_PARTIAL_OUTPUT_ON_ERROR')) {
            $flags |= JSON_PARTIAL_OUTPUT_ON_ERROR;
        }
        // Shortest round-trip floats (19.12, not 19.120000000000001) whatever
        // serialize_precision the server's php.ini sets.
        $precision = ini_get('serialize_precision');
        ini_set('serialize_precision', '-1');
        $json = json_encode($value, $flags);
        ini_set('serialize_precision', $precision);

        return $json === false ? 'null' : $json;
    }

    /** Read a key from an array or an ArrayAccess object (ProductLazyArray). */
    private static function ga4Val($source, $key, $default = null)
    {
        if ((is_array($source) || $source instanceof ArrayAccess) && isset($source[$key])) {
            return $source[$key];
        }

        return $default;
    }

    /**
     * Build one GA4 item in the shared shape: item_id, item_name, price,
     * quantity, then item_brand / item_category / item_variant / discount only
     * when non-empty. Must stay in sync with mapItem() in scm_ecommerce.js.
     *
     * $f keys: id_product, id_product_attribute, name, price, regular_price,
     * quantity, brand, id_manufacturer, id_category, attributes (optional,
     * presented-product attributes).
     */
    private function buildGa4Item(array $f, $idLang)
    {
        $idProduct = (int) self::ga4Val($f, 'id_product', 0);
        $idAttr    = (int) self::ga4Val($f, 'id_product_attribute', 0);
        $price     = round((float) self::ga4Val($f, 'price', 0), 2);

        $item = [
            'item_id'   => (string) $idProduct,
            'item_name' => (string) self::ga4Val($f, 'name', ''),
            'price'     => $price,
            'quantity'  => (int) self::ga4Val($f, 'quantity', 1),
        ];

        $brand = trim((string) self::ga4Val($f, 'brand', ''));
        if ($brand === '' && (int) self::ga4Val($f, 'id_manufacturer', 0) > 0) {
            $brand = trim((string) Manufacturer::getNameById((int) $f['id_manufacturer']));
        }
        if ($brand !== '') {
            $item['item_brand'] = $brand;
        }

        $category = $this->ga4CategoryName((int) self::ga4Val($f, 'id_category', 0), $idLang);
        if ($category !== '') {
            $item['item_category'] = $category;
        }

        $variant = $this->ga4Variant($idProduct, $idAttr, self::ga4Val($f, 'attributes'));
        if ($variant !== '') {
            $item['item_variant'] = $variant;
        }

        $regular = self::ga4Val($f, 'regular_price');
        if ($regular !== null && $regular !== '') {
            $discount = round((float) $regular - $price, 2);
            if ($discount > 0.005) {
                $item['discount'] = $discount;
            }
        }

        return $item;
    }

    /** Normalise a presented product (array or ProductLazyArray) for buildGa4Item(). */
    private static function ga4FieldsFromPresented($p, $qty)
    {
        return [
            'id_product'           => self::ga4Val($p, 'id_product', 0),
            'id_product_attribute' => self::ga4Val($p, 'id_product_attribute', 0),
            'name'                 => self::ga4Val($p, 'name', ''),
            'price'                => self::ga4Val($p, 'price_amount', 0),
            'regular_price'        => self::ga4Val($p, 'regular_price_amount'),
            'quantity'             => $qty,
            'brand'                => self::ga4Val($p, 'manufacturer_name', ''),
            'id_manufacturer'      => self::ga4Val($p, 'id_manufacturer', 0),
            'id_category'          => self::ga4Val($p, 'id_category_default', 0),
            'attributes'           => self::ga4Val($p, 'attributes'),
        ];
    }

    /** Category name in the given language (cached per request). */
    private function ga4CategoryName($idCategory, $idLang)
    {
        if ($idCategory <= 0) {
            return '';
        }
        if (!isset($this->ga4Cache['category'][$idCategory])) {
            $category = new Category($idCategory, (int) $idLang);
            $this->ga4Cache['category'][$idCategory] = Validate::isLoadedObject($category) ? trim((string) $category->name) : '';
        }

        return $this->ga4Cache['category'][$idCategory];
    }

    /**
     * Combination label "Group: Value, Group: Value". Uses the presented
     * attributes when available ({ idGroup: { group, name } } or
     * { Group: 'Value' }), otherwise Product::getAttributesParams(). The
     * customer-facing group name (public_group) wins over the internal one.
     */
    private function ga4Variant($idProduct, $idAttr, $attributes = null)
    {
        $parts = [];
        if (is_array($attributes) || $attributes instanceof Traversable) {
            foreach ($attributes as $key => $value) {
                if (is_array($value)) {
                    $group = trim((string) (!empty($value['public_group']) ? $value['public_group'] : (isset($value['group']) ? $value['group'] : '')));
                    $name  = trim((string) (isset($value['name']) ? $value['name'] : ''));
                    if ($group !== '' && $name !== '') {
                        $parts[] = $group . ': ' . $name;
                    }
                } elseif (is_scalar($value) && trim((string) $value) !== '' && !is_int($key) && trim((string) $key) !== '') {
                    $parts[] = trim((string) $key) . ': ' . trim((string) $value);
                }
            }
        }
        if ($parts) {
            return implode(', ', $parts);
        }
        if ($idAttr <= 0 || $idProduct <= 0) {
            return '';
        }

        $cacheKey = $idProduct . '_' . $idAttr;
        if (!isset($this->ga4Cache['variant'][$cacheKey])) {
            $label = [];
            foreach ((array) Product::getAttributesParams($idProduct, $idAttr) as $row) {
                $group = trim((string) (!empty($row['public_group']) ? $row['public_group'] : (isset($row['group']) ? $row['group'] : '')));
                $name  = trim((string) (isset($row['name']) ? $row['name'] : ''));
                if ($group !== '' && $name !== '') {
                    $label[] = $group . ': ' . $name;
                }
            }
            $this->ga4Cache['variant'][$cacheKey] = implode(', ', $label);
        }

        return $this->ga4Cache['variant'][$cacheKey];
    }

    /**
     * Build the window.SCM_EC payload for the current page: shop currency,
     * the product-page view_item, the listing-page item list, checkout data
     * (coupon, completed shipping step), a pending account event and the
     * search term. Cart/add/remove events are derived client-side in
     * scm_ecommerce.js from the live `prestashop.cart`.
     */
    private function buildEcommercePageData()
    {
        $iso = '';
        if (isset($this->context->currency) && Validate::isLoadedObject($this->context->currency)) {
            $iso = $this->context->currency->iso_code;
        }
        $idLang = (int) $this->context->language->id;

        $data = [
            'currency'  => $iso,
            'pageEvent' => null,
            'list'      => null,
            'coupon'    => '',
            'shipping'  => null,
            'userEvent' => $this->takePendingUserEvent(),
            'search'    => '',
            'pageType'    => '',
            'posted'      => false,
            'pageErrors'  => null,
            'searchEmpty' => false,
            'unavailable' => null,
            'leads'       => [],
        ];

        $pageName = $this->currentPageType();

        $data['pageType']   = $pageName;
        $data['posted']     = $this->requestIsPost();
        $data['pageErrors'] = $this->buildPageErrors($pageName);
        $data['leads']      = $this->collectLeads($pageName);

        if ($pageName === 'product') {
            $product = $this->context->smarty->getTemplateVars('product');
            if (!empty($product)) {
                $item = $this->buildGa4Item(self::ga4FieldsFromPresented($product, 1), $idLang);
                $data['pageEvent'] = [
                    'name'               => 'view_item',
                    'idProductAttribute' => (int) self::ga4Val($product, 'id_product_attribute', 0),
                    'ecommerce'          => ['currency' => $iso, 'value' => $item['price'], 'items' => [$item]],
                ];
                if (self::isUnavailableProduct($product)) {
                    $data['unavailable'] = ['item' => $item];
                }
            }
        } elseif (in_array($pageName, self::$GA4_LIST_PAGES, true)) {
            $data['list'] = $this->buildGa4List($pageName, $idLang);
            if ($pageName === 'search') {
                $data['search']      = $this->getGa4SearchTerm();
                $data['searchEmpty'] = $data['list'] === null && $data['search'] !== '';
            }
        } elseif ($pageName === 'order' || $pageName === 'checkout') {
            $data['coupon']   = $this->getCartCouponString();
            $data['shipping'] = $this->getCompletedShipping($idLang);
            $data['cartId']   = (isset($this->context->cart) && $this->context->cart) ? (int) $this->context->cart->id : 0;
            if ($this->configuredValueBasis() === ScmPurchaseLedger::BASIS_NET_PRODUCTS) {
                $data['checkoutValue'] = $this->cartNetProductsValue();
            }
        }

        return $data;
    }

    /** What the order will report under the net basis, for the checkout-start conversion (same rule as purchaseValueOf). */
    private function cartNetProductsValue()
    {
        $cart = $this->context->cart;
        if (!Validate::isLoadedObject($cart)) {
            return 0.0;
        }

        $amounts = ScmPurchaseValue::fromTotals([
            ScmPurchaseValue::KEY_PRODUCTS_EXCL      => (float) $cart->getOrderTotal(false, Cart::ONLY_PRODUCTS),
            ScmPurchaseValue::KEY_DISCOUNTS_EXCL     => (float) $cart->getOrderTotal(false, Cart::ONLY_DISCOUNTS),
            ScmPurchaseValue::KEY_SHIPPING_EXCL      => (float) $cart->getOrderTotal(false, Cart::ONLY_SHIPPING),
            ScmPurchaseValue::KEY_SHIPPING_INCL      => (float) $cart->getOrderTotal(true, Cart::ONLY_SHIPPING),
            ScmPurchaseValue::KEY_PAID_INCL          => (float) $cart->getOrderTotal(true, Cart::BOTH),
            ScmPurchaseValue::KEY_PAID_EXCL          => (float) $cart->getOrderTotal(false, Cart::BOTH),
            ScmPurchaseValue::KEY_FREE_SHIPPING_RULE => self::anyRuleGivesFreeShipping((array) $cart->getCartRules()),
        ], ScmPurchaseLedger::BASIS_NET_PRODUCTS);

        return $amounts['value'];
    }

    private function currentPageType()
    {
        $controller = $this->context->controller;

        return isset($controller->php_self) ? (string) $controller->php_self : '';
    }

    /** Sensitive core pages, plus every module page (GDPR, wishlist, payment and checkout modules). */
    private static function clarityMaskApplies($pageType, $controller)
    {
        if (in_array($pageType, self::$CLARITY_SENSITIVE_PAGES, true)) {
            return true;
        }

        return $controller instanceof ModuleFrontController;
    }

    private function requestIsPost()
    {
        return isset($_SERVER['REQUEST_METHOD']) && $_SERVER['REQUEST_METHOD'] === 'POST';
    }

    /** Out of stock and not orderable (stock <= 0 and back-orders not allowed). */
    private static function isUnavailableProduct($presented)
    {
        return (int) self::ga4Val($presented, 'quantity', 1) <= 0
            && !self::ga4Val($presented, 'allow_oosp', false);
    }

    /**
     * { count, message } for the controller's errors on whitelisted pages.
     * The message is the first error, tags stripped and capped; the storefront
     * redacts personal data before it is sent anywhere (redactMessage in JS).
     */
    private function buildPageErrors($pageName)
    {
        if (!in_array($pageName, self::$GA4_ERROR_PAGES, true)) {
            return null;
        }

        $messages = self::distinctErrorMessages($this->collectPageErrors());
        if (!$messages) {
            return null;
        }

        return [
            'count'   => count($messages),
            'message' => Tools::substr($messages[0], 0, self::PAGE_ERROR_MAX_LENGTH),
        ];
    }

    /**
     * Entities are decoded before the tags are stripped, so an address hidden as
     * &#64; reaches the storefront as "@" and the JS redaction recognises it.
     */
    private static function plainErrorText($error)
    {
        return trim(strip_tags(html_entity_decode($error, ENT_QUOTES | ENT_HTML5, 'UTF-8')));
    }

    /** Tag-stripped, trimmed, non-empty error texts; each distinct text once (core may add one twice). */
    private static function distinctErrorMessages(array $errors)
    {
        $messages = [];
        foreach ($errors as $error) {
            $message = is_scalar($error) ? self::plainErrorText((string) $error) : '';
            if ($message !== '') {
                $messages[] = $message;
            }
        }

        return array_values(array_unique($messages));
    }

    /**
     * Errors of this request plus errors carried over a redirect: core hands
     * those to Smarty as notifications.error (never back into controller->errors).
     * Treated as untrusted text: the cookie fallback of core is client-controlled.
     */
    private function collectPageErrors()
    {
        $errors = $this->context->controller->errors;
        $errors = is_array($errors) ? $errors : [];

        $notifications = $this->context->smarty->getTemplateVars('notifications');
        $carried       = is_array($notifications) && isset($notifications['error']) && is_array($notifications['error'])
            ? $notifications['error']
            : [];

        return array_values(array_merge($errors, $carried));
    }

    /** Leads for this page: the contact form answer plus pending newsletter tokens. */
    private function collectLeads($pageName)
    {
        $leads = $this->takePendingLeads();
        if ($this->contactMessageWasSent($pageName)) {
            array_unshift($leads, ['source' => 'contact_form', 'location' => '', 'id' => bin2hex(random_bytes(6))]);
        }

        return $leads;
    }

    private function contactMessageWasSent($pageName)
    {
        $controller = $this->context->controller;

        return $pageName === 'contact'
            && $this->requestIsPost()
            && Tools::isSubmit('submitMessage')
            && !empty($controller->success);
    }

    /** view_item_list payload from the controller's `listing` Smarty variable. */
    private function buildGa4List($pageName, $idLang)
    {
        $listing  = $this->context->smarty->getTemplateVars('listing');
        $products = self::ga4Val($listing, 'products');
        if (empty($products)) {
            return null;
        }

        $id   = str_replace('-', '_', $pageName);
        $name = trim((string) self::ga4Val($listing, 'label', ''));

        // Category / brand / supplier lists: id suffix + entity name as the list name.
        if (in_array($pageName, ['category', 'manufacturer', 'supplier'], true)) {
            $entity = $this->context->smarty->getTemplateVars($pageName);
            $entityId = (int) self::ga4Val($entity, 'id', 0);
            if ($entityId > 0) {
                $id .= '_' . $entityId;
            }
            $entityName = trim((string) self::ga4Val($entity, 'name', ''));
            if ($entityName !== '') {
                $name = $entityName;
            }
        }

        $items = [];
        $index = 0;
        foreach ($products as $p) {
            $item = $this->buildGa4Item(self::ga4FieldsFromPresented($p, 1), $idLang);
            $item['index']          = ++$index;
            $item['item_list_id']   = $id;
            $item['item_list_name'] = $name;
            $items[] = $item;
        }

        return ['id' => $id, 'name' => $name, 'items' => $items];
    }

    /** Search query as typed, personal data redacted: trimmed, at most 100 characters. */
    private function getGa4SearchTerm()
    {
        $q = Tools::getValue('s', Tools::getValue('search_query', ''));
        if (!is_string($q)) {
            return '';
        }

        return Tools::substr(trim(self::redactPersonalData($q)), 0, 100);
    }

    /**
     * Visitors paste e-mail addresses and phone numbers into the search box:
     * any token holding "@" and any run of six or more digits (with the usual
     * separators) becomes [redacted] before it reaches analytics.
     */
    /**
     * Fullwidth "＠" and "１２３" fold to "@" and "123" (Unicode NFKC) so the
     * redaction rules see them. Without the intl extension the text is kept as is.
     */
    private static function foldCompatibilityCharacters($text)
    {
        if (!class_exists('Normalizer')) {
            return $text;
        }
        $folded = Normalizer::normalize($text, Normalizer::FORM_KC);

        return $folded === false ? $text : $folded;
    }

    private static function redactPersonalData($text)
    {
        $decoded = self::foldCompatibilityCharacters(html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
        $withoutEmails = preg_replace('/\S*@\S*/u', self::REDACTED, $decoded);
        if ($withoutEmails === null) {
            return self::REDACTED;
        }
        $withoutNumbers = preg_replace('/\d(?:[\s.\-\/()+]*\d){5,}/u', self::REDACTED, $withoutEmails);

        return $withoutNumbers === null ? self::REDACTED : $withoutNumbers;
    }

    /** Applied voucher codes, redacted and cut to 64 characters, comma-separated; a rule without a code adds nothing (a name is free text). */
    private function getCartCouponString()
    {
        $cart = $this->context->cart;
        if (!Validate::isLoadedObject($cart)) {
            return '';
        }
        $codes = [];
        foreach ((array) $cart->getCartRules() as $rule) {
            $code = trim((string) (!empty($rule['code']) ? $rule['code'] : ''));
            if ($code !== '') {
                $codes[] = mb_substr(self::redactPersonalData($code), 0, 64);
            }
        }

        return implode(',', array_unique($codes));
    }

    /**
     * add_shipping_info data once the core checkout marked the delivery step
     * complete. Read from the cart's persisted checkout session (written
     * before the page renders), so no theme markup is involved. Step keys are
     * derived from class names at runtime — match any "delivery" step.
     */
    private function getCompletedShipping($idLang)
    {
        $cart = $this->context->cart;
        if (!Validate::isLoadedObject($cart) || !(int) $cart->id_carrier) {
            return null;
        }

        $raw = Db::getInstance()->getValue(
            'SELECT `checkout_session_data` FROM `' . _DB_PREFIX_ . 'cart` WHERE `id_cart` = ' . (int) $cart->id
        );
        $session = $raw ? json_decode($raw, true) : null;
        if (!is_array($session)) {
            return null;
        }

        $complete = false;
        foreach ($session as $key => $step) {
            if (is_array($step) && strpos((string) $key, 'delivery') !== false && !empty($step['step_is_complete'])) {
                $complete = true;
                break;
            }
        }
        if (!$complete) {
            return null;
        }

        $carrier = new Carrier((int) $cart->id_carrier, (int) $idLang);
        if (!Validate::isLoadedObject($carrier)) {
            return null;
        }
        // PrestaShop stores "0" as the carrier name of the shop's own pickup carrier.
        $tier = trim((string) $carrier->name);
        if ($tier === '' || $tier === '0') {
            $tier = (string) Configuration::get('PS_SHOP_NAME');
        }

        return ['tier' => $tier, 'key' => (int) $cart->id . '_' . (int) $carrier->id];
    }

    /* ============================================================== */
    /*  GA4 account events — login / sign_up (no personal data)        */
    /* ============================================================== */

    /**
     * The login/registration request redirects, so the event is handed to the
     * next rendered storefront page through the PrestaShop context cookie.
     * Only the event name is stored — never customer data.
     */
    private function setPendingUserEvent($name)
    {
        $cookie = $this->context->cookie;
        if (!$cookie) {
            return;
        }
        $key = self::GA4_PENDING_COOKIE;
        $cookie->$key = $name;
        if (!headers_sent()) {
            $cookie->write();
        }
    }

    /** Take (and clear) the pending account event for this page. */
    private function takePendingUserEvent()
    {
        $cookie = $this->context->cookie;
        $key    = self::GA4_PENDING_COOKIE;
        if (!$cookie || !isset($cookie->$key)) {
            return null;
        }
        $name = (string) $cookie->$key;
        unset($cookie->$key);
        // Footer hooks render before output is flushed, so headers are still
        // writable; scm_ecommerce.js also de-dupes on the random id.
        if (!headers_sent()) {
            $cookie->write();
        }
        if ($name !== 'login' && $name !== 'sign_up') {
            return null;
        }

        return ['name' => $name, 'method' => 'PrestaShop', 'id' => bin2hex(random_bytes(6))];
    }

    /** Whitelisted lead tokens held by the cookie (unknown values are dropped). */
    private function readLeadTokens()
    {
        $cookie = $this->context->cookie;
        $key    = self::GA4_LEAD_COOKIE;
        if (!$cookie || !isset($cookie->$key)) {
            return [];
        }

        $tokens = array_filter(explode(',', (string) $cookie->$key), function ($token) {
            return isset(self::$GA4_LEAD_TOKENS[$token]);
        });

        return array_values(array_unique($tokens));
    }

    private function writeLeadTokens(array $tokens)
    {
        $cookie = $this->context->cookie;
        if (!$cookie) {
            return;
        }
        $key = self::GA4_LEAD_COOKIE;
        if ($tokens) {
            $cookie->$key = implode(',', $tokens);
        } else {
            unset($cookie->$key);
        }
        if (!headers_sent()) {
            $cookie->write();
        }
    }

    private function addPendingLead($token)
    {
        $tokens   = $this->readLeadTokens();
        $tokens[] = $token;
        $this->writeLeadTokens(array_values(array_unique($tokens)));
    }

    /**
     * Take (and clear) the pending newsletter leads, one per token.
     */
    private function takePendingLeads()
    {
        $tokens = $this->readLeadTokens();
        if (!$tokens) {
            return [];
        }
        $this->writeLeadTokens([]);

        $leads = [];
        foreach ($tokens as $token) {
            list($source, $location) = self::$GA4_LEAD_TOKENS[$token];
            $leads[] = ['source' => $source, 'location' => $location, 'id' => bin2hex(random_bytes(6))];
        }

        return $leads;
    }

    /** New newsletter subscription confirmed by ps_emailsubscription (no error, subscribe action). */
    public function hookActionNewsletterRegistrationAfter($params)
    {
        if (!isset($params['action']) || !is_scalar($params['action'])
            || (string) $params['action'] !== self::NEWSLETTER_SUBSCRIBE_ACTION
            || !empty($params['error'])) {
            return;
        }

        // The AJAX footer form reaches the hook with hookName null; the form
        // still posts its hook name. It only feeds a whitelisted token choice.
        $hookName = isset($params['hookName']) && is_scalar($params['hookName'])
            ? (string) $params['hookName']
            : (string) Tools::getValue('blockHookName', '');
        $this->addPendingLead(stripos($hookName, 'Footer') !== false ? 'newsletter:footer' : 'newsletter:other');
    }

    /** Customer account created (registration, or password set at checkout). */
    public function hookActionCustomerAccountAdd($params)
    {
        $customer = isset($params['newCustomer']) ? $params['newCustomer'] : null;
        if (!$customer || !Validate::isLoadedObject($customer) || (int) $customer->is_guest) {
            return;
        }
        // sign_up wins over a login reported in the same request.
        $this->setPendingUserEvent('sign_up');
        if ($customer->newsletter) {
            $this->addPendingLead('newsletter:registration');
        }
    }

    /** Successful customer login. */
    public function hookActionAuthentication($params)
    {
        $key = self::GA4_PENDING_COOKIE;
        if (isset($this->context->cookie->$key) && (string) $this->context->cookie->$key === 'sign_up') {
            return;
        }
        $this->setPendingUserEvent('login');
    }

    /**
     * GA4 purchase — emitted with real order data (only reliable source for
     * transaction_id / value / tax / shipping / coupon / items).
     */
    public function hookDisplayOrderConfirmation($params)
    {
        $order = null;
        if (isset($params['order']) && Validate::isLoadedObject($params['order'])) {
            $order = $params['order'];
        } elseif (isset($params['objOrder']) && Validate::isLoadedObject($params['objOrder'])) {
            $order = $params['objOrder'];
        }
        if (!$order) {
            return '';
        }

        $purchase = $this->claimPurchase($order);
        $paymentWait = $this->renderPaymentWait($order);
        if ($purchase === null) {
            return $paymentWait;
        }

        $this->context->smarty->assign('scm_purchase', $this->jsonForScript($purchase));

        return $paymentWait . $this->display(__FILE__, 'views/templates/hook/ecommerce_purchase.tpl');
    }

    /**
     * The payment-complete waiter does not depend on the purchase claim: it is shown on every
     * view of a recorded order, and the status endpoint decides what is still to be reported.
     */
    private function renderPaymentWait(Order $order)
    {
        if (!$this->sendsPaymentCompleteConversion() || ScmPurchaseEmission::window((string) $order->date_add, $this->emissionStart(), date(self::DATE_TIME_FORMAT)) !== ScmPurchaseEmission::OK) {
            return '';
        }

        try {
            if ($this->purchaseLedger()->find((int) $order->id) === null) {
                return '';
            }
            $token = $this->paymentStatusToken()->issue((int) $order->id);
        } catch (Throwable $e) {
            PrestaShopLogger::addLog('scm_cookieconsent: payment status token unavailable (' . get_class($e) . ')', 3);

            return '';
        }

        $this->context->smarty->assign([
            'scm_payment_status_url'   => $this->context->link->getModuleLink($this->name, 'paymentstatus'),
            'scm_payment_status_token' => $token,
            'scm_module_dir'           => $this->_path,
            'scm_module_version'       => $this->version,
        ]);

        return $this->display(__FILE__, 'views/templates/hook/ads_payment_wait.tpl');
    }

    /** The module is the Ads sender for the paid label: the same rule as the checkout conversion. */
    public function sendsPaymentCompleteConversion()
    {
        return (int) Configuration::get(self::CONFIG_PREFIX . 'GCM_ENABLED') === 1
            && trim((string) Configuration::get(self::CONFIG_PREFIX . 'ADS_ID')) !== ''
            && trim((string) Configuration::get(self::CONFIG_PREFIX . 'ADS_PAID_LABEL')) !== ''
            && (trim((string) Configuration::get(self::CONFIG_PREFIX . 'GTM_ID')) === ''
                || (int) Configuration::get(self::CONFIG_PREFIX . 'ADS_FORCE_DIRECT') === 1);
    }

    /** Composition root for the status endpoint: the front controller asks the module for its collaborators. */
    public function paymentStatusToken()
    {
        return new ScmPaymentStatusToken((string) Configuration::get(self::PAYMENT_STATUS_SECRET_KEY), 'time');
    }

    public static function newPaymentStatusSecret()
    {
        return bin2hex(random_bytes(self::PAYMENT_STATUS_SECRET_BYTES));
    }

    /** For the upgrade script, next to newPaymentStatusSecret(). */
    public static function newConsentIdSecret()
    {
        return ScmConsentIdSigner::newSecret();
    }

    /**
     * Records the view, applies the emission start and state gate, and claims the order once.
     * Returns the purchase payload only for the single request that wins the claim.
     * A database failure fails closed (nothing is sent) instead of breaking the confirmation page.
     *
     * @return array|null
     */
    private function claimPurchase(Order $order)
    {
        $now      = date(self::DATE_TIME_FORMAT);
        $dateAdd  = (string) $order->date_add;
        $emitFrom = $this->emissionStart();
        // Outside the window no ledger row is written at all: the order never started emitting, or its row is already purged.
        if (ScmPurchaseEmission::window($dateAdd, $emitFrom, $now) !== ScmPurchaseEmission::OK) {
            return null;
        }

        try {
            $ledger = $this->purchaseLedger();
            if (!$ledger->recordView((int) $order->id, (string) $order->reference, (int) $order->current_state, $now)) {
                PrestaShopLogger::addLog('scm_cookieconsent: purchase ledger view not recorded', 3);

                return null;
            }

            if (!ScmPurchaseEmission::allows($dateAdd, $emitFrom, $now, $this->purchaseStateGate(), (int) $order->current_state)) {
                return null;
            }

            $basis    = $this->configuredValueBasis();
            $purchase = $this->buildPurchasePayload($order, $basis);
            $claimed  = $ledger->claim((int) $order->id, (int) $order->current_state, $basis, $purchase['value'], $now);

            return $claimed ? $purchase : null;
        } catch (Throwable $e) {
            PrestaShopLogger::addLog('scm_cookieconsent: purchase ledger failed (' . get_class($e) . ')', 3);

            return null;
        }
    }

    public function purchaseStateGate()
    {
        return new ScmPurchaseStateGate(ScmPurchaseStateGate::parse(Configuration::get(self::PURCHASE_BLOCKED_STATES_KEY)));
    }

    /** The configured emission start; ScmPurchaseEmission fails closed on a missing or malformed value. */
    public function emissionStart()
    {
        return (string) Configuration::get(self::EMIT_FROM_KEY);
    }

    /**
     * Official GDPR module (psgdpr, CustomerService::deleteCustomerDataFromModules): Hook::exec('actionDeleteGDPRCustomer',
     * [$data], $idModule) with $data a customer id as a string, ['email' => ...] or ['phone' => ...], so $params[0].
     * The module holds no personal data of its own, only the ledger rows of the customer's orders; the answer is a JSON
     * string, true or an error text, as the GDPR module expects.
     */
    public function hookActionDeleteGDPRCustomer($params)
    {
        try {
            $request     = is_array($params) && array_key_exists(0, $params) ? $params[0] : null;
            $customerIds = $this->customerIdsOfGdprRequest($request);
            if ($customerIds === null) {
                PrestaShopLogger::addLog('scm_cookieconsent: GDPR deletion request not recognised', 3);

                return json_encode($this->l('Nie udało się usunąć danych zamówień z modułu SCM Cookie Consent.'));
            }
            if ($this->purchaseLedger()->deleteForOrders($this->orderIdsOfCustomers($customerIds))) {
                return json_encode(true);
            }
        } catch (Throwable $e) {
            PrestaShopLogger::addLog('scm_cookieconsent: GDPR deletion failed (' . get_class($e) . ')', 3);

            return json_encode($this->l('Nie udało się usunąć danych zamówień z modułu SCM Cookie Consent.'));
        }
        PrestaShopLogger::addLog('scm_cookieconsent: GDPR deletion failed', 3);

        return json_encode($this->l('Nie udało się usunąć danych zamówień z modułu SCM Cookie Consent.'));
    }

    /** Core ObjectModel hook: also fires when a customer is deleted without the GDPR module. */
    public function hookActionObjectCustomerDeleteAfter($params)
    {
        $customer = is_array($params) && isset($params['object']) ? $params['object'] : null;
        $customerId = $customer instanceof Customer ? (int) $customer->id : 0;
        if ($customerId < 1) {
            return;
        }

        try {
            if (!$this->purchaseLedger()->deleteForOrders($this->orderIdsOfCustomers([$customerId]))) {
                PrestaShopLogger::addLog('scm_cookieconsent: ledger rows of a deleted customer not removed', 3);
            }
        } catch (Throwable $e) {
            PrestaShopLogger::addLog('scm_cookieconsent: ledger deletion for a deleted customer failed (' . get_class($e) . ')', 3);
        }
    }

    /**
     * @return int[]|null ids of the customers (guest accounts included) a GDPR deletion request names: a customer id string
     *                    or ['email' => ...]. A phone request names no order (the module stores no phone number), so it
     *                    names no customer ([]). Null for anything else: the caller must not report success for it.
     */
    private function customerIdsOfGdprRequest($request)
    {
        if (is_array($request) && isset($request['email']) && is_string($request['email'])) {
            $email = trim($request['email']);

            return Validate::isEmail($email) ? $this->customerIdsWithEmail($email) : null;
        }
        if (is_array($request) && array_key_exists('phone', $request)) {
            return [];
        }
        if (is_string($request) && ctype_digit($request) && (int) $request > 0) {
            return [(int) $request];
        }

        return null;
    }

    private function customerIdsWithEmail($email)
    {
        if (!Validate::isEmail($email)) {
            return [];
        }

        return array_map('intval', array_column((array) Customer::getCustomersByEmail($email), 'id_customer'));
    }

    /** @return int[] */
    private function orderIdsOfCustomers(array $customerIds)
    {
        $customerIds = array_filter(array_map('intval', $customerIds), function ($id) {
            return $id > 0;
        });
        if ($customerIds === []) {
            return [];
        }
        $rows = (array) Db::getInstance()->executeS(
            'SELECT `id_order` FROM `' . _DB_PREFIX_ . 'orders` WHERE `id_customer` IN (' . implode(',', array_map('intval', $customerIds)) . ')'
        );

        return array_map('intval', array_column($rows, 'id_order'));
    }

    public function purchaseLedger()
    {
        return new ScmPurchaseLedger(new ScmPrestaShopSqlExecutor(), _DB_PREFIX_ . self::TABLE_PURCHASE);
    }

    /** A missing or damaged setting keeps the 2.3.0 behaviour (gross), so no conversion is lost to a bad value. */
    public function configuredValueBasis()
    {
        $basis = (string) Configuration::get(self::VALUE_BASIS_KEY);

        return ScmPurchaseLedger::isBasis($basis) ? $basis : ScmPurchaseLedger::BASIS_GROSS_TOTAL;
    }

    /** @return array{value: float, tax: float, shipping: float} */
    public function purchaseValueOf(Order $order, $basis)
    {
        return ScmPurchaseValue::fromTotals([
            ScmPurchaseValue::KEY_PRODUCTS_EXCL      => (float) $order->total_products,
            ScmPurchaseValue::KEY_DISCOUNTS_EXCL     => (float) $order->total_discounts_tax_excl,
            ScmPurchaseValue::KEY_SHIPPING_EXCL      => (float) $order->total_shipping_tax_excl,
            ScmPurchaseValue::KEY_SHIPPING_INCL      => (float) $order->total_shipping_tax_incl,
            ScmPurchaseValue::KEY_PAID_INCL          => (float) $order->total_paid_tax_incl,
            ScmPurchaseValue::KEY_PAID_EXCL          => (float) $order->total_paid_tax_excl,
            ScmPurchaseValue::KEY_FREE_SHIPPING_RULE => self::anyRuleGivesFreeShipping((array) $order->getCartRules()),
        ], $basis);
    }

    /** @param array[] $cartRuleRows rows of Order::getCartRules() or Cart::getCartRules() */
    private static function anyRuleGivesFreeShipping(array $cartRuleRows)
    {
        foreach ($cartRuleRows as $row) {
            if (!empty($row['free_shipping'])) {
                return true;
            }
        }

        return false;
    }

    /** Unit price of an order line: excluding tax under the net basis, as stored (including tax) under the gross basis. */
    private static function orderLinePrice(array $line, $basis)
    {
        if ($basis === ScmPurchaseLedger::BASIS_NET_PRODUCTS) {
            return round((float) (isset($line['unit_price_tax_excl']) ? $line['unit_price_tax_excl'] : (isset($line['product_price']) ? $line['product_price'] : 0)), ScmPurchaseValue::DECIMALS);
        }
        if (isset($line['unit_price_tax_incl'])) { return (float) $line['unit_price_tax_incl']; }
        if (isset($line['product_price_wt'])) { return (float) $line['product_price_wt']; }
        if (isset($line['product_price'])) { return (float) $line['product_price']; }

        return 0.0;
    }

    /** GA4 purchase payload of a loaded order. */
    private function buildPurchasePayload(Order $order, $basis)
    {
        $currency = new Currency((int) $order->id_currency);
        $idLang   = (int) $this->context->language->id;

        $items = [];
        foreach ((array) $order->getProducts() as $p) {
            $idProduct = (int) (isset($p['product_id']) ? $p['product_id'] : (isset($p['id_product']) ? $p['id_product'] : 0));

            $price = self::orderLinePrice($p, $basis);

            // Price before the catalog reduction, when the order line had one.
            $regular = null;
            $reductionKey = $basis === ScmPurchaseLedger::BASIS_NET_PRODUCTS ? 'reduction_amount_tax_excl' : 'reduction_amount_tax_incl';
            if (!empty($p[$reductionKey]) && (float) $p[$reductionKey] > 0) {
                $regular = $price + (float) $p[$reductionKey];
            } elseif (!empty($p['reduction_percent']) && (float) $p['reduction_percent'] > 0 && (float) $p['reduction_percent'] < 100) {
                $regular = $price / (1 - (float) $p['reduction_percent'] / 100);
            }

            // order_detail.product_name already contains the variant text —
            // report the base product name like every other event does.
            if (!isset($this->ga4Cache['name'][$idProduct])) {
                $base = $idProduct > 0 ? Product::getProductName($idProduct, null, $idLang) : '';
                $this->ga4Cache['name'][$idProduct] = $base ? (string) $base : '';
            }
            $name = $this->ga4Cache['name'][$idProduct] !== ''
                ? $this->ga4Cache['name'][$idProduct]
                : (string) (isset($p['product_name']) ? $p['product_name'] : '');

            $items[] = $this->buildGa4Item([
                'id_product'           => $idProduct,
                'id_product_attribute' => (int) (isset($p['product_attribute_id']) ? $p['product_attribute_id'] : 0),
                'name'                 => $name,
                'price'                => $price,
                'regular_price'        => $regular,
                'quantity'             => (int) (isset($p['product_quantity']) ? $p['product_quantity'] : 1),
                'id_manufacturer'      => isset($p['id_manufacturer']) ? (int) $p['id_manufacturer'] : 0,
                'id_category'          => isset($p['id_category_default']) ? (int) $p['id_category_default'] : 0,
            ], $idLang);
        }

        $amounts  = $this->purchaseValueOf($order, $basis);
        $purchase = [
            'transaction_id' => (string) $order->reference,
            'value'          => $amounts['value'],
            'tax'            => $amounts['tax'],
            'shipping'       => $amounts['shipping'],
            'currency'       => $currency->iso_code,
        ];
        $coupon = $this->getOrderCouponString($order);
        if ($coupon !== '') {
            $purchase['coupon'] = $coupon;
        }
        $purchase['items'] = $items;

        return $purchase;
    }

    /** Voucher codes used by the order, redacted and cut to 64 characters; the name stored on the order is never sent. */
    private function getOrderCouponString(Order $order)
    {
        $codes = [];
        foreach ((array) $order->getCartRules() as $row) {
            $code = '';
            if (!empty($row['id_cart_rule'])) {
                $rule = new CartRule((int) $row['id_cart_rule']);
                if (Validate::isLoadedObject($rule)) {
                    $code = trim((string) $rule->code);
                }
            }
            if ($code !== '') {
                $codes[] = mb_substr(self::redactPersonalData($code), 0, 64);
            }
        }

        return implode(',', array_unique($codes));
    }
}
