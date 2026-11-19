# Graph Report - scm_tracking-proposal  (2026-11-19)

## Corpus Check
- 86 files · ~127,568 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 5, .tpl 5, .css 2)

## Summary
- 1311 nodes · 2379 edges · 78 communities (66 shown, 12 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 320 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `763b87d7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Tasks: implementation checklist
- .hookDisplayOrderConfirmation
- scm_cookieconsent.js
- openspec-apply-change skill
- scm_cookieconsent.min.js
- scm_ecommerce.js
- gcm_bootstrap.src.js head bootstrap (SCM_GCM)
- ADDED Requirements
- Polish cookie consent modal screenshot (banner-modal-pl.png)
- Project logo (glowing hammer over Matrix-style binary rain)
- cookie-bite.svg
- gcm_bootstrap.src.js
- login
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
- .renderBannerAndEcommerce
- e2e/package.json
- unit/package.json
- ScmPurchaseLedgerTest
- stack.sh
- .hookDisplayHeader
- ADDED Requirements
- Requirement: No form values or personal data in friction events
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
- ScmPurchaseLedgerIntegrationTest
- ADDED Requirements
- friction-errors.test.js
- 10-purchase-ledger.spec.js
- ADDED Requirements
- dataLayer
- sql
- go
- friction/helpers.js
- 03-checkout.spec.js
- .install
- Tasks
- 06-friction.spec.js
- .buildEcommercePageData
- 07-engagement.spec.js
- composer.json
- Requirement: Configurable value basis
- Proposal
- Tasks
- Requirement: Enhanced-conversion user data under consent
- Requirement: Purchase emitted once per order
- Requirement: Purchase gated on order state
- handleError
- Requirement: Back-office access control
- Spec Delta
- run.sh

## God Nodes (most connected - your core abstractions)
1. `Scm_Cookieconsent` - 89 edges
2. `sql()` - 43 edges
3. `dataLayer()` - 29 edges
4. `ScmPurchaseLedgerTest` - 25 edges
5. `login()` - 23 edges
6. `FakeSqlExecutor` - 22 edges
7. `Tasks: implementation checklist` - 20 edges
8. `go()` - 19 edges
9. `Proposal: Google Ads conversion tracking` - 19 edges
10. `Tasks` - 18 edges

## Surprising Connections (you probably didn't know these)
- `Goals / Non-Goals` --references--> `handleError()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/design.md → tests/unit/fixtures/friction/helpers.js
- `D10. Tests` --references--> `dataLayer()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/design.md → tests/unit/support/load.js
- `Scenario: Click-to-contact hammered` --references--> `dataLayer()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/specs/ga4-engagement-events/spec.md → tests/unit/support/load.js
- `1. Unit-test harness and bootstrap consent accessor` --references--> `dataLayer()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/tasks.md → tests/unit/support/load.js
- `1. Harness and bootstrap entry point for non-ecommerce events` --references--> `dataLayer()`  [INFERRED]
  openspec/changes/complete-ga4-ecommerce-measurement/tasks.md → tests/unit/support/load.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Ads purchase conversion flow** — openspec_changes_add_google_ads_conversion_tracking_design_purchase_template, openspec_changes_add_google_ads_conversion_tracking_design_gcm_bootstrap, openspec_changes_add_google_ads_conversion_tracking_specs_google_ads_conversion_tracking_spec_purchase_conversion, openspec_changes_add_google_ads_conversion_tracking_specs_google_ads_conversion_tracking_spec_per_order_dedup [EXTRACTED 0.95]
- **Banner rendering on three fallback hooks** — readme_theme_independence, readme_renderbannerandecommerce, readme_banner_reparenting [EXTRACTED 0.95]
- **Cookie consent categories in modal** — docs_banner_modal_pl_necessary_cookies, docs_banner_modal_pl_analytics_cookies, docs_banner_modal_pl_marketing_cookies [EXTRACTED 1.00]
- **Mode-aware Google tag event routing flow** — openspec_changes_add_google_ads_conversion_tracking_design_gcm_bootstrap, openspec_changes_add_google_ads_conversion_tracking_specs_google_tag_integration_spec_tag_mode_resolution, openspec_changes_add_google_ads_conversion_tracking_specs_google_tag_integration_spec_event_routing, openspec_changes_add_google_ads_conversion_tracking_specs_google_tag_integration_spec_pending_queue [EXTRACTED 1.00]
- **Shared store selection and project check preamble** — _claude_skills_openspec_apply_change_skill_store_selection, _claude_skills_openspec_apply_change_skill_project_check, _claude_skills_openspec_apply_change_skill_openspec_cli [INFERRED 0.85]
- **OpenSpec change lifecycle workflow** — _claude_skills_openspec_explore_skill, _claude_skills_openspec_propose_skill, _claude_skills_openspec_update_change_skill, _claude_skills_openspec_apply_change_skill, _claude_skills_openspec_sync_specs_skill, _claude_skills_openspec_archive_change_skill [INFERRED 0.95]

## Communities (78 total, 12 thin omitted)

### Community 0 - "Tasks: implementation checklist"
Cohesion: 0.11
Nodes (18): CLAUDE.md (graphify rules), graphify knowledge graph workflow, D9. Admin, configuration and upgrade, 2. Clarity integration, Design: Ads conversion and mode-aware routing (D1-D7), upgrade-1.7.0.php seeding (D6), add-google-ads-conversion-tracking change metadata, Proposal: Google Ads conversion tracking (+10 more)

### Community 1 - ".hookDisplayOrderConfirmation"
Cohesion: 0.14
Nodes (12): 1. Harness and bootstrap entry point for non-ecommerce events, 2. Shared item shape and safe payload encoding, 3. Product lists and product detail, 4. Checkout funnel and purchase, 6. Version, upgrade and integration checks, Tasks, Workflow follow-up, 2. Gate class (pure PHP, no PrestaShop calls) (+4 more)

### Community 2 - "scm_cookieconsent.js"
Cohesion: 0.08
Nodes (37): D10: Above-the-fold layout at 360×640, D11: Customers who pay at Tpay and never return: measure first, then act by rate, D13: Core Web Vitals in the field, gated in the lab, D15: Coordination with the in-flight 1.9.0 change, D3: `value` is net product value after discounts for new installs; upgrades keep gross, D5: Consent is read by the module itself, gated twice, D8: Reconciliation tab, D9: The sticky bar belongs in the theme, not in a module (+29 more)

### Community 3 - "openspec-apply-change skill"
Cohesion: 0.16
Nodes (20): openspec-apply-change skill, openspec CLI, Project check (root null handling), Store selection (--store flag), Task implementation loop, openspec-archive-change skill, Archive move to dated directory, Artifact and task completion checks (+12 more)

### Community 4 - "scm_cookieconsent.min.js"
Cohesion: 0.25
Nodes (16): a(), b(), c(), d(), f(), g(), h(), l() (+8 more)

### Community 5 - "scm_ecommerce.js"
Cohesion: 0.11
Nodes (40): Context, D1 — `SCM_GCM.event(name, params)` for non-ecommerce events, D2 — Item builders: `buildGa4Item()` in PHP, `mapItem()` in JS, same output, D3 — Lists: server payload on load, `updateProductList` on AJAX, delegated click for `select_item`, D7 — Search event and safe JSON, D8 — Version and upgrade, Decisions, Design (+32 more)

### Community 6 - "gcm_bootstrap.src.js head bootstrap (SCM_GCM)"
Cohesion: 0.06
Nodes (27): Build GitHub Actions workflow, Package module job (build.ps1), php-lint job (PHP 7.4 and 8.3), New config keys ADS_CONVERSION_LABEL / ADS_FORCE_DIRECT (D5), gcm_bootstrap.src.js head bootstrap (SCM_GCM), Node bootstrap test harness (D7), ecommerce_purchase.tpl de-dup owner (D4), scm_ecommerce.js ecommerce event pushes (+19 more)

### Community 7 - "ADDED Requirements"
Cohesion: 0.05
Nodes (41): ADDED Requirements, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Event value and currency, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape (+33 more)

### Community 8 - "Polish cookie consent modal screenshot (banner-modal-pl.png)"
Cohesion: 0.38
Nodes (6): Polish cookie consent modal screenshot (banner-modal-pl.png), Consent action buttons (Reject optional, Save choice, Accept all), Analytics cookies toggle (Google Analytics 4 / Universal Analytics), Personalization and remarketing cookies toggle, Necessary cookies toggle (always active), Privacy policy link

### Community 9 - "Project logo (glowing hammer over Matrix-style binary rain)"
Cohesion: 1.00
Nodes (3): Project logo (glowing hammer over Matrix-style binary rain), Hammer motif (smith/forge branding), Green binary code rain (hacker/security aesthetic)

### Community 11 - "gcm_bootstrap.src.js"
Cohesion: 0.17
Nodes (24): D7: Diagnostic mode, applyClarityConsent(), applyMetaConsent(), clarityCookieDomains(), claritySend(), claritySetPageType(), copyOf(), deleteClarityCookies() (+16 more)

### Community 13 - "login"
Cohesion: 0.07
Nodes (35): Requirement: Form validation errors, Scenario: Browser blocks an empty required field, Scenario: Failed login, Scenario: Same errors after reload, Scenario: Wrong postcode at checkout, Capabilities, Impact, Modified Capabilities (+27 more)

### Community 15 - "scm_friction.js"
Cohesion: 0.05
Nodes (93): D1. Two new front-office files, one shared emitter, 3. Friction events: shop-flow errors, batchFor(), behaviourAllowed(), cannotBeOrdered(), cartErrorMessage(), cartLineProduct(), classifyCartError() (+85 more)

### Community 16 - "specs/helpers.js"
Cohesion: 0.16
Nodes (15): {
  test, expect, setMode, setClarity, configValue, go, goRaw, chooseConsent, addToCart, registerCustomer, openAdminConfig,
  sql, snapshotRows,
}, CATEGORY, chooseConsent(), CLARITY_OBSERVER(), configValue(), E2E_DIR, { execFileSync }, goRaw() (+7 more)

### Community 17 - "friction-behaviour.test.js"
Cohesion: 0.10
Nodes (21): click(), loadFriction(), product(), addressPage(), {
  ANALYTICS, MARKETING, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  flushMutations, click, typeInto, pointerDown, focusAndType, submit, handleError,
}, assert, BURST_CASES, CATEGORY_LIST (+13 more)

### Community 18 - "scm_engagement.js"
Cohesion: 0.09
Nodes (53): 5. Engagement events, alreadySent(), bindWishlistBus(), bootstrapOf(), cap(), closestLink(), closestMatching(), contactMethodOf() (+45 more)

### Community 19 - "ADDED Requirements"
Cohesion: 0.05
Nodes (39): ADDED Requirements, Purpose, Requirement: Add to wishlist, Requirement: Click-to-contact, Requirement: Contact form lead, Requirement: Delivery of engagement events, Requirement: Document download, Requirement: Engagement listeners never change page behaviour (+31 more)

### Community 20 - "Decisions"
Cohesion: 0.08
Nodes (27): 0. Test tooling (supersedes design D10 "no npm dependency"), 1. Bootstrap additions (`window.SCM_GCM`), 2. Shared item helper from `scm_ecommerce.js` (added by the leader), 3. `window.SCM_EC` additions (PHP → JS), defaults in brackets, 4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`), 5. Test hooks (only when `window.__SCM_TEST__` exists before load), 6. DOM and theme seams, 8. Rules added after the first real-shop e2e run (leader, 2026-11-18) (+19 more)

