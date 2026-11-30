## MODIFIED Requirements

### Requirement: The choice is kept at most 365 days
The module SHALL keep the visitor's choice for at most 365 days. The Settings tab SHALL NOT accept a longer lifetime, and a longer value stored before this change SHALL be reduced to 365 on upgrade. After the lifetime ends the banner SHALL be shown again. A stored choice SHALL be valid only while it is younger than the configured lifetime (measured from its `__ts` timestamp, never more than 365 days) and has an explicit value for every current optional category. Both the banner script and the head bootstrap SHALL apply this rule, with the same result for the same stored value, and an invalid choice SHALL count as no choice everywhere (banner, Consent Mode, tag loading, Meta Pixel and Clarity).

#### Scenario: Value too long
- **WHEN** an administrator saves a lifetime of 400 days
- **THEN** the save is refused with a message that the maximum is 365 days

#### Scenario: Upgrade from a longer lifetime
- **WHEN** the module is upgraded on a shop whose lifetime was 730 days
- **THEN** the stored value becomes 365

#### Scenario: Returning visitor within a year
- **WHEN** a visitor who rejected optional cookies returns a week later on the same device
- **THEN** the banner is not shown and no optional request is made

#### Scenario: Expired choice
- **WHEN** a visitor's stored choice carries a `__ts` older than the configured lifetime and the visitor opens a page
- **THEN** the banner is shown, the Consent Mode `default` has every signal denied, no Consent Mode `update` is pushed from the stored value, and no Google, Meta or Clarity request is made

#### Scenario: Choice missing a category added later
- **WHEN** the stored choice has no value for an optional category that exists now
- **THEN** the banner is shown and the page behaves exactly as a first visit, in the banner and in the bootstrap

#### Scenario: Both scripts agree
- **WHEN** the shared fixture `tests/unit/fixtures/consent-validity-cases.js` is run through the banner script and through the bootstrap
- **THEN** each case yields the same valid/invalid verdict in both, including the edges (age exactly at the lifetime, a missing `__ts`, a non-parsable `__ts`, a lifetime above 365 capped to 365, a required category not listed in the stored value, a store that is not an object)

## ADDED Requirements

### Requirement: Tapping outside the banner does nothing
A tap or click on the banner overlay SHALL neither store a choice nor close the banner, on every viewport width. The close (X) button and the Escape key SHALL keep their behaviour: on the first screen of a first visit they close the banner and store a rejection of every optional category; with a stored choice they close it and keep the choice; on the settings screen Escape goes back to the first screen.

#### Scenario: Tap outside on a phone
- **WHEN** a first-time visitor on a 390 by 844 viewport taps the overlay above the bottom sheet
- **THEN** the banner stays open, no `scm_consent` cookie or localStorage value is written, no consent record is sent and the Consent Mode state is unchanged

#### Scenario: Click outside on a desktop
- **WHEN** a first-time visitor on a 1366 by 768 viewport clicks the overlay
- **THEN** the same holds as on the phone

#### Scenario: The X button still rejects on a first visit
- **WHEN** a first-time visitor clicks the X button
- **THEN** every optional category is stored as off, one consent record with action `reject_optional` is sent and the banner closes

#### Scenario: Escape still rejects on a first visit
- **WHEN** a first-time visitor presses Escape on the first screen
- **THEN** every optional category is stored as off and the banner closes

### Requirement: The advertising category states the cookie-free measurement
While the setting `SCM_COOKIE_GCM_COOKIELESS` is on, the description of every category that controls `ad_storage` SHALL end with the sentence "Odmowa nadal wysyła do Google pomiar bez plików cookie." The sentence SHALL be added when the banner is rendered (stored texts are not edited), SHALL be part of the banner fingerprint of consent records, and SHALL NOT appear while the setting is off.

#### Scenario: Setting on
- **WHEN** the setting is on and the banner is rendered
- **THEN** the advertising card shows its own text followed by the sentence, and the banner version of new consent records differs from the version with the setting off

#### Scenario: No category controls ad_storage
- **WHEN** the setting is on and the merchant's categories map `ad_storage` to none of them
- **THEN** the first optional category shows the sentence, and the banner fingerprint includes it

#### Scenario: Setting off
- **WHEN** the setting is off
- **THEN** the advertising card text is exactly the stored text and the banner version is the one the stored texts produce

### Requirement: The first banner screen states the cookie-free measurement
While the setting `SCM_COOKIE_GCM_COOKIELESS` is on, the intro paragraph of the first banner screen SHALL end with the sentence "Odmowa nadal wysyła do Google pomiar bez plików cookie.", added at render time and included in the banner fingerprint, so a visitor who rejects on the first screen has seen it. With the setting off the intro is exactly the stored text.

#### Scenario: Reject on the first screen with the setting on
- **WHEN** the setting is on and a first-time visitor sees the banner
- **THEN** the visible `#scm-banner-desc` paragraph contains the sentence before any button is pressed, and the record of a reject carries the banner version computed with that intro

#### Scenario: Setting off
- **WHEN** the setting is off
- **THEN** `#scm-banner-desc` shows the stored intro only and the banner version equals the one without the sentence

