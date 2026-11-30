## ADDED Requirements

### Requirement: Module admin actions accept the running version's back-office token
Every module admin save and consent-records action SHALL accept the back-office token that PrestaShop printed into the module page, on PrestaShop 1.7, 8.x and 9.x. On 9.x the token SHALL be validated through PrestaShop's `UserTokenManager`; on 1.7 and 8.x it SHALL be compared with `Tools::getAdminTokenLite('AdminModules')` using a constant-time comparison.

#### Scenario: Konwersje save on PrestaShop 9
- **GIVEN** a PrestaShop 9.1.5 shop with the module installed and an employee on the module page
- **WHEN** the employee changes the value basis and saves the Konwersje tab
- **THEN** the confirmation is shown and the new value is stored

#### Scenario: Consent Mode save on PrestaShop 9
- **GIVEN** the same shop
- **WHEN** the employee saves the Consent Mode tab
- **THEN** the confirmation is shown and the values are stored

#### Scenario: Consent-records action on PrestaShop 9
- **GIVEN** the same shop
- **WHEN** the employee runs the counts form on the records tab
- **THEN** the counts are shown, not the token error

#### Scenario: Saves on PrestaShop 8.1
- **GIVEN** a PrestaShop 8.1.7 shop
- **WHEN** the employee saves the Konwersje and Consent Mode tabs
- **THEN** both saves succeed as in 2.4.0

### Requirement: Wrong tokens are still rejected
A save or records action with a missing, empty, non-string, altered or another employee's token SHALL be rejected with the token error and SHALL change nothing, on every supported version.

#### Scenario: Altered token on PrestaShop 9
- **GIVEN** a PrestaShop 9.1.5 shop
- **WHEN** a POST to the Konwersje save carries a token with one character changed
- **THEN** the token error is shown and the stored value basis is unchanged

#### Scenario: Missing token on PrestaShop 8.1
- **GIVEN** a PrestaShop 8.1.7 shop
- **WHEN** a POST to the Consent Mode save carries no token
- **THEN** the token error is shown and nothing is stored

#### Scenario: Records field differs from the page token on PrestaShop 9
- **GIVEN** a PrestaShop 9.1.5 shop
- **WHEN** the counts form posts a valid page token in the URL but a different value in `scm_records_token`
- **THEN** the token error is shown

### Requirement: Module state changes require POST and a valid token
Every module admin action that changes stored data (settings, texts, appearance, integrations, Consent Mode, conversions, categories add, edit, delete and active toggle, reseed of defaults, bulk enable and disable, consent-records retention and delete) SHALL run only for a POST request whose `token` is accepted by the module's token check. A GET request or a POST with a wrong or missing token SHALL change nothing and SHALL show the token error.

#### Scenario: Link with a wrong token on PrestaShop 9
- **GIVEN** an employee logged in to a PrestaShop 9.1.5 back office
- **WHEN** the employee opens `…&configure=scm_cookieconsent&token=<wrong>&submitScmIntegrations=1&SCM_COOKIE_GTM_ID=GTM-XXXX`
- **THEN** the token error is shown and the stored GTM id is unchanged

#### Scenario: Category delete link replaced by a form
- **GIVEN** the categories tab on PrestaShop 9.1.5 and on 8.1.7
- **WHEN** the employee deletes, toggles, reseeds or bulk-switches categories with the buttons on the page
- **THEN** each action works as before through a POST with the page token

#### Scenario: GET with a valid token does not change data
- **GIVEN** a valid page token
- **WHEN** a GET request carries `scm_delete_category=<id>` or `submitScmSettings=1`
- **THEN** nothing is changed
