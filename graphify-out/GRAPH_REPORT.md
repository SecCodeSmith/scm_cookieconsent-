# Graph Report - scm_tracking-proposal  (2026-11-22)

## Corpus Check
- 157 files · ~215,000 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: .tpl 6, (none) 5, .css 2)

## Summary
- 2589 nodes · 4401 edges · 157 communities (129 shown, 28 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 554 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `cf4343c7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- .getAllConfig
- Test contract: payment guard slice (team leader, binding)
- scm_cookieconsent.js
- openspec-apply-change skill
- scm_cookieconsent.min.js
- scm_ecommerce.js
- scm_cookieconsent PrestaShop module
- Requirements
- Polish cookie consent modal screenshot (banner-modal-pl.png)
- Project logo (glowing hammer over Matrix-style binary rain)
- cookie-bite.svg
- gcm_bootstrap.src.js
- Requirement: Form validation errors
- scm_friction.js
- specs/helpers.js
- friction-behaviour.test.js
- scm_engagement.js
- ADDED Requirements
- Decisions
- ADDED Requirements
- engagement.test.js
- Scm_Cookieconsent
- load.js
- bootstrap-consent.test.js
- clarity.test.js
- Tasks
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
- ScmPurchaseStateGateTest
- ADDED Requirements
- friction-errors.test.js
- sql
- Requirement: Funnel events under their own names
- dataLayer
- 09-payment-guard.spec.js
- ScmConsentRecordStoreTest
- friction/helpers.js
- ADDED Requirements
- .install
- Tasks
- loadTags
- .buildEcommercePageData
- 06-friction.spec.js
- composer.json
- ADDED Requirements
- Capabilities
- 13-consent-records.spec.js
- Requirement: Enhanced-conversion user data under consent
- Requirement: Purchase emitted once per order
- Requirement: Purchase blocked only for failed order states
- ScmPrestaShopSqlExecutor
- Decisions
- 12-ads-payment-complete-conversion.spec.js
- Requirement: Payment status endpoint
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
- closestMatching
- login
- 11-ads-checkout-conversion.spec.js
- currency
- ads-checkout-conversion.test.js
- ads-conversion-consent-withdrawal.test.js
- formIdOf
- D1. Two new front-office files, one shared emitter
- emitFriction
- Decisions
- Requirements
- mapItem
- Requirement: Tag mode resolution
- Proposal
- productDetailsHtml
- add-ads-checkout-conversion/proposal.md
- Proposal
- Tasks
- Proposal
- Design
- Requirement: Consent handling for conversions
- 2. Loading, queue and update order (bootstrap)
- ADDED Requirements
- Requirement: Once-only guards are recorded at delivery
- add-ads-checkout-conversion/tasks.md
- ScmConsentCsvTest
- ScmConsentRecordStore
- payment-wait.test.js
- Requirement: Orders-versus-emissions reconciliation
- renderBannerAndEcommerce
- Decisions
- ads-paid-conversion.test.js
- ScmClientKey
- CLAUDE.md (graphify rules)
- OpenSpec config (spec-driven schema)
- terser minification build step
- ScmConsentRecordRequestTest
- redactMessage
- ScmPurchaseLedgerIntegrationTest
- add-ads-payment-complete-conversion/proposal.md
- add-consent-records/proposal.md
- ADDED Requirements
- loadFriction
- ScmBannerFingerprintTest
- add-consent-records/tasks.md
- consent-record.test.js
- scm_payment_wait.js
- .consentRecordStore
- handleError
- ScmDailyRateKey
- .newPaymentStatusSecret
- Requirement: Sign-up event
- eventsOf
- watchForPageReaction
- ScmDailyRateKeyTest
- Decisions
- C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others)
- Decisions
- dispatchPurchase
- adsConversionAllowed
- .renderBannerAndEcommerce
- Requirement: Back-office access control
- Requirement: Product list view
- Spec Delta

## God Nodes (most connected - your core abstractions)
1. `Scm_Cookieconsent` - 118 edges
2. `sql()` - 78 edges
3. `ScmConsentRecordStoreTest` - 39 edges
4. `login()` - 36 edges
5. `ScmPurchaseLedgerTest` - 36 edges
6. `FakeSqlExecutor` - 32 edges
7. `dataLayer()` - 32 edges
8. `ScmPaymentStatusTokenTest` - 28 edges
9. `loadStorefront()` - 28 edges
10. `go()` - 24 edges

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

## Communities (157 total, 28 thin omitted)

### Community 0 - ".getAllConfig"
Cohesion: 0.18
Nodes (14): C0. Ground rules, C1. Names and decisions at a glance, D9. Admin, configuration and upgrade, 2. Clarity integration, D5 — Settings and payload plumbing, Impact, 3. Settings, validation and admin UI (`scm_cookieconsent.php`, `views/templates/admin/configure.tpl`), D10. Release (+6 more)

### Community 1 - "Test contract: payment guard slice (team leader, binding)"
Cohesion: 0.29
Nodes (5): 2. Gate class (pure PHP, no PrestaShop calls), 3. Hook behaviour, 4. Admin: Conversions tab, 6. Amendments (team leader, 2026-11-18, after the first implementation round), Test contract: payment guard slice (team leader, binding)

### Community 2 - "scm_cookieconsent.js"
Cohesion: 0.09
Nodes (55): C6. Banner front end, acceptAll(), afterMotion(), applyToggleState(), bannerAttribute(), collapseAll(), consentIdOf(), deleteCookie() (+47 more)

### Community 3 - "openspec-apply-change skill"
Cohesion: 0.16
Nodes (20): openspec-apply-change skill, openspec CLI, Project check (root null handling), Store selection (--store flag), Task implementation loop, openspec-archive-change skill, Archive move to dated directory, Artifact and task completion checks (+12 more)

### Community 4 - "scm_cookieconsent.min.js"
Cohesion: 0.09
Nodes (40): 0. Test tooling (supersedes design D10 "no npm dependency"), 1. Bootstrap additions (`window.SCM_GCM`), 2. Shared item helper from `scm_ecommerce.js` (added by the leader), 3. `window.SCM_EC` additions (PHP → JS), defaults in brackets, 4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`), 5. Test hooks (only when `window.__SCM_TEST__` exists before load), 6. DOM and theme seams, 8. Rules added after the first real-shop e2e run (leader, 2026-11-18) (+32 more)