### Community 21 - "ADDED Requirements"
Cohesion: 0.06
Nodes (34): ADDED Requirements, Purpose, Requirement: Clarity already present on the page, Requirement: Clarity loads only after analytics consent, Requirement: Clarity project ID setting, Requirement: Consent settings stay unchanged, Requirement: Consent withdrawal stops Clarity, Requirement: No visitor identification (+26 more)

### Community 22 - "engagement.test.js"
Cohesion: 0.08
Nodes (25): ADD_42, ANALYTICS, assert, click(), clickSelector(), CONTACT_LINKS, CONTACT_METHODS, ENGAGEMENT_NAMES (+17 more)

### Community 24 - "load.js"
Cohesion: 0.12
Nodes (20): clarityPage(), BOOTSTRAP_SOURCE, BOOTSTRAP_TEMPLATE, CLOCK_START, createClock(), DEFAULT_CATEGORIES, DEFAULT_CONFIG, DEFAULT_EC (+12 more)

### Community 25 - "bootstrap-consent.test.js"
Cohesion: 0.12
Nodes (13): assert, fs, GOLDEN, GRANTED_CASES, { loadStorefront }, path, test, { UPDATE_CASES } (+5 more)

### Community 26 - "clarity.test.js"
Cohesion: 0.12
Nodes (10): ANALYTICS, ANALYTICS_AND_MARKETING, assert, { loadStorefront }, MARKETING, test, assert, ITEM (+2 more)

