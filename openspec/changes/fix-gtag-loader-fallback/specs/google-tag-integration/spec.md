## ADDED Requirements

### Requirement: The module's own gtag.js request falls back to another configured id
When the module itself requests `gtag.js` and the request fails, the module SHALL request `gtag.js` once more with the next directly configured id of the page that has not been tried yet, without pushing the queued `js`, `config` or event commands again. If the library failed and a later grant configures a new id, the module SHALL request the library with that id.

#### Scenario: GA4 id fails, the Ads id loads the library
- **GIVEN** direct mode with a GA4 id and an Ads id, and analytics and advertising granted
- **WHEN** the gtag.js request for the GA4 id fails
- **THEN** gtag.js is requested once more with the Ads id, no `js` or `config` command is pushed a second time, and a later purchase still pushes the Ads `conversion` event

#### Scenario: Only one id is configured and it fails
- **GIVEN** direct mode with only a GA4 id, analytics granted
- **WHEN** the gtag.js request for it fails
- **THEN** no second request is made and one console warning names the id

#### Scenario: Analytics first, advertising later
- **GIVEN** direct mode with both ids, analytics granted first and the GA4 request failed
- **WHEN** advertising is granted later
- **THEN** gtag.js is requested with the Ads id, and the GA4 id is not requested again

### Requirement: A failed gtag.js id is requested once and reported once
Each id SHALL be requested at most once per page, with no retry of the same id and no timer. A failed id SHALL produce one console warning naming the module and the id, and no `dataLayer` event, beacon or server call.

#### Scenario: An id is never requested twice
- **GIVEN** both ids configured and every request failing
- **WHEN** the page grants, fails, and grants again
- **THEN** each id was requested exactly once and each produced one warning

### Requirement: Healthy loads and foreign scripts keep their behaviour
A healthy request SHALL stay a single request with the first configured id. An external gtag.js and a GTM container SHALL keep their behaviour, with no fallback.

#### Scenario: A healthy library stays one request
- **GIVEN** direct mode with both ids and both granted
- **WHEN** the library loads
- **THEN** exactly one gtag.js request was made, with the GA4 id, and no warning

#### Scenario: External gtag.js gets no fallback
- **GIVEN** another module printed a gtag.js script and direct mode is configured
- **WHEN** that script fails
- **THEN** the module makes no gtag.js request

#### Scenario: GTM container unchanged
- **GIVEN** a GTM container id is configured
- **WHEN** a grant happens
- **THEN** the module requests only gtm.js, once, as before
