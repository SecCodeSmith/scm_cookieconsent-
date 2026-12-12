## ADDED Requirements

### Requirement: Consent ids are issued and signed by the server
The endpoint SHALL answer `{"status":"ok","consent_id":"<32 hex>.<32 hex>"}`; the second part is an HMAC-SHA256 tag of the first under a configuration secret, compared with `hash_equals`. A valid signed id SHALL be kept; a legacy 32-hex id only when the register already holds a row for it, answered in signed form. Any other id (absent, malformed, wrong tag, legacy without a row) SHALL be replaced by a new random id. The register SHALL keep storing the 32-hex part.

#### Scenario: First record
- **WHEN** a record arrives without `consent_id`
- **THEN** the answer carries a valid signed id and one row with its 32-hex part is stored

#### Scenario: Wrong tag
- **GIVEN** an id whose tag was computed with another secret
- **WHEN** it is sent
- **THEN** the row is stored under a new id, not under the sent one

#### Scenario: Invented legacy id
- **WHEN** a request sends a well-formed 32-hex id that has no row
- **THEN** that id is not stored and a new signed id is answered

#### Scenario: Existing legacy cookie
- **GIVEN** the register holds a row for legacy id A
- **WHEN** the banner sends A
- **THEN** the row is stored under A and the answer is A with its tag

### Requirement: Limits protect real visitors from anonymous floods
A record for a valid signed id SHALL be subject only to the per-client limit. Any other record SHALL also be subject to the global limit and, when it creates a new id, to a daily budget of new ids (constant `ScmNewIdBudget::DAILY_LIMIT`, 20000); a refusal SHALL be HTTP 429 with a generic body and nothing stored. An identical record (same id, action, granted set and banner version) within 600 seconds SHALL NOT be stored again and SHALL be answered as a success.

#### Scenario: Global bucket full
- **GIVEN** the global bucket of the current minute is exhausted
- **WHEN** a record with a valid signed id arrives
- **THEN** it is stored (HTTP 200)

#### Scenario: Global bucket full, new visitor
- **GIVEN** the same state
- **WHEN** a record without an id arrives
- **THEN** the answer is 429 and no row is stored

#### Scenario: Daily budget spent
- **GIVEN** the day's budget of new ids is spent
- **WHEN** a record without an id arrives
- **THEN** the answer is 429 with `Retry-After` and no row is stored, while a record for a signed id still succeeds

#### Scenario: Duplicate
- **GIVEN** a stored record for a signed id
- **WHEN** an identical record arrives 5 minutes later
- **THEN** the answer is 200 with the same body shape and no second row exists

#### Scenario: Same choice after the window
- **WHEN** the identical record arrives 11 minutes later
- **THEN** a second row is stored

### Requirement: Action and granted categories must agree
The endpoint SHALL answer 400 and store nothing for `reject_optional` with a non-empty `granted`, and for `accept_all` with an empty `granted`.

#### Scenario: Reject with grants
- **WHEN** `action` is `reject_optional` and `granted` is `[3]`
- **THEN** the answer is 400

### Requirement: The banner keeps the proof of a choice through a refusal
The banner SHALL retry a record answered with 429, 5xx or a network error at most twice, after 5 seconds and after 65 seconds, SHALL NOT retry any other answer, and SHALL apply the visitor's choice before and independently of any record. The banner SHALL show and expose only the 32-hex part of the id.

#### Scenario: Two refusals then success
- **GIVEN** the endpoint answers 429 twice and then 200
- **WHEN** a choice is saved
- **THEN** three requests are sent, the third after about 70 seconds, and the answer's id is stored

#### Scenario: Persistent refusal
- **GIVEN** every answer is 503
- **WHEN** a choice is saved
- **THEN** exactly three requests are sent, the choice cookie is set and the page works

#### Scenario: Client error is final
- **GIVEN** the answer is 400
- **THEN** the record is not sent again

### Requirement: Housekeeping is bounded and does not run per request
The rate table SHALL NOT be cleaned on every request. The purge job SHALL run under an exclusive lock, delete at most 2 batches of 1000 consent rows, 1 batch of ledger rows and the stale rate rows per run, and be due again after 60 seconds when it deleted full batches, otherwise after an hour.

#### Scenario: Large backlog
- **GIVEN** 5000 expired consent rows
- **WHEN** a storefront request starts the purge
- **THEN** at most 2000 rows are deleted in that request and the next run is due in 60 seconds

#### Scenario: Parallel run
- **GIVEN** the purge lock is held
- **WHEN** another request tries to purge
- **THEN** it deletes nothing and does not wait

### Requirement: The Cloudflare list is current and its refresh is documented
`ScmClientAddress::CLOUDFLARE_RANGES` SHALL equal the ranges published at `https://www.cloudflare.com/ips-v4` and `/ips-v6` on the date written next to it, and the README SHALL describe how to refresh it. `X-Forwarded-For` SHALL NOT be trusted.

#### Scenario: Untrusted proxy
- **GIVEN** `REMOTE_ADDR` outside the list
- **WHEN** a request carries `CF-Connecting-IP`
- **THEN** the client key is built from `REMOTE_ADDR`