### Community 27 - ".renderBannerAndEcommerce"
Cohesion: 0.15
Nodes (4): 7. PHP contract (implementer-php), Context, D6 — Account events via the Context cookie, 5. Account and search events

### Community 28 - "e2e/package.json"
Cohesion: 0.18
Nodes (9): @playwright/test, description, devDependencies, @playwright/test, name, private, scripts, test (+1 more)

### Community 29 - "unit/package.json"
Cohesion: 0.22
Nodes (8): jsdom, description, devDependencies, jsdom, name, private, scripts, test

### Community 30 - "ScmPurchaseLedgerTest"
Cohesion: 0.07
Nodes (11): ScmPrestaShopSqlExecutor, ScmPurchaseLedger, ScmSqlExecutor, 3. Ledger class (no PrestaShop calls inside), 4. Hook flow (`hookDisplayOrderConfirmation`), 5. Admin (Konwersje tab, same form as the purchase states), 6. Tests, 7. Amendments (team leader, after the red round) (+3 more)

### Community 31 - "stack.sh"
Cohesion: 0.54
Nodes (7): cache_clear(), console(), stack.sh script, shop_exec(), sql(), sync_module(), wait_shop()

### Community 32 - ".hookDisplayHeader"
Cohesion: 0.17
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 33 - "ADDED Requirements"
Cohesion: 0.33
Nodes (6): ADDED Requirements, Requirement: Filter with no results, Requirement: Friction event cap per page, Scenario: Filter with products, Scenario: Script-driven flood, Scenario: Two facets with no match