### Community 5 - "scm_ecommerce.js"
Cohesion: 0.20
Nodes (23): D1 — `SCM_GCM.event(name, params)` for non-ecommerce events, Context, dl(), emitList(), hasOwn(), initList(), keyOf(), lineKey() (+15 more)

### Community 6 - "scm_cookieconsent PrestaShop module"
Cohesion: 0.12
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

### Community 11 - "gcm_bootstrap.src.js"
Cohesion: 0.24
Nodes (16): applyClarityConsent(), applyMetaConsent(), clarityCookieDomains(), claritySend(), claritySetPageType(), copyOf(), deleteClarityCookies(), injectClarityScript() (+8 more)

### Community 13 - "Requirement: Form validation errors"
Cohesion: 0.40
Nodes (5): Requirement: Form validation errors, Scenario: Browser blocks an empty required field, Scenario: Failed login, Scenario: Same errors after reload, Scenario: Wrong postcode at checkout

### Community 15 - "scm_friction.js"
Cohesion: 0.15
Nodes (25): 3. Friction events: shop-flow errors, cannotBeOrdered(), cartErrorMessage(), cartLineProduct(), classifyCartError(), clicksAroundFirst(), distance(), emitCartError() (+17 more)

### Community 16 - "specs/helpers.js"
Cohesion: 0.07
Nodes (38): 7. Automated staging: Docker e2e suite, 4. Purchase ledger, state gate and emission start time, Helpers (`specs/helpers.js`), Notes, Prerequisites, Running, scm_cookieconsent - end-to-end tests (Playwright), What each spec covers (+30 more)

### Community 17 - "friction-behaviour.test.js"
Cohesion: 0.12
Nodes (14): click(), product(), {
  ANALYTICS, MARKETING, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  flushMutations, click, typeInto, pointerDown, focusAndType, submit, handleError,
}, assert, BURST_CASES, CATEGORY_LIST, combination(), FACET_URLS (+6 more)

### Community 18 - "scm_engagement.js"
Cohesion: 0.09
Nodes (52): alreadySent(), bindWishlistBus(), bootstrapOf(), cap(), closestLink(), closestMatching(), contactMethodOf(), contains() (+44 more)

### Community 19 - "ADDED Requirements"
Cohesion: 0.05
Nodes (39): ADDED Requirements, Purpose, Requirement: Add to wishlist, Requirement: Click-to-contact, Requirement: Contact form lead, Requirement: Delivery of engagement events, Requirement: Document download, Requirement: Engagement listeners never change page behaviour (+31 more)

### Community 20 - "Decisions"
Cohesion: 0.17
Nodes (11): D10. Tests, D2. Read-only consent accessor in the bootstrap, D3. Clarity loader in the bootstrap, after the Meta pattern, D4. Shop-flow errors, D8. Clarity mirroring, Decisions, Design, Goals / Non-Goals (+3 more)

