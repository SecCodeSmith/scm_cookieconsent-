# Graph Report - scm_tracking-proposal  (2026-12-12)

## Corpus Check
- 255 files · ~320,488 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: .tpl 6, (none) 5, .css 2)

## Summary
- 4102 nodes · 7264 edges · 229 communities (186 shown, 43 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 939 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0f0d9647`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- .installConfig
- Proposal
- scm_cookieconsent.js
- openspec-apply-change skill
- scm_cookieconsent.min.js
- scm_ecommerce.js
- scm_cookieconsent.php
- Requirements
- Polish cookie consent modal screenshot (banner-modal-pl.png)
- Project logo (glowing hammer over Matrix-style binary rain)
- cookie-bite.svg
- dispatchPurchase
- Requirement: Form validation errors
- scm_friction.js
- 10-purchase-ledger.spec.js
- friction-behaviour.test.js
- scm_engagement.js
- ADDED Requirements
- specs/helpers.js
- ADDED Requirements
- engagement.test.js
- .recordsTokenIsValid
- loadStorefront
- bootstrap-consent.test.js
- ref_node_test
- .buildEcommercePageData
- e2e/package.json
- unit/package.json
- ScmPurchaseLedgerTest
- stack.sh
- Proposal
- ADDED Requirements
- Requirement: No form values or personal data in friction events
- Requirements
- Requirement: Search with no results
- Requirement: Abandoned form
- Requirement: Add-to-cart refused
- Requirement: Behaviour listeners run only under analytics consent
- Requirement: Dead click
- Requirement: Delivery and common parameters
- Requirement: Out-of-stock product viewed
- Spec Delta
- Requirement: Rage click
- Requirement: Scroll depth
- Requirement: Server-side page errors
- Requirement: Voucher rejected
- ScmPaymentStatusTokenTest
- ScmPurchaseEmissionTest
- ADDED Requirements
- ScmRateLimiterTest
- sql
- ScmClientAddressTest
- dataLayer
- 17-admin-post-only.spec.js
- ScmConsentRecordStoreTest
- ref_node_assert
- ADDED Requirements
- ScmAdminTokenTest
- Tasks
- Tasks
- .install
- cookieless-only-delivery.test.js
- composer.json
- ADDED Requirements
- ScmPurchaseValueTest
- 13-consent-records.spec.js
- ScmBannerVersionStore
- 15-value-basis.spec.js
- Requirement: Purchase blocked only for failed order states
- Consent register (S2)
- Decisions
- 12-ads-payment-complete-conversion.spec.js
- ADDED Requirements
- run.sh
- ADDED Requirements
- Requirements
- Requirements
- ADDED Requirements
- Requirements
- ADDED Requirements
- 06-consent-basic.spec.js
- ADDED Requirements
- Requirement: Checkout-start conversion event
- ADDED Requirements
- applyClarityConsent
- login
- 14-cookieless-measurement.spec.js
- Requirement: Configurable value basis
- ads-checkout-conversion.test.js
- ads-conversion-consent-withdrawal.test.js
- 06-friction.spec.js
- ScmHardeningSourcePinsTest
- product
- Decisions
- Requirements
- Requirement: Tag mode resolution
- Requirement: Tag mode resolution
- Proposal
- ScmPrestaShop9TokenCheckTest
- add-ads-checkout-conversion/proposal.md
- Proposal
- Tasks
- Proposal
- Design
- Requirement: Consent handling for conversions
- ScmConsentRecordDecisionTest
- ADDED Requirements
- Requirement: Once-only guards are recorded at delivery
- add-ads-checkout-conversion/tasks.md
- ScmConsentCsvTest
- Decisions
- payment-wait.test.js
- ScmConsentRecordStore
- renderBannerAndEcommerce
- gcm_bootstrap.src.js
- ads-paid-conversion.test.js
- Scm_CookieconsentConsentrecordModuleFrontController
- CLAUDE.md (graphify rules)
- OpenSpec config (spec-driven schema)
- terser minification build step
- ScmConsentRecordRequestTest
- formIdOf
- ScmPurchaseLedgerIntegrationTest
- add-ads-payment-complete-conversion/proposal.md
- add-consent-records/proposal.md
- ADDED Requirements
- basic-mode-scenarios.js
- ScmBannerFingerprintTest
- cookieless-measurement.test.js
- consent-record.test.js
- scm_payment_wait.js
- ScmPrestaShopSqlExecutor
- ScmPaymentStatusDecisionTest
- currency
- .newPaymentStatusSecret
- gtag-loader-fallback.test.js
- Requirement: The choice is kept at most 365 days
- Requirement: Configurable value basis
- ScmDailyRateKeyTest
- Decisions
- C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others)
- loadTags
- Decisions
- .applyTo
- Scm_Cookieconsent
- ADDED Requirements
- ScmPurchaseLedger
- Requirement: A record says whether the choice was made on the landing page
- friction-errors.test.js
- ScmNewIdBudgetTest
- external-gtag.test.js
- emitFriction
- ScmModuleConfigTest
- ScmRedTeamFixesSourcePinsTest
- clarity-diagnostics.test.js
- friction/helpers.js
- storeIsValid
- Requirement: Purchase payload completeness
- 21-hardening-lows.spec.js
- add-ads-payment-complete-conversion/design.md
- Requirement: Shopping steps are marked in Clarity
- ScmBinaryFlagTest
- ADDED Requirements
- Proposal
- MODIFIED Requirements
- harden-privacy-and-consent-register/tasks.md
- PHPUnit\Framework\TestCase
- ScmRateLimiter
- .upgrade
- upgrade-2.4.0.php
- ADDED Requirements
- Requirement: Ads conversion only after advertising consent
- Requirement: Cookieless pings carry only the click parameters of the page address
- Requirement: No optional request before a grant
- productDetailsHtml
- Requirement: A choice made before the cookieless notice is asked again
- Requirement: An invalid stored choice counts as no choice
- Requirement: GTM container mode
- Requirement: The cookieless setting is explained to the merchant
- page-address-sanitising.test.js
- Requirement: Consent Mode default does not trigger a request
- Requirement: Cookieless measurement setting
- Requirement: Queued events live only in the page
- Requirement: Stored grant on later pages
- 11-ads-checkout-conversion.spec.js
- cookie-policy-cookieless-pl.md
- ScmNewIdBudget
- scm_cookieconsent - end-to-end tests (Playwright)
- meta-pixel-consent.test.js
- 2. Implementation (until section 1 is green; no test is changed to pass, only the leader can approve a test change)
- behaviourAllowed
- Requirement: Enhanced-conversion user data under consent
- fix-gtag-loader-fallback/design.md
- fix-gtag-loader-fallback/tasks.md
- Decisions
- ScmConsentIdSignerTest
- Requirement: Cookieless-only delivery carries no typed or customer-entered values
- Decisions
- ScmNewIdPerClientCapTest
- Requirement: Funnel events under their own names
- closestMatching
- redactMessage
- Context
- ADDED Requirements
- Requirement: Payment status endpoint
- .countByActionAndPage
- Requirement: Google configs carry a sanitised page address
- gcm_bootstrap.harness.js
- Test contract (fixed by the team leader, 2026-11-21)
- ScmPurchaseValue
- Test contract: payment guard slice (team leader, binding)
- Requirement: Consent withdrawal stops Clarity
- Design
- Requirement: The coupon is the redacted voucher code
- measureScroll
- Spec Delta
- Spec Delta
- isGranted
- .newSecret

## God Nodes (most connected - your core abstractions)
1. `Scm_Cookieconsent` - 143 edges
2. `sql()` - 125 edges
3. `ScmConsentRecordStoreTest` - 75 edges
4. `loadStorefront()` - 57 edges
5. `ScmPurchaseLedgerTest` - 56 edges
6. `FakeSqlExecutor` - 46 edges
7. `ScmHardeningSourcePinsTest` - 42 edges
8. `dataLayer()` - 39 edges
9. `login()` - 38 edges
10. `ScmConsentRecordRequestTest` - 38 edges

## Surprising Connections (you probably didn't know these)
- `D3: Signed, expiring token bound to the order` --references--> `ScmPaymentStatusToken`  [INFERRED]
  openspec/changes/add-ads-payment-complete-conversion/design.md → classes/ScmPaymentStatusToken.php
- `Scenario: Failed login` --references--> `login()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/specs/ga4-friction-events/spec.md → tests/e2e/specs/04-account.spec.js
- `New Capabilities` --references--> `login()`  [INFERRED]
  openspec/changes/archive/2026-11-16-complete-ga4-ecommerce-measurement/proposal.md → tests/e2e/specs/04-account.spec.js
- `What Changes` --references--> `login()`  [INFERRED]
  openspec/changes/archive/2026-11-16-complete-ga4-ecommerce-measurement/proposal.md → tests/e2e/specs/04-account.spec.js
- `Why` --references--> `login()`  [INFERRED]
  openspec/changes/archive/2026-11-16-complete-ga4-ecommerce-measurement/proposal.md → tests/e2e/specs/04-account.spec.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Banner rendering on three fallback hooks** — readme_theme_independence, readme_renderbannerandecommerce, readme_banner_reparenting [EXTRACTED 0.95]
- **Cookie consent categories in modal** — docs_banner_modal_pl_necessary_cookies, docs_banner_modal_pl_analytics_cookies, docs_banner_modal_pl_marketing_cookies [EXTRACTED 1.00]
- **Shared store selection and project check preamble** — _claude_skills_openspec_apply_change_skill_store_selection, _claude_skills_openspec_apply_change_skill_project_check, _claude_skills_openspec_apply_change_skill_openspec_cli [INFERRED 0.85]
- **OpenSpec change lifecycle workflow** — _claude_skills_openspec_explore_skill, _claude_skills_openspec_propose_skill, _claude_skills_openspec_update_change_skill, _claude_skills_openspec_apply_change_skill, _claude_skills_openspec_sync_specs_skill, _claude_skills_openspec_archive_change_skill [INFERRED 0.95]

## Communities (229 total, 43 thin omitted)

### Community 0 - ".installConfig"
Cohesion: 0.16
Nodes (15): C0. Ground rules, C1. Names and decisions at a glance, D9. Admin, configuration and upgrade, Impact, 2. Clarity integration, D5 — Settings and payload plumbing, Impact, 3. Settings, validation and admin UI (`scm_cookieconsent.php`, `views/templates/admin/configure.tpl`) (+7 more)

### Community 1 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 2 - "scm_cookieconsent.js"
Cohesion: 0.06
Nodes (81): C6. Banner front end, D2. Order after a grant: tag, update, then events, D3. The queue stays in memory; the dataLayer sees nothing before a grant, D4. Once-guards at delivery, D5. Ads conversion needs `ad_storage`, D6. GTM mode: what the module can and cannot promise, D7. Banner: equal buttons and a footer link, D8. Retention (+73 more)

### Community 3 - "openspec-apply-change skill"
Cohesion: 0.16
Nodes (20): openspec-apply-change skill, openspec CLI, Project check (root null handling), Store selection (--store flag), Task implementation loop, openspec-archive-change skill, Archive move to dated directory, Artifact and task completion checks (+12 more)

### Community 4 - "scm_cookieconsent.min.js"
Cohesion: 0.08
Nodes (50): 0. Test tooling (supersedes design D10 "no npm dependency"), 1. Bootstrap additions (`window.SCM_GCM`), 2. Shared item helper from `scm_ecommerce.js` (added by the leader), 3. `window.SCM_EC` additions (PHP → JS), defaults in brackets, 4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`), 5. Test hooks (only when `window.__SCM_TEST__` exists before load), 6. DOM and theme seams, 8. Rules added after the first real-shop e2e run (leader, 2026-11-18) (+42 more)

### Community 5 - "scm_ecommerce.js"
Cohesion: 0.22
Nodes (22): dl(), emitList(), hasOwn(), initList(), keyOf(), lineKey(), mapItem(), miniatureOf() (+14 more)

### Community 6 - "scm_cookieconsent.php"
Cohesion: 0.10
Nodes (11): Build GitHub Actions workflow, Package module job (build.ps1), php-lint job (PHP 7.4 and 8.3), README.md (scm_cookieconsent), SCM_COOKIE_* Configuration keys, Cookie categories (DB tables), Coexistence with external marketing modules (GTM/TagConcierge), Google Consent Mode v2 (+3 more)

### Community 7 - "Requirements"
Cohesion: 0.05
Nodes (41): consent-banner-choices Specification, Purpose, Requirement: Banner motion on opening and closing, Requirement: Banner motion on screen switch and cards, Requirement: Every entry point opens the first screen, Requirement: Optional categories start switched off, Requirement: Reduced motion is instant, Requirement: Rejecting is as easy as accepting (+33 more)

### Community 8 - "Polish cookie consent modal screenshot (banner-modal-pl.png)"
Cohesion: 0.38
Nodes (6): Polish cookie consent modal screenshot (banner-modal-pl.png), Consent action buttons (Reject optional, Save choice, Accept all), Analytics cookies toggle (Google Analytics 4 / Universal Analytics), Personalization and remarketing cookies toggle, Necessary cookies toggle (always active), Privacy policy link

### Community 9 - "Project logo (glowing hammer over Matrix-style binary rain)"
Cohesion: 1.00
Nodes (3): Project logo (glowing hammer over Matrix-style binary rain), Hammer motif (smith/forge branding), Green binary code rain (hacker/security aesthetic)

### Community 11 - "dispatchPurchase"
Cohesion: 0.21
Nodes (17): D7: Conversion guards split into permission and personal data, D7: Diagnostic mode, adsConversionPermitted(), checkoutConversionValue(), checkoutTransactionId(), deliver(), dispatchCheckoutConversion(), dispatchFlat() (+9 more)

### Community 13 - "Requirement: Form validation errors"
Cohesion: 0.40
Nodes (5): Requirement: Form validation errors, Scenario: Browser blocks an empty required field, Scenario: Failed login, Scenario: Same errors after reload, Scenario: Wrong postcode at checkout

### Community 15 - "scm_friction.js"
Cohesion: 0.20
Nodes (20): cannotBeOrdered(), cartErrorMessage(), cartLineProduct(), classifyCartError(), emitCartError(), flagIsSet(), hasQuantity(), isUnavailable() (+12 more)

### Community 16 - "10-purchase-ledger.spec.js"
Cohesion: 0.06
Nodes (47): 1. Request log and failing tests first, 5. Tests, Helpers (`specs/helpers.js`), { test, expect, expectedPurchaseValue, setMode, sql, go, createVoucher, addToCart, fillGuest, fillAddress, chooseCarrier }, journey(), toAddressStep(), ADMIN, configValue() (+39 more)

### Community 17 - "friction-behaviour.test.js"
Cohesion: 0.10
Nodes (18): click(), loadFriction(), addressPage(), {
  ANALYTICS, MARKETING, fixture, product, productWithoutQuantity, outOfStockWithoutQuantity, productDetailsHtml, loadFriction, eventsOf,
  flushMutations, click, typeInto, pointerDown, focusAndType, submit, handleError,
}, assert, BURST_CASES, CATEGORY_LIST, categoryPage() (+10 more)

### Community 18 - "scm_engagement.js"
Cohesion: 0.09
Nodes (52): alreadySent(), bindWishlistBus(), bootstrapOf(), cap(), closestLink(), closestMatching(), contactMethodOf(), contains() (+44 more)

### Community 19 - "ADDED Requirements"
Cohesion: 0.05
Nodes (39): ADDED Requirements, Purpose, Requirement: Add to wishlist, Requirement: Click-to-contact, Requirement: Contact form lead, Requirement: Delivery of engagement events, Requirement: Document download, Requirement: Engagement listeners never change page behaviour (+31 more)

### Community 20 - "specs/helpers.js"
Cohesion: 0.06
Nodes (37): { test, expect, setMode, go }, crypto, expectNoPersonalData(), { test, expect, setMode, sql, go }, ADMIN, { test, expect, sql, adminPath }, NOT_MARKED_IN_CLARITY, SHOPPING_STEPS (+29 more)

### Community 21 - "ADDED Requirements"
Cohesion: 0.08
Nodes (24): ADDED Requirements, Purpose, Requirement: Clarity already present on the page, Requirement: Clarity loads only after analytics consent, Requirement: Clarity project ID setting, Requirement: Consent settings stay unchanged, Requirement: No visitor identification, Requirement: Sensitive pages are fully masked (+16 more)

### Community 22 - "engagement.test.js"
Cohesion: 0.08
Nodes (25): ADD_42, ANALYTICS, assert, click(), clickSelector(), CONTACT_LINKS, CONTACT_METHODS, ENGAGEMENT_NAMES (+17 more)

### Community 23 - ".recordsTokenIsValid"
Cohesion: 0.13
Nodes (12): Leader decisions during apply (2026-11-29), Context, Decisions, Decisions added after implementation and review (2026-11-30), Risks / Trade-offs, Capabilities, Modified Capabilities, New Capabilities (+4 more)

### Community 24 - "loadStorefront"
Cohesion: 0.11
Nodes (24): Helper (decision: add one, in `tests/unit/support/load.js`), Scenarios, Test contract - fix-gtag-loader-fallback, Unit: `tests/unit/gtag-loader-fallback.test.js`, BOOTSTRAP_SOURCE, BOOTSTRAP_TEMPLATE, CLOCK_START, completeStore() (+16 more)

### Community 25 - "bootstrap-consent.test.js"
Cohesion: 0.06
Nodes (27): assert, { CONSENT_VALIDITY_CASES }, fs, GOLDEN, googleScripts(), GRANTED_CASES, { loadStorefront }, loadWithStoredValue() (+19 more)

### Community 26 - "ref_node_test"
Cohesion: 0.12
Nodes (11): ANALYTICS, ANALYTICS_AND_MARKETING, assert, clarityPage(), { loadStorefront }, MARKETING, test, assert (+3 more)

### Community 27 - ".buildEcommercePageData"
Cohesion: 0.09
Nodes (18): Context, Context, 1. Unit-test harness and bootstrap consent accessor, 3. Friction events: shop-flow errors, 4. Friction events: behaviour (consent-gated) and empty results, 6. Version, upgrade and integration checks, 7. Red team and fixes, Tasks (+10 more)

### Community 28 - "e2e/package.json"
Cohesion: 0.13
Nodes (12): @playwright/test, terser, description, devDependencies, @playwright/test, terser, name, private (+4 more)

### Community 29 - "unit/package.json"
Cohesion: 0.22
Nodes (8): jsdom, description, devDependencies, jsdom, name, private, scripts, test

### Community 31 - "stack.sh"
Cohesion: 0.30
Nodes (13): .down.sh script, cache_clear(), console(), enable_wishlist_module(), hook_payment_modules(), require_resolvable_checkout(), SCM_E2E_PORT, stack.sh script (+5 more)

### Community 32 - "Proposal"
Cohesion: 0.29
Nodes (6): Capabilities, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 33 - "ADDED Requirements"
Cohesion: 0.33
Nodes (6): ADDED Requirements, Requirement: Filter with no results, Requirement: Friction event cap per page, Scenario: Filter with products, Scenario: Script-driven flood, Scenario: Two facets with no match

### Community 34 - "Requirement: No form values or personal data in friction events"
Cohesion: 0.33
Nodes (6): Requirement: No form values or personal data in friction events, Scenario: Error message containing an e-mail, Scenario: Error message with a phone number, Scenario: Long message, Scenario: Message echoes a typed name, Scenario: Payload inspected

### Community 35 - "Requirements"
Cohesion: 0.06
Nodes (33): ga4-ecommerce-events Specification, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape, Requirement: Product detail view (+25 more)

### Community 36 - "Requirement: Search with no results"
Cohesion: 0.40
Nodes (5): Requirement: Search with no results, Scenario: Empty search, Scenario: Search term with an e-mail, Scenario: Term with results, Scenario: Unknown term

### Community 37 - "Requirement: Abandoned form"
Cohesion: 0.50
Nodes (4): Requirement: Abandoned form, Scenario: Form submitted, Scenario: Search box, Scenario: Visitor leaves the address step

### Community 38 - "Requirement: Add-to-cart refused"
Cohesion: 0.50
Nodes (4): Requirement: Add-to-cart refused, Scenario: Below minimum quantity, Scenario: Quantity above stock, Scenario: Successful add to cart

### Community 39 - "Requirement: Behaviour listeners run only under analytics consent"
Cohesion: 0.50
Nodes (4): Requirement: Behaviour listeners run only under analytics consent, Scenario: Analytics consent not given, Scenario: Consent granted during the visit, Scenario: Consent withdrawn

### Community 40 - "Requirement: Dead click"
Cohesion: 0.50
Nodes (4): Requirement: Dead click, Scenario: Click on a product image without zoom, Scenario: Click that opens something, Scenario: Many dead clicks

### Community 41 - "Requirement: Delivery and common parameters"
Cohesion: 0.50
Nodes (4): Requirement: Delivery and common parameters, Scenario: Event fired before tag mode is resolved, Scenario: Friction event in direct gtag.js mode, Scenario: Friction event in GTM mode

### Community 42 - "Requirement: Out-of-stock product viewed"
Cohesion: 0.50
Nodes (4): Requirement: Out-of-stock product viewed, Scenario: Back-orders allowed, Scenario: Unavailable combination, Scenario: Unavailable product

### Community 44 - "Requirement: Rage click"
Cohesion: 0.67
Nodes (3): Requirement: Rage click, Scenario: Normal double click, Scenario: Visitor hammers a button

### Community 45 - "Requirement: Scroll depth"
Cohesion: 0.67
Nodes (3): Requirement: Scroll depth, Scenario: Read to the middle, Scenario: Scroll back up and down

### Community 46 - "Requirement: Server-side page errors"
Cohesion: 0.67
Nodes (3): Requirement: Server-side page errors, Scenario: Page without errors, Scenario: Payment module returns an error

### Community 47 - "Requirement: Voucher rejected"
Cohesion: 0.67
Nodes (3): Requirement: Voucher rejected, Scenario: Accepted voucher, Scenario: Unknown code

### Community 48 - "ScmPaymentStatusTokenTest"
Cohesion: 0.06
Nodes (16): ScmPaymentStatusToken, ADDED Requirements, Requirement: Module admin actions accept the running version's back-office token, Requirement: Module state changes require POST and a valid token, Requirement: Wrong tokens are still rejected, Scenario: Altered token on PrestaShop 9, Scenario: Category delete link replaced by a form, Scenario: Consent Mode save on PrestaShop 9 (+8 more)

### Community 49 - "ScmPurchaseEmissionTest"
Cohesion: 0.07
Nodes (3): ScmPurchaseStateGate, ScmPurchaseEmissionTest, ScmPurchaseStateGateTest

### Community 50 - "ADDED Requirements"
Cohesion: 0.05
Nodes (37): ADDED Requirements, Purpose, Requirement: Add to cart without a page reload, Requirement: Field performance budget, Requirement: Key purchase information above the fold on phones, Requirement: Lab performance gate before release, Requirement: Numeric keypad for quantity, Requirement: Sticky purchase bar on narrow viewports (+29 more)

### Community 51 - "ScmRateLimiterTest"
Cohesion: 0.06
Nodes (4): Existing tests that must change (each a `test-change(pending):` commit the leader approves), ScmBannerVersionStoreTest, ScmRateLimiterTest, FakeRowsSqlExecutor

### Community 52 - "sql"
Cohesion: 0.06
Nodes (49): C10. e2e rules (stack `scmcc-guard`, port 8097), 7. Automated staging: Docker e2e suite, arrangeStoreAt2_1_0(), arrangeStoreAt2_2_0(), arrangeStoreAt2_3_0(), choicePageColumn(), configDump(), CONSENT_TABLES (+41 more)

### Community 53 - "ScmClientAddressTest"
Cohesion: 0.07
Nodes (10): ScmClientAddress, 0. Sequencing, 1. Tests first (red, committed separately), 2. Implementation, 3. Verification, 4. Cloudflare client address (owner: the live shop is behind Cloudflare, 2026-11-22; design C14), Red-team follow-ups (2026-11-21, accepted for 2.3.0, each its own change), Workflow follow-up (+2 more)

### Community 54 - "dataLayer"
Cohesion: 0.11
Nodes (23): Requirement: No events without the consent bootstrap, Scenario: Bootstrap missing, What Changes, Requirement: Diagnostic mode, Requirement: Event payloads and logs carry no personal data, Requirement: Single owner of the e-commerce event set, Scenario: Diagnostic funnel event, Scenario: Diagnostic purchase (+15 more)

### Community 55 - "17-admin-post-only.spec.js"
Cohesion: 0.10
Nodes (33): restoreConfigRow(), choicePagesOf(), attacksOn(), backUpCategories(), categoriesAction(), categoriesState(), createConsentRecord(), createFixtureCategory() (+25 more)

### Community 56 - "ScmConsentRecordStoreTest"
Cohesion: 0.05
Nodes (3): C11. Test map, consentSettingsDump(), ScmConsentRecordStoreTest

### Community 57 - "ref_node_assert"
Cohesion: 0.07
Nodes (28): ACCEPT_ALL, assert, bannerWith(), bootstrapWith(), googleScripts(), { loadBanner }, { loadStorefront }, PARTIAL_STORES (+20 more)

### Community 58 - "ADDED Requirements"
Cohesion: 0.05
Nodes (40): ADDED Requirements, Purpose, Requirement: Banner motion on opening and closing, Requirement: Banner motion on screen switch and cards, Requirement: Every entry point opens the first screen, Requirement: Optional categories start switched off, Requirement: Reduced motion is instant, Requirement: Rejecting is as easy as accepting (+32 more)

### Community 59 - "ScmAdminTokenTest"
Cohesion: 0.14
Nodes (5): ScmAdminToken, Impact, 1. Tests first (red), 3. Verification and release, ScmAdminTokenTest

### Community 60 - "Tasks"
Cohesion: 0.12
Nodes (15): 10. Theme: sticky bar, add-to-cart path and errors, 11. Theme: performance measurement, 12. Red team, 14. Cutover and verification (outside the codebase), 15. Theme release and field check, 16. Integration, 17. Measurement and Ads playbook (added 2026-11-20; GA4/Ads/Clarity setup, outside the codebase except 17.5), 1. Baseline audit (outside the codebase; can start now) (+7 more)

### Community 61 - "Tasks"
Cohesion: 0.23
Nodes (11): 2. Loading, queue and update order (bootstrap), 4. Retention and upgrade, 5. Docs, version and release, Departures from the design (implementation, 2026-11-16), Tasks, Workflow follow-up, onChange(), paymentPreselected() (+3 more)

### Community 62 - ".install"
Cohesion: 0.12
Nodes (8): C3. Table DDL (public static `Scm_Cookieconsent::consentTablesSql()` returns the three statements as a list, used by `install()` and by the upgrade; like `purchaseTableSql()` at `scm_cookieconsent.php:310`, `ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4'`), 7. PHP contract (implementer-php), 5. Engagement events, D6 — Account events via the Context cookie, 5. Account and search events, D2: Purchase ledger with an atomic claim at render time, scm_upgrade_2_0_0_emit_from_is_set(), upgrade_module_2_0_0()

### Community 63 - "cookieless-only-delivery.test.js"
Cohesion: 0.07
Nodes (31): cookielessPage(), ANALYTICS_ONLY, assert, commands(), delivered(), DIRECT_TAGS, DROPPED_EVENTS, GTM_TAGS (+23 more)

### Community 64 - "composer.json"
Cohesion: 0.18
Nodes (10): config, platform, sort-packages, description, license, name, php, require-dev (+2 more)

### Community 65 - "ADDED Requirements"
Cohesion: 0.07
Nodes (28): ADDED Requirements, Requirement: Ads conversion follows the purchase claim, Requirement: Back-office access control, Requirement: GTM data layer format, Requirement: No new scripts, cookies or storage for conversion tracking, Requirement: No purchase for orders before the emission start time, Requirement: Orders-versus-emissions reconciliation, Requirement: Purchase emitted once per order (+20 more)

### Community 67 - "13-consent-records.spec.js"
Cohesion: 0.06
Nodes (42): arrangeCounts(), arrangeLookupRecords(), bannerData(), consentIdOf(), count(), COUNT_ACTIONS, currentRows(), DEFAULT_DESCRIPTIONS (+34 more)

### Community 68 - "ScmBannerVersionStore"
Cohesion: 0.21
Nodes (3): ScmBannerVersionStore, ScmSqlRowsExecutor, C12. Decisions recorded (one line each)

### Community 69 - "15-value-basis.spec.js"
Cohesion: 0.08
Nodes (24): countsForm(), buyAndCollect(), conversionsFor(), fs, LABELS, NET_EXPECTED, { openTabWithField, formSnapshot, postForm, getForm, actionWithToken }, path (+16 more)

### Community 70 - "Requirement: Purchase blocked only for failed order states"
Cohesion: 0.29
Nodes (7): Requirement: Purchase blocked only for failed order states, Scenario: Buyer returns from Tpay before the payment notification, Scenario: Empty block list, Scenario: Failed payment, Scenario: Held order is paid and the page is reloaded, Scenario: Unpaid offline payment, Scenario: Upgrade from 2.0.0

### Community 71 - "Consent register (S2)"
Cohesion: 0.09
Nodes (10): ScmDailyRateKey, ScmPurchaseEmission, C4. Module wiring (all on `Scm_Cookieconsent`), 1. Harness and bootstrap entry point for non-ecommerce events, D5: Value basis, computed once on the server, Audit items (S2, S3, S4 as assigned), Consent register (S2), Decisions (+2 more)

### Community 72 - "Decisions"
Cohesion: 0.10
Nodes (21): Design, Goals / Non-Goals, Migration Plan, Open Questions, D10: Above-the-fold layout at 360×640, D11: Customers who pay at Tpay and never return: measure first, then act by rate, D12: Add to cart without a reload and its error path, D13: Core Web Vitals in the field, gated in the lab (+13 more)

### Community 73 - "12-ads-payment-complete-conversion.spec.js"
Cohesion: 0.08
Nodes (29): expectedBlockedDefaults(), arrange(), crypto, forgetInLedger(), fs, markOrderFailed(), markOrderPaid(), openConfirmation() (+21 more)

### Community 74 - "ADDED Requirements"
Cohesion: 0.09
Nodes (22): ADDED Requirements, Requirement: Payment-complete conversion event, Requirement: Payment-complete conversion setting, Requirement: Payment-complete conversion status in the admin panel, Requirement: Upgrade seeds the payment-complete settings, Requirement: Wait for payment on the confirmation page, Scenario: Advertising not granted, Scenario: Consent granted on the confirmation page (+14 more)

### Community 78 - "ADDED Requirements"
Cohesion: 0.05
Nodes (40): ADDED Requirements, Purpose, Requirement: A grant loads the tag, then updates consent, then delivers queued events, Requirement: Ads conversion only after advertising consent, Requirement: Checkout events are sent once per order, Requirement: Consent Mode default does not trigger a request, Requirement: Each category loads only the tag it allows in direct mode, Requirement: GTM container mode (+32 more)

### Community 79 - "Requirements"
Cohesion: 0.05
Nodes (40): consent-gated-tag-loading Specification, Purpose, Requirement: A grant loads the tag, then updates consent, then delivers queued events, Requirement: Ads conversion only after advertising consent, Requirement: Checkout events are sent once per order, Requirement: Consent Mode default does not trigger a request, Requirement: Each category loads only the tag it allows in direct mode, Requirement: GTM container mode (+32 more)

### Community 80 - "Requirements"
Cohesion: 0.06
Nodes (30): google-tag-integration Specification, Purpose, Requirement: Ads-only direct tag alongside a container, Requirement: Container precedence, Requirement: Ecommerce event routing by mode, Requirement: Google tags load only when Consent Mode is enabled, Requirement: Pre-resolution event queue, Requirement: Routing fallback without the bootstrap (+22 more)

### Community 81 - "ADDED Requirements"
Cohesion: 0.07
Nodes (29): ADDED Requirements, Purpose, Requirement: Ads-only direct tag alongside a container, Requirement: Container precedence, Requirement: Ecommerce event routing by mode, Requirement: Google tags load only when Consent Mode is enabled, Requirement: Pre-resolution event queue, Requirement: Routing fallback without the bootstrap (+21 more)

### Community 82 - "Requirements"
Cohesion: 0.07
Nodes (27): google-ads-conversion-tracking Specification, Purpose, Requirement: Consent handling for conversions, Requirement: Conversion settings, Requirement: Conversion status in the admin panel, Requirement: Per-order de-duplication, Requirement: Purchase conversion event, Requirement: Save-time conversion warnings (+19 more)

### Community 83 - "ADDED Requirements"
Cohesion: 0.07
Nodes (26): ADDED Requirements, Purpose, Requirement: Consent handling for conversions, Requirement: Conversion settings, Requirement: Conversion status in the admin panel, Requirement: Per-order de-duplication, Requirement: Purchase conversion event, Requirement: Save-time conversion warnings (+18 more)

### Community 84 - "06-consent-basic.spec.js"
Cohesion: 0.09
Nodes (12): bannerVisible(), categoryOf(), choose(), DESKTOP, FIRST_DESKTOP, FIRST_PHONE, MODES, PHONE (+4 more)

### Community 85 - "ADDED Requirements"
Cohesion: 0.06
Nodes (35): ADDED Requirements, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Event value and currency, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape (+27 more)

### Community 86 - "Requirement: Checkout-start conversion event"
Cohesion: 0.09
Nodes (21): ADDED Requirements, Requirement: Ads conversions check consent at send time, Requirement: Checkout conversion status in the admin panel, Requirement: Checkout-start conversion event, Requirement: Checkout-start conversion setting, Requirement: Upgrade seeds the checkout label, Scenario: Advertising consent denied, Scenario: Advertising withdrawn on the same page (+13 more)

### Community 87 - "ADDED Requirements"
Cohesion: 0.15
Nodes (13): ADDED Requirements, Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirement: Sign-up event, Scenario: Empty query, Scenario: Guest checkout (+5 more)

### Community 88 - "applyClarityConsent"
Cohesion: 0.29
Nodes (11): applyClarityConsent(), clarityCookieDomains(), claritySend(), claritySetPageType(), deleteClarityCookies(), injectClarityScript(), installClarityStub(), restartClarity() (+3 more)

### Community 89 - "login"
Cohesion: 0.23
Nodes (15): Requirement: Delivery path for user events, Requirement: Login event, Scenario: Login in direct gtag.js mode, Scenario: Login in GTM mode, Scenario: Page reloaded after login, Scenario: Successful login, Scenario: Wrong password, Requirement: Delivery path for user events (+7 more)

### Community 90 - "14-cookieless-measurement.spec.js"
Cohesion: 0.04
Nodes (62): E2E: `tests/e2e/specs/18-gtag-loader-fallback.spec.js` (17 is taken twice; next free prefix 18), Scenarios, Stub change (decision: one option on `installGoogleStub`), addToCartAfterChoice(), applied, configure(), confirmationHtmls(), CONVERSION_KEYS (+54 more)

### Community 91 - "Requirement: Configurable value basis"
Cohesion: 0.07
Nodes (26): ADDED Requirements, MODIFIED Requirements, Requirement: Configurable value basis, Requirement: Consent handling for conversions, Requirement: Purchase conversion event, Scenario: ad_user_data withdrawn mid-page, Scenario: Before any choice, Scenario: Consent Mode disabled (+18 more)

### Community 92 - "ads-checkout-conversion.test.js"
Cohesion: 0.12
Nodes (12): ALL_CONSENT, ANALYTICS_ONLY, assert, CHECKOUT_PAYLOAD, CHECKOUT_VALUE_CASES, CONTAINER_TAGS, DIRECT_TAGS, FORCED_DIRECT_TAGS (+4 more)

### Community 93 - "ads-conversion-consent-withdrawal.test.js"
Cohesion: 0.10
Nodes (20): AD_USER_DATA_WITHDRAWN, ALL_CONSENT, ALL_LABELS_TAGS, ANALYTICS_ONLY, assert, CONVERSION_KEYS, DIRECT_TAGS, EVERYTHING (+12 more)

### Community 94 - "06-friction.spec.js"
Cohesion: 0.11
Nodes (18): addPlainImages(), arrangeMinimalQuantity(), arrangeStock(), PRODUCT_URL(), requestQuantity(), restorers, {
  test, expect, setMode, sql, go, goRaw, chooseConsent, createVoucher, addToCart, fillGuest, fillAddress, fillAddressFields,
  payloadOf, snapshotRows,
}, waitForQuietPage() (+10 more)

### Community 96 - "product"
Cohesion: 0.50
Nodes (4): outOfStockWithoutQuantity(), product(), productWithoutQuantity(), combination()

### Community 97 - "Decisions"
Cohesion: 0.15
Nodes (12): D1 — Mode-aware dispatch lives in the head bootstrap, resolved at `DOMContentLoaded`, with a queue, D2 — Ads conversions are sent as the native `conversion` event with `send_to`, not via GA4 import, D3 — With a GTM container the module stays hands-off by default; `ADS_FORCE_DIRECT` opts in, D4 — The purchase template stays the de-dup owner and becomes a thin caller, D6 — Versioning and upgrade, D7 — Verification without a test suite, Decisions, Design (+4 more)

### Community 98 - "Requirements"
Cohesion: 0.12
Nodes (15): ga4-user-events Specification, Purpose, Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirement: Sign-up event, Requirements (+7 more)

### Community 99 - "Requirement: Tag mode resolution"
Cohesion: 0.07
Nodes (26): ADDED Requirements, MODIFIED Requirements, Requirement: Ads data redaction is not set while cookieless measurement is on, Requirement: Ads-only direct tag alongside a container, Requirement: One Consent Mode default and no region mode, Requirement: Runtime de-duplication against external containers, Requirement: Tag mode resolution, Scenario: Admin form (+18 more)

### Community 100 - "Requirement: Tag mode resolution"
Cohesion: 0.18
Nodes (10): MODIFIED Requirements, Requirement: Pre-resolution event queue, Requirement: Tag mode resolution, Scenario: Container present, no direct Ads tag, Scenario: Container present with direct Ads tag, Scenario: Inline purchase before DOMContentLoaded, Scenario: Inline purchase without a grant, Scenario: No Google tag (+2 more)

### Community 101 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 102 - "ScmPrestaShop9TokenCheckTest"
Cohesion: 0.10
Nodes (6): ScmPrestaShop9TokenCheck, ScmPrestaShop9TokenCheckFakeBag, ScmPrestaShop9TokenCheckFakeRequest, ScmPrestaShop9TokenCheckFakeRequestStack, ScmPrestaShop9TokenCheckFakeUserTokenManager, ScmPrestaShop9TokenCheckTest

### Community 103 - "add-ads-checkout-conversion/proposal.md"
Cohesion: 0.29
Nodes (6): Capabilities, Impact, Modified Capabilities, New Capabilities, What Changes, Why

### Community 104 - "Proposal"
Cohesion: 0.29
Nodes (6): Capabilities, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 105 - "Tasks"
Cohesion: 0.29
Nodes (6): 1. Head bootstrap — tag mode, event routing, Ads conversion (`views/js/src/gcm_bootstrap.src.js`), 2. Ecommerce callers use the entry point with a safe fallback, 4. Version bump and upgrade path, 5. Integration verification, Tasks, Workflow follow-up

### Community 106 - "Proposal"
Cohesion: 0.29
Nodes (6): Capabilities, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 107 - "Design"
Cohesion: 0.29
Nodes (6): Design, Goals / Non-Goals, Migration Plan, Open Questions, Reconciliation with the in-flight changes, Risks / Trade-offs

### Community 108 - "Requirement: Consent handling for conversions"
Cohesion: 0.33
Nodes (5): MODIFIED Requirements, Requirement: Consent handling for conversions, Scenario: Consent Mode disabled, Scenario: Marketing consent denied, Scenario: Marketing consent granted

### Community 110 - "ADDED Requirements"
Cohesion: 0.10
Nodes (19): ADDED Requirements, Requirement: Admin consent register, Requirement: Banner version fingerprint, Requirement: Consent record endpoint limits, Requirement: Every saved choice is recorded, Requirement: Retention and purge, Scenario: Delete on request, Scenario: Export (+11 more)

### Community 111 - "Requirement: Once-only guards are recorded at delivery"
Cohesion: 0.33
Nodes (5): MODIFIED Requirements, Requirement: Once-only guards are recorded at delivery, Scenario: Purchase after the choice and browser storage are cleared, Scenario: Reload after delivery, Scenario: Reload before the choice

### Community 112 - "add-ads-checkout-conversion/tasks.md"
Cohesion: 0.40
Nodes (4): 1. Tests first (red), 2. Implementation, 3. Verification, 4. Follow-ups from the red team (2026-11-20)

### Community 114 - "Decisions"
Cohesion: 0.04
Nodes (43): Context, D1: The server issues the consent ID, D2: No personal data in the record, D3: Banner version = first 16 hex characters of SHA-256 over a canonical JSON, D4: Rate limits without storing IPs, D5: Same-origin and schema checks before any write, D6: Retention purge piggybacks on storefront traffic, D7: Admin register (+35 more)

### Community 115 - "payment-wait.test.js"
Cohesion: 0.15
Nodes (13): ALL_CONSENT, ANALYTICS_ONLY, assert, CONVERSION, createFakeXhr(), DIRECT_TAGS, fs, installFakeIntervals() (+5 more)

### Community 118 - "gcm_bootstrap.src.js"
Cohesion: 0.16
Nodes (22): 1. S1 bootstrap privacy (P1, P2, P3) - files: `views/js/src/gcm_bootstrap.src.js`, `views/templates/hook/gcm_bootstrap.tpl` (minified copy), comment-only in `scm_ecommerce.js`, `scm_friction.js`, `scm_engagement.js`, `scm_payment_wait.js`, bareConfig(), clickParametersOfQuery(), cookielessConfig(), cookielessPageParams(), copyOf(), grantedPageParams(), isClickParameter() (+14 more)

### Community 119 - "ads-paid-conversion.test.js"
Cohesion: 0.14
Nodes (12): ALL_CONSENT, ANALYTICS_ONLY, assert, CONTAINER_TAGS, DIRECT_TAGS, FORCED_DIRECT_TAGS, loadAfterChoice(), { loadStorefront } (+4 more)

### Community 120 - "Scm_CookieconsentConsentrecordModuleFrontController"
Cohesion: 0.08
Nodes (6): ScmClientKey, ScmSameOriginPolicy, Scm_CookieconsentConsentrecordModuleFrontController, C14. Cloudflare client address (leader, 2026-11-22), ScmClientKeyTest, ScmSameOriginPolicyTest

### Community 130 - "formIdOf"
Cohesion: 0.16
Nodes (15): batchFor(), cut(), dirtyRecordFor(), emitFormError(), fieldName(), filterQueryOf(), flushInvalidFields(), formIdOf() (+7 more)

### Community 132 - "add-ads-payment-complete-conversion/proposal.md"
Cohesion: 0.29
Nodes (6): Capabilities, Impact, Modified Capabilities, New Capabilities, What Changes, Why

### Community 133 - "add-consent-records/proposal.md"
Cohesion: 0.29
Nodes (6): Capabilities, Impact, Modified Capabilities, New Capabilities, What Changes, Why

### Community 134 - "ADDED Requirements"
Cohesion: 0.29
Nodes (6): ADDED Requirements, Requirement: Saving a choice never waits for the record, Requirement: The settings screen shows the consent ID, Scenario: First visit, Scenario: Record endpoint unavailable, Scenario: Returning visitor opens settings

### Community 135 - "basic-mode-scenarios.js"
Cohesion: 0.10
Nodes (23): assert, D12_SHOPPING_STEPS, fs, GOLDEN, isD12StepEvent(), path, { runAllBasicModeScenarios }, test (+15 more)

### Community 137 - "cookieless-measurement.test.js"
Cohesion: 0.07
Nodes (21): ACCEPT_ALL, ANALYTICS_ONLY, assert, commandsNamed(), { CONSENT_VALIDITY_CASES }, DIRECT_TAGS, GOOGLE_HOSTS, gtagCommands() (+13 more)

### Community 138 - "consent-record.test.js"
Cohesion: 0.11
Nodes (18): advance(), assert, bannerHtml(), CHOICE_ACTIONS, CHOICE_PAGE_CASES, CONFIG, FAILURES, fs (+10 more)

### Community 139 - "scm_payment_wait.js"
Cohesion: 0.73
Nodes (5): ask(), finish(), handleAnswer(), parseAnswer(), tick()

### Community 141 - "ScmPaymentStatusDecisionTest"
Cohesion: 0.09
Nodes (3): ScmPaymentStatusDecision, Scm_CookieconsentPaymentstatusModuleFrontController, ScmPaymentStatusDecisionTest

### Community 142 - "currency"
Cohesion: 0.12
Nodes (20): Requirement: Payment information event, Requirement: Purchase payload completeness, Scenario: Order with two vouchers, Scenario: Order without vouchers, Scenario: Payment option chosen, Scenario: Same option clicked twice, Requirement: Event value and currency, Requirement: Payment information event (+12 more)

### Community 144 - "gtag-loader-fallback.test.js"
Cohesion: 0.12
Nodes (13): ADS_ONLY_TAGS, ALL_CONSENT, ANALYTICS_ONLY, assert, DIRECT_TAGS, GA4_ONLY_TAGS, gtagRequests(), { loadStorefront } (+5 more)

### Community 145 - "Requirement: The choice is kept at most 365 days"
Cohesion: 0.09
Nodes (21): ADDED Requirements, MODIFIED Requirements, Requirement: Tapping outside the banner does nothing, Requirement: The advertising category states the cookie-free measurement, Requirement: The choice is kept at most 365 days, Requirement: The first banner screen states the cookie-free measurement, Scenario: Both scripts agree, Scenario: Choice missing a category added later (+13 more)

### Community 146 - "Requirement: Configurable value basis"
Cohesion: 0.33
Nodes (6): Requirement: Configurable value basis, Scenario: Discount larger than products, Scenario: Discounted order under the net basis, Scenario: Free-shipping voucher does not reduce value, Scenario: Gross basis, Scenario: Upgrade keeps gross

### Community 147 - "ScmDailyRateKeyTest"
Cohesion: 0.08
Nodes (5): ScmConsentIdSigner, ScmPrestaShopSettings, ScmSettings, ScmDailyRateKeyTest, FakeSettings

### Community 148 - "Decisions"
Cohesion: 0.18
Nodes (10): Context, D1: Send from the bootstrap at `begin_checkout` delivery, D2: `transaction_id: checkout-<cart id>`, D3: Value is the `begin_checkout` value, D4: Separate key `SCM_COOKIE_ADS_CHECKOUT_LABEL`, version 2.1.0, D5: Conversion consent is checked at send time, Decisions, Goals / Non-Goals (+2 more)

### Community 149 - "C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others)"
Cohesion: 0.17
Nodes (4): ScmConsentRecordRequest, C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others), C5. Endpoint `consentrecord`, D8: `choice_page` on the consent record

