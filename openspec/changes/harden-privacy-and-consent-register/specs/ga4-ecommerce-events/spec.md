## ADDED Requirements

### Requirement: The coupon is the redacted voucher code
`coupon` on the checkout events and `purchase` SHALL contain only voucher `code` values, comma-separated, redacted of e-mail addresses and long digit runs and cut to 64 characters. A voucher name SHALL NOT be used; without any code the key SHALL be absent. Supersedes the name fallback in "Purchase payload completeness".

#### Scenario: Code with an address in it
- **GIVEN** a voucher with code `jan@example.com-10`
- **WHEN** `begin_checkout` is built
- **THEN** `coupon` is `[redacted]`

#### Scenario: Voucher without a code
- **GIVEN** an automatic discount named "Customer Jan Kowalski" with no code
- **WHEN** `purchase` is built
- **THEN** the payload has no `coupon` key

#### Scenario: Two codes
- **GIVEN** codes `WELCOME10` and `FREESHIP`
- **WHEN** `purchase` is built
- **THEN** `coupon` is `WELCOME10,FREESHIP`
