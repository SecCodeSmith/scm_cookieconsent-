## ADDED Requirements

### Requirement: Google configs carry a sanitised page address
Every `config` command the module pushes for a Google tag id SHALL carry `page_location` and `page_referrer` built by the module, without the denylisted query parameters of design D1 (tokens, order key, customer, cart and order ids, e-mail, password). On password, order-confirmation and guest-tracking pages, and on a page whose query holds one of them, only click ids and campaign tags stay. The cookieless allowlist stays; the browser address is not rewritten.

#### Scenario: Password reset link with consent
- **GIVEN** analytics is granted and the page is `/password-recovery?token=T1&id_customer=7&reset_token=R1&utm_source=mail`
- **WHEN** the GA4 config is pushed
- **THEN** `page_location` is `https://shop.test/password-recovery?utm_source=mail` and neither `T1`, `R1` nor `7` appears in any pushed command

#### Scenario: Order confirmation with consent
- **GIVEN** advertising is granted and the page is `/order-confirmation?id_cart=5&id_module=9&id_order=12&key=K1`
- **WHEN** the Ads config is pushed
- **THEN** `page_location` has no query and the referrer carries none of the denylisted parameters

#### Scenario: Ordinary page keeps its query
- **GIVEN** analytics is granted and the page is `/search?controller=search&s=boots&page=2`
- **WHEN** the GA4 config is pushed
- **THEN** `page_location` equals the page address

#### Scenario: Denylisted parameter on an unknown page
- **GIVEN** analytics is granted and a payment return page is `/module/pay/back?key=K2&status=ok`
- **WHEN** the GA4 config is pushed
- **THEN** `page_location` is `https://shop.test/module/pay/back`

#### Scenario: Cookieless allowlist unchanged
- **GIVEN** cookieless measurement is on and the visitor rejected
- **WHEN** a config is pushed on `/p?x=1&gclid=G1`
- **THEN** `page_location` is `https://shop.test/p?gclid=G1`