### Community 150 - "loadTags"
Cohesion: 0.27
Nodes (11): D3: Reuse an external `gtag.js`, Capabilities, Impact, Modified Capabilities, New Capabilities, Why, 2. Implementation - implementer, loadScript() (+3 more)

### Community 151 - "Decisions"
Cohesion: 0.19
Nodes (13): D10: Upgrade 2.4.0 and version, D11: Test contract, D12: Clarity shows where ad visitors drop out, D1: One validity rule in both scripts, one golden fixture, D2: The overlay does nothing; X and Escape stay, D4: Remove region mode, D6: Cookieless gate is one predicate, D9: Banner sentence, texts and docs (+5 more)

### Community 153 - "Scm_Cookieconsent"
Cohesion: 0.07
Nodes (3): C7. Admin tab "Rejestr zgód", Context, Scm_Cookieconsent

### Community 154 - "ADDED Requirements"
Cohesion: 0.12
Nodes (16): ADDED Requirements, Requirement: Every guard has a test that fails without it, Requirement: Script data is encoded in PHP, Requirement: The consent export never truncates silently, Requirement: The minified scripts equal their sources, Requirement: The privacy-policy URL is an http(s) address or a site path, Requirement: Uninstall and saving fail loudly and completely, Scenario: Guard removed (+8 more)

