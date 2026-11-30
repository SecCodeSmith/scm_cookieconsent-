<?php
/**
 * scm_cookieconsent — decides whether a posted value is the back-office token PrestaShop printed into the module page
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmAdminToken
{
    const USER_TOKEN_MANAGER = 'PrestaShopBundle\Security\Admin\UserTokenManager';
    const SYMFONY_CONTAINER = 'PrestaShop\PrestaShop\Adapter\SymfonyContainer';

    /** @var callable */
    private $legacyToken;

    /** @var callable|null */
    private $backOfficeCheck;

    /**
     * @param callable      $legacyToken     returns the PrestaShop 1.7/8.x token string
     * @param callable|null $backOfficeCheck answers for PrestaShop 9.x; null on older versions
     */
    public function __construct(callable $legacyToken, ?callable $backOfficeCheck)
    {
        $this->legacyToken = $legacyToken;
        $this->backOfficeCheck = $backOfficeCheck;
    }

    /** Picks the 9.x check when the platform offers the UserTokenManager, else the 1.7/8.x fixed token. */
    public static function forBackOffice()
    {
        $legacyToken = function () {
            return (string) Tools::getAdminTokenLite('AdminModules');
        };
        $container = self::symfonyContainer();
        if ($container === null) {
            return new self($legacyToken, null);
        }
        $manager = $container->get(self::USER_TOKEN_MANAGER);
        $requestStack = $container->get('request_stack');

        return new self($legacyToken, function ($posted) use ($manager, $requestStack) {
            return self::postedTokenIsTheValidatedRequestToken($manager, $requestStack->getMainRequest(), $posted);
        });
    }

    public function accepts($posted)
    {
        if (!is_string($posted) || $posted === '') {
            return false;
        }
        if ($this->backOfficeCheck !== null) {
            return (bool) call_user_func($this->backOfficeCheck, $posted);
        }

        return hash_equals((string) call_user_func($this->legacyToken), $posted);
    }

    /**
     * PrestaShop 9 redirects legacy URLs and adds a fresh, valid "_token" even when "token" was wrong, and
     * UserTokenManager::isTokenValid() accepts either, so "_token" is set aside to make it judge "token" alone.
     */
    private static function postedTokenIsTheValidatedRequestToken($manager, $request, $posted)
    {
        if ($request === null) {
            return false;
        }
        $requestToken = $request->get('token');
        if (!is_string($requestToken) || !hash_equals($requestToken, $posted)) {
            return false;
        }
        $coreAddedToken = $request->query->get('_token');
        $request->query->remove('_token');
        try {
            return (bool) $manager->isTokenValid();
        } finally {
            if ($coreAddedToken !== null) {
                $request->query->set('_token', $coreAddedToken);
            }
        }
    }

    private static function symfonyContainer()
    {
        if (!class_exists(self::USER_TOKEN_MANAGER) || !method_exists(self::USER_TOKEN_MANAGER, 'isTokenValid')) {
            return null;
        }
        try {
            $container = call_user_func(array(self::SYMFONY_CONTAINER, 'getInstance'));
            if ($container === null || !$container->has(self::USER_TOKEN_MANAGER) || !$container->has('request_stack')) {
                return null;
            }

            return $container;
        } catch (\Throwable $containerFailure) {
            // An unusable container leaves PrestaShop printing its fixed hash token too, so the legacy comparison stays consistent.
            return null;
        }
    }
}
