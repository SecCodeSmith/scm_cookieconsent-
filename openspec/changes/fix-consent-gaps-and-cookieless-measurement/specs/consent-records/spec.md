## ADDED Requirements

### Requirement: A record says whether the choice was made on the landing page
Every consent record SHALL carry `choice_page`, `landing` or `later`, derived in the banner from `document.referrer`, validated by the endpoint as a two-value whitelist and stored in a nullable column. It SHALL add no personal data.

#### Scenario: Rule
- **WHEN** the banner builds a record
- **THEN** `later` is sent when `document.referrer` is non-empty and has the same origin as the page, and `landing` otherwise (empty or foreign referrer)

#### Scenario: Choice on the landing page
- **WHEN** a visitor arrives from an advertisement (foreign referrer) and clicks "Odrzuć opcjonalne" on the first page
- **THEN** the body carries `choice_page: "landing"` and the stored row has `landing`

#### Scenario: Choice on a later page
- **WHEN** a visitor clicks through two internal pages (same-origin referrer) and then clicks "Akceptuję wszystkie"
- **THEN** the body carries `choice_page: "later"`

#### Scenario: Empty referrer
- **WHEN** the referrer is empty (typed address, stripped referrer)
- **THEN** the body carries `choice_page: "landing"`

#### Scenario: Unknown value
- **WHEN** a request sends `choice_page: "other"`, `""`, `1`, `null` or an array
- **THEN** the endpoint answers 400 and stores nothing

#### Scenario: Older script
- **WHEN** a request has no `choice_page`
- **THEN** it is accepted and stored with an unknown page

#### Scenario: No referrer is stored
- **WHEN** a record is stored
- **THEN** no referrer string, address or user agent is stored

### Requirement: The register shows counts per action and landing
The *Rejestr zgód* tab SHALL show, for a date range chosen with the existing range validation (end not before start, at most 366 days; default the last 30 days), a table of record counts per action (`accept_all`, `reject_optional`, `save_selection`) and per page (`landing`, `later`, unknown). Counts SHALL be computed by the database and the tab SHALL show no individual record in this table.

#### Scenario: Counts
- **WHEN** the range holds 3 `reject_optional` on landing, 1 `reject_optional` later and 2 `accept_all` older rows without the field
- **THEN** the table shows reject: landing 3, later 1, unknown 0; accept: landing 0, later 0, unknown 2

#### Scenario: Counts are marked as indicative
- **WHEN** the counts table is shown
- **THEN** a note under it says the counts are indicative: records come from the browser, a visitor asked again is counted again, and an empty referrer counts as landing

#### Scenario: Invalid range
- **WHEN** the range ends before it starts or spans 400 days
- **THEN** the table is not shown and an error explains the limits

#### Scenario: Access
- **WHEN** an employee without configure rights, or a request with a wrong token, asks for the counts
- **THEN** no data is returned

#### Scenario: Output escaped
- **WHEN** the table is rendered
- **THEN** every value is escaped and the dates come from validated input only

### Requirement: The 2.4.0 schema step tolerates a concurrent run
When adding the `choice_page` column or the counts index fails, the 2.4.0 upgrade SHALL check again whether the column and the index exist and SHALL succeed when they do.

#### Scenario: Second process added the column first
- **WHEN** the `ALTER TABLE` fails because another upgrade run added `choice_page` a moment earlier
- **THEN** the upgrade re-checks, finds the column and the index, and returns success

#### Scenario: Covering index after install and upgrade
- **WHEN** the module is installed fresh, or upgraded from 2.3.0
- **THEN** the consent record table has the index `idx_counts (id_shop, recorded_at, action, choice_page)`