### Community 21 - "ADDED Requirements"
Cohesion: 0.06
Nodes (34): ADDED Requirements, Purpose, Requirement: Clarity already present on the page, Requirement: Clarity loads only after analytics consent, Requirement: Clarity project ID setting, Requirement: Consent settings stay unchanged, Requirement: Consent withdrawal stops Clarity, Requirement: No visitor identification (+26 more)

### Community 22 - "engagement.test.js"
Cohesion: 0.08
Nodes (25): ADD_42, ANALYTICS, assert, click(), clickSelector(), CONTACT_LINKS, CONTACT_METHODS, ENGAGEMENT_NAMES (+17 more)

### Community 24 - "load.js"
Cohesion: 0.15
Nodes (17): BOOTSTRAP_SOURCE, BOOTSTRAP_TEMPLATE, CLOCK_START, createClock(), DEFAULT_CONFIG, DEFAULT_EC, DEFAULT_TAGS, extractMinifiedBootstrap() (+9 more)

### Community 25 - "bootstrap-consent.test.js"
Cohesion: 0.09
Nodes (19): assert, fs, GOLDEN, GRANTED_CASES, { loadStorefront }, path, test, { UPDATE_CASES } (+11 more)

### Community 26 - "clarity.test.js"
Cohesion: 0.12
Nodes (11): ANALYTICS, ANALYTICS_AND_MARKETING, assert, clarityPage(), { loadStorefront }, MARKETING, test, assert (+3 more)

### Community 27 - "Tasks"
Cohesion: 0.15
Nodes (8): 7. PHP contract (implementer-php), 1. Unit-test harness and bootstrap consent accessor, 4. Friction events: behaviour (consent-gated) and empty results, 5. Engagement events, 6. Version, upgrade and integration checks, 7. Red team and fixes, Tasks, Workflow follow-up

### Community 28 - "e2e/package.json"
Cohesion: 0.15
Nodes (11): @playwright/test, terser, description, devDependencies, @playwright/test, terser, name, private (+3 more)

### Community 29 - "unit/package.json"
Cohesion: 0.22
Nodes (8): jsdom, description, devDependencies, jsdom, name, private, scripts, test

### Community 30 - "ScmPurchaseLedgerTest"
Cohesion: 0.05
Nodes (5): ScmSameOriginPolicy, ScmBannerVersionStoreTest, FakeSqlExecutor, ScmPurchaseLedgerTest, ScmSameOriginPolicyTest

### Community 31 - "stack.sh"
Cohesion: 0.50
Nodes (8): cache_clear(), console(), hook_payment_modules(), stack.sh script, shop_exec(), sql(), sync_module(), wait_shop()

### Community 32 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 33 - "ADDED Requirements"
Cohesion: 0.33
Nodes (6): ADDED Requirements, Requirement: Filter with no results, Requirement: Friction event cap per page, Scenario: Filter with products, Scenario: Script-driven flood, Scenario: Two facets with no match

### Community 34 - "Requirement: No form values or personal data in friction events"
Cohesion: 0.33
Nodes (6): Requirement: No form values or personal data in friction events, Scenario: Error message containing an e-mail, Scenario: Error message with a phone number, Scenario: Long message, Scenario: Message echoes a typed name, Scenario: Payload inspected

### Community 35 - "Requirements"
Cohesion: 0.06
Nodes (32): ga4-ecommerce-events Specification, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape, Requirement: Payment information event (+24 more)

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

### Community 49 - "ScmPurchaseStateGateTest"
Cohesion: 0.07
Nodes (16): ScmPurchaseStateGate, Context, D1: One path, always through the status endpoint, D2: "Paid" means PrestaShop's paid order history, D3: Signed, expiring token bound to the order, D4: Server-side once and a per-order check cap in the ledger, D5: The status endpoint, D6: The wait runs in a small script loaded only on the confirmation page (+8 more)

### Community 50 - "ADDED Requirements"
Cohesion: 0.05
Nodes (37): ADDED Requirements, Purpose, Requirement: Add to cart without a page reload, Requirement: Field performance budget, Requirement: Key purchase information above the fold on phones, Requirement: Lab performance gate before release, Requirement: Numeric keypad for quantity, Requirement: Sticky purchase bar on narrow viewports (+29 more)

### Community 51 - "friction-errors.test.js"
Cohesion: 0.12
Nodes (15): markInvalid(), MODES, {
  ANALYTICS, MODES, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  frictionEventsOf, flushMutations, click, typeInto, pointerDown, markInvalid, submit, handleError,
}, assert, CLASSIFY_CASES, describe(), DESCRIBE_CASES, EVASION_CASES (+7 more)

### Community 52 - "sql"
Cohesion: 0.08
Nodes (42): arrangeStoreAt2_1_0(), arrangeStoreAt2_2_0(), CONSENT_TABLES, consentSettingsDump(), dropConsentTables(), expectedBlockedDefaults(), hooks(), HOOKS_1_8_0 (+34 more)

