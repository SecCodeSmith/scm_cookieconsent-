## MODIFIED Requirements

### Requirement: No optional request before a grant
The module SHALL NOT request any Google tag script, GTM container or other optional script, and SHALL NOT cause any request to an analytics or advertising host, until the visitor has granted a category that needs that script. Hosts covered include `googletagmanager.com`, `google-analytics.com`, `analytics.google.com`, `doubleclick.net`, `googleadservices.com`, `googlesyndication.com` and `connect.facebook.net`. The only exception is the Google tag (GTM container or `gtag.js`) while the setting `SCM_COOKIE_GCM_COOKIELESS` is on: it MAY be requested after a valid choice, as the requirement "Cookieless measurement after a choice" defines. Before a valid choice nothing SHALL be requested whatever the setting. A stored choice that is expired or incomplete is not a valid choice.

#### Scenario: First visit, no choice
- **WHEN** a visitor with no stored choice opens a product page and does not touch the banner, with the cookieless setting on or off
- **THEN** no request is made to any analytics or advertising host and no `_ga`, `_gid`, `_gcl` or similar cookie is set

#### Scenario: Visitor rejects
- **WHEN** the cookieless setting is off, a visitor clicks "Odrzuć opcjonalne" and browses three more pages
- **THEN** no request is made to any analytics or advertising host on any of the four pages

#### Scenario: Banner closed without a choice
- **WHEN** a visitor closes the banner with the close button or the Escape key on a first visit
- **THEN** the choice is stored as "optional rejected" and, with the cookieless setting off, no optional request is made

#### Scenario: Tap on the overlay
- **WHEN** a first-time visitor taps or clicks the overlay
- **THEN** no choice is stored and no optional request is made, with the setting on or off

#### Scenario: Stale store loads nothing
- **WHEN** the stored choice is older than the lifetime or lacks a current category, and the visitor opens a page, with the setting on or off
- **THEN** no request is made to any analytics or advertising host, Meta Pixel and Clarity are not loaded, and the page behaves as a first visit

### Requirement: Consent Mode default does not trigger a request
With the setting `SCM_COOKIE_GCM_COOKIELESS` off, the module SHALL use Consent Mode "basic", not "advanced": no cookieless pings are sent. The Consent Mode `default` command (all signals denied unless a valid stored grant exists) SHALL still be recorded on the page, and it SHALL NOT by itself cause a request. Exactly one `default` command SHALL be recorded; the module has no region-scoped default. With the setting on, the `default` still causes no request by itself: the request follows only a valid choice.

#### Scenario: Consent Mode disabled
- **WHEN** Consent Mode v2 is disabled in the module settings
- **THEN** no Google tag is requested on any page, whatever the stored choice

#### Scenario: Default recorded without a request
- **WHEN** a visitor with no stored choice opens any page
- **THEN** the dataLayer holds one Consent Mode `default` with every signal denied and the request log still has no analytics or advertising host

#### Scenario: Setting off is basic mode
- **WHEN** the cookieless setting is off
- **THEN** the dataLayer commands, the requests and the cookies on a reject, a partial choice and an accept are identical to 2.3.0 for the same inputs, checked against the recorded fixture `tests/unit/fixtures/basic-mode-golden.json`

### Requirement: Queued events live only in the page
Events raised while no delivery is possible SHALL be kept in the page's memory only. They SHALL NOT be pushed to the dataLayer, written to cookies, `localStorage` or `sessionStorage`, or sent anywhere. With the cookieless setting off, delivery is possible after a grant and the queue SHALL be discarded when the visitor rejects or leaves the page. With the setting on, delivery is possible after any valid choice, so a reject delivers the queue under the denied state. In both cases the queue SHALL NOT be replayed on a later page.

#### Scenario: Events before a rejection
- **WHEN** the cookieless setting is off, a visitor raises `view_item` and then clicks "Odrzuć opcjonalne"
- **THEN** the dataLayer contains no `view_item` entry and nothing is delivered later

#### Scenario: Events before a rejection, setting on
- **WHEN** the cookieless setting is on, a visitor raises `view_item` and then clicks "Odrzuć opcjonalne"
- **THEN** after the Google tag was requested and the consent update applied with every signal denied, `view_item` is delivered once

