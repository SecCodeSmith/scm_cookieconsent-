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
