## ADDED Requirements

### Requirement: Every saved choice is recorded
When a visitor saves a consent choice (accept all, reject optional, save selection, or a later change from the footer), the shop SHALL store one record holding:
- the visitor's consent ID;
- the server time;
- the action;
- each category key with granted or denied;
- the banner version the visitor saw.

The record SHALL NOT hold an IP address, user agent, customer ID, e-mail or any other personal data.

#### Scenario: First choice
- **WHEN** a visitor without a consent ID clicks "Odrzuć opcjonalne"
- **THEN** a new random consent ID is issued, stored in the visitor's consent store, and one record `reject_optional` with every optional category denied is stored under it

#### Scenario: Later change
- **WHEN** the same visitor later grants analytics from the footer link
- **THEN** a second record `save_selection` is stored under the same consent ID, and the first record is unchanged

#### Scenario: No personal data
- **WHEN** any record is stored
- **THEN** the stored row holds no IP address, user agent, customer ID, e-mail or URL

### Requirement: Banner version fingerprint
Each record SHALL carry a banner version: a fingerprint computed by the shop from the category keys and the banner and category texts in the visitor's language. Any edit of those texts or categories SHALL change the fingerprint, and the admin SHALL be able to see which texts belong to a fingerprint.

#### Scenario: Text edited
- **WHEN** the merchant edits the analytics category description and a visitor then saves a choice
- **THEN** the new record carries a fingerprint different from the records before the edit, and the admin can view the texts of both fingerprints

### Requirement: Consent record endpoint limits
The record endpoint SHALL:
- accept only POST requests from the shop's own origin;
- accept only a body of known fields with whitelisted values, at most 2 KB;
- reject anything else with a generic error and store nothing.

It SHALL accept at most 10 records per client per minute and at most 600 records per minute in total. Requests above a limit SHALL be refused without storing.

#### Scenario: Foreign origin
- **WHEN** a request arrives with an `Origin` header of another site
- **THEN** it is rejected with HTTP 403 and nothing is stored

#### Scenario: Unknown category or action
- **WHEN** the body names a category key or action that does not exist
- **THEN** it is rejected with HTTP 400 and nothing is stored

#### Scenario: Flood from one client
- **WHEN** one client posts 11 valid records within a minute
- **THEN** the 11th is refused with HTTP 429 and not stored

#### Scenario: Wrong method
- **WHEN** the endpoint is requested with GET
- **THEN** it answers HTTP 405 and nothing is stored

### Requirement: Retention and purge
Records SHALL be kept for a configurable number of months: 24 by default, at least 13 and at most 72. Older records SHALL be deleted automatically, at most once an hour, during normal shop traffic.

#### Scenario: Old record purged
- **WHEN** a record is older than the retention period and a storefront request runs the purge
- **THEN** the record is deleted and newer records are kept

#### Scenario: Retention out of range
- **WHEN** the merchant saves a retention of 6 months
- **THEN** the save is refused with a message giving the allowed range

### Requirement: Admin consent register
The admin SHALL offer a "Rejestr zgód" tab, open only to employees with configure rights on the module and a valid admin token, where the merchant can:
- find the records of one consent ID;
- export the records of a date range of at most 366 days as CSV;
- delete all records of one consent ID with a POST action.

CSV cells SHALL be protected against formula injection, and the deletion SHALL be confirmed in the interface.

#### Scenario: Lookup by consent ID
- **WHEN** the merchant enters a visitor's consent ID
- **THEN** every record of that ID is listed with time, action, categories and banner version

#### Scenario: Export
- **WHEN** the merchant exports 2026-11-01 to 2026-11-30
- **THEN** a CSV with one row per record of that range is downloaded, and no cell starts with `=`, `+`, `-` or `@` unescaped

#### Scenario: Delete on request
- **WHEN** the merchant deletes the records of a consent ID with a POST and a valid token
- **THEN** those records are removed, and a GET with the same token removes nothing