### Community 53 - "Requirement: Funnel events under their own names"
Cohesion: 0.50
Nodes (4): Requirement: Funnel events under their own names, Scenario: Add-to-cart failure, Scenario: Begin checkout reloaded, Scenario: Successful add to cart

### Community 54 - "dataLayer"
Cohesion: 0.14
Nodes (18): Requirement: No events without the consent bootstrap, Scenario: Bootstrap missing, Requirement: Diagnostic mode, Requirement: Event payloads and logs carry no personal data, Requirement: Single owner of the e-commerce event set, Scenario: Diagnostic funnel event, Scenario: Diagnostic purchase, Scenario: Logged-in customer journey (+10 more)

### Community 55 - "09-payment-guard.spec.js"
Cohesion: 0.13
Nodes (21): toAddressStep(), configValue(), defaultBlockedIds(), fillPolishAddress(), forgetInLedger(), ledgerRow(), moduleVersion(), OLD_ALLOW_KEYS (+13 more)

### Community 56 - "ScmConsentRecordStoreTest"
Cohesion: 0.05
Nodes (3): ScmConsentRecordStoreTest, ScmRateLimiterTest, FakeRowsSqlExecutor

### Community 57 - "friction/helpers.js"
Cohesion: 0.14
Nodes (13): ANALYTICS, assert, flushMutations(), focusAndType(), FRICTION_EVENT_NAMES, FRICTION_SCRIPT, fs, { loadStorefront, MODULE_ROOT } (+5 more)

### Community 58 - "ADDED Requirements"
Cohesion: 0.05
Nodes (40): ADDED Requirements, Purpose, Requirement: Banner motion on opening and closing, Requirement: Banner motion on screen switch and cards, Requirement: Every entry point opens the first screen, Requirement: Optional categories start switched off, Requirement: Reduced motion is instant, Requirement: Rejecting is as easy as accepting (+32 more)

### Community 59 - ".install"
Cohesion: 0.12
Nodes (11): C13. Questions for the leader (not decided here), C3. Table DDL (public static `Scm_Cookieconsent::consentTablesSql()` returns the three statements as a list, used by `install()` and by the upgrade; like `purchaseTableSql()` at `scm_cookieconsent.php:310`, `ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4'`), C8. Default category texts (D8, new installs only), C9. Upgrade 2.3.0 and version pins, Test contract (fixed by the team leader, 2026-11-21), 1. Table, Stack control, scm_upgrade_2_0_0_emit_from_is_set() (+3 more)

### Community 60 - "Tasks"
Cohesion: 0.13
Nodes (14): 10. Theme: sticky bar, add-to-cart path and errors, 11. Theme: performance measurement, 12. Red team, 14. Cutover and verification (outside the codebase), 15. Theme release and field check, 16. Integration, 17. Measurement and Ads playbook (added 2026-11-20; GA4/Ads/Clarity setup, outside the codebase except 17.5), 1. Baseline audit (outside the codebase; can start now) (+6 more)

### Community 61 - "loadTags"
Cohesion: 0.18
Nodes (11): D2. Order after a grant: tag, update, then events, 1. Request log and failing tests first, 4. Retention and upgrade, 5. Docs, version and release, Departures from the design (implementation, 2026-11-16), Tasks, Workflow follow-up, isGranted() (+3 more)

### Community 62 - ".buildEcommercePageData"
Cohesion: 0.09
Nodes (15): Context, D6. Empty results, 1. Harness and bootstrap entry point for non-ecommerce events, 2. Shared item shape and safe payload encoding, 3. Product lists and product detail, 4. Checkout funnel and purchase, 6. Version, upgrade and integration checks, Tasks (+7 more)

### Community 63 - "06-friction.spec.js"
Cohesion: 0.11
Nodes (15): arrangeMinimalQuantity(), arrangeStock(), PRODUCT_URL(), requestQuantity(), restorers, {
  test, expect, setMode, sql, go, goRaw, chooseConsent, createVoucher, addToCart, fillGuest, fillAddress, fillAddressFields,
  payloadOf, snapshotRows,
}, arrangeAttachment(), arrangeMailAccepted() (+7 more)

### Community 64 - "composer.json"
Cohesion: 0.18
Nodes (10): config, platform, sort-packages, description, license, name, php, require-dev (+2 more)

### Community 65 - "ADDED Requirements"
Cohesion: 0.10
Nodes (21): ADDED Requirements, Requirement: Ads conversion follows the purchase claim, Requirement: Configurable value basis, Requirement: GTM data layer format, Requirement: No new scripts, cookies or storage for conversion tracking, Requirement: No purchase for orders before the emission start time, Requirement: Purchase payload, Scenario: Confirmation page audit (+13 more)

