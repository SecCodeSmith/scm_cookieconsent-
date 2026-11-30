<?php
/**
 * scm_cookieconsent — the PrestaShop 9.x back-office token check behind ScmAdminToken
 *
 * @author    SCM Jakub Berechowski (SecCodeSmith) <admin@seccodesmith.pl>
 * @copyright 2026 SCM Jakub Berechowski
 * @license   SecCodeSmith Commercial License v1.1
 */

final class ScmPrestaShop9TokenCheck
{
    /** @var object PrestaShopBundle\Security\Admin\UserTokenManager */
    private $userTokenManager;

    /** @var object Symfony RequestStack */
    private $requestStack;

    public function __construct($userTokenManager, $requestStack)
    {
        $this->userTokenManager = $userTokenManager;
        $this->requestStack = $requestStack;
    }

    /**
     * PrestaShop 9 redirects legacy URLs and adds a fresh, valid "_token" even when "token" was wrong, and
     * UserTokenManager::isTokenValid() accepts either, so "_token" is set aside to make it judge "token" alone.
     */
    public function __invoke($posted)
    {
        if (!is_string($posted) || $posted === '') {
            return false;
        }
        $request = $this->requestStack->getMainRequest();
        if ($request === null) {
            return false;
        }
        $requestToken = $request->get('token');
        if (!is_string($requestToken) || !hash_equals($requestToken, $posted)) {
            return false;
        }

        return $this->managerAcceptsWithoutCoreAddedToken($request);
    }

    private function managerAcceptsWithoutCoreAddedToken($request)
    {
        $hadCoreAddedToken = $request->query->has('_token');
        $coreAddedToken = $request->query->get('_token');
        $request->query->remove('_token');
        try {
            return (bool) $this->userTokenManager->isTokenValid();
        } finally {
            if ($hadCoreAddedToken) {
                $request->query->set('_token', $coreAddedToken);
            }
        }
    }
}