#### Scenario: Navigation without a choice
- **WHEN** a visitor raises `add_to_cart` on one page and navigates to another without choosing, with the setting on or off
- **THEN** the `add_to_cart` event is not delivered on the next page

### Requirement: Stored grant on later pages
When a valid stored choice grants a category, the module SHALL request the tag that category allows on every following page view, and SHALL deliver that page's events through it, without showing the banner again. With the cookieless setting on, a valid stored choice that grants nothing SHALL also start the Google tag under the denied state on every following page view. A page view with no valid stored choice SHALL behave as the first-visit rule above.

#### Scenario: Returning visitor with analytics granted
- **WHEN** a visitor who granted analytics opens a new page
- **THEN** the analytics tag is requested without waiting for a click and that page's events are delivered in order

#### Scenario: Returning visitor who rejected, setting on
- **WHEN** the cookieless setting is on and a visitor who rejected all optional categories a week ago opens a new page
- **THEN** the Google tag is requested without a click, every consent signal stays denied, the page's events are delivered in order, and no `_ga` or `_gcl_*` cookie is set

#### Scenario: Returning visitor who rejected, setting off
- **WHEN** the cookieless setting is off and a visitor who rejected all optional categories opens a new page
- **THEN** no Google request is made

### Requirement: Withdrawing consent
When the visitor withdraws a grant, the module SHALL send the Consent Mode `update` with the signal denied on the current page, SHALL remove the cookies of the withdrawn category, and SHALL NOT request the tag from the next page view on, except the Google tag while the cookieless setting is on, which stays under the denied state. Hits sent on the same page after the update SHALL carry the denied state.

#### Scenario: Analytics switched off
- **WHEN** a visitor who accepted analytics opens "Zmień ustawienia cookies", switches analytics off and saves, then opens another page, with the cookieless setting off
- **THEN** no request is made to an analytics host on the other page and no `_ga` cookie remains

#### Scenario: Withdrawal with the setting on
- **WHEN** the cookieless setting is on, a visitor who accepted everything withdraws every category on a page, and an event is raised afterwards on the same page
- **THEN** the consent `update` with all signals denied precedes the event, the event is delivered under the denied state, and the `_ga` and `_gcl_*` cookies are removed

### Requirement: Each category loads only the tag it allows in direct mode
In direct mode (no GTM container id configured), the module SHALL load the GA4 configuration only when `analytics_storage` is granted, and the Ads configuration, the Ads conversion and the Meta Pixel only when `ad_storage` is granted. A grant that does not include a tag's category SHALL NOT load that tag. The exception is the Google tag while the cookieless setting is on: after a valid choice the GA4 and Ads configurations MAY load under the denied state, and the conversion rule of the requirement "Ads conversion only after advertising consent" applies. The Meta Pixel and Clarity SHALL load only with their own category granted, whatever the setting.

#### Scenario: Analytics only
- **WHEN** a visitor grants only the analytics category in direct mode with a GA4 id and an Ads id configured and the cookieless setting off
- **THEN** `gtag.js` is requested for GA4 only, the Ads id is not configured, no Ads request is made and the Meta Pixel is not loaded

#### Scenario: Marketing granted later on the same page
- **WHEN** the visitor who granted analytics later also grants the advertising category on the same page
- **THEN** the Ads configuration is added to the already loaded tag and the script is not requested again

#### Scenario: Reject with the setting on
- **WHEN** the cookieless setting is on and a visitor rejects in direct mode with a GA4 id, an Ads id and a Meta Pixel id configured
- **THEN** `gtag.js` is requested once, `config` is issued for the GA4 id and the Ads id, every consent signal is denied, and neither `connect.facebook.net` nor `clarity.ms` is requested

### Requirement: GTM container mode
In GTM mode (a container id is configured), the module SHALL request the container only when at least one of `analytics_storage`, `ad_storage`, `ad_user_data` or `ad_personalization` is granted, or, with the cookieless setting on, after any valid choice, and SHALL pass the granted signals to the container through the Consent Mode `update` before queued events are delivered. The module SHALL document that the container's own tags must require the matching consent, because the module cannot gate tags inside a container.

