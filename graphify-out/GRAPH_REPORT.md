# Graph Report - scm_tracking-proposal  (2026-11-30)

## Corpus Check
- 203 files · ~267,656 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 14 file(s) not represented in the graph (top: .tpl 6, (none) 5, .css 2)

## Summary
- 3297 nodes · 5607 edges · 195 communities (156 shown, 39 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 674 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b0dc5c0e`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- .getAllConfig
- .hookDisplayOrderConfirmation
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
- 15-value-basis.spec.js
- ADDED Requirements
- engagement.test.js
- .getContent
- loadStorefront
- bootstrap-consent.test.js
- ref_node_assert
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
- ScmRateLimiterTest
- sql
- ScmClientAddressTest
- dataLayer
- 11-ads-checkout-conversion.spec.js
- ScmConsentRecordStoreTest
- ref_node_test
- ADDED Requirements
- .install
- Tasks
- Tasks
- Decisions
- external-gtag.test.js
- composer.json
- ADDED Requirements
- ScmPurchaseValueTest
- 13-consent-records.spec.js
- ScmBannerVersionStore
- Requirement: Purchase emitted once per order
- Requirement: Purchase blocked only for failed order states
- .claimPurchase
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
- 14-cookieless-measurement.spec.js
- Requirement: Configurable value basis
- ads-checkout-conversion.test.js
- ads-conversion-consent-withdrawal.test.js
- formIdOf
- behaviourAllowed
- emitFriction
- Decisions
- Requirements
- Requirement: Tag mode resolution
- Requirement: Tag mode resolution
- Proposal
- Scm_CookieconsentPaymentstatusModuleFrontController
- add-ads-checkout-conversion/proposal.md
- Proposal
- Tasks
- Proposal
- Design
- Requirement: Consent handling for conversions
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
- basic-mode-scenarios.js
- ScmBannerFingerprintTest
- cookieless-measurement.test.js
- consent-record.test.js
- scm_payment_wait.js
- ScmPrestaShopSqlExecutor
- handleError
- ScmDailyRateKey
- .newPaymentStatusSecret
- Requirement: Sign-up event
- Requirement: The choice is kept at most 365 days
- Requirement: Configurable value basis
- ScmDailyRateKeyTest
- Decisions
- C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others)
- loadTags
- Context
- .applyTo
- Scm_Cookieconsent
- Requirement: Back-office access control
- ScmPurchaseLedger
- Requirement: A record says whether the choice was made on the landing page
- friction-errors.test.js
- Requirement: Ads conversion follows the purchase claim
- Requirement: Shipping information event
- onVoucherMutation
- ScmModuleConfigTest
- ScmRedTeamFixesSourcePinsTest
- clarity-diagnostics.test.js
- friction/helpers.js
- 2. Implementation (until section 1 is green; no test is changed to pass, only the leader can approve a test change)
- Requirement: Purchase payload completeness
- PdoSqlExecutor
- ScmBannerVersionStoreTest
- Requirement: Shopping steps are marked in Clarity
- ScmBinaryFlagTest
- ADDED Requirements
- Proposal
- MODIFIED Requirements
- ScmDocumentationTest
- FakeRowsSqlExecutor
- ScmRateLimiter
- loadFriction
- upgrade-2.4.0.php
- Design
- Requirement: Ads conversion only after advertising consent
- Requirement: Cookieless pings carry only the click parameters of the page address
- Requirement: No optional request before a grant
- productDetailsHtml
- Requirement: A choice made before the cookieless notice is asked again
- Requirement: An invalid stored choice counts as no choice
- Requirement: GTM container mode
- Requirement: The cookieless setting is explained to the merchant
- Requirement: Consent Mode default does not trigger a request
- Requirement: Cookieless measurement setting
- Requirement: Queued events live only in the page
- Requirement: Stored grant on later pages
- eventsOf
- cookie-policy-cookieless-pl.md

## God Nodes (most connected - your core abstractions)
1. `Scm_Cookieconsent` - 130 edges
2. `sql()` - 93 edges
3. `ScmConsentRecordStoreTest` - 53 edges
4. `loadStorefront()` - 46 edges
5. `login()` - 36 edges
6. `ScmPurchaseLedgerTest` - 36 edges
7. `ScmConsentRecordRequestTest` - 32 edges
8. `FakeSqlExecutor` - 32 edges
9. `dataLayer()` - 32 edges
10. `currency()` - 29 edges

## Surprising Connections (you probably didn't know these)
- `Scenario: Failed login` --references--> `login()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/specs/ga4-friction-events/spec.md → tests/e2e/specs/04-account.spec.js
- `New Capabilities` --references--> `login()`  [INFERRED]
  openspec/changes/archive/2026-11-16-complete-ga4-ecommerce-measurement/proposal.md → tests/e2e/specs/04-account.spec.js
- `What Changes` --references--> `login()`  [INFERRED]
  openspec/changes/archive/2026-11-16-complete-ga4-ecommerce-measurement/proposal.md → tests/e2e/specs/04-account.spec.js
- `Why` --references--> `login()`  [INFERRED]
  openspec/changes/archive/2026-11-16-complete-ga4-ecommerce-measurement/proposal.md → tests/e2e/specs/04-account.spec.js
- `Purpose` --references--> `login()`  [INFERRED]
  openspec/changes/archive/2026-11-16-complete-ga4-ecommerce-measurement/specs/ga4-user-events/spec.md → tests/e2e/specs/04-account.spec.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Banner rendering on three fallback hooks** — readme_theme_independence, readme_renderbannerandecommerce, readme_banner_reparenting [EXTRACTED 0.95]
- **Cookie consent categories in modal** — docs_banner_modal_pl_necessary_cookies, docs_banner_modal_pl_analytics_cookies, docs_banner_modal_pl_marketing_cookies [EXTRACTED 1.00]
- **Shared store selection and project check preamble** — _claude_skills_openspec_apply_change_skill_store_selection, _claude_skills_openspec_apply_change_skill_project_check, _claude_skills_openspec_apply_change_skill_openspec_cli [INFERRED 0.85]
- **OpenSpec change lifecycle workflow** — _claude_skills_openspec_explore_skill, _claude_skills_openspec_propose_skill, _claude_skills_openspec_update_change_skill, _claude_skills_openspec_apply_change_skill, _claude_skills_openspec_sync_specs_skill, _claude_skills_openspec_archive_change_skill [INFERRED 0.95]

## Communities (195 total, 39 thin omitted)

### Community 0 - ".getAllConfig"
Cohesion: 0.08
Nodes (25): C0. Ground rules, C13. Questions for the leader (not decided here), C1. Names and decisions at a glance, C3. Table DDL (public static `Scm_Cookieconsent::consentTablesSql()` returns the three statements as a list, used by `install()` and by the upgrade; like `purchaseTableSql()` at `scm_cookieconsent.php:310`, `ENGINE=' . _MYSQL_ENGINE_ . ' DEFAULT CHARSET=utf8mb4'`), Test contract (fixed by the team leader, 2026-11-21), D9. Admin, configuration and upgrade, 2. Clarity integration, D5 — Settings and payload plumbing (+17 more)

### Community 1 - ".hookDisplayOrderConfirmation"
Cohesion: 0.13
Nodes (14): D7 — Search event and safe JSON, 1. Harness and bootstrap entry point for non-ecommerce events, 2. Shared item shape and safe payload encoding, 3. Product lists and product detail, 4. Checkout funnel and purchase, 6. Version, upgrade and integration checks, Tasks, Workflow follow-up (+6 more)

### Community 2 - "scm_cookieconsent.js"
Cohesion: 0.07
Nodes (70): C6. Banner front end, D2. Order after a grant: tag, update, then events, D3. The queue stays in memory; the dataLayer sees nothing before a grant, D4. Once-guards at delivery, D5. Ads conversion needs `ad_storage`, D6. GTM mode: what the module can and cannot promise, D7. Banner: equal buttons and a footer link, D8. Retention (+62 more)

### Community 3 - "openspec-apply-change skill"
Cohesion: 0.16
Nodes (20): openspec-apply-change skill, openspec CLI, Project check (root null handling), Store selection (--store flag), Task implementation loop, openspec-archive-change skill, Archive move to dated directory, Artifact and task completion checks (+12 more)

### Community 4 - "scm_cookieconsent.min.js"
Cohesion: 0.09
Nodes (42): 0. Test tooling (supersedes design D10 "no npm dependency"), 1. Bootstrap additions (`window.SCM_GCM`), 2. Shared item helper from `scm_ecommerce.js` (added by the leader), 3. `window.SCM_EC` additions (PHP → JS), defaults in brackets, 4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`), 5. Test hooks (only when `window.__SCM_TEST__` exists before load), 6. DOM and theme seams, 8. Rules added after the first real-shop e2e run (leader, 2026-11-18) (+34 more)

### Community 5 - "scm_ecommerce.js"
Cohesion: 0.18
Nodes (30): Context, cartId(), cartItems(), cartPayload(), currency(), dl(), emitList(), firePageEvents() (+22 more)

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
Cohesion: 0.18
Nodes (21): applyClarityConsent(), applyMetaConsent(), clarityCookieDomains(), claritySend(), claritySetPageType(), clickParametersOfQuery(), cookielessConfig(), cookielessPageParams() (+13 more)

### Community 13 - "Requirement: Form validation errors"
Cohesion: 0.40
Nodes (5): Requirement: Form validation errors, Scenario: Browser blocks an empty required field, Scenario: Failed login, Scenario: Same errors after reload, Scenario: Wrong postcode at checkout

### Community 15 - "scm_friction.js"
Cohesion: 0.16
Nodes (23): 3. Friction events: shop-flow errors, cannotBeOrdered(), cartErrorMessage(), cartLineProduct(), classifyCartError(), emitCartError(), flagIsSet(), itemOf() (+15 more)

### Community 16 - "specs/helpers.js"
Cohesion: 0.05
Nodes (59): C10. e2e rules (stack `scmcc-guard`, port 8097), 1. Request log and failing tests first, 5. Tests, Helpers (`specs/helpers.js`), Prerequisites, Running, scm_cookieconsent - end-to-end tests (Playwright), What each spec covers (+51 more)

### Community 17 - "friction-behaviour.test.js"
Cohesion: 0.12
Nodes (14): click(), product(), {
  ANALYTICS, MARKETING, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  flushMutations, click, typeInto, pointerDown, focusAndType, submit, handleError,
}, assert, BURST_CASES, CATEGORY_LIST, combination(), FACET_URLS (+6 more)

### Community 18 - "scm_engagement.js"
Cohesion: 0.09
Nodes (53): 5. Engagement events, alreadySent(), bindWishlistBus(), bootstrapOf(), cap(), closestLink(), closestMatching(), contactMethodOf() (+45 more)

### Community 19 - "ADDED Requirements"
Cohesion: 0.05
Nodes (39): ADDED Requirements, Purpose, Requirement: Add to wishlist, Requirement: Click-to-contact, Requirement: Contact form lead, Requirement: Delivery of engagement events, Requirement: Document download, Requirement: Engagement listeners never change page behaviour (+31 more)

### Community 20 - "15-value-basis.spec.js"
Cohesion: 0.07
Nodes (36): Notes, reuseOrPlaceOrder(), countsForm(), buyAndCollect(), conversionsFor(), fs, LABELS, NET_EXPECTED (+28 more)

### Community 21 - "ADDED Requirements"
Cohesion: 0.06
Nodes (34): ADDED Requirements, Purpose, Requirement: Clarity already present on the page, Requirement: Clarity loads only after analytics consent, Requirement: Clarity project ID setting, Requirement: Consent settings stay unchanged, Requirement: Consent withdrawal stops Clarity, Requirement: No visitor identification (+26 more)

### Community 22 - "engagement.test.js"
Cohesion: 0.08
Nodes (25): ADD_42, ANALYTICS, assert, click(), clickSelector(), CONTACT_LINKS, CONTACT_METHODS, ENGAGEMENT_NAMES (+17 more)

### Community 23 - ".getContent"
Cohesion: 0.10
Nodes (3): C7. Admin tab "Rejestr zgód", Leader decisions during apply (2026-11-29), 4. Admin: Conversions tab

### Community 24 - "loadStorefront"
Cohesion: 0.14
Nodes (19): BOOTSTRAP_SOURCE, BOOTSTRAP_TEMPLATE, CLOCK_START, completeStore(), consentCookieValue(), createClock(), DEFAULT_CONFIG, DEFAULT_EC (+11 more)

### Community 25 - "bootstrap-consent.test.js"
Cohesion: 0.07
Nodes (23): assert, { CONSENT_VALIDITY_CASES }, fs, GOLDEN, googleScripts(), GRANTED_CASES, { loadStorefront }, loadWithStoredValue() (+15 more)

### Community 26 - "ref_node_assert"
Cohesion: 0.12
Nodes (11): ANALYTICS, ANALYTICS_AND_MARKETING, assert, clarityPage(), { loadStorefront }, MARKETING, test, assert (+3 more)

### Community 27 - "Tasks"
Cohesion: 0.29
Nodes (6): 1. Unit-test harness and bootstrap consent accessor, 4. Friction events: behaviour (consent-gated) and empty results, 6. Version, upgrade and integration checks, 7. Red team and fixes, Tasks, Workflow follow-up

### Community 28 - "e2e/package.json"
Cohesion: 0.13
Nodes (12): @playwright/test, terser, description, devDependencies, @playwright/test, terser, name, private (+4 more)

### Community 29 - "unit/package.json"
Cohesion: 0.22
Nodes (8): jsdom, description, devDependencies, jsdom, name, private, scripts, test

### Community 31 - "stack.sh"
Cohesion: 0.42
Nodes (9): cache_clear(), console(), hook_payment_modules(), SCM_E2E_PORT, stack.sh script, shop_exec(), sql(), sync_module() (+1 more)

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
Cohesion: 0.05
Nodes (37): ga4-ecommerce-events Specification, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Event value and currency, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape (+29 more)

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
Cohesion: 0.07
Nodes (10): ScmPaymentStatusToken, D1: One path, always through the status endpoint, D2: "Paid" means PrestaShop's paid order history, D3: Signed, expiring token bound to the order, D4: Server-side once and a per-order check cap in the ledger, D5: The status endpoint, D6: The wait runs in a small script loaded only on the confirmation page, D7: Version 2.2.0 (+2 more)

### Community 50 - "ADDED Requirements"
Cohesion: 0.05
Nodes (37): ADDED Requirements, Purpose, Requirement: Add to cart without a page reload, Requirement: Field performance budget, Requirement: Key purchase information above the fold on phones, Requirement: Lab performance gate before release, Requirement: Numeric keypad for quantity, Requirement: Sticky purchase bar on narrow viewports (+29 more)

### Community 52 - "sql"
Cohesion: 0.08
Nodes (42): 7. Automated staging: Docker e2e suite, arrangeStoreAt2_1_0(), arrangeStoreAt2_2_0(), arrangeStoreAt2_3_0(), choicePageColumn(), configDump(), CONSENT_TABLES, dropConsentTables() (+34 more)

### Community 53 - "ScmClientAddressTest"
Cohesion: 0.07
Nodes (14): ScmClientAddress, 0. Sequencing, 1. Tests first (red, committed separately), 2. Implementation, 3. Verification, 4. Cloudflare client address (owner: the live shop is behind Cloudflare, 2026-11-22; design C14), Red-team follow-ups (2026-11-21, accepted for 2.3.0, each its own change), Workflow follow-up (+6 more)

### Community 54 - "dataLayer"
Cohesion: 0.12
Nodes (21): Requirement: No events without the consent bootstrap, Scenario: Bootstrap missing, Capabilities, Modified Capabilities, New Capabilities, Requirement: Diagnostic mode, Requirement: Event payloads and logs carry no personal data, Requirement: Single owner of the e-commerce event set (+13 more)

### Community 55 - "11-ads-checkout-conversion.spec.js"
Cohesion: 0.08
Nodes (24): configValue(), defaultBlockedIds(), fillPolishAddress(), forgetInLedger(), ledgerRow(), moduleVersion(), OLD_ALLOW_KEYS, openConfirmation() (+16 more)

### Community 56 - "ScmConsentRecordStoreTest"
Cohesion: 0.07
Nodes (3): C11. Test map, consentSettingsDump(), ScmConsentRecordStoreTest

### Community 57 - "ref_node_test"
Cohesion: 0.07
Nodes (27): ACCEPT_ALL, assert, bannerWith(), bootstrapWith(), googleScripts(), { loadBanner }, { loadStorefront }, PARTIAL_STORES (+19 more)

### Community 58 - "ADDED Requirements"
Cohesion: 0.05
Nodes (40): ADDED Requirements, Purpose, Requirement: Banner motion on opening and closing, Requirement: Banner motion on screen switch and cards, Requirement: Every entry point opens the first screen, Requirement: Optional categories start switched off, Requirement: Reduced motion is instant, Requirement: Rejecting is as easy as accepting (+32 more)

### Community 59 - ".install"
Cohesion: 0.13
Nodes (8): C8. Default category texts (D8, new installs only), C9. Upgrade 2.3.0 and version pins, D4: Purchase states and the emission start time, Stack control, scm_upgrade_2_0_0_emit_from_is_set(), upgrade_module_2_0_0(), scm_upgrade_2_3_0_tables_exist(), upgrade_module_2_3_0()

### Community 60 - "Tasks"
Cohesion: 0.12
Nodes (15): 10. Theme: sticky bar, add-to-cart path and errors, 11. Theme: performance measurement, 12. Red team, 14. Cutover and verification (outside the codebase), 15. Theme release and field check, 16. Integration, 17. Measurement and Ads playbook (added 2026-11-20; GA4/Ads/Clarity setup, outside the codebase except 17.5), 1. Baseline audit (outside the codebase; can start now) (+7 more)

### Community 61 - "Tasks"
Cohesion: 0.23
Nodes (11): 2. Loading, queue and update order (bootstrap), 4. Retention and upgrade, 5. Docs, version and release, Departures from the design (implementation, 2026-11-16), Tasks, Workflow follow-up, onChange(), paymentPreselected() (+3 more)

### Community 62 - "Decisions"
Cohesion: 0.15
Nodes (12): Context, D1 — `SCM_GCM.event(name, params)` for non-ecommerce events, D2 — Item builders: `buildGa4Item()` in PHP, `mapItem()` in JS, same output, D3 — Lists: server payload on load, `updateProductList` on AJAX, delegated click for `select_item`, D4 — `view_item` on combination change, D5 — Checkout: server-detected shipping, client-detected payment, D8 — Version and upgrade, Decisions (+4 more)

### Community 63 - "external-gtag.test.js"
Cohesion: 0.07
Nodes (29): cookielessPage(), ANALYTICS_ONLY, assert, configs(), { loadStorefront }, NINE_UTM, pageAt(), { recordScriptRequestsInDataLayer } (+21 more)

### Community 64 - "composer.json"
Cohesion: 0.18
Nodes (10): config, platform, sort-packages, description, license, name, php, require-dev (+2 more)

### Community 65 - "ADDED Requirements"
Cohesion: 0.09
Nodes (22): ADDED Requirements, Purpose, Requirement: Enhanced-conversion user data under consent, Requirement: Funnel events under their own names, Requirement: GTM data layer format, Requirement: No new scripts, cookies or storage for conversion tracking, Requirement: No purchase for orders before the emission start time, Requirement: Purchase payload (+14 more)

### Community 67 - "13-consent-records.spec.js"
Cohesion: 0.07
Nodes (44): restoreConfigRow(), arrangeCounts(), arrangeLookupRecords(), bannerData(), choicePagesOf(), consentIdOf(), count(), COUNT_ACTIONS (+36 more)

### Community 68 - "ScmBannerVersionStore"
Cohesion: 0.21
Nodes (3): ScmBannerVersionStore, ScmSqlRowsExecutor, C12. Decisions recorded (one line each)

### Community 69 - "Requirement: Purchase emitted once per order"
Cohesion: 0.40
Nodes (5): Requirement: Purchase emitted once per order, Scenario: First view of the confirmation page, Scenario: Other browser, device or cleared storage, Scenario: Page reload, Scenario: Two concurrent requests for the same order

### Community 70 - "Requirement: Purchase blocked only for failed order states"
Cohesion: 0.29
Nodes (7): Requirement: Purchase blocked only for failed order states, Scenario: Buyer returns from Tpay before the payment notification, Scenario: Empty block list, Scenario: Failed payment, Scenario: Held order is paid and the page is reloaded, Scenario: Unpaid offline payment, Scenario: Upgrade from 2.0.0

### Community 71 - ".claimPurchase"
Cohesion: 0.13
Nodes (8): Context, Goals / Non-Goals, Migration Plan, Open Questions, Red-team decisions (team leader, 2026-11-21), Risks / Trade-offs, D5: Value basis, computed once on the server, checkoutValue()

### Community 72 - "Decisions"
Cohesion: 0.11
Nodes (17): Context, D10: Above-the-fold layout at 360×640, D11: Customers who pay at Tpay and never return: measure first, then act by rate, D13: Core Web Vitals in the field, gated in the lab, D15: Coordination with the in-flight 1.9.0 change, D16: Integration with the live consent-mode-basic 1.9.0 (team leader, 2026-11-19), D17: Block list instead of allow list (team leader, 2026-11-20, 2.0.1), D3: `value` is net product value after discounts for new installs; upgrades keep gross (+9 more)

### Community 73 - "12-ads-payment-complete-conversion.spec.js"
Cohesion: 0.08
Nodes (26): expectedBlockedDefaults(), arrange(), crypto, forgetInLedger(), fs, markOrderFailed(), markOrderPaid(), openIntegrations() (+18 more)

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
Cohesion: 0.09
Nodes (13): bannerVisible(), categoryOf(), choose(), DESKTOP, FIRST_DESKTOP, FIRST_PHONE, journey(), MODES (+5 more)

### Community 85 - "ADDED Requirements"
Cohesion: 0.05
Nodes (41): ADDED Requirements, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Event value and currency, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape (+33 more)

### Community 86 - "Requirement: Checkout-start conversion event"
Cohesion: 0.09
Nodes (21): ADDED Requirements, Requirement: Ads conversions check consent at send time, Requirement: Checkout conversion status in the admin panel, Requirement: Checkout-start conversion event, Requirement: Checkout-start conversion setting, Requirement: Upgrade seeds the checkout label, Scenario: Advertising consent denied, Scenario: Advertising withdrawn on the same page (+13 more)

### Community 87 - "ADDED Requirements"
Cohesion: 0.12
Nodes (15): ADDED Requirements, Purpose, Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirement: Sign-up event, Scenario: Empty query (+7 more)

### Community 88 - "closestMatching"
Cohesion: 0.21
Nodes (15): closestMatching(), collectTypedValues(), forgetDirtyForm(), formOf(), isDeadClickCandidate(), isElement(), isSubmitControl(), matches() (+7 more)

### Community 89 - "login"
Cohesion: 0.23
Nodes (15): Requirement: Delivery path for user events, Requirement: Login event, Scenario: Login in direct gtag.js mode, Scenario: Login in GTM mode, Scenario: Page reloaded after login, Scenario: Successful login, Scenario: Wrong password, Requirement: Delivery path for user events (+7 more)

### Community 90 - "14-cookieless-measurement.spec.js"
Cohesion: 0.04
Nodes (47): addToCartAfterChoice(), openFirstVisit(), applied, configure(), confirmationHtmls(), CONVERSION_KEYS, crypto, defaultCommands() (+39 more)

### Community 91 - "Requirement: Configurable value basis"
Cohesion: 0.07
Nodes (26): ADDED Requirements, MODIFIED Requirements, Requirement: Configurable value basis, Requirement: Consent handling for conversions, Requirement: Purchase conversion event, Scenario: ad_user_data withdrawn mid-page, Scenario: Before any choice, Scenario: Consent Mode disabled (+18 more)

### Community 92 - "ads-checkout-conversion.test.js"
Cohesion: 0.12
Nodes (12): ALL_CONSENT, ANALYTICS_ONLY, assert, CHECKOUT_PAYLOAD, CHECKOUT_VALUE_CASES, CONTAINER_TAGS, DIRECT_TAGS, FORCED_DIRECT_TAGS (+4 more)

### Community 93 - "ads-conversion-consent-withdrawal.test.js"
Cohesion: 0.10
Nodes (20): AD_USER_DATA_WITHDRAWN, ALL_CONSENT, ALL_LABELS_TAGS, ANALYTICS_ONLY, assert, CONVERSION_KEYS, DIRECT_TAGS, EVERYTHING (+12 more)

### Community 94 - "formIdOf"
Cohesion: 0.16
Nodes (15): batchFor(), cut(), dirtyRecordFor(), emitFormError(), fieldName(), filterQueryOf(), flushInvalidFields(), formIdOf() (+7 more)

### Community 95 - "behaviourAllowed"
Cohesion: 0.19
Nodes (13): behaviourAllowed(), clicksAroundFirst(), distance(), endBurst(), isRageBurst(), onClick(), onVisibilityChange(), recordRageClick() (+5 more)

### Community 96 - "emitFriction"
Cohesion: 0.23
Nodes (13): consentBootstrapReady(), currentEc(), currentListId(), deliver(), emitFriction(), firePageEvents(), hasOwn(), mirrorToClarity() (+5 more)

### Community 97 - "Decisions"
Cohesion: 0.14
Nodes (13): Context, D1 — Mode-aware dispatch lives in the head bootstrap, resolved at `DOMContentLoaded`, with a queue, D2 — Ads conversions are sent as the native `conversion` event with `send_to`, not via GA4 import, D3 — With a GTM container the module stays hands-off by default; `ADS_FORCE_DIRECT` opts in, D4 — The purchase template stays the de-dup owner and becomes a thin caller, D6 — Versioning and upgrade, D7 — Verification without a test suite, Decisions (+5 more)

### Community 98 - "Requirements"
Cohesion: 0.15
Nodes (12): ga4-user-events Specification, Purpose, Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirements, Scenario: Empty query (+4 more)

### Community 99 - "Requirement: Tag mode resolution"
Cohesion: 0.07
Nodes (26): ADDED Requirements, MODIFIED Requirements, Requirement: Ads data redaction is not set while cookieless measurement is on, Requirement: Ads-only direct tag alongside a container, Requirement: One Consent Mode default and no region mode, Requirement: Runtime de-duplication against external containers, Requirement: Tag mode resolution, Scenario: Admin form (+18 more)

### Community 100 - "Requirement: Tag mode resolution"
Cohesion: 0.18
Nodes (10): MODIFIED Requirements, Requirement: Pre-resolution event queue, Requirement: Tag mode resolution, Scenario: Container present, no direct Ads tag, Scenario: Container present with direct Ads tag, Scenario: Inline purchase before DOMContentLoaded, Scenario: Inline purchase without a grant, Scenario: No Google tag (+2 more)

### Community 101 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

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
Cohesion: 0.18
Nodes (3): ScmConsentRecordStore, D11: Test contract, 1. Tests first (red, committed separately by the tester, no production code)

### Community 115 - "payment-wait.test.js"
Cohesion: 0.08
Nodes (23): assert, fs, { MODULE_ROOT }, path, test, fs, path, { runAllBasicModeScenarios } (+15 more)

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
Cohesion: 0.10
Nodes (6): ScmClientKey, ScmSameOriginPolicy, Scm_CookieconsentConsentrecordModuleFrontController, C14. Cloudflare client address (leader, 2026-11-22), ScmClientKeyTest, ScmSameOriginPolicyTest

### Community 130 - "redactMessage"
Cohesion: 0.12
Nodes (18): D10. Tests, D1. Two new front-office files, one shared emitter, D2. Read-only consent accessor in the bootstrap, D3. Clarity loader in the bootstrap, after the Meta pattern, D4. Shop-flow errors, D5. Behaviour friction (consent-gated, D2), D6. Empty results, D8. Clarity mirroring (+10 more)

### Community 131 - "ScmPurchaseLedgerIntegrationTest"
Cohesion: 0.14
Nodes (6): 0. Branch, 1. Tests first (red, committed separately), 2. Implementation, 3. Verification, Workflow follow-up, ScmPurchaseLedgerIntegrationTest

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
Cohesion: 0.08
Nodes (16): ACCEPT_ALL, ANALYTICS_ONLY, assert, commandsNamed(), { CONSENT_VALIDITY_CASES }, DIRECT_TAGS, GOOGLE_HOSTS, gtagCommands() (+8 more)

### Community 138 - "consent-record.test.js"
Cohesion: 0.11
Nodes (16): assert, bannerHtml(), CHOICE_ACTIONS, CHOICE_PAGE_CASES, CONFIG, FAILURES, fs, { loadStorefront, DEFAULT_CATEGORIES, MODULE_ROOT } (+8 more)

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

### Community 145 - "Requirement: The choice is kept at most 365 days"
Cohesion: 0.09
Nodes (21): ADDED Requirements, MODIFIED Requirements, Requirement: Tapping outside the banner does nothing, Requirement: The advertising category states the cookie-free measurement, Requirement: The choice is kept at most 365 days, Requirement: The first banner screen states the cookie-free measurement, Scenario: Both scripts agree, Scenario: Choice missing a category added later (+13 more)

### Community 146 - "Requirement: Configurable value basis"
Cohesion: 0.33
Nodes (6): Requirement: Configurable value basis, Scenario: Discount larger than products, Scenario: Discounted order under the net basis, Scenario: Free-shipping voucher does not reduce value, Scenario: Gross basis, Scenario: Upgrade keeps gross

### Community 148 - "Decisions"
Cohesion: 0.18
Nodes (10): Context, D1: Send from the bootstrap at `begin_checkout` delivery, D2: `transaction_id: checkout-<cart id>`, D3: Value is the `begin_checkout` value, D4: Separate key `SCM_COOKIE_ADS_CHECKOUT_LABEL`, version 2.1.0, D5: Conversion consent is checked at send time, Decisions, Goals / Non-Goals (+2 more)

### Community 149 - "C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others)"
Cohesion: 0.19
Nodes (3): ScmConsentRecordRequest, C2. PHP classes (all `final`, PHP 7.1, `classes/`, `require_once` in `scm_cookieconsent.php` next to the others), D8: `choice_page` on the consent record

### Community 150 - "loadTags"
Cohesion: 0.18
Nodes (17): D10: Upgrade 2.4.0 and version, D12: Clarity shows where ad visitors drop out, D1: One validity rule in both scripts, one golden fixture, D2: The overlay does nothing; X and Escape stay, D3: Reuse an external `gtag.js`, D4: Remove region mode, D6: Cookieless gate is one predicate, D9: Banner sentence, texts and docs (+9 more)

### Community 151 - "Context"
Cohesion: 0.20
Nodes (19): Context, D7: Conversion guards split into permission and personal data, D7: Diagnostic mode, adsConversionPermitted(), bareConfig(), checkoutConversionValue(), checkoutTransactionId(), deliver() (+11 more)

### Community 153 - "Scm_Cookieconsent"
Cohesion: 0.09
Nodes (6): 7. PHP contract (implementer-php), Context, D6 — Account events via the Context cookie, 5. Account and search events, D1: `scm_cookieconsent` stays the single owner of the e-commerce events, Scm_Cookieconsent

### Community 154 - "Requirement: Back-office access control"
Cohesion: 0.50
Nodes (4): Requirement: Back-office access control, Scenario: Employee without rights, Scenario: Missing or wrong token, Scenario: Settings change by GET

### Community 155 - "ScmPurchaseLedger"
Cohesion: 0.21
Nodes (5): ScmPurchaseLedger, ScmSqlExecutor, Test contract (fixed by the team leader, 2026-11-20), 6. Tests, 7. Amendments (team leader, after the red round)

### Community 156 - "Requirement: A record says whether the choice was made on the landing page"
Cohesion: 0.11
Nodes (18): ADDED Requirements, Requirement: A record says whether the choice was made on the landing page, Requirement: The 2.4.0 schema step tolerates a concurrent run, Requirement: The register shows counts per action and landing, Scenario: Access, Scenario: Choice on a later page, Scenario: Choice on the landing page, Scenario: Counts (+10 more)

### Community 157 - "friction-errors.test.js"
Cohesion: 0.12
Nodes (15): markInvalid(), MODES, {
  ANALYTICS, MODES, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  frictionEventsOf, flushMutations, click, typeInto, pointerDown, markInvalid, submit, handleError,
}, assert, CLASSIFY_CASES, describe(), DESCRIBE_CASES, EVASION_CASES (+7 more)

### Community 158 - "Requirement: Ads conversion follows the purchase claim"
Cohesion: 0.50
Nodes (4): Requirement: Ads conversion follows the purchase claim, Scenario: Direct mode held order, Scenario: Direct mode reload, Scenario: Funnel events never convert

### Community 159 - "Requirement: Shipping information event"
Cohesion: 0.50
Nodes (4): Requirement: Shipping information event, Scenario: Carrier changed, Scenario: Delivery confirmed, Scenario: Step revisited without change

### Community 160 - "onVoucherMutation"
Cohesion: 0.67
Nodes (4): onVoucherMutation(), stopWatchingVoucher(), voucherErrorText(), watchVoucherAnswer()

### Community 163 - "clarity-diagnostics.test.js"
Cohesion: 0.14
Nodes (12): ANALYTICS_ONLY, assert, clarityPage(), clarityRunning(), DIRECT_TAGS, { loadStorefront }, PAYLOAD, PURCHASE (+4 more)

### Community 164 - "friction/helpers.js"
Cohesion: 0.14
Nodes (13): ANALYTICS, assert, flushMutations(), focusAndType(), FRICTION_EVENT_NAMES, FRICTION_SCRIPT, fs, { loadStorefront, MODULE_ROOT } (+5 more)

### Community 165 - "2. Implementation (until section 1 is green; no test is changed to pass, only the leader can approve a test change)"
Cohesion: 0.20
Nodes (10): D1. Tag loading moves from "every page" to "on a grant", in one function, 0. Sequencing, 2. Implementation (until section 1 is green; no test is changed to pass, only the leader can approve a test change), 3. Verification, 4. Owner tasks (not code, after the 2.4.0 deploy), Workflow follow-up, buildPayload(), isWithinLifetime() (+2 more)

### Community 166 - "Requirement: Purchase payload completeness"
Cohesion: 0.18
Nodes (10): MODIFIED Requirements, Requirement: Event value and currency, Requirement: Purchase payload completeness, Scenario: Add two units, Scenario: Gross basis is unchanged, Scenario: Net basis payload, Scenario: Numbers are numbers, Scenario: Order with two vouchers (+2 more)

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

### Community 177 - "loadFriction"
Cohesion: 0.29
Nodes (7): loadFriction(), addressPage(), categoryPage(), clarityPage(), scrollablePage(), sixFieldPage(), withoutBootstrap()

### Community 178 - "upgrade-2.4.0.php"
Cohesion: 0.62
Nodes (6): scm_upgrade_2_4_0_add_choice_page_column(), scm_upgrade_2_4_0_add_counts_index(), scm_upgrade_2_4_0_has_choice_page_column(), scm_upgrade_2_4_0_has_counts_index(), scm_upgrade_2_4_0_schema_is_complete(), upgrade_module_2_4_0()

### Community 179 - "Design"
Cohesion: 0.33
Nodes (5): Design, Goals / Non-Goals, Migration Plan, Open Questions, Risks / Trade-offs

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

### Community 193 - "eventsOf"
Cohesion: 0.67
Nodes (3): eventsOf(), frictionEventsOf(), percentages()

## Knowledge Gaps
- **18 isolated node(s):** `terser`, `SCM_E2E_PORT`, `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory` (+13 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1441 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **39 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dataLayer()` connect `dataLayer` to `Decisions`, `redactMessage`, `.hookDisplayOrderConfirmation`, `scm_cookieconsent.min.js`, `ADDED Requirements`, `Decisions`, `Tasks`, `specs/helpers.js`, `ADDED Requirements`, `loadStorefront`, `Tasks`?**
  _High betweenness centrality (0.206) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `sql()` (e.g. with `4. Friction events: behaviour (consent-gated) and empty results` and `5. Engagement events`) actually correct?**
  _`sql()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `terser`, `SCM_E2E_PORT`, `SecCodeSmith Commercial License v1.1 header comment` to the rest of the system?**
  _18 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `.getAllConfig` be split into smaller, more focused modules?**
  _Cohesion score 0.08478513356562137 - nodes in this community are weakly interconnected._
- **Why does `loadStorefront()` connect `loadStorefront` to `clarity-diagnostics.test.js`, `scm_cookieconsent.min.js`, `friction/helpers.js`, `basic-mode-scenarios.js`, `cookieless-measurement.test.js`, `consent-record.test.js`, `ref_node_test`, `loadFriction`, `payment-wait.test.js`, `engagement.test.js`, `ads-paid-conversion.test.js`, `dataLayer`, `bootstrap-consent.test.js`, `ref_node_assert`, `ads-checkout-conversion.test.js`, `ads-conversion-consent-withdrawal.test.js`, `external-gtag.test.js`?**
  _High betweenness centrality (0.143) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `loadStorefront()` (e.g. with `0. Test tooling (supersedes design D10 "no npm dependency")` and `load.js`) actually correct?**
  _`loadStorefront()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **Should `.hookDisplayOrderConfirmation` be split into smaller, more focused modules?**
  _Cohesion score 0.13071895424836602 - nodes in this community are weakly interconnected._