### Community 34 - "Requirement: No form values or personal data in friction events"
Cohesion: 0.33
Nodes (6): Requirement: No form values or personal data in friction events, Scenario: Error message containing an e-mail, Scenario: Error message with a phone number, Scenario: Long message, Scenario: Message echoes a typed name, Scenario: Payload inspected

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

### Community 49 - "ScmPurchaseLedgerIntegrationTest"
Cohesion: 0.07
Nodes (5): ScmPurchaseStateGate, 6. Amendments (team leader, 2026-11-18, after the first implementation round), PdoSqlExecutor, ScmPurchaseLedgerIntegrationTest, ScmPurchaseStateGateTest

### Community 50 - "ADDED Requirements"
Cohesion: 0.05
Nodes (37): ADDED Requirements, Purpose, Requirement: Add to cart without a page reload, Requirement: Field performance budget, Requirement: Key purchase information above the fold on phones, Requirement: Lab performance gate before release, Requirement: Numeric keypad for quantity, Requirement: Sticky purchase bar on narrow viewports (+29 more)

### Community 51 - "friction-errors.test.js"
Cohesion: 0.11
Nodes (21): ANALYTICS, escapeAttribute(), fixture(), markInvalid(), productDetailsHtml(), typeInto(), {
  ANALYTICS, MODES, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  frictionEventsOf, flushMutations, click, typeInto, pointerDown, markInvalid, submit, handleError,
}, assert (+13 more)

### Community 52 - "10-purchase-ledger.spec.js"
Cohesion: 0.13
Nodes (20): toAddressStep(), configValue(), fillPolishAddress(), forgetInLedger(), LEDGER_COLUMNS, ledgerRow(), ledgerRowCount(), ledgerTableExists() (+12 more)