#### Scenario: Container with analytics granted
- **WHEN** a visitor grants analytics in GTM mode
- **THEN** `gtm.js` is requested, the consent update precedes the first delivered event, and events use the existing `{ ecommerce: null }` plus `{ event, ecommerce }` pair

#### Scenario: Nothing granted in GTM mode
- **WHEN** the cookieless setting is off and a visitor has made no choice or rejected optional cookies in GTM mode
- **THEN** `gtm.js` is not requested

#### Scenario: Reject in GTM mode, setting on
- **WHEN** the cookieless setting is on and a visitor rejects optional cookies in GTM mode
- **THEN** `gtm.js` is requested, the `update` with every signal denied precedes the first delivered event, and no `_ga` or `_gcl_*` cookie is set

#### Scenario: No choice in GTM mode, setting on
- **WHEN** the cookieless setting is on and the visitor has made no valid choice
- **THEN** `gtm.js` is not requested

### Requirement: Ads conversion only after advertising consent
With the cookieless setting off, the module SHALL send a Google Ads conversion only when `ad_storage` is granted and, at send time, `ad_user_data` is granted as well. With analytics granted and advertising not granted, the GA4 `purchase` event SHALL still be delivered and the Ads conversion SHALL NOT be sent. With the setting on, the module SHALL send the Ads conversions (purchase, checkout start, payment complete) after any valid choice, with the consent signals as they are at send time, including all denied; before a valid choice none SHALL be sent. Whatever the setting, a conversion SHALL carry no hashed e-mail, phone, address or other `user_data` unless `ad_user_data` is granted at the moment of sending.

#### Scenario: Purchase with analytics only
- **WHEN** the cookieless setting is off and a visitor who granted analytics only completes an order in direct mode with an Ads id and a conversion label
- **THEN** the GA4 `purchase` event is delivered and no `conversion` event or Ads request is made

#### Scenario: Purchase with everything granted
- **WHEN** a visitor who granted all categories completes an order in direct mode
- **THEN** the GA4 `purchase` event and the Ads `conversion` event are each delivered once

#### Scenario: Purchase after a reject, setting on
- **WHEN** the cookieless setting is on and a visitor who rejected optional cookies completes a paid order in direct mode with an Ads id and labels
- **THEN** the GA4 `purchase`, the purchase `conversion` (if a purchase label is set) and the paid `conversion` are each delivered once with all signals denied, each conversion carries `transaction_id` and the value of the configured basis, and no `_ga` or `_gcl_*` cookie is set

#### Scenario: Consent withdrawn mid-page
- **WHEN** a visitor grants everything, then withdraws `ad_user_data` on the same page before the conversion is sent
- **THEN** the conversion carries no `user_data` field, with the setting on or off

#### Scenario: Conversion before any choice
- **WHEN** the cookieless setting is on and a visitor with no valid choice reaches the order-confirmation page
- **THEN** no conversion is sent; if the visitor then rejects on that page, the conversions are delivered once after the reject

## ADDED Requirements

### Requirement: Cookieless measurement setting
The admin setting `SCM_COOKIE_GCM_COOKIELESS` (Polish label "Pomiar bez plików cookie po dokonaniu wyboru") SHALL be off by default on a new install and on every upgrade. It SHALL be changed only by an employee with configure rights through a POST form protected by the admin token. While it is off the behaviour SHALL be that of basic mode.

#### Scenario: Default
- **WHEN** the module is installed or upgraded from 2.3.0
- **THEN** the setting is off

#### Scenario: Setting switched on by a wrong request
- **WHEN** a GET request, or a POST with a wrong or missing admin token, or by an employee without configure rights, tries to switch the setting on
- **THEN** the setting is not changed

#### Scenario: Setting off after a reject
- **WHEN** the setting is off and a visitor rejects
- **THEN** nothing is requested and no cookie is set, exactly as in 2.3.0

### Requirement: Cookieless measurement after a choice
While `SCM_COOKIE_GCM_COOKIELESS` is on, after any valid choice (reject, partial or accept, on the page where the choice was made and on every later page from the stored choice) the module SHALL load the Google tag (GTM container, or direct `gtag.js` with the GA4 and Ads configurations) while every signal the visitor did not grant stays denied. The module SHALL NOT write a Google cookie or storage item for a denied signal. Before a valid choice nothing SHALL load.

