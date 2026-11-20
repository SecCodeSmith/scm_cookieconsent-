# Graph Report - scm_tracking-proposal  (2026-11-20)

## Corpus Check
- 112 files · ~167,576 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 13 file(s) not represented in the graph (top: (none) 5, .tpl 5, .css 2)

## Summary
- 1916 nodes · 3111 edges · 129 communities (107 shown, 22 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 390 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `30c345d7`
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
- redactMessage
- ADDED Requirements
- engagement.test.js
- Scm_Cookieconsent
- load.js
- bootstrap-consent.test.js
- clarity.test.js
- 5. Engagement events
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
- .getDefaultTexts
- ScmPurchaseStateGateTest
- ADDED Requirements
- friction-errors.test.js
- 10-purchase-ledger.spec.js
- Requirement: Funnel events under their own names
- dataLayer
- 09-payment-guard.spec.js
- setMode
- friction/helpers.js
- ADDED Requirements
- .install
- Tasks
- 06-friction.spec.js
- .buildEcommercePageData
- sql
- composer.json
- ADDED Requirements
- Proposal
- Tasks
- Requirement: Enhanced-conversion user data under consent
- Requirement: Purchase emitted once per order
- Requirement: Purchase blocked only for failed order states
- Decisions
- Requirement: Back-office access control
- Spec Delta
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
- behaviourAllowed
- emitFriction
- Decisions
- Requirements
- .renderBannerAndEcommerce
- Requirement: Tag mode resolution
- Proposal
- product
- add-ads-checkout-conversion/proposal.md
- Proposal
- Tasks
- Proposal
- Design
- Requirement: Consent handling for conversions
- 2. Loading, queue and update order (bootstrap)
- Design
- Requirement: Once-only guards are recorded at delivery
- add-ads-checkout-conversion/tasks.md
- .createPurchaseTable
- Requirement: Product list view
- Requirement: Shipping information event
- Requirement: Orders-versus-emissions reconciliation
- renderBannerAndEcommerce
- measureScroll
- Requirement: Purchase payload
- ga4-user-events Specification
- CLAUDE.md (graphify rules)
- OpenSpec config (spec-driven schema)
- terser minification build step

## God Nodes (most connected - your core abstractions)
1. `Scm_Cookieconsent` - 90 edges
2. `sql()` - 48 edges
3. `login()` - 36 edges
4. `dataLayer()` - 32 edges
5. `ScmPurchaseLedgerTest` - 25 edges
6. `currency()` - 23 edges
7. `go()` - 22 edges
8. `FakeSqlExecutor` - 22 edges
9. `loadStorefront()` - 22 edges
10. `Decisions` - 18 edges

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

## Communities (129 total, 22 thin omitted)

### Community 0 - ".getAllConfig"
Cohesion: 0.25
Nodes (11): D9. Admin, configuration and upgrade, 2. Clarity integration, D5 — Settings and payload plumbing, Impact, 3. Settings, validation and admin UI (`scm_cookieconsent.php`, `views/templates/admin/configure.tpl`), D10. Release, 3. Banner and footer link, 1. Configuration (+3 more)

### Community 1 - "Test contract: payment guard slice (team leader, binding)"
Cohesion: 0.33
Nodes (5): 2. Gate class (pure PHP, no PrestaShop calls), 3. Hook behaviour, 4. Admin: Conversions tab, 5. Tests, Test contract: payment guard slice (team leader, binding)

### Community 2 - "scm_cookieconsent.js"
Cohesion: 0.10
Nodes (42): Context, D5: Consent is read by the module itself, gated twice, 5. Consent reading and user data, acceptAll(), afterMotion(), applyToggleState(), collapseAll(), deleteCookie() (+34 more)

### Community 3 - "openspec-apply-change skill"
Cohesion: 0.16
Nodes (20): openspec-apply-change skill, openspec CLI, Project check (root null handling), Store selection (--store flag), Task implementation loop, openspec-archive-change skill, Archive move to dated directory, Artifact and task completion checks (+12 more)

### Community 4 - "scm_cookieconsent.min.js"
Cohesion: 0.07
Nodes (40): 0. Test tooling (supersedes design D10 "no npm dependency"), 1. Bootstrap additions (`window.SCM_GCM`), 2. Shared item helper from `scm_ecommerce.js` (added by the leader), 3. `window.SCM_EC` additions (PHP → JS), defaults in brackets, 4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`), 5. Test hooks (only when `window.__SCM_TEST__` exists before load), 6. DOM and theme seams, 8. Rules added after the first real-shop e2e run (leader, 2026-11-18) (+32 more)

### Community 5 - "scm_ecommerce.js"
Cohesion: 0.22
Nodes (23): dl(), emitList(), hasOwn(), initList(), keyOf(), lineKey(), mapItem(), miniatureOf() (+15 more)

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
Cohesion: 0.06
Nodes (63): Context, D1: Send from the bootstrap at `begin_checkout` delivery, D2: `transaction_id: checkout-<cart id>`, D3: Value is the `begin_checkout` value, D4: Separate key `SCM_COOKIE_ADS_CHECKOUT_LABEL`, version 2.1.0, D5: Conversion consent is checked at send time, Decisions, Goals / Non-Goals (+55 more)

### Community 13 - "Requirement: Form validation errors"
Cohesion: 0.40
Nodes (5): Requirement: Form validation errors, Scenario: Browser blocks an empty required field, Scenario: Failed login, Scenario: Same errors after reload, Scenario: Wrong postcode at checkout

### Community 15 - "scm_friction.js"
Cohesion: 0.17
Nodes (22): cannotBeOrdered(), cartErrorMessage(), cartLineProduct(), clicksAroundFirst(), digitCount(), distance(), emitCartError(), flagIsSet() (+14 more)

### Community 16 - "specs/helpers.js"
Cohesion: 0.09
Nodes (26): 4. Purchase ledger, state gate and emission start time, consentSettingsDump(), expectedBlockedDefaults(), hooks(), HOOKS_1_8_0, OLD_ALLOW_KEYS, { test, expect, stack, sql, configValue }, version() (+18 more)

### Community 17 - "friction-behaviour.test.js"
Cohesion: 0.10
Nodes (19): click(), loadFriction(), addressPage(), {
  ANALYTICS, MARKETING, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  flushMutations, click, typeInto, pointerDown, focusAndType, submit, handleError,
}, assert, BURST_CASES, CATEGORY_LIST, categoryPage() (+11 more)

### Community 18 - "scm_engagement.js"
Cohesion: 0.09
Nodes (52): alreadySent(), bindWishlistBus(), bootstrapOf(), cap(), closestLink(), closestMatching(), contactMethodOf(), contains() (+44 more)

### Community 19 - "ADDED Requirements"
Cohesion: 0.05
Nodes (39): ADDED Requirements, Purpose, Requirement: Add to wishlist, Requirement: Click-to-contact, Requirement: Contact form lead, Requirement: Delivery of engagement events, Requirement: Document download, Requirement: Engagement listeners never change page behaviour (+31 more)

### Community 20 - "redactMessage"
Cohesion: 0.10
Nodes (22): D10. Tests, D1. Two new front-office files, one shared emitter, D2. Read-only consent accessor in the bootstrap, D3. Clarity loader in the bootstrap, after the Meta pattern, D4. Shop-flow errors, D5. Behaviour friction (consent-gated, D2), D6. Empty results, D8. Clarity mirroring (+14 more)

### Community 21 - "ADDED Requirements"
Cohesion: 0.06
Nodes (34): ADDED Requirements, Purpose, Requirement: Clarity already present on the page, Requirement: Clarity loads only after analytics consent, Requirement: Clarity project ID setting, Requirement: Consent settings stay unchanged, Requirement: Consent withdrawal stops Clarity, Requirement: No visitor identification (+26 more)

### Community 22 - "engagement.test.js"
Cohesion: 0.08
Nodes (25): ADD_42, ANALYTICS, assert, click(), clickSelector(), CONTACT_LINKS, CONTACT_METHODS, ENGAGEMENT_NAMES (+17 more)

### Community 24 - "load.js"
Cohesion: 0.12
Nodes (20): loadAfterChoice(), pageWithAdUserDataWithdrawn(), BOOTSTRAP_SOURCE, BOOTSTRAP_TEMPLATE, CLOCK_START, createClock(), DEFAULT_CATEGORIES, DEFAULT_CONFIG (+12 more)

### Community 25 - "bootstrap-consent.test.js"
Cohesion: 0.12
Nodes (13): assert, fs, GOLDEN, GRANTED_CASES, { loadStorefront }, path, test, { UPDATE_CASES } (+5 more)

### Community 26 - "clarity.test.js"
Cohesion: 0.12
Nodes (11): ANALYTICS, ANALYTICS_AND_MARKETING, assert, clarityPage(), { loadStorefront }, MARKETING, test, assert (+3 more)

### Community 27 - "5. Engagement events"
Cohesion: 0.24
Nodes (4): 7. PHP contract (implementer-php), 5. Engagement events, D6 — Account events via the Context cookie, 5. Account and search events

### Community 28 - "e2e/package.json"
Cohesion: 0.15
Nodes (11): @playwright/test, terser, description, devDependencies, @playwright/test, terser, name, private (+3 more)

### Community 29 - "unit/package.json"
Cohesion: 0.22
Nodes (8): jsdom, description, devDependencies, jsdom, name, private, scripts, test

### Community 30 - "ScmPurchaseLedgerTest"
Cohesion: 0.05
Nodes (12): ScmPrestaShopSqlExecutor, ScmPurchaseLedger, ScmSqlExecutor, 3. Ledger class (no PrestaShop calls inside), 4. Hook flow (`hookDisplayOrderConfirmation`), 5. Admin (Konwersje tab, same form as the purchase states), 6. Tests, 7. Amendments (team leader, after the red round) (+4 more)

### Community 31 - "stack.sh"
Cohesion: 0.50
Nodes (8): cache_clear(), console(), hook_payment_modules(), stack.sh script, shop_exec(), sql(), sync_module(), wait_shop()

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
Cohesion: 0.05
Nodes (41): ga4-ecommerce-events Specification, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Event value and currency, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape (+33 more)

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
Cohesion: 0.09
Nodes (4): ScmPurchaseStateGate, 6. Amendments (team leader, 2026-11-18, after the first implementation round), ScmPurchaseLedgerIntegrationTest, ScmPurchaseStateGateTest

### Community 50 - "ADDED Requirements"
Cohesion: 0.05
Nodes (37): ADDED Requirements, Purpose, Requirement: Add to cart without a page reload, Requirement: Field performance budget, Requirement: Key purchase information above the fold on phones, Requirement: Lab performance gate before release, Requirement: Numeric keypad for quantity, Requirement: Sticky purchase bar on narrow viewports (+29 more)

### Community 51 - "friction-errors.test.js"
Cohesion: 0.12
Nodes (15): ANALYTICS, markInvalid(), {
  ANALYTICS, MODES, fixture, product, productDetailsHtml, loadFriction, eventsOf,
  frictionEventsOf, flushMutations, click, typeInto, pointerDown, markInvalid, submit, handleError,
}, assert, CLASSIFY_CASES, describe(), DESCRIBE_CASES, EVASION_CASES (+7 more)

### Community 52 - "10-purchase-ledger.spec.js"
Cohesion: 0.16
Nodes (15): configValue(), forgetInLedger(), LEDGER_COLUMNS, ledgerRow(), ledgerRowCount(), ledgerTableExists(), moduleVersion(), openRecordedContext() (+7 more)

### Community 53 - "Requirement: Funnel events under their own names"
Cohesion: 0.50
Nodes (4): Requirement: Funnel events under their own names, Scenario: Add-to-cart failure, Scenario: Begin checkout reloaded, Scenario: Successful add to cart

### Community 54 - "dataLayer"
Cohesion: 0.15
Nodes (17): Requirement: No events without the consent bootstrap, Scenario: Bootstrap missing, Requirement: Diagnostic mode, Requirement: Event payloads and logs carry no personal data, Requirement: Single owner of the e-commerce event set, Scenario: Diagnostic funnel event, Scenario: Diagnostic purchase, Scenario: Logged-in customer journey (+9 more)

### Community 55 - "09-payment-guard.spec.js"
Cohesion: 0.12
Nodes (20): { test, expect, setMode, sql, go, createVoucher, addToCart, fillGuest, fillAddress, chooseCarrier }, toAddressStep(), configValue(), defaultBlockedIds(), fillPolishAddress(), forgetInLedger(), ledgerRow(), moduleVersion() (+12 more)

### Community 56 - "setMode"
Cohesion: 0.22
Nodes (7): 7. Automated staging: Docker e2e suite, crypto, expectNoPersonalData(), { test, expect, setMode, sql, go }, setMode(), stack(), wslPath()

### Community 57 - "friction/helpers.js"
Cohesion: 0.12
Nodes (17): assert, eventsOf(), flushMutations(), focusAndType(), FRICTION_EVENT_NAMES, FRICTION_SCRIPT, frictionEventsOf(), fs (+9 more)

### Community 58 - "ADDED Requirements"
Cohesion: 0.05
Nodes (40): ADDED Requirements, Purpose, Requirement: Banner motion on opening and closing, Requirement: Banner motion on screen switch and cards, Requirement: Every entry point opens the first screen, Requirement: Optional categories start switched off, Requirement: Reduced motion is instant, Requirement: Rejecting is as easy as accepting (+32 more)

### Community 59 - ".install"
Cohesion: 0.21
Nodes (3): 1. Table, D2: Purchase ledger with an atomic claim at render time, Stack control

### Community 60 - "Tasks"
Cohesion: 0.14
Nodes (13): 10. Theme: sticky bar, add-to-cart path and errors, 11. Theme: performance measurement, 12. Red team, 14. Cutover and verification (outside the codebase), 15. Theme release and field check, 16. Integration, 1. Baseline audit (outside the codebase; can start now), 2. Branch, tooling and settings (after 1.9.0 is merged to `scm_cookieconsent` master) (+5 more)

### Community 61 - "06-friction.spec.js"
Cohesion: 0.15
Nodes (12): 1. Request log and failing tests first, PRODUCT_URL(), requestQuantity(), restorers, {
  test, expect, setMode, sql, go, goRaw, chooseConsent, createVoucher, addToCart, fillGuest, fillAddress, fillAddressFields,
  payloadOf, snapshotRows,
}, sendContactForm(), openConfirmation(), openConfirmation() (+4 more)

### Community 62 - ".buildEcommercePageData"
Cohesion: 0.09
Nodes (20): Context, Impact, Context, D1 — `SCM_GCM.event(name, params)` for non-ecommerce events, D2 — Item builders: `buildGa4Item()` in PHP, `mapItem()` in JS, same output, D3 — Lists: server payload on load, `updateProductList` on AJAX, delegated click for `select_item`, D4 — `view_item` on combination change, D5 — Checkout: server-detected shipping, client-detected payment (+12 more)

### Community 63 - "sql"
Cohesion: 0.14
Nodes (21): Helpers (`specs/helpers.js`), Notes, Prerequisites, Running, scm_cookieconsent - end-to-end tests (Playwright), What each spec covers, arrangeMinimalQuantity(), arrangeStock() (+13 more)

### Community 64 - "composer.json"
Cohesion: 0.18
Nodes (10): config, platform, sort-packages, description, license, name, php, require-dev (+2 more)

### Community 65 - "ADDED Requirements"
Cohesion: 0.11
Nodes (18): ADDED Requirements, Requirement: Ads conversion follows the purchase claim, Requirement: Configurable value basis, Requirement: GTM data layer format, Requirement: No new scripts, cookies or storage for conversion tracking, Requirement: No purchase for orders before the emission start time, Scenario: Confirmation page audit, Scenario: Direct mode held order (+10 more)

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

### Community 70 - "Requirement: Purchase blocked only for failed order states"
Cohesion: 0.29
Nodes (7): Requirement: Purchase blocked only for failed order states, Scenario: Buyer returns from Tpay before the payment notification, Scenario: Empty block list, Scenario: Failed payment, Scenario: Held order is paid and the page is reloaded, Scenario: Unpaid offline payment, Scenario: Upgrade from 2.0.0

### Community 72 - "Decisions"
Cohesion: 0.13
Nodes (16): D10: Above-the-fold layout at 360×640, D11: Customers who pay at Tpay and never return: measure first, then act by rate, D12: Add to cart without a reload and its error path, D13: Core Web Vitals in the field, gated in the lab, D15: Coordination with the in-flight 1.9.0 change, D16: Integration with the live consent-mode-basic 1.9.0 (team leader, 2026-11-19), D17: Block list instead of allow list (team leader, 2026-11-20, 2.0.1), D1: `scm_cookieconsent` stays the single owner of the e-commerce events (+8 more)

### Community 73 - "Requirement: Back-office access control"
Cohesion: 0.50
Nodes (4): Requirement: Back-office access control, Scenario: Employee without rights, Scenario: Missing or wrong token, Scenario: Settings change by GET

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
Cohesion: 0.08
Nodes (25): ADDED Requirements, Purpose, Requirement: Cart and checkout start, Requirement: Cart change events, Requirement: Consistent item variant, Requirement: Existing ecommerce contract preserved, Requirement: Item payload shape, Requirement: Product detail view (+17 more)

### Community 86 - "Requirement: Checkout-start conversion event"
Cohesion: 0.09
Nodes (21): ADDED Requirements, Requirement: Ads conversions check consent at send time, Requirement: Checkout conversion status in the admin panel, Requirement: Checkout-start conversion event, Requirement: Checkout-start conversion setting, Requirement: Upgrade seeds the checkout label, Scenario: Advertising consent denied, Scenario: Advertising withdrawn on the same page (+13 more)

### Community 87 - "ADDED Requirements"
Cohesion: 0.12
Nodes (15): ADDED Requirements, Purpose, Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirement: Sign-up event, Scenario: Empty query (+7 more)

### Community 88 - "closestMatching"
Cohesion: 0.21
Nodes (16): closestMatching(), collectTypedValues(), forgetDirtyForm(), formOf(), isElement(), isSubmitControl(), matches(), noteSubmitAttempt() (+8 more)

### Community 89 - "login"
Cohesion: 0.23
Nodes (15): Requirement: Delivery path for user events, Requirement: Login event, Scenario: Login in direct gtag.js mode, Scenario: Login in GTM mode, Scenario: Page reloaded after login, Scenario: Successful login, Scenario: Wrong password, Requirement: Delivery path for user events (+7 more)

### Community 90 - "11-ads-checkout-conversion.spec.js"
Cohesion: 0.16
Nodes (10): addToCartAfterChoice(), ADVERTISING_HOSTS, openIntegrations(), RESTORED_KEYS, savedConfig, saveIntegrations(), setConfig(), setDirectMode() (+2 more)

### Community 91 - "currency"
Cohesion: 0.18
Nodes (14): Requirement: Event value and currency, Requirement: Payment information event, Requirement: Purchase payload completeness, Scenario: Add two units, Scenario: Order with two vouchers, Scenario: Order without vouchers, Scenario: Payment option chosen, Scenario: Same option clicked twice (+6 more)

### Community 92 - "ads-checkout-conversion.test.js"
Cohesion: 0.14
Nodes (10): ALL_CONSENT, ANALYTICS_ONLY, assert, CHECKOUT_PAYLOAD, CONTAINER_TAGS, DIRECT_TAGS, FORCED_DIRECT_TAGS, { loadStorefront } (+2 more)

### Community 93 - "ads-conversion-consent-withdrawal.test.js"
Cohesion: 0.14
Nodes (12): AD_USER_DATA_WITHDRAWN, ALL_CONSENT, ANALYTICS_ONLY, assert, DIRECT_TAGS, EVERYTHING, { loadStorefront }, pageWithAdvertisingWithdrawn() (+4 more)

### Community 94 - "formIdOf"
Cohesion: 0.18
Nodes (14): batchFor(), cut(), dirtyRecordFor(), emitFormError(), fieldName(), flushInvalidFields(), formIdOf(), markedFieldNames() (+6 more)

### Community 95 - "behaviourAllowed"
Cohesion: 0.20
Nodes (14): behaviourAllowed(), describeElement(), endBurst(), isDeadClickCandidate(), onClick(), onPointerDown(), onVisibilityChange(), pointerCursor() (+6 more)

### Community 96 - "emitFriction"
Cohesion: 0.21
Nodes (14): consentBootstrapReady(), currentEc(), currentListId(), deliver(), emitFriction(), filterQueryOf(), firePageEvents(), hasOwn() (+6 more)

### Community 97 - "Decisions"
Cohesion: 0.15
Nodes (12): D1 — Mode-aware dispatch lives in the head bootstrap, resolved at `DOMContentLoaded`, with a queue, D2 — Ads conversions are sent as the native `conversion` event with `send_to`, not via GA4 import, D3 — With a GTM container the module stays hands-off by default; `ADS_FORCE_DIRECT` opts in, D4 — The purchase template stays the de-dup owner and becomes a thin caller, D6 — Versioning and upgrade, D7 — Verification without a test suite, Decisions, Design (+4 more)

### Community 98 - "Requirements"
Cohesion: 0.15
Nodes (13): Requirement: No personal data in user events, Requirement: Pending events survive redirects, Requirement: Search event, Requirement: Search term is safely encoded, Requirement: Sign-up event, Requirements, Scenario: Empty query, Scenario: Guest checkout (+5 more)

### Community 99 - ".renderBannerAndEcommerce"
Cohesion: 0.17
Nodes (5): Context, Design, Goals / Non-Goals, Migration Plan, Risks / Trade-offs

### Community 100 - "Requirement: Tag mode resolution"
Cohesion: 0.18
Nodes (10): MODIFIED Requirements, Requirement: Pre-resolution event queue, Requirement: Tag mode resolution, Scenario: Container present, no direct Ads tag, Scenario: Container present with direct Ads tag, Scenario: Inline purchase before DOMContentLoaded, Scenario: Inline purchase without a grant, Scenario: No Google tag (+2 more)

### Community 101 - "Proposal"
Cohesion: 0.25
Nodes (7): Capabilities, Impact, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

### Community 102 - "product"
Cohesion: 0.25
Nodes (8): escapeAttribute(), fixture(), product(), productDetailsHtml(), typeInto(), combination(), pageWithTypedValues(), productPage()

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

### Community 109 - "2. Loading, queue and update order (bootstrap)"
Cohesion: 0.60
Nodes (6): 2. Loading, queue and update order (bootstrap), onChange(), paymentPreselected(), paymentSelected(), stepIsOpen(), stepOf()

### Community 110 - "Design"
Cohesion: 0.33
Nodes (5): Design, Goals / Non-Goals, Migration Plan, Open Questions, Risks / Trade-offs

### Community 111 - "Requirement: Once-only guards are recorded at delivery"
Cohesion: 0.33
Nodes (5): MODIFIED Requirements, Requirement: Once-only guards are recorded at delivery, Scenario: Purchase after the choice and browser storage are cleared, Scenario: Reload after delivery, Scenario: Reload before the choice

### Community 112 - "add-ads-checkout-conversion/tasks.md"
Cohesion: 0.40
Nodes (4): 1. Tests first (red), 2. Implementation, 3. Verification, 4. Follow-ups from the red team (2026-11-20)

### Community 114 - "Requirement: Product list view"
Cohesion: 0.50
Nodes (4): Requirement: Product list view, Scenario: Category page load, Scenario: Empty list, Scenario: Facet filter applied

### Community 115 - "Requirement: Shipping information event"
Cohesion: 0.50
Nodes (4): Requirement: Shipping information event, Scenario: Carrier changed, Scenario: Delivery confirmed, Scenario: Step revisited without change

### Community 116 - "Requirement: Orders-versus-emissions reconciliation"
Cohesion: 0.50
Nodes (4): Requirement: Orders-versus-emissions reconciliation, Scenario: Held order that is now paid, Scenario: Invalid range, Scenario: Range with missing emissions

### Community 118 - "measureScroll"
Cohesion: 0.50
Nodes (4): measureScroll(), onScroll(), pageHeight(), scrollPercent()

### Community 119 - "Requirement: Purchase payload"
Cohesion: 0.67
Nodes (3): Requirement: Purchase payload, Scenario: Numeric fields are numbers, Scenario: Plain paid order

## Knowledge Gaps
- **17 isolated node(s):** `terser`, `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory`, `Artifact and task completion checks` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 839 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `dataLayer()` connect `dataLayer` to `.getAllConfig`, `Decisions`, `Proposal`, `Tasks`, `scm_cookieconsent.min.js`, `ADDED Requirements`, `Requirement: Enhanced-conversion user data under consent`, `Decisions`, `Tasks`, `Spec Delta`, `ADDED Requirements`, `redactMessage`, `load.js`, `Tasks`, `.buildEcommercePageData`, `sql`?**
  _High betweenness centrality (0.221) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `sql()` (e.g. with `4. Friction events: behaviour (consent-gated) and empty results` and `5. Engagement events`) actually correct?**
  _`sql()` has 8 INFERRED edges - model-reasoned connections that need verification._
- **What connects `terser`, `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `scm_cookieconsent.js` be split into smaller, more focused modules?**
  _Cohesion score 0.09840425531914894 - nodes in this community are weakly interconnected._
- **Why does `currency()` connect `currency` to `ADDED Requirements`, `Proposal`, `Requirements`, `scm_cookieconsent.min.js`, `scm_ecommerce.js`, `Proposal`, `Requirements`, `ADDED Requirements`, `ADDED Requirements`, `Requirement: Shipping information event`, `Requirement: Checkout-start conversion event`, `Requirement: Purchase payload`?**
  _High betweenness centrality (0.140) - this node is a cross-community bridge._
- **Are the 34 inferred relationships involving `login()` (e.g. with `D7. Engagement events` and `Scenario: Failed login`) actually correct?**
  _`login()` has 34 INFERRED edges - model-reasoned connections that need verification._
- **Should `scm_cookieconsent.min.js` be split into smaller, more focused modules?**
  _Cohesion score 0.07137254901960784 - nodes in this community are weakly interconnected._