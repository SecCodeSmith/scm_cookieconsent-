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

        return new self($legacyToken, new ScmPrestaShop9TokenCheck($manager, $requestStack));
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
            // Fails closed: with no container PrestaShop prints its fixed hash, which the legacy comparison checks; with a broken one its own token call throws.
            return null;
        }
    }
}
