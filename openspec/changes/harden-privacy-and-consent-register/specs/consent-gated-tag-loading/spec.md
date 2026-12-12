## ADDED Requirements

### Requirement: The Meta Pixel needs advertising storage and user data
The module SHALL load the Meta Pixel only while `ad_storage` and `ad_user_data` are both granted. Before `init` it SHALL switch automatic configuration off (`fbq('set','autoConfig',false,<id>)`) and SHALL NOT pass advanced matching data. When either signal is withdrawn while the pixel is loaded the module SHALL call `fbq('consent','revoke')`. This supersedes "the Meta Pixel only when `ad_storage` is granted" in "Each category loads only the tag it allows in direct mode".

#### Scenario: Advertising storage without user data
- **GIVEN** a Meta pixel id is configured
- **WHEN** the visitor grants `ad_storage` but not `ad_user_data`
- **THEN** no `connect.facebook.net` script is requested and `fbq` is undefined

#### Scenario: Both granted
- **WHEN** the visitor grants `ad_storage` and `ad_user_data`
- **THEN** `fbq('set','autoConfig',false,<id>)` is called before `fbq('init',<id>)`, and `init` has no second argument

#### Scenario: Withdrawal
- **GIVEN** the pixel is loaded
- **WHEN** the visitor withdraws `ad_user_data`
- **THEN** `fbq('consent','revoke')` is called

### Requirement: Meta Pixel and Clarity do not start on pages whose address holds a secret
The module SHALL NOT start the Meta Pixel or Clarity on the password, order-confirmation and guest-tracking pages, nor on a page whose own query holds a parameter of the denylist of "Google configs carry a sanitised page address", because neither tag can replace the address it records.

#### Scenario: Password page with full consent
- **GIVEN** every category is granted and the page type is `password`
- **WHEN** the bootstrap applies consent
- **THEN** no Meta or Clarity script is requested and `fbq` and `clarity` are undefined

#### Scenario: Ordinary page
- **GIVEN** every category is granted on a product page
- **WHEN** the bootstrap applies consent
- **THEN** Meta and Clarity start as before

### Requirement: Cookieless-only delivery carries no typed or customer-entered values
While measurement runs only because of cookieless measurement (`analytics_storage` not granted), the module SHALL NOT deliver `search`, `search_no_results`, `shop_error`, `voucher_rejected` or `filter_no_results`, and SHALL strip `coupon`, `error_message`, `link_url` and `file_name` (design D3 table). `transaction_id` stays. It applies to queued and later events, in gtag and GTM mode.

#### Scenario: Reject with cookieless measurement, search page
- **GIVEN** cookieless measurement is on and the visitor rejected
- **WHEN** the page raises `search` with `search_term` "jan@example.com"
- **THEN** no `search` command or dataLayer entry is pushed

#### Scenario: Purchase after a reject
- **GIVEN** cookieless measurement is on, the visitor rejected and the order used voucher `WELCOME10`
- **WHEN** the purchase is delivered
- **THEN** it carries `transaction_id` and no `coupon`

#### Scenario: Pending queue after a late reject
- **GIVEN** `shop_error` and `view_item` were queued before the choice
- **WHEN** the visitor rejects
- **THEN** `view_item` is delivered and `shop_error` is not

#### Scenario: Analytics granted
- **GIVEN** `analytics_storage` is granted
- **WHEN** `search` is raised
- **THEN** it is delivered with its `search_term`
