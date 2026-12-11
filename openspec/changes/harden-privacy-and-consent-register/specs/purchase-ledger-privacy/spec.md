## ADDED Requirements

### Requirement: Ledger rows expire
The purge job SHALL delete purchase-ledger rows whose first view is older than 90 days, and the module SHALL NOT emit a purchase, a payment-complete conversion or a payment-status answer of `paid` for an order older than 90 days.

#### Scenario: Old row purged
- **GIVEN** a ledger row first viewed 91 days ago
- **WHEN** the purge job runs
- **THEN** the row is deleted

#### Scenario: Revisit of an old confirmation page
- **GIVEN** the row of a 100-day-old order was purged
- **WHEN** its confirmation page is opened
- **THEN** no purchase is emitted and no row is created

### Requirement: A deleted customer's ledger rows are deleted
The module SHALL register `actionDeleteGDPRCustomer` and `actionObjectCustomerDeleteAfter` and, for the given customer (by id, object or e-mail), SHALL delete the ledger rows of the customer's orders. It SHALL state that consent-register rows cannot be linked to a customer.

#### Scenario: GDPR deletion by e-mail
- **GIVEN** a customer with two orders that have ledger rows
- **WHEN** `actionDeleteGDPRCustomer` is called with the customer's e-mail
- **THEN** both rows are gone, other customers' rows stay, and the hook returns `true` encoded as JSON

#### Scenario: Unknown customer
- **WHEN** the hook is called with an e-mail that matches no customer
- **THEN** nothing is deleted and no error is returned

### Requirement: A later confirmation view re-arms the payment-check cap
The lifetime cap of 60 payment-status checks SHALL be reset when the order's confirmation page is viewed more than 900 seconds after its previous view, and SHALL NOT be reset by a view within 900 seconds.

#### Scenario: Late payment
- **GIVEN** an order whose 60 checks are spent
- **WHEN** the confirmation page is viewed again 20 minutes later
- **THEN** `paid_checks` is 0 and a new token allows checks again

#### Scenario: Reload spam
- **WHEN** the page is reloaded within 2 minutes
- **THEN** `paid_checks` is unchanged