### Community 66 - "Capabilities"
Cohesion: 0.67
Nodes (3): Capabilities, Modified Capabilities, New Capabilities

### Community 67 - "13-consent-records.spec.js"
Cohesion: 0.08
Nodes (35): C10. e2e rules (stack `scmcc-guard`, port 8097), bannerData(), consentIdOf(), count(), currentRows(), DEFAULT_DESCRIPTIONS, deleteFormFor(), expiredRows() (+27 more)

### Community 68 - "Requirement: Enhanced-conversion user data under consent"
Cohesion: 0.40
Nodes (5): Requirement: Enhanced-conversion user data under consent, Scenario: Consent granted, Scenario: Consent withdrawn before the push, Scenario: Malformed consent cookie, Scenario: No consent

### Community 69 - "Requirement: Purchase emitted once per order"
Cohesion: 0.40
Nodes (5): Requirement: Purchase emitted once per order, Scenario: First view of the confirmation page, Scenario: Other browser, device or cleared storage, Scenario: Page reload, Scenario: Two concurrent requests for the same order

### Community 70 - "Requirement: Purchase blocked only for failed order states"
Cohesion: 0.29
Nodes (7): Requirement: Purchase blocked only for failed order states, Scenario: Buyer returns from Tpay before the payment notification, Scenario: Empty block list, Scenario: Failed payment, Scenario: Held order is paid and the page is reloaded, Scenario: Unpaid offline payment, Scenario: Upgrade from 2.0.0

### Community 72 - "Decisions"
Cohesion: 0.11
Nodes (17): D10: Above-the-fold layout at 360×640, D11: Customers who pay at Tpay and never return: measure first, then act by rate, D13: Core Web Vitals in the field, gated in the lab, D15: Coordination with the in-flight 1.9.0 change, D16: Integration with the live consent-mode-basic 1.9.0 (team leader, 2026-11-19), D17: Block list instead of allow list (team leader, 2026-11-20, 2.0.1), D3: `value` is net product value after discounts for new installs; upgrades keep gross, D4: Purchase states and the emission start time (+9 more)

### Community 73 - "12-ads-payment-complete-conversion.spec.js"
Cohesion: 0.08
Nodes (23): arrange(), crypto, forgetInLedger(), fs, markOrderFailed(), markOrderPaid(), openIntegrations(), ORDER_CACHE (+15 more)

### Community 74 - "Requirement: Payment status endpoint"
Cohesion: 0.06
Nodes (31): ADDED Requirements, Requirement: Payment-complete conversion event, Requirement: Payment-complete conversion setting, Requirement: Payment-complete conversion status in the admin panel, Requirement: Payment status endpoint, Requirement: Upgrade seeds the payment-complete settings, Requirement: Wait for payment on the confirmation page, Scenario: Advertising not granted (+23 more)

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
Cohesion: 0.08
Nodes (16): 5. Tests, bannerVisible(), categoryOf(), choose(), DESKTOP, FIRST_DESKTOP, FIRST_PHONE, journey() (+8 more)

### Community 85 - "ADDED Requirements"
Cohesion: 0.06
Nodes (32): ADDED Requirements, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape, Requirement: Product detail view (+24 more)

### Community 86 - "Requirement: Checkout-start conversion event"
Cohesion: 0.09
Nodes (21): ADDED Requirements, Requirement: Ads conversions check consent at send time, Requirement: Checkout conversion status in the admin panel, Requirement: Checkout-start conversion event, Requirement: Checkout-start conversion setting, Requirement: Upgrade seeds the checkout label, Scenario: Advertising consent denied, Scenario: Advertising withdrawn on the same page (+13 more)

### Community 87 - "ADDED Requirements"
Cohesion: 0.12
Nodes (15): ADDED Requirements, Purpose, Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirement: Sign-up event, Scenario: Empty query (+7 more)

### Community 88 - "closestMatching"
Cohesion: 0.20
Nodes (14): closestMatching(), collectTypedValues(), forgetDirtyForm(), formOf(), isDeadClickCandidate(), isSubmitControl(), matches(), noteSubmitAttempt() (+6 more)

### Community 89 - "login"
Cohesion: 0.23
Nodes (15): Requirement: Delivery path for user events, Requirement: Login event, Scenario: Login in direct gtag.js mode, Scenario: Login in GTM mode, Scenario: Page reloaded after login, Scenario: Successful login, Scenario: Wrong password, Requirement: Delivery path for user events (+7 more)

### Community 90 - "11-ads-checkout-conversion.spec.js"
Cohesion: 0.15
Nodes (11): addToCartAfterChoice(), ADVERTISING_HOSTS, openIntegrations(), RESTORED_KEYS, savedConfig, saveIntegrations(), setConfig(), setDirectMode() (+3 more)