### Community 155 - "ScmPurchaseLedger"
Cohesion: 0.09
Nodes (16): ScmPurchaseLedger, ScmSqlExecutor, Test contract (fixed by the team leader, 2026-11-20), 1. Table, 3. Ledger class (no PrestaShop calls inside), 4. Hook flow (`hookDisplayOrderConfirmation`), 5. Admin (Konwersje tab, same form as the purchase states), 6. Tests (+8 more)

### Community 156 - "Requirement: A record says whether the choice was made on the landing page"
Cohesion: 0.11
Nodes (18): ADDED Requirements, Requirement: A record says whether the choice was made on the landing page, Requirement: The 2.4.0 schema step tolerates a concurrent run, Requirement: The register shows counts per action and landing, Scenario: Access, Scenario: Choice on a later page, Scenario: Choice on the landing page, Scenario: Counts (+10 more)

### Community 157 - "friction-errors.test.js"
Cohesion: 0.12
Nodes (17): markInvalid(), pointerDown(), {
  ANALYTICS, MODES, fixture, product, productWithoutQuantity, outOfStockWithoutQuantity, productDetailsHtml, loadFriction, eventsOf,
  frictionEventsOf, flushMutations, click, typeInto, pointerDown, markInvalid, submit, handleError,
}, assert, CLASSIFY_CASES, describe(), DESCRIBE_CASES, EVASION_CASES (+9 more)