### Community 53 - "ADDED Requirements"
Cohesion: 0.11
Nodes (19): ADDED Requirements, Requirement: Funnel events under their own names, Requirement: GTM data layer format, Requirement: No new scripts, cookies or storage for conversion tracking, Requirement: No purchase for orders before the emission start time, Requirement: Orders-versus-emissions reconciliation, Requirement: Purchase payload, Scenario: Add-to-cart failure (+11 more)

### Community 54 - "dataLayer"
Cohesion: 0.14
Nodes (18): Requirement: No events without the consent bootstrap, Scenario: Bootstrap missing, Requirement: Diagnostic mode, Requirement: Event payloads and logs carry no personal data, Requirement: Single owner of the e-commerce event set, Scenario: Diagnostic funnel event, Scenario: Diagnostic purchase, Scenario: Logged-in customer journey (+10 more)

### Community 55 - "sql"
Cohesion: 0.18
Nodes (14): consentSettingsDump(), hooks(), HOOKS_1_8_0, { test, expect, stack, sql, configValue }, version(), configValue(), fillPolishAddress(), moduleVersion() (+6 more)

### Community 56 - "go"
Cohesion: 0.12
Nodes (10): { test, expect, setMode, go }, crypto, expectNoPersonalData(), { test, expect, setMode, sql, go }, { test, expect }, sendContactForm(), openConfirmation(), openConfirmation() (+2 more)

### Community 57 - "friction/helpers.js"
Cohesion: 0.13
Nodes (15): assert, eventsOf(), flushMutations(), focusAndType(), FRICTION_EVENT_NAMES, FRICTION_SCRIPT, frictionEventsOf(), fs (+7 more)

### Community 58 - "03-checkout.spec.js"
Cohesion: 0.18
Nodes (12): 7. Automated staging: Docker e2e suite, Helpers (`specs/helpers.js`), Notes, Prerequisites, Running, scm_cookieconsent - end-to-end tests (Playwright), What each spec covers, { test, expect, stack, setMode, sql, go, createVoucher, addToCart, fillGuest, fillAddress, chooseCarrier } (+4 more)

### Community 59 - ".install"
Cohesion: 0.16
Nodes (6): 1. Table, D2: Purchase ledger with an atomic claim at render time, D4: Purchase states and the emission start time, Stack control, scm_upgrade_2_0_0_emit_from_is_set(), upgrade_module_2_0_0()

### Community 60 - "Tasks"
Cohesion: 0.14
Nodes (13): 10. Theme: sticky bar, add-to-cart path and errors, 11. Theme: performance measurement, 12. Red team, 14. Cutover and verification (outside the codebase), 15. Theme release and field check, 16. Integration, 1. Baseline audit (outside the codebase; can start now), 2. Branch, tooling and settings (after 1.9.0 is merged to `scm_cookieconsent` master) (+5 more)

### Community 61 - "06-friction.spec.js"
Cohesion: 0.16
Nodes (9): arrangeMinimalQuantity(), arrangeStock(), PRODUCT_URL(), requestQuantity(), restorers, {
  test, expect, setMode, sql, go, goRaw, chooseConsent, createVoucher, addToCart, fillGuest, fillAddress, fillAddressFields,
  payloadOf, snapshotRows,
}, fillAddress(), fillAddressFields() (+1 more)

### Community 62 - ".buildEcommercePageData"
Cohesion: 0.23
Nodes (3): D4 — `view_item` on combination change, D1: `scm_cookieconsent` stays the single owner of the e-commerce events, 3. Purchase payload and value basis

### Community 63 - "07-engagement.spec.js"
Cohesion: 0.22
Nodes (10): arrangeAttachment(), arrangeCmsLinks(), arrangeMailAccepted(), footerNewsletterForm(), restorers, submitFooterNewsletter(), {
  test, expect, setMode, sql, go, esc, registerCustomer, payloadOf, snapshotRows,
}, restoreConfigRow() (+2 more)

