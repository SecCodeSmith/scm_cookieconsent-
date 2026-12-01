## Why

Polish law requires consent before analytics and advertising tags run: art. 399 Prawo komunikacji elektronicznej, plus RODO art. 6(1)(a) and art. 7(1). The banner already gets that consent right:
- basic Consent Mode;
- reject as easy as accept;
- categories off by default;
- withdrawal from the footer.

Art. 7(1) also says the controller must be able to *demonstrate* consent. Today the choice exists only in the visitor's browser (cookie and localStorage `scm_consent`), so the shop cannot show UODO or a customer what was chosen, when, and against which banner text.

## What Changes

- **Server-side record of every saved choice:** accept all, reject optional, save selection, and a later change or withdrawal. Each record holds:
  - a random consent ID;
  - the server time;
  - the action;
  - the granted categories;
  - a version fingerprint of the banner texts and categories the visitor saw.

  No IP address, user agent, customer ID or other personal data is stored.
- **A new public endpoint, `/module/scm_cookieconsent/consentrecord`.** It is POST-only, accepts same-origin requests only, has a strict body schema, and has per-client and global rate limits.
- **The visitor's consent ID** is kept in the consent store and shown on the settings screen, so a visitor can quote it in a request.
- **Admin tab "Rejestr zgód":**
  - find records by consent ID;
  - CSV export for a date range;
  - delete the records of one consent ID (POST);
  - retention setting, 24 months by default, with automatic purge.
- **New-install category descriptions** name the providers: Google Analytics 4, Google Ads, Microsoft Clarity. They also mention the transfer to the USA under the EU-US Data Privacy Framework. Existing texts are not overwritten.
- **Version 2.3.0**, after 2.2.0. The upgrade creates the table and settings only when they are missing.

## Capabilities

### New Capabilities

- `consent-records`: proof of consent. What is recorded, when, the endpoint's limits, retention, and the admin view, export and deletion.

### Modified Capabilities

- `consent-banner-choices`: the settings screen shows the visitor's consent ID, and every saved choice is also sent as a record.

## Impact

- **Code:**
  - `scm_cookieconsent.php`: table, settings, admin tab, purge, version.
  - New `controllers/front/consentrecord.php`.
  - New classes for the record store and the rate limiter.
  - `views/js/scm_cookieconsent.js` (sending, the ID in the store).
  - `cookie_banner.tpl`.
  - `configure.tpl`.
  - `upgrade/upgrade-2.3.0.php`.
  - README.
- **Risks:**
  - A new public write endpoint, so it is security-sensitive: reviewer escalation and a full red team.
  - Database growth, limited by retention and the rate limits.
- **Not in scope:** the content of the shop's privacy policy (the merchant's text), and asking for consent again when the banner text changes.