### Community 91 - "currency"
Cohesion: 0.12
Nodes (20): Requirement: Event value and currency, Requirement: Payment information event, Requirement: Shipping information event, Scenario: Add two units, Scenario: Carrier changed, Scenario: Delivery confirmed, Scenario: Payment option chosen, Scenario: Same option clicked twice (+12 more)

### Community 92 - "ads-checkout-conversion.test.js"
Cohesion: 0.13
Nodes (11): ALL_CONSENT, ANALYTICS_ONLY, assert, CHECKOUT_PAYLOAD, CONTAINER_TAGS, DIRECT_TAGS, FORCED_DIRECT_TAGS, loadAfterChoice() (+3 more)

### Community 93 - "ads-conversion-consent-withdrawal.test.js"
Cohesion: 0.13
Nodes (13): AD_USER_DATA_WITHDRAWN, ALL_CONSENT, ANALYTICS_ONLY, assert, DIRECT_TAGS, EVERYTHING, { loadStorefront }, pageWithAdUserDataWithdrawn() (+5 more)

### Community 94 - "formIdOf"
Cohesion: 0.19
Nodes (13): batchFor(), cut(), dirtyRecordFor(), emitFormError(), fieldName(), filterQueryOf(), flushInvalidFields(), formIdOf() (+5 more)

### Community 95 - "D1. Two new front-office files, one shared emitter"
Cohesion: 0.21
Nodes (14): D1. Two new front-office files, one shared emitter, D5. Behaviour friction (consent-gated, D2), behaviourAllowed(), describeElement(), endBurst(), isElement(), isRageBurst(), onClick() (+6 more)

### Community 96 - "emitFriction"
Cohesion: 0.23
Nodes (13): consentBootstrapReady(), currentEc(), currentListId(), deliver(), emitFriction(), firePageEvents(), hasOwn(), mirrorToClarity() (+5 more)

### Community 97 - "Decisions"
Cohesion: 0.14
Nodes (13): Context, D1 — Mode-aware dispatch lives in the head bootstrap, resolved at `DOMContentLoaded`, with a queue, D2 — Ads conversions are sent as the native `conversion` event with `send_to`, not via GA4 import, D3 — With a GTM container the module stays hands-off by default; `ADS_FORCE_DIRECT` opts in, D4 — The purchase template stays the de-dup owner and becomes a thin caller, D6 — Versioning and upgrade, D7 — Verification without a test suite, Decisions (+5 more)

### Community 98 - "Requirements"
Cohesion: 0.15
Nodes (12): ga4-user-events Specification, Purpose, Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirements, Scenario: Empty query (+4 more)

### Community 99 - "mapItem"
Cohesion: 0.16
Nodes (14): Context, D2 — Item builders: `buildGa4Item()` in PHP, `mapItem()` in JS, same output, D3 — Lists: server payload on load, `updateProductList` on AJAX, delegated click for `select_item`, D4 — `view_item` on combination change, D5 — Checkout: server-detected shipping, client-detected payment, D7 — Search event and safe JSON, D8 — Version and upgrade, Decisions (+6 more)

### Community 100 - "Requirement: Tag mode resolution"
Cohesion: 0.18
Nodes (10): MODIFIED Requirements, Requirement: Pre-resolution event queue, Requirement: Tag mode resolution, Scenario: Container present, no direct Ads tag, Scenario: Container present with direct Ads tag, Scenario: Inline purchase before DOMContentLoaded, Scenario: Inline purchase without a grant, Scenario: No Google tag (+2 more)

### Community 101 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 102 - "productDetailsHtml"
Cohesion: 0.33
Nodes (6): escapeAttribute(), fixture(), productDetailsHtml(), typeInto(), pageWithTypedValues(), productPage()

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
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 107 - "Design"
Cohesion: 0.29
Nodes (6): Design, Goals / Non-Goals, Migration Plan, Open Questions, Reconciliation with the in-flight changes, Risks / Trade-offs

### Community 108 - "Requirement: Consent handling for conversions"
Cohesion: 0.33
Nodes (5): MODIFIED Requirements, Requirement: Consent handling for conversions, Scenario: Consent Mode disabled, Scenario: Marketing consent denied, Scenario: Marketing consent granted

### Community 109 - "2. Loading, queue and update order (bootstrap)"
Cohesion: 0.60
Nodes (6): 2. Loading, queue and update order (bootstrap), onChange(), paymentPreselected(), paymentSelected(), stepIsOpen(), stepOf()

### Community 110 - "ADDED Requirements"
Cohesion: 0.10
Nodes (19): ADDED Requirements, Requirement: Admin consent register, Requirement: Banner version fingerprint, Requirement: Consent record endpoint limits, Requirement: Every saved choice is recorded, Requirement: Retention and purge, Scenario: Delete on request, Scenario: Export (+11 more)

