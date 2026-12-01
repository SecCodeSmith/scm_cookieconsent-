## MODIFIED Requirements

### Requirement: Once-only guards are recorded at delivery
The browser guards that prevent a checkout step event from being sent twice SHALL be recorded when the event is delivered, not when it is queued, so that a step event raised before a grant is not lost by a later reload or a late grant. The per-order `purchase` event SHALL NOT be guarded in the browser: the server-side purchase ledger (capability `conversion-tracking`, requirement "Purchase emitted once per order") renders it at most once per order, so a reload, another browser or cleared browser storage cannot repeat it.

#### Scenario: Reload before the choice
- **WHEN** a visitor whose checkout step event is still queued (no choice yet) reloads the checkout page and then grants analytics
- **THEN** that step event is delivered once

#### Scenario: Reload after delivery
- **WHEN** the `purchase` event of an order or a checkout step event was delivered and the visitor reloads the page
- **THEN** it is not delivered again

#### Scenario: Purchase after the choice and browser storage are cleared
- **WHEN** the `purchase` event of an order was delivered, and the visitor then deletes the consent choice and all browser storage, grants consent again and reopens the order-confirmation page
- **THEN** no `purchase` event is delivered
