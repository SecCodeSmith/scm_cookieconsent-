## MODIFIED Requirements

### Requirement: Runtime de-duplication against external containers
Before loading its own Google tag the module SHALL inspect the page for a GTM container or `gtag.js` script already present (placed by a theme or another module) and SHALL NOT load a second one of the same kind. When a `gtag.js` script is already present and no GTM container is, the module SHALL reuse it: it SHALL resolve the ecommerce target `gtag`, SHALL issue `config` through the dataLayer for the ids it owns (GA4 when analytics applies, Ads when advertising applies), and SHALL NOT request `gtag/js` itself.

#### Scenario: External GTM present
- **WHEN** another module already loaded `gtm.js` on the page
- **THEN** the module does not load its own container and does not load direct `gtag.js`, and consent default/update commands still apply to the external container

#### Scenario: External gtag.js present without GTM
- **WHEN** no GTM container is present but a `gtag/js` script already exists on the page and the visitor has made a choice that lets the Google tag start
- **THEN** the module requests no `gtag/js` script, the ecommerce target is `gtag`, a `config` command is issued for each configured GA4 and Ads id that applies, and an event is pushed as a `gtag` command, not as a `{ event, ecommerce }` object

#### Scenario: External gtag.js present and the direct-send setting on
- **WHEN** a `gtag/js` script already exists, there is no GTM, the direct-send setting is on and an Ads id is configured
- **THEN** exactly one `gtag/js` request exists on the page (the external one) and the Ads conversion target is `gtag`

#### Scenario: Two Google script tags never
- **WHEN** any combination of own GTM id, external `gtag.js`, external GTM and the direct-send setting is configured
- **THEN** the page holds at most one `gtm.js` request and at most one `gtag/js` request

### Requirement: Ads-only direct tag alongside a container
When the *send Ads conversions directly* setting is enabled and an Ads ID is configured, the module SHALL configure the Ads ID (and only the Ads ID) on `gtag.js` even if a GTM container (own or external) or an external `gtag.js` is present, so the module can send Ads conversions itself. The module SHALL request `gtag/js` for this purpose only when no `gtag/js` script is on the page; an existing one SHALL be reused. With the setting disabled the container remains the sole owner of Ads tags.

#### Scenario: Direct Ads tag with own GTM
- **WHEN** a GTM ID, an Ads ID and the direct-send setting are configured and no `gtag/js` is on the page
- **THEN** both `gtm.js` and `gtag/js?id=AW-…` are requested, a `config` command is issued for the Ads ID only, and no `config` is issued for a GA4 ID

#### Scenario: Direct Ads tag with an external gtag.js
- **WHEN** a GTM ID, an Ads ID and the direct-send setting are configured and another module already printed `gtag/js`
- **THEN** no further `gtag/js` request is made and a `config` command is issued for the Ads ID only

#### Scenario: Setting off with GTM
- **WHEN** a GTM ID and an Ads ID are configured and the direct-send setting is off
- **THEN** only `gtm.js` is requested

### Requirement: Tag mode resolution
When a consent grant (or, with the cookieless setting on, a valid choice) has started a Google tag, the module SHALL resolve a page-level tag mode consisting of an ecommerce target (`gtm`, `gtag` or `none`) and an Ads conversion target (`gtag`, `container` or `none`), and SHALL expose it to the module's other front-office scripts. Until then both targets are `none`. The ecommerce target is `gtag` when the module loaded direct `gtag.js` for GA4/Ads or reuses a `gtag.js` that is already on the page without a GTM container; it is `gtm` when a container (own or external) is present; otherwise `none`.

#### Scenario: Own direct gtag.js
- **WHEN** a grant made the module load `gtag.js` because no container exists
- **THEN** the ecommerce target is `gtag` and the Ads conversion target is `gtag` if an Ads ID is configured and advertising was granted (or the cookieless setting is on and a valid choice exists), else `none`

#### Scenario: Reused external gtag.js
- **WHEN** a grant started the module after another module had printed `gtag.js` and there is no GTM
- **THEN** the ecommerce target is `gtag` and no `gtag/js` request was added by the module

#### Scenario: Container present, no direct Ads tag
- **WHEN** after a grant a GTM container (own or external) is present and the direct-send setting is off
- **THEN** the ecommerce target is `gtm` and the Ads conversion target is `container`

#### Scenario: Container present with direct Ads tag
- **WHEN** a GTM container is present and, after an advertising grant, the module loaded the Ads-only `gtag.js`
- **THEN** the ecommerce target is `gtm` and the Ads conversion target is `gtag`

#### Scenario: No Google tag
- **WHEN** Consent Mode is disabled, no Google ID is configured and no external container exists, or the visitor has not granted any category (and the cookieless setting is off or there is no valid choice)
- **THEN** both targets are `none`

## ADDED Requirements

### Requirement: One Consent Mode default and no region mode
The module SHALL push exactly one Consent Mode `default` command per page and SHALL NOT offer a region-scoped default. The configuration key `SCM_COOKIE_GCM_REGION` SHALL NOT exist after the 2.4.0 upgrade, the admin form SHALL NOT show a region field, and the front configuration SHALL NOT carry a `region` entry.

#### Scenario: Default on a page
- **WHEN** any page is opened
- **THEN** the dataLayer holds one `consent` `default` command and none carries a `region` parameter, and no second all-granted `default` exists

#### Scenario: Upgrade from a shop with regions
- **WHEN** the module is upgraded to 2.4.0 on a shop where `SCM_COOKIE_GCM_REGION` is `PL,DE`
- **THEN** the configuration key is deleted, and the page behaviour is the single denied-by-default for every visitor

#### Scenario: Upgrade is repeatable
- **WHEN** the 2.4.0 upgrade step runs a second time
- **THEN** it succeeds and changes nothing

#### Scenario: Admin form
- **WHEN** an administrator opens the Consent Mode settings
- **THEN** there is no region field, and a POSTed `SCM_COOKIE_GCM_REGION` value is ignored and not stored

### Requirement: Ads data redaction is not set while cookieless measurement is on
While `SCM_COOKIE_GCM_COOKIELESS` is on, the module SHALL NOT push `gtag('set', 'ads_data_redaction', true)`, because redaction removes the click identifier from the cookie-free pings. The admin form SHALL say so next to the redaction setting and SHALL show the stored redaction value as inactive. With the setting off, `GCM_ADS_REDACTION` SHALL behave as before. `url_passthrough` SHALL behave as before in both cases.

#### Scenario: Setting on, redaction stored on
- **WHEN** the cookieless setting is on and `GCM_ADS_REDACTION` is 1
- **THEN** no `ads_data_redaction` command is pushed and the admin form shows a note that redaction is not applied while cookieless measurement is on

#### Scenario: Setting off
- **WHEN** the cookieless setting is off and `GCM_ADS_REDACTION` is 1
- **THEN** `ads_data_redaction` is set as in 2.3.0

#### Scenario: URL passthrough
- **WHEN** `GCM_URL_PASSTHROUGH` is 1, with the cookieless setting on or off
- **THEN** `url_passthrough` is set as in 2.3.0