### Community 111 - "Requirement: Once-only guards are recorded at delivery"
Cohesion: 0.33
Nodes (5): MODIFIED Requirements, Requirement: Once-only guards are recorded at delivery, Scenario: Purchase after the choice and browser storage are cleared, Scenario: Reload after delivery, Scenario: Reload before the choice

### Community 112 - "add-ads-checkout-conversion/tasks.md"
Cohesion: 0.40
Nodes (4): 1. Tests first (red), 2. Implementation, 3. Verification, 4. Follow-ups from the red team (2026-11-20)

### Community 114 - "ScmConsentRecordStore"
Cohesion: 0.06
Nodes (15): ScmBannerVersionStore, ScmConsentRecordStore, ScmPurchaseLedger, ScmRateLimiter, ScmSqlExecutor, ScmSqlRowsExecutor, Test contract (fixed by the team leader, 2026-11-20), C12. Decisions recorded (one line each) (+7 more)

### Community 115 - "payment-wait.test.js"
Cohesion: 0.15
Nodes (13): ALL_CONSENT, ANALYTICS_ONLY, assert, CONVERSION, createFakeXhr(), DIRECT_TAGS, fs, installFakeIntervals() (+5 more)

### Community 116 - "Requirement: Orders-versus-emissions reconciliation"
Cohesion: 0.50
Nodes (4): Requirement: Orders-versus-emissions reconciliation, Scenario: Held order that is now paid, Scenario: Invalid range, Scenario: Range with missing emissions

### Community 118 - "Decisions"
Cohesion: 0.13
Nodes (14): Context, D1: The server issues the consent ID, D2: No personal data in the record, D3: Banner version = first 16 hex characters of SHA-256 over a canonical JSON, D4: Rate limits without storing IPs, D5: Same-origin and schema checks before any write, D6: Retention purge piggybacks on storefront traffic, D7: Admin register (+6 more)

### Community 119 - "ads-paid-conversion.test.js"
Cohesion: 0.14
Nodes (12): ALL_CONSENT, ANALYTICS_ONLY, assert, CONTAINER_TAGS, DIRECT_TAGS, FORCED_DIRECT_TAGS, loadAfterChoice(), { loadStorefront } (+4 more)

### Community 120 - "ScmClientKey"
Cohesion: 0.11
Nodes (4): ScmClientKey, Scm_CookieconsentConsentrecordModuleFrontController, Scm_CookieconsentPaymentstatusModuleFrontController, ScmClientKeyTest

### Community 130 - "redactMessage"
Cohesion: 0.18
Nodes (12): decodeAtSignEntities(), digitCount(), escapeForRegExp(), normalised(), onVoucherMutation(), redactDigitRuns(), redactEmailTokens(), redactMessage() (+4 more)

### Community 131 - "ScmPurchaseLedgerIntegrationTest"
Cohesion: 0.09
Nodes (7): 0. Branch, 1. Tests first (red, committed separately), 2. Implementation, 3. Verification, Workflow follow-up, PdoSqlExecutor, ScmPurchaseLedgerIntegrationTest

### Community 132 - "add-ads-payment-complete-conversion/proposal.md"
Cohesion: 0.29
Nodes (6): Capabilities, Impact, Modified Capabilities, New Capabilities, What Changes, Why

### Community 133 - "add-consent-records/proposal.md"
Cohesion: 0.29
Nodes (6): Capabilities, Impact, Modified Capabilities, New Capabilities, What Changes, Why

### Community 134 - "ADDED Requirements"
Cohesion: 0.29
Nodes (6): ADDED Requirements, Requirement: Saving a choice never waits for the record, Requirement: The settings screen shows the consent ID, Scenario: First visit, Scenario: Record endpoint unavailable, Scenario: Returning visitor opens settings

### Community 135 - "loadFriction"
Cohesion: 0.29
Nodes (7): loadFriction(), addressPage(), categoryPage(), clarityPage(), scrollablePage(), sixFieldPage(), withoutBootstrap()

### Community 137 - "add-consent-records/tasks.md"
Cohesion: 0.29
Nodes (6): 0. Sequencing, 1. Tests first (red, committed separately), 2. Implementation, 3. Verification, Red-team follow-ups (2026-11-21, accepted for 2.3.0, each its own change), Workflow follow-up

### Community 138 - "consent-record.test.js"
Cohesion: 0.12
Nodes (15): assert, bannerHtml(), CONFIG, FAILURES, fs, { loadStorefront, DEFAULT_CATEGORIES, MODULE_ROOT }, NO_ID_STORE, OPTIONAL_IDS (+7 more)