#### Scenario: Reject on the choice page
- **WHEN** the setting is on and a first-time visitor clicks "Odrzuć opcjonalne" on a product page in direct mode
- **THEN** the consent `update` carries every signal denied, `gtag.js` is requested once, `config` is issued for each configured id, Google receives pings under the denied state, and the browser holds no `_ga`, `_ga_*`, `_gid`, `_gcl_au`, `_gcl_aw` or `_gcl_dc` cookie

#### Scenario: Partial choice
- **WHEN** the setting is on and the visitor grants only analytics
- **THEN** `analytics_storage` is granted, the advertising signals stay denied, and no `_gcl_*` cookie is set

#### Scenario: Later page from the stored choice
- **WHEN** the setting is on and a visitor with a stored reject opens a second page
- **THEN** the Google tag loads on that page without a click, with every signal denied

#### Scenario: No choice
- **WHEN** the setting is on and the visitor has not chosen
- **THEN** no request to a Google host and no cookie

### Requirement: Non-Google tags need their own consent
The Meta Pixel, Microsoft Clarity and any other non-Google tag the module loads SHALL load only when the category that controls it is granted. The cookieless setting SHALL NOT change that.

#### Scenario: Reject with the setting on
- **WHEN** the setting is on, Meta Pixel and Clarity ids are configured and a visitor rejects
- **THEN** no request goes to `connect.facebook.net` or `clarity.ms` and no `fbq` or Clarity call is made

### Requirement: The cookieless setting is explained to the merchant
The admin form, the README and `docs/cookie-policy-cookieless-pl.md` SHALL describe the cookie-free pings, name the legal basis the merchant would claim (art. 6 ust. 1 lit. f RODO) and state that the applicability of art. 399 of the Prawo komunikacji elektronicznej to cookie-free pings is unsettled.

#### Scenario: Admin form
- **WHEN** an administrator opens the Consent Mode settings
- **THEN** the setting shows the hint, the default is off, and the note about the redaction is visible

#### Scenario: README
- **WHEN** the README is read
- **THEN** it describes the pings, names art. 6 ust. 1 lit. f RODO, and states that the applicability of art. 399 of the Prawo komunikacji elektronicznej is unsettled

#### Scenario: Shipped Polish texts
- **WHEN** the texts are reviewed
- **THEN** the admin hint reads "Po wyborze odwiedzającego (także po odmowie) strona wysyła do Google anonimowe pomiary bez plików cookie. Przed wyborem nic nie jest wysyłane. Włącz tylko po konsultacji z prawnikiem: stosowanie art. 399 Prawa komunikacji elektronicznej do takich pomiarów nie jest rozstrzygnięte. Ochrona danych reklamowych (ads_data_redaction) nie jest wtedy stosowana."
- **AND** the cookie-policy paragraph reads "Jeśli odmówisz zgody na pliki cookie reklamowe lub analityczne, nasza strona nadal wysyła do Google pomiar bez zapisywania plików cookie na Twoim urządzeniu: adres odwiedzanej strony (bez parametrów innych niż identyfikator kliknięcia reklamy i oznaczenia kampanii), adres IP, dane przeglądarki oraz informacje o wizycie i zakupie (na przykład wyszukiwanie, rozpoczęcie zamówienia, numer i wartość zamówienia). Dzięki temu możemy rozliczyć skuteczność reklam. Podstawą przetwarzania jest nasz prawnie uzasadniony interes (art. 6 ust. 1 lit. f RODO). Możesz sprzeciwić się takiemu przetwarzaniu, pisząc na adres podany w polityce prywatności."
- **AND** the README states what is sent (page address with the click identifier, IP address, browser data), that no Google cookie is written, and the unsettled status of art. 399

#### Scenario: Zip content
- **WHEN** the release zip is built
- **THEN** `docs/` is not in it, as the build allow-list already excludes it

### Requirement: An invalid stored choice counts as no choice
The head bootstrap SHALL decide whether a stored choice is valid before it records the Consent Mode `default`. An invalid store (older than the configured lifetime, capped at 365 days, dated more than a day ahead, or without an explicit value for every current optional category, or not parsable) SHALL NOT drive the `default`, the returning-visitor `update`, `startFromStored`, Meta Pixel or Clarity. `window.SCM_GCM.stored` SHALL be `null` for it.

