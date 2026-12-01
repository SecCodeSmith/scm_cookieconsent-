## ADDED Requirements

### Requirement: The settings screen shows the consent ID
Once a visitor has a consent ID, the settings screen SHALL show it as "Identyfikator zgody: <ID>" with a short note that the visitor can quote it when asking about their consent. Before the first saved choice no ID SHALL be shown.

#### Scenario: Returning visitor opens settings
- **WHEN** a visitor who saved a choice opens the settings screen from the footer link
- **THEN** the consent ID stored with the choice is shown on the settings screen

#### Scenario: First visit
- **WHEN** a visitor without a stored choice opens the settings screen
- **THEN** no consent ID is shown

### Requirement: Saving a choice never waits for the record
Saving a choice SHALL apply the consent on the page immediately, whether or not sending the record succeeds. A failed or refused record SHALL NOT show an error to the visitor, change the choice, or block the banner from closing.

#### Scenario: Record endpoint unavailable
- **WHEN** the record request fails with a network error or HTTP 429
- **THEN** the banner closes, the choice is stored in the browser and applied, and no error is shown