### Community 139 - "scm_payment_wait.js"
Cohesion: 0.73
Nodes (5): ask(), finish(), handleAnswer(), parseAnswer(), tick()

### Community 141 - "handleError"
Cohesion: 0.50
Nodes (4): D12: Add to cart without a reload and its error path, D6: Front-office changes, 6. Front-office events, handleError()

### Community 142 - "ScmDailyRateKey"
Cohesion: 0.13
Nodes (4): ScmDailyRateKey, ScmPrestaShopSettings, ScmSettings, FakeSettings

### Community 144 - "Requirement: Sign-up event"
Cohesion: 0.67
Nodes (3): Requirement: Sign-up event, Scenario: Guest checkout, Scenario: Registration form

### Community 145 - "eventsOf"
Cohesion: 0.67
Nodes (3): eventsOf(), frictionEventsOf(), percentages()

### Community 146 - "watchForPageReaction"
Cohesion: 1.00
Nodes (3): watchForPageReaction(), finish(), react()

### Community 148 - "Decisions"
Cohesion: 0.18
Nodes (10): Context, D1: Send from the bootstrap at `begin_checkout` delivery, D2: `transaction_id: checkout-<cart id>`, D3: Value is the `begin_checkout` value, D4: Separate key `SCM_COOKIE_ADS_CHECKOUT_LABEL`, version 2.1.0, D5: Conversion consent is checked at send time, Decisions, Goals / Non-Goals (+2 more)

### Community 150 - "Decisions"
Cohesion: 0.20
Nodes (10): D1. Tag loading moves from "every page" to "on a grant", in one function, D3. The queue stays in memory; the dataLayer sees nothing before a grant, D4. Once-guards at delivery, D5. Ads conversion needs `ad_storage`, D6. GTM mode: what the module can and cannot promise, D7. Banner: equal buttons and a footer link, D8. Retention, D9. Tests: a request log, not just the dataLayer (+2 more)

### Community 151 - "dispatchPurchase"
Cohesion: 0.33
Nodes (9): D2: Purchase ledger with an atomic claim at render time, D7: Diagnostic mode, deliver(), dispatchFlat(), dispatchPurchase(), dispatchTrack(), gtag(), once() (+1 more)

### Community 152 - "adsConversionAllowed"
Cohesion: 0.28
Nodes (9): adsConversionAllowed(), adsConversionGranted(), becomeReady(), checkoutTransactionId(), dispatchCheckoutConversion(), flushCheckoutsAwaitingAds(), moduleSendsCheckoutConversion(), sendCheckoutConversion() (+1 more)

### Community 154 - "Requirement: Back-office access control"
Cohesion: 0.50
Nodes (4): Requirement: Back-office access control, Scenario: Employee without rights, Scenario: Missing or wrong token, Scenario: Settings change by GET

### Community 155 - "Requirement: Product list view"
Cohesion: 0.50
Nodes (4): Requirement: Product list view, Scenario: Category page load, Scenario: Empty list, Scenario: Facet filter applied

## Knowledge Gaps
- **17 isolated node(s):** `terser`, `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory`, `Artifact and task completion checks` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1075 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **28 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dataLayer()` connect `dataLayer` to `.getAllConfig`, `Decisions`, `Capabilities`, `ADDED Requirements`, `scm_cookieconsent.min.js`, `Requirement: Enhanced-conversion user data under consent`, `Decisions`, `Tasks`, `specs/helpers.js`, `ADDED Requirements`, `Decisions`, `load.js`, `Tasks`, `Spec Delta`, `.buildEcommercePageData`?**
  _High betweenness centrality (0.231) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `sql()` (e.g. with `4. Friction events: behaviour (consent-gated) and empty results` and `5. Engagement events`) actually correct?**
  _`sql()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `terser`, `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scm_cookieconsent.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08633879781420765 - nodes in this community are weakly interconnected._
- **Why does `loadStorefront()` connect `load.js` to `scm_cookieconsent.min.js`, `loadFriction`, `consent-record.test.js`, `payment-wait.test.js`, `engagement.test.js`, `ads-paid-conversion.test.js`, `dataLayer`, `bootstrap-consent.test.js`, `clarity.test.js`, `ads-checkout-conversion.test.js`, `ads-conversion-consent-withdrawal.test.js`, `friction/helpers.js`?**
  _High betweenness centrality (0.145) - this node is a cross-community bridge._
- **Are the 34 inferred relationships involving `login()` (e.g. with `D7. Engagement events` and `Scenario: Failed login`) actually correct?**
  _`login()` has 34 INFERRED edges - model-reasoned connections that need verification._
- **Should `scm_cookieconsent.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.08603145235892692 - nodes in this community are weakly interconnected._