#### Scenario: Year-old store
- **WHEN** the stored value grants analytics but its `__ts` is 366 days old with a lifetime of 365
- **THEN** the `default` has every signal denied, no `update` is pushed, `window.SCM_GCM.stored` is `null`, and no Google tag is requested

#### Scenario: Complete store within its lifetime
- **WHEN** the stored value covers every optional category and is 10 days old
- **THEN** the `default` and the `update` carry the stored grants, as in 2.3.0, and the granted tags load

#### Scenario: Future-dated store
- **WHEN** the stored value grants analytics and its `__ts` is two days in the future
- **THEN** the store is invalid in the bootstrap and in the banner, and the banner asks again

#### Scenario: Lifetime shortened by the admin
- **WHEN** the lifetime is set to 30 days and a store is 31 days old
- **THEN** the store is invalid in the bootstrap and in the banner

### Requirement: A choice made before the cookieless notice is asked again
While the cookieless setting is on, the banner SHALL stamp every choice it saves with `__cl: 1`. A stored choice without that stamp which leaves any of `analytics_storage`, `ad_storage`, `ad_user_data` or `ad_personalization` denied SHALL count as no choice in the bootstrap and in the banner, so the visitor sees the banner with the cookieless sentence before any denied ping is sent. With the setting off the stamp is ignored.

#### Scenario: Reject saved under 2.3.0, setting switched on
- **WHEN** the cookieless setting is on and a visitor whose store has no `__cl` and rejects all optional categories opens a page
- **THEN** no Google request is made, `window.SCM_GCM.stored` is `null`, and the banner is shown

#### Scenario: Accept all saved under 2.3.0, setting switched on
- **WHEN** the cookieless setting is on and a visitor whose store has no `__cl` and grants every category opens a page
- **THEN** the store stays valid and the granted tags load as before

#### Scenario: Reject saved with the setting on
- **WHEN** the cookieless setting is on and the visitor rejects in the banner
- **THEN** the stored value carries `__cl: 1` and later pages start the Google tag under the denied state

#### Scenario: Setting off
- **WHEN** the cookieless setting is off and a valid store has no `__cl`
- **THEN** the store is valid, as in 2.3.0

### Requirement: Cookieless pings carry only the click parameters of the page address
When the Google tag runs because of the cookieless setting and the signal its configuration depends on is denied (`analytics_storage` for GA4, `ad_storage` for Ads), the module SHALL pass `page_location` as the page origin and path plus only the query parameters the click identifiers and the named campaign tags, and `page_referrer` as the referrer origin only. With the signal granted the configuration stays as in 2.3.0.

#### Scenario: Order confirmation after a reject
- **WHEN** the setting is on, the visitor rejected and opens `/index.php?controller=order-confirmation&id_order=9&key=SECRET&gclid=ABC`
- **THEN** every `config` command carries `page_location` `https://<shop>/index.php?gclid=ABC` and no request or dataLayer entry contains `SECRET`

#### Scenario: Referrer reduced to its origin
- **WHEN** the setting is on, the visitor rejected and came from `https://other.example/path?token=X`
- **THEN** `page_referrer` is `https://other.example/`

#### Scenario: Granted analytics unchanged
- **WHEN** the visitor granted analytics
- **THEN** the GA4 `config` command has no `page_location` override, as in 2.3.0

#### Scenario: Unknown campaign-like parameters dropped
- **WHEN** the setting is on, the visitor rejected and the URL carries `utm_email=jan%40example.test&gclid[]=K&%67clid=Z&utm_source=g#reset_token`
- **THEN** `page_location` keeps only `utm_source=g`, and no command contains `jan`, `K`, `Z` or `reset_token`

#### Scenario: Parameters that are kept
- **WHEN** the setting is on and the visitor rejected
- **THEN** `page_location` keeps only `gclid`, `gbraid`, `wbraid`, `dclid`, `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `utm_id`, `utm_source_platform`, `utm_creative_format` and `utm_marketing_tactic`, in their original order
