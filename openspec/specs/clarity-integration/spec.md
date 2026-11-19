# clarity-integration Specification

## Purpose

Defines the optional Microsoft Clarity integration for heatmaps and session recordings. Clarity loads only under the shop's existing analytics consent, follows consent changes, masks sensitive pages and never identifies the visitor. Merchants can watch where visitors get stuck without changing the consent (RODO) setup.

## Requirements

### Requirement: Clarity project ID setting
The Integrations tab SHALL offer an optional *Microsoft Clarity project ID*. On save the value SHALL be trimmed and lower-cased and SHALL match `^[a-z0-9]{8,12}$`. Otherwise the save SHALL be rejected with an error and the stored value SHALL stay unchanged. An empty value SHALL disable the integration.

#### Scenario: Valid ID
- **WHEN** the merchant saves ` 3T0WLOGVDZ `
- **THEN** the stored value is `3t0wlogvdz` and a confirmation is shown

#### Scenario: Script injection attempt
- **WHEN** the merchant saves `abc"></script><script>alert(1)</script>`
- **THEN** the save is rejected with an error and the previous value is kept

#### Scenario: Empty ID
- **WHEN** the merchant clears the field and saves
- **THEN** no Clarity script or call appears on any storefront page

#### Scenario: Save without a valid admin token
- **WHEN** the Integrations form is posted without a valid back-office token
- **THEN** the value is not stored

### Requirement: Consent settings stay unchanged
Saving a Clarity ID, installing or upgrading the module SHALL NOT change consent categories, their Consent Mode signals, cookie lists, banner texts or Consent Mode settings. When a Clarity ID is saved, the admin SHALL show an information notice. The notice SHALL tell the merchant to name Microsoft Clarity and its cookies `_clck` and `_clsk` in the analytics category and the privacy policy, and to set Clarity masking to *Strict*.

#### Scenario: Upgrade from 1.8.0
- **WHEN** a 1.8.0 install is upgraded
- **THEN** every consent category row, cookie list, text and Consent Mode setting is byte-identical to before the upgrade

#### Scenario: ID saved
- **WHEN** the merchant saves a valid Clarity ID
- **THEN** an information notice about the analytics category, the privacy policy and Strict masking is shown and no category is modified

### Requirement: Clarity loads only after analytics consent
With a Clarity ID set, the storefront SHALL NOT request any Clarity resource until the visitor's consent grants `analytics_storage`. When it is granted (stored choice or a choice made on the page), the storefront SHALL load the Clarity tag from `https://www.clarity.ms/tag/<id>` once. Before any other Clarity call it SHALL send `consentv2` with `analytics_Storage: 'granted'` and `ad_Storage` equal to the current `ad_storage` consent.

#### Scenario: First visit, no choice yet
- **WHEN** a new visitor opens any page and has not chosen in the banner
- **THEN** no request to any `clarity.ms` host is made

#### Scenario: Only marketing granted
- **WHEN** a visitor grants marketing but not analytics
- **THEN** no request to any `clarity.ms` host is made

#### Scenario: Analytics granted in the banner
- **WHEN** a visitor grants analytics in the banner
- **THEN** the Clarity tag is requested once without a reload and receives `consentv2` with `analytics_Storage: 'granted'` and `ad_Storage: 'denied'`

#### Scenario: Returning visitor
- **WHEN** a visitor with stored analytics and marketing consent opens a page
- **THEN** the Clarity tag is loaded and receives `consentv2` with both values `'granted'`

#### Scenario: Marketing changed later
- **WHEN** a visitor with analytics consent later grants marketing as well
- **THEN** Clarity receives a new `consentv2` with `ad_Storage: 'granted'`

### Requirement: Consent withdrawal stops Clarity
When a visitor withdraws analytics consent after Clarity was loaded, the storefront SHALL stop Clarity completely, with no restart in cookieless mode, and SHALL delete the Clarity cookies `_clck` and `_clsk`. No further Clarity calls (tags, events) SHALL be made on that page, and later page views SHALL NOT load Clarity.

#### Scenario: Withdrawal on the page
- **WHEN** a visitor with Clarity running withdraws analytics consent in the banner
- **THEN** Clarity receives a stop call and no consent-denied call, the `_clck` and `_clsk` cookies are gone, and later friction events are not mirrored to Clarity

#### Scenario: Withdrawal with a Google tag on the page
- **WHEN** Clarity is running next to a Google tag and the visitor withdraws analytics consent
- **THEN** Clarity is stopped before the Google consent update is sent, so Clarity's own Consent Mode listener cannot restart it

#### Scenario: Re-grant after withdrawal on the same page
- **WHEN** the visitor grants analytics consent again on the same page
- **THEN** Clarity is started again with a granted consent signal and `page_type`, and no second Clarity script is added

#### Scenario: Leftover Clarity cookies with consent denied
- **WHEN** a page loads with a Clarity ID set, analytics consent not granted, and `_clck`/`_clsk` cookies left from an earlier visit (consent reset or expired)
- **THEN** both cookies are deleted, and no Clarity request is made (red team F6, privacy L1)

#### Scenario: Next page after withdrawal
- **WHEN** that visitor opens another page
- **THEN** no request to any `clarity.ms` host is made

### Requirement: Sensitive pages are fully masked
Before Clarity is loaded on checkout, order-confirmation, authentication, registration, password, my-account, identity, address, addresses, order history, order detail, credit slip, voucher, guest-tracking, merchandise-return, contact and cart pages and every module front-controller page, the whole document SHALL be marked for Clarity masking. Other pages SHALL rely on Clarity's own masking of input fields.

#### Scenario: Checkout page
- **WHEN** Clarity loads on the checkout page
- **THEN** the root element carries `data-clarity-mask="true"` before the Clarity tag is requested

#### Scenario: Category page
- **WHEN** Clarity loads on a category page
- **THEN** the root element carries no masking attribute added by the module

### Requirement: No visitor identification
The storefront SHALL NOT call Clarity's `identify` API. It SHALL NOT send Clarity customer, e-mail, order or cart identifiers. Custom tags SHALL be limited to `page_type`.

#### Scenario: Logged-in customer
- **WHEN** a logged-in customer browses with Clarity running
- **THEN** no `identify` call is made and the only custom tag set is `page_type`

### Requirement: Stuck sessions are marked in Clarity
While Clarity is running, every friction event and every `generate_lead` emitted to GA4 SHALL also be sent to Clarity as a custom event of the same name. A friction event that reports a problem SHALL also ask Clarity to prioritise the session's recording. That covers every friction event except `scroll_depth` (red team F7, abuse L1). Friction events SHALL still be capped per page.

#### Scenario: Rage click with Clarity running
- **WHEN** a `rage_click` event is emitted while Clarity is running
- **THEN** Clarity receives `event` `rage_click` and an `upgrade` call for the session

#### Scenario: Scroll depth with Clarity running
- **WHEN** `scroll_depth` is emitted while Clarity is running
- **THEN** Clarity receives `event` `scroll_depth` and no `upgrade` call

#### Scenario: Clarity not loaded
- **WHEN** a `form_error` event is emitted while analytics consent is not granted
- **THEN** no Clarity call is made

### Requirement: Clarity already present on the page
If a Clarity tag is already on the page from another source, such as a GTM container or a theme, the storefront SHALL NOT load a second one. It SHALL still send its consent calls to the existing Clarity instance.

#### Scenario: Clarity in the GTM container
- **WHEN** a Clarity tag from another source is present and the visitor grants analytics
- **THEN** only one Clarity tag is on the page and it receives `consentv2` with `analytics_Storage: 'granted'`