### Community 64 - "composer.json"
Cohesion: 0.18
Nodes (10): config, platform, sort-packages, description, license, name, php, require-dev (+2 more)

### Community 65 - "Requirement: Configurable value basis"
Cohesion: 0.18
Nodes (10): Requirement: Ads conversion follows the purchase claim, Requirement: Configurable value basis, Scenario: Direct mode held order, Scenario: Direct mode reload, Scenario: Discount larger than products, Scenario: Discounted order under the net basis, Scenario: Free-shipping voucher does not reduce value, Scenario: Funnel events never convert (+2 more)

### Community 66 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 67 - "Tasks"
Cohesion: 0.29
Nodes (6): 1. Unit-test harness and bootstrap consent accessor, 4. Friction events: behaviour (consent-gated) and empty results, 6. Version, upgrade and integration checks, 7. Red team and fixes, Tasks, Workflow follow-up

### Community 68 - "Requirement: Enhanced-conversion user data under consent"
Cohesion: 0.40
Nodes (5): Requirement: Enhanced-conversion user data under consent, Scenario: Consent granted, Scenario: Consent withdrawn before the push, Scenario: Malformed consent cookie, Scenario: No consent

### Community 69 - "Requirement: Purchase emitted once per order"
Cohesion: 0.40
Nodes (5): Requirement: Purchase emitted once per order, Scenario: First view of the confirmation page, Scenario: Other browser, device or cleared storage, Scenario: Page reload, Scenario: Two concurrent requests for the same order

### Community 70 - "Requirement: Purchase gated on order state"
Cohesion: 0.40
Nodes (5): Requirement: Purchase gated on order state, Scenario: Empty state list, Scenario: Failed payment, Scenario: Held order becomes paid and the page is reloaded, Scenario: Order state outside the list

### Community 72 - "handleError"
Cohesion: 0.50
Nodes (4): D12: Add to cart without a reload and its error path, D6: Front-office changes, 6. Front-office events, handleError()

### Community 73 - "Requirement: Back-office access control"
Cohesion: 0.50
Nodes (4): Requirement: Back-office access control, Scenario: Employee without rights, Scenario: Missing or wrong token, Scenario: Settings change by GET

## Knowledge Gaps
- **16 isolated node(s):** `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory`, `Artifact and task completion checks`, `Capture insights into change artifacts` (+11 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 471 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dataLayer()` connect `dataLayer` to `Tasks: implementation checklist`, `.hookDisplayOrderConfirmation`, `scm_cookieconsent.js`, `Tasks`, `Proposal`, `Requirement: Enhanced-conversion user data under consent`, `Spec Delta`, `ADDED Requirements`, `Decisions`, `ADDED Requirements`, `load.js`, `03-checkout.spec.js`?**
  _High betweenness centrality (0.245) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `sql()` (e.g. with `4. Friction events: behaviour (consent-gated) and empty results` and `5. Engagement events`) actually correct?**
  _`sql()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory` to the rest of the system?**
  _16 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Tasks: implementation checklist` be split into smaller, more focused modules?**
  _Cohesion score 0.11092436974789915 - nodes in this community are weakly interconnected._
- **Why does `Scm_Cookieconsent` connect `Scm_Cookieconsent` to `Tasks: implementation checklist`, `.hookDisplayHeader`, `.hookDisplayOrderConfirmation`, `.getDefaultCategoryData`, `.claimPurchase`, `.install`, `ScmPurchaseLedgerIntegrationTest`, `ScmPurchaseLedgerTest`, `.renderBannerAndEcommerce`, `.buildEcommercePageData`?**
  _High betweenness centrality (0.154) - this node is a cross-community bridge._
- **Are the 29 inferred relationships involving `dataLayer()` (e.g. with `0. Test tooling (supersedes design D10 "no npm dependency")` and `D10. Tests`) actually correct?**
  _`dataLayer()` has 29 INFERRED edges - model-reasoned connections that need verification._
- **Should `.hookDisplayOrderConfirmation` be split into smaller, more focused modules?**
  _Cohesion score 0.14166666666666666 - nodes in this community are weakly interconnected._