### Community 159 - "external-gtag.test.js"
Cohesion: 0.12
Nodes (14): ADS_ONLY_TAGS, ALL_CONSENT, ANALYTICS_ONLY, assert, DIRECT_TAGS, gtagLibraryRequests(), { loadStorefront }, OWN_GTM_FORCE_DIRECT_TAGS (+6 more)

### Community 160 - "emitFriction"
Cohesion: 0.23
Nodes (13): consentBootstrapReady(), currentEc(), currentListId(), deliver(), emitFriction(), firePageEvents(), hasOwn(), mirrorToClarity() (+5 more)

### Community 163 - "clarity-diagnostics.test.js"
Cohesion: 0.14
Nodes (12): ANALYTICS_ONLY, assert, clarityPage(), clarityRunning(), DIRECT_TAGS, { loadStorefront }, PAYLOAD, PURCHASE (+4 more)

### Community 164 - "friction/helpers.js"
Cohesion: 0.12
Nodes (16): ANALYTICS, assert, eventsOf(), flushMutations(), focusAndType(), FRICTION_EVENT_NAMES, FRICTION_SCRIPT, frictionEventsOf() (+8 more)

### Community 165 - "storeIsValid"
Cohesion: 0.33
Nodes (6): D1. Tag loading moves from "every page" to "on a grant", in one function, 3. Verification, buildPayload(), isWithinLifetime(), madeBeforeCookielessNotice(), storeIsValid()

### Community 166 - "Requirement: Purchase payload completeness"
Cohesion: 0.18
Nodes (10): MODIFIED Requirements, Requirement: Event value and currency, Requirement: Purchase payload completeness, Scenario: Add two units, Scenario: Gross basis is unchanged, Scenario: Net basis payload, Scenario: Numbers are numbers, Scenario: Order with two vouchers (+2 more)

### Community 167 - "21-hardening-lows.spec.js"
Cohesion: 0.13
Nodes (17): createdVouchers, { execFileSync }, fireGdprHook(), fireGdprHookWithEmail(), fireGdprHookWithId(), GDPR_HOOKS, hookRows(), ledgerIds() (+9 more)

### Community 168 - "add-ads-payment-complete-conversion/design.md"
Cohesion: 0.15
Nodes (12): D1: One path, always through the status endpoint, D2: "Paid" means PrestaShop's paid order history, D3: Signed, expiring token bound to the order, D4: Server-side once and a per-order check cap in the ledger, D5: The status endpoint, D7: Version 2.2.0, Decisions, Goals / Non-Goals (+4 more)

### Community 169 - "Requirement: Shopping steps are marked in Clarity"
Cohesion: 0.20
Nodes (9): ADDED Requirements, Requirement: Shopping steps are marked in Clarity, Scenario: Add to cart with Clarity running, Scenario: Analytics denied, cookieless measurement on, Scenario: Clarity from another source, Scenario: Event outside the list, Scenario: Events queued before consent, Scenario: Purchase sent once (+1 more)

### Community 171 - "ADDED Requirements"
Cohesion: 0.22
Nodes (8): ADDED Requirements, Requirement: Cookieless measurement after a choice, Requirement: Non-Google tags need their own consent, Scenario: Later page from the stored choice, Scenario: No choice, Scenario: Partial choice, Scenario: Reject on the choice page, Scenario: Reject with the setting on

### Community 172 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 173 - "MODIFIED Requirements"
Cohesion: 0.25
Nodes (8): MODIFIED Requirements, Requirement: Each category loads only the tag it allows in direct mode, Requirement: Withdrawing consent, Scenario: Analytics only, Scenario: Analytics switched off, Scenario: Marketing granted later on the same page, Scenario: Reject with the setting on, Scenario: Withdrawal with the setting on

### Community 174 - "harden-privacy-and-consent-register/tasks.md"
Cohesion: 0.16
Nodes (7): 0. Order and ownership (design D27), 4. S4 dependencies and docs - files: `tests/e2e/package.json`, `package-lock.json`, `tests/unit/check-bootstrap-min.js`, `build.ps1`, `.gitignore`, `graphify-out/` (untrack), `README.md`, `tests/php/composer.json`/`composer.lock`, 5. Verification, 6. Audit and red team, 7. Audit items (added later), 8. Release, ScmDocumentationTest

### Community 175 - "PHPUnit\Framework\TestCase"
Cohesion: 0.09
Nodes (4): ScmPrivacyUrl, ScmPrestaShopSqlExecutorSourcePinTest, ScmPrivacyUrlTest, ScmPurgeLockSourcePinTest

### Community 176 - "ScmRateLimiter"
Cohesion: 0.28
Nodes (4): ScmRateLimiter, S2 PHPUnit (`tests/php`), S2 review decisions (leader 2026-12-11), 2. S2 consent register (F1, F2, F3, F4, authz L1, privacy L6, audit F-M3, F-M4, F-L4, F-L10) - files: `controllers/front/consentrecord.php`, `classes/ScmConsentRecord*.php`, `ScmRateLimiter.php`, `ScmClientAddress.php`, new `ScmConsentIdSigner.php`, `ScmNewIdBudget.php`, `ScmConsentRecordDecision.php`, `views/js/scm_cookieconsent.js`, `views/js/scm_cookieconsent.min.js`, S2 regions of `scm_cookieconsent.php` (design D27)

### Community 177 - ".upgrade"
Cohesion: 0.14
Nodes (4): Requirement: Stuck sessions are marked in Clarity, Scenario: Clarity not loaded, Scenario: Rage click with Clarity running, Scenario: Scroll depth with Clarity running

### Community 178 - "upgrade-2.4.0.php"
Cohesion: 0.62
Nodes (6): scm_upgrade_2_4_0_add_choice_page_column(), scm_upgrade_2_4_0_add_counts_index(), scm_upgrade_2_4_0_has_choice_page_column(), scm_upgrade_2_4_0_has_counts_index(), scm_upgrade_2_4_0_schema_is_complete(), upgrade_module_2_4_0()

### Community 179 - "ADDED Requirements"
Cohesion: 0.17
Nodes (11): ADDED Requirements, Requirement: A failed gtag.js id is requested once and reported once, Requirement: Healthy loads and foreign scripts keep their behaviour, Requirement: The module's own gtag.js request falls back to another configured id, Scenario: A healthy library stays one request, Scenario: An id is never requested twice, Scenario: Analytics first, advertising later, Scenario: External gtag.js gets no fallback (+3 more)

### Community 180 - "Requirement: Ads conversion only after advertising consent"
Cohesion: 0.33
Nodes (6): Requirement: Ads conversion only after advertising consent, Scenario: Consent withdrawn mid-page, Scenario: Conversion before any choice, Scenario: Purchase after a reject, setting on, Scenario: Purchase with analytics only, Scenario: Purchase with everything granted

### Community 181 - "Requirement: Cookieless pings carry only the click parameters of the page address"
Cohesion: 0.33
Nodes (6): Requirement: Cookieless pings carry only the click parameters of the page address, Scenario: Granted analytics unchanged, Scenario: Order confirmation after a reject, Scenario: Parameters that are kept, Scenario: Referrer reduced to its origin, Scenario: Unknown campaign-like parameters dropped

### Community 182 - "Requirement: No optional request before a grant"
Cohesion: 0.33
Nodes (6): Requirement: No optional request before a grant, Scenario: Banner closed without a choice, Scenario: First visit, no choice, Scenario: Stale store loads nothing, Scenario: Tap on the overlay, Scenario: Visitor rejects

### Community 183 - "productDetailsHtml"
Cohesion: 0.33
Nodes (6): escapeAttribute(), fixture(), productDetailsHtml(), typeInto(), pageWithTypedValues(), productPage()

### Community 184 - "Requirement: A choice made before the cookieless notice is asked again"
Cohesion: 0.40
Nodes (5): Requirement: A choice made before the cookieless notice is asked again, Scenario: Accept all saved under 2.3.0, setting switched on, Scenario: Reject saved under 2.3.0, setting switched on, Scenario: Reject saved with the setting on, Scenario: Setting off

### Community 185 - "Requirement: An invalid stored choice counts as no choice"
Cohesion: 0.40
Nodes (5): Requirement: An invalid stored choice counts as no choice, Scenario: Complete store within its lifetime, Scenario: Future-dated store, Scenario: Lifetime shortened by the admin, Scenario: Year-old store

### Community 186 - "Requirement: GTM container mode"
Cohesion: 0.40
Nodes (5): Requirement: GTM container mode, Scenario: Container with analytics granted, Scenario: No choice in GTM mode, setting on, Scenario: Nothing granted in GTM mode, Scenario: Reject in GTM mode, setting on

### Community 187 - "Requirement: The cookieless setting is explained to the merchant"
Cohesion: 0.40
Nodes (5): Requirement: The cookieless setting is explained to the merchant, Scenario: Admin form, Scenario: README, Scenario: Shipped Polish texts, Scenario: Zip content

### Community 188 - "page-address-sanitising.test.js"
Cohesion: 0.14
Nodes (13): ALL_CONSENT, ANALYTICS_ONLY, assert, ga4Config(), GOOGLE_TAGS, grantedConfig(), { loadStorefront }, pageAt() (+5 more)

### Community 189 - "Requirement: Consent Mode default does not trigger a request"
Cohesion: 0.50
Nodes (4): Requirement: Consent Mode default does not trigger a request, Scenario: Consent Mode disabled, Scenario: Default recorded without a request, Scenario: Setting off is basic mode

### Community 190 - "Requirement: Cookieless measurement setting"
Cohesion: 0.50
Nodes (4): Requirement: Cookieless measurement setting, Scenario: Default, Scenario: Setting off after a reject, Scenario: Setting switched on by a wrong request

### Community 191 - "Requirement: Queued events live only in the page"
Cohesion: 0.50
Nodes (4): Requirement: Queued events live only in the page, Scenario: Events before a rejection, Scenario: Events before a rejection, setting on, Scenario: Navigation without a choice

### Community 192 - "Requirement: Stored grant on later pages"
Cohesion: 0.50
Nodes (4): Requirement: Stored grant on later pages, Scenario: Returning visitor who rejected, setting off, Scenario: Returning visitor who rejected, setting on, Scenario: Returning visitor with analytics granted

### Community 193 - "11-ads-checkout-conversion.spec.js"
Cohesion: 0.16
Nodes (10): ADVERTISING_HOSTS, fillPolishAddress(), openIntegrations(), placeBankWireOrderFromCheckout(), RESTORED_KEYS, savedConfig, saveIntegrations(), setConfig() (+2 more)

### Community 196 - "scm_cookieconsent - end-to-end tests (Playwright)"
Cohesion: 0.33
Nodes (5): Notes, Prerequisites, Running, scm_cookieconsent - end-to-end tests (Playwright), What each spec covers

### Community 197 - "meta-pixel-consent.test.js"
Cohesion: 0.14
Nodes (13): AD_STORAGE, AD_USER_DATA, assert, BOTH, callsOf(), CATEGORIES, EXPECTED_START, fbqCalls() (+5 more)

### Community 198 - "2. Implementation (until section 1 is green; no test is changed to pass, only the leader can approve a test change)"
Cohesion: 0.20
Nodes (8): 0. Sequencing, 1. Tests first (red, committed separately by the tester, no production code), 2. Implementation (until section 1 is green; no test is changed to pass, only the leader can approve a test change), 4. Owner tasks (not code, after the 2.4.0 deploy), Workflow follow-up, scm_upgrade_2_3_0_tables_exist(), upgrade_module_2_3_0(), checkoutValue()

### Community 199 - "behaviourAllowed"
Cohesion: 0.21
Nodes (13): behaviourAllowed(), endBurst(), isDeadClickCandidate(), onClick(), onPointerDown(), onVisibilityChange(), pointerCursor(), recordRageClick() (+5 more)

### Community 200 - "Requirement: Enhanced-conversion user data under consent"
Cohesion: 0.40
Nodes (5): Requirement: Enhanced-conversion user data under consent, Scenario: Consent granted, Scenario: Consent withdrawn before the push, Scenario: Malformed consent cookie, Scenario: No consent

### Community 201 - "fix-gtag-loader-fallback/design.md"
Cohesion: 0.29
Nodes (6): Context, Decisions, Questions, Risks / Trade-offs, Test contract, libraryIds()

### Community 202 - "fix-gtag-loader-fallback/tasks.md"
Cohesion: 0.29
Nodes (6): 1. Tests first (red) - tester, 3. Version and docs, 4. Audit, 5. Verification, 6. Red team, 7. Release

### Community 203 - "Decisions"
Cohesion: 0.18
Nodes (12): D10. Tests, D1. Two new front-office files, one shared emitter, D2. Read-only consent accessor in the bootstrap, D3. Clarity loader in the bootstrap, after the Meta pattern, D4. Shop-flow errors, D5. Behaviour friction (consent-gated, D2), D8. Clarity mirroring, Decisions (+4 more)

### Community 205 - "Requirement: Cookieless-only delivery carries no typed or customer-entered values"
Cohesion: 0.14
Nodes (13): ADDED Requirements, Requirement: Cookieless-only delivery carries no typed or customer-entered values, Requirement: Meta Pixel and Clarity do not start on pages whose address holds a secret, Requirement: The Meta Pixel needs advertising storage and user data, Scenario: Advertising storage without user data, Scenario: Analytics granted, Scenario: Both granted, Scenario: Ordinary page (+5 more)

### Community 206 - "Decisions"
Cohesion: 0.17
Nodes (11): D2 — Item builders: `buildGa4Item()` in PHP, `mapItem()` in JS, same output, D3 — Lists: server payload on load, `updateProductList` on AJAX, delegated click for `select_item`, D4 — `view_item` on combination change, D5 — Checkout: server-detected shipping, client-detected payment, D7 — Search event and safe JSON, D8 — Version and upgrade, Decisions, Design (+3 more)

### Community 208 - "Requirement: Funnel events under their own names"
Cohesion: 0.50
Nodes (4): Requirement: Funnel events under their own names, Scenario: Add-to-cart failure, Scenario: Begin checkout reloaded, Scenario: Successful add to cart

### Community 209 - "closestMatching"
Cohesion: 0.29
Nodes (12): closestMatching(), collectTypedValues(), forgetDirtyForm(), formOf(), isElement(), isSubmitControl(), matches(), noteSubmitAttempt() (+4 more)

### Community 210 - "redactMessage"
Cohesion: 0.18
Nodes (12): decodeAtSignEntities(), digitCount(), escapeForRegExp(), normalised(), onVoucherMutation(), redactDigitRuns(), redactEmailTokens(), redactMessage() (+4 more)

### Community 211 - "Context"
Cohesion: 0.24
Nodes (10): D1 — `SCM_GCM.event(name, params)` for non-ecommerce events, Context, Context, Privacy (S1), Questions, Risks / Trade-offs, Test contract, pushUserEvent() (+2 more)

### Community 212 - "ADDED Requirements"
Cohesion: 0.18
Nodes (10): ADDED Requirements, Requirement: A deleted customer's ledger rows are deleted, Requirement: A later confirmation view re-arms the payment-check cap, Requirement: Ledger rows expire, Scenario: GDPR deletion by e-mail, Scenario: Late payment, Scenario: Old row purged, Scenario: Reload spam (+2 more)

### Community 213 - "Requirement: Payment status endpoint"
Cohesion: 0.12
Nodes (16): D6: The wait runs in a small script loaded only on the confirmation page, Requirement: Payment status endpoint, Scenario: Already reported, Scenario: Check limit reached, Scenario: Failed order, Scenario: Order predates the emission start, Scenario: Paid order first check, Scenario: Tampered or foreign token (+8 more)

### Community 215 - "Requirement: Google configs carry a sanitised page address"
Cohesion: 0.25
Nodes (7): ADDED Requirements, Requirement: Google configs carry a sanitised page address, Scenario: Cookieless allowlist unchanged, Scenario: Denylisted parameter on an unknown page, Scenario: Order confirmation with consent, Scenario: Ordinary page keeps its query, Scenario: Password reset link with consent

### Community 217 - "Test contract (fixed by the team leader, 2026-11-21)"
Cohesion: 0.33
Nodes (4): C13. Questions for the leader (not decided here), C8. Default category texts (D8, new installs only), C9. Upgrade 2.3.0 and version pins, Test contract (fixed by the team leader, 2026-11-21)

### Community 220 - "Test contract: payment guard slice (team leader, binding)"
Cohesion: 0.29
Nodes (5): 2. Gate class (pure PHP, no PrestaShop calls), 3. Hook behaviour, 4. Admin: Conversions tab, 6. Amendments (team leader, 2026-11-18, after the first implementation round), Test contract: payment guard slice (team leader, binding)

### Community 221 - "Requirement: Consent withdrawal stops Clarity"
Cohesion: 0.33
Nodes (6): Requirement: Consent withdrawal stops Clarity, Scenario: Leftover Clarity cookies with consent denied, Scenario: Next page after withdrawal, Scenario: Re-grant after withdrawal on the same page, Scenario: Withdrawal on the page, Scenario: Withdrawal with a Google tag on the page

### Community 222 - "Design"
Cohesion: 0.33
Nodes (5): Design, Goals / Non-Goals, Migration Plan, Open Questions, Risks / Trade-offs

### Community 223 - "Requirement: The coupon is the redacted voucher code"
Cohesion: 0.33
Nodes (5): ADDED Requirements, Requirement: The coupon is the redacted voucher code, Scenario: Code with an address in it, Scenario: Two codes, Scenario: Voucher without a code

### Community 224 - "measureScroll"
Cohesion: 0.50
Nodes (4): measureScroll(), onScroll(), pageHeight(), scrollPercent()

### Community 227 - "isGranted"
Cohesion: 0.33
Nodes (6): adsConversionGranted(), gtagLibraryRefused(), idStillAllowed(), inCookielessOnlyMode(), isGranted(), untriedAllowedConfiguredId()

## Knowledge Gaps
- **18 isolated node(s):** `terser`, `SCM_E2E_PORT`, `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory` (+13 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1725 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **43 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dataLayer()` connect `dataLayer` to `.installConfig`, `Proposal`, `scm_cookieconsent.min.js`, `10-purchase-ledger.spec.js`, `ADDED Requirements`, `loadTags`, `loadStorefront`, `.buildEcommercePageData`, `ADDED Requirements`, `ADDED Requirements`, `scm_cookieconsent - end-to-end tests (Playwright)`, `Consent register (S2)`, `Decisions`, `fix-gtag-loader-fallback/design.md`, `Requirement: Enhanced-conversion user data under consent`, `Decisions`, `Decisions`, `Spec Delta`, `Tasks`?**
  _High betweenness centrality (0.231) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `sql()` (e.g. with `4. Friction events: behaviour (consent-gated) and empty results` and `5. Engagement events`) actually correct?**
  _`sql()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `terser`, `SCM_E2E_PORT`, `SecCodeSmith Commercial License v1.1 header comment` to the rest of the system?**
  _18 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scm_cookieconsent.js` be split into smaller, more focused modules?**
  _Cohesion score 0.05506549051055867 - nodes in this community are weakly interconnected._
- **Why does `loadStorefront()` connect `loadStorefront` to `scm_cookieconsent.min.js`, `basic-mode-scenarios.js`, `cookieless-measurement.test.js`, `consent-record.test.js`, `gtag-loader-fallback.test.js`, `friction-behaviour.test.js`, `engagement.test.js`, `bootstrap-consent.test.js`, `ref_node_test`, `external-gtag.test.js`, `clarity-diagnostics.test.js`, `friction/helpers.js`, `dataLayer`, `ref_node_assert`, `page-address-sanitising.test.js`, `cookieless-only-delivery.test.js`, `meta-pixel-consent.test.js`, `ads-checkout-conversion.test.js`, `ads-conversion-consent-withdrawal.test.js`, `payment-wait.test.js`, `ads-paid-conversion.test.js`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `ScmConsentRecordStoreTest` (e.g. with `S2 PHPUnit (`tests/php`)` and `2. S2 consent register (F1, F2, F3, F4, authz L1, privacy L6, audit F-M3, F-M4, F-L4, F-L10) - files: `controllers/front/consentrecord.php`, `classes/ScmConsentRecord*.php`, `ScmRateLimiter.php`, `ScmClientAddress.php`, new `ScmConsentIdSigner.php`, `ScmNewIdBudget.php`, `ScmConsentRecordDecision.php`, `views/js/scm_cookieconsent.js`, `views/js/scm_cookieconsent.min.js`, S2 regions of `scm_cookieconsent.php` (design D27)`) actually correct?**
  _`ScmConsentRecordStoreTest` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `scm_cookieconsent.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08490566037735849 - nodes in this community are weakly interconnected._