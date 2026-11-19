# Graph Report - scm_cookieconsent  (2026-11-19)

## Corpus Check
- 64 files · ~103,846 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 11 file(s) not represented in the graph (top: .tpl 5, (none) 4, .css 2)

## Summary
- 984 nodes · 1827 edges · 49 communities (41 shown, 8 thin omitted)
- Extraction: 87% EXTRACTED · 13% INFERRED · 0% AMBIGUOUS · INFERRED: 229 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a5311259`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Tasks: implementation checklist
- .buildEcommercePageData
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
- .addPendingLead
- stack.sh
- Proposal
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

## God Nodes (most connected - your core abstractions)
1. `Scm_Cookieconsent` - 76 edges
2. `sql()` - 25 edges
3. `login()` - 23 edges
4. `Tasks: implementation checklist` - 20 edges
5. `Proposal: Google Ads conversion tracking` - 19 edges
6. `loadStorefront()` - 17 edges
7. `emitFriction()` - 17 edges
8. `ADDED Requirements` - 17 edges
9. `go()` - 15 edges
10. `ADDED Requirements` - 15 edges

## Surprising Connections (you probably didn't know these)
- `Scenario: Click-to-contact hammered` --references--> `dataLayer()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/specs/ga4-engagement-events/spec.md → tests/unit/support/load.js
- `1. Harness and bootstrap entry point for non-ecommerce events` --references--> `dataLayer()`  [INFERRED]
  openspec/changes/complete-ga4-ecommerce-measurement/tasks.md → tests/unit/support/load.js
- `4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`)` --references--> `currency()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/contract.md → views/js/scm_ecommerce.js
- `Risks / Trade-offs` --references--> `redactMessage()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/design.md → views/js/scm_friction.js
- `5. Test hooks (only when `window.__SCM_TEST__` exists before load)` --references--> `classifyCartError()`  [INFERRED]
  openspec/changes/add-ga4-friction-and-engagement-insights/contract.md → views/js/scm_friction.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Ads purchase conversion flow** — openspec_changes_add_google_ads_conversion_tracking_design_purchase_template, openspec_changes_add_google_ads_conversion_tracking_design_gcm_bootstrap, openspec_changes_add_google_ads_conversion_tracking_specs_google_ads_conversion_tracking_spec_purchase_conversion, openspec_changes_add_google_ads_conversion_tracking_specs_google_ads_conversion_tracking_spec_per_order_dedup [EXTRACTED 0.95]
- **Banner rendering on three fallback hooks** — readme_theme_independence, readme_renderbannerandecommerce, readme_banner_reparenting [EXTRACTED 0.95]
- **Cookie consent categories in modal** — docs_banner_modal_pl_necessary_cookies, docs_banner_modal_pl_analytics_cookies, docs_banner_modal_pl_marketing_cookies [EXTRACTED 1.00]
- **Mode-aware Google tag event routing flow** — openspec_changes_add_google_ads_conversion_tracking_design_gcm_bootstrap, openspec_changes_add_google_ads_conversion_tracking_specs_google_tag_integration_spec_tag_mode_resolution, openspec_changes_add_google_ads_conversion_tracking_specs_google_tag_integration_spec_event_routing, openspec_changes_add_google_ads_conversion_tracking_specs_google_tag_integration_spec_pending_queue [EXTRACTED 1.00]
- **Shared store selection and project check preamble** — _claude_skills_openspec_apply_change_skill_store_selection, _claude_skills_openspec_apply_change_skill_project_check, _claude_skills_openspec_apply_change_skill_openspec_cli [INFERRED 0.85]
- **OpenSpec change lifecycle workflow** — _claude_skills_openspec_explore_skill, _claude_skills_openspec_propose_skill, _claude_skills_openspec_update_change_skill, _claude_skills_openspec_apply_change_skill, _claude_skills_openspec_sync_specs_skill, _claude_skills_openspec_archive_change_skill [INFERRED 0.95]

## Communities (49 total, 8 thin omitted)

### Community 0 - "Tasks: implementation checklist"
Cohesion: 0.09
Nodes (16): CLAUDE.md (graphify rules), graphify knowledge graph workflow, D9. Admin, configuration and upgrade, Impact, 2. Clarity integration, Design: Ads conversion and mode-aware routing (D1-D7), upgrade-1.7.0.php seeding (D6), add-google-ads-conversion-tracking change metadata (+8 more)

### Community 1 - ".buildEcommercePageData"
Cohesion: 0.12
Nodes (9): Context, D7 — Search event and safe JSON, 1. Harness and bootstrap entry point for non-ecommerce events, 2. Shared item shape and safe payload encoding, 3. Product lists and product detail, 4. Checkout funnel and purchase, 6. Version, upgrade and integration checks, Tasks (+1 more)

### Community 2 - "scm_cookieconsent.js"
Cohesion: 0.15
Nodes (22): applyToggleState(), deleteCookie(), dismissBanner(), finalizeConsent(), getStatus(), getToggleState(), hideBanner(), isStoreComplete() (+14 more)

### Community 3 - "openspec-apply-change skill"
Cohesion: 0.16
Nodes (20): openspec-apply-change skill, openspec CLI, Project check (root null handling), Store selection (--store flag), Task implementation loop, openspec-archive-change skill, Archive move to dated directory, Artifact and task completion checks (+12 more)

### Community 4 - "scm_cookieconsent.min.js"
Cohesion: 0.25
Nodes (16): a(), b(), c(), d(), f(), g(), h(), l() (+8 more)

### Community 5 - "scm_ecommerce.js"
Cohesion: 0.11
Nodes (40): Context, D1 — `SCM_GCM.event(name, params)` for non-ecommerce events, D2 — Item builders: `buildGa4Item()` in PHP, `mapItem()` in JS, same output, D3 — Lists: server payload on load, `updateProductList` on AJAX, delegated click for `select_item`, D4 — `view_item` on combination change, D8 — Version and upgrade, Decisions, Design (+32 more)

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
Cohesion: 0.18
Nodes (23): applyClarityConsent(), applyMetaConsent(), clarityCookieDomains(), claritySend(), claritySetPageType(), copyOf(), deleteClarityCookies(), dispatchFlat() (+15 more)

### Community 13 - "login"
Cohesion: 0.07
Nodes (35): Requirement: Form validation errors, Scenario: Browser blocks an empty required field, Scenario: Failed login, Scenario: Same errors after reload, Scenario: Wrong postcode at checkout, Capabilities, Impact, Modified Capabilities (+27 more)

### Community 15 - "scm_friction.js"
Cohesion: 0.05
Nodes (93): D1. Two new front-office files, one shared emitter, 3. Friction events: shop-flow errors, batchFor(), behaviourAllowed(), cannotBeOrdered(), cartErrorMessage(), cartLineProduct(), classifyCartError() (+85 more)

### Community 16 - "specs/helpers.js"
Cohesion: 0.05
Nodes (63): 7. Automated staging: Docker e2e suite, Helpers (`specs/helpers.js`), Notes, Prerequisites, Running, scm_cookieconsent - end-to-end tests (Playwright), What each spec covers, consentSettingsDump() (+55 more)

### Community 17 - "friction-behaviour.test.js"
Cohesion: 0.05
Nodes (59): Goals / Non-Goals, ANALYTICS, assert, click(), escapeAttribute(), eventsOf(), fixture(), flushMutations() (+51 more)

### Community 18 - "scm_engagement.js"
Cohesion: 0.09
Nodes (52): alreadySent(), bindWishlistBus(), bootstrapOf(), cap(), closestLink(), closestMatching(), contactMethodOf(), contains() (+44 more)

### Community 19 - "ADDED Requirements"
Cohesion: 0.05
Nodes (39): ADDED Requirements, Purpose, Requirement: Add to wishlist, Requirement: Click-to-contact, Requirement: Contact form lead, Requirement: Delivery of engagement events, Requirement: Document download, Requirement: Engagement listeners never change page behaviour (+31 more)

### Community 20 - "Decisions"
Cohesion: 0.06
Nodes (36): 0. Test tooling (supersedes design D10 "no npm dependency"), 1. Bootstrap additions (`window.SCM_GCM`), 2. Shared item helper from `scm_ecommerce.js` (added by the leader), 3. `window.SCM_EC` additions (PHP → JS), defaults in brackets, 4. Event payloads (all flat via `SCM_GCM.event`, except `add_to_wishlist` via `SCM_GCM.track`), 5. Test hooks (only when `window.__SCM_TEST__` exists before load), 6. DOM and theme seams, 8. Rules added after the first real-shop e2e run (leader, 2026-11-18) (+28 more)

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
Cohesion: 0.20
Nodes (3): 5. Engagement events, D6 — Account events via the Context cookie, 5. Account and search events

### Community 28 - "e2e/package.json"
Cohesion: 0.18
Nodes (9): @playwright/test, description, devDependencies, @playwright/test, name, private, scripts, test (+1 more)

### Community 29 - "unit/package.json"
Cohesion: 0.22
Nodes (8): jsdom, description, devDependencies, jsdom, name, private, scripts, test

### Community 31 - "stack.sh"
Cohesion: 0.54
Nodes (7): cache_clear(), console(), stack.sh script, shop_exec(), sql(), sync_module(), wait_shop()

### Community 32 - "Proposal"
Cohesion: 0.29
Nodes (6): Capabilities, Modified Capabilities, New Capabilities, Proposal, What Changes, Why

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

## Knowledge Gaps
- **16 isolated node(s):** `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory`, `Artifact and task completion checks`, `Capture insights into change artifacts` (+11 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 333 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **8 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `product()` connect `friction-behaviour.test.js` to `Requirement: Delivery and common parameters`, `ADDED Requirements`, `Decisions`, `scm_ecommerce.js`?**
  _High betweenness centrality (0.151) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `sql()` (e.g. with `4. Friction events: behaviour (consent-gated) and empty results` and `5. Engagement events`) actually correct?**
  _`sql()` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `SecCodeSmith Commercial License v1.1 header comment`, `Task implementation loop`, `Archive move to dated directory` to the rest of the system?**
  _16 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Tasks: implementation checklist` be split into smaller, more focused modules?**
  _Cohesion score 0.0858974358974359 - nodes in this community are weakly interconnected._
- **Why does `Context` connect `scm_ecommerce.js` to `.buildEcommercePageData`, `.renderBannerAndEcommerce`, `login`, `friction-behaviour.test.js`?**
  _High betweenness centrality (0.126) - this node is a cross-community bridge._
- **Are the 21 inferred relationships involving `login()` (e.g. with `D7. Engagement events` and `Scenario: Failed login`) actually correct?**
  _`login()` has 21 INFERRED edges - model-reasoned connections that need verification._
- **Should `.buildEcommercePageData` be split into smaller, more focused modules?**
  _Cohesion score 0.12 - nodes in this community are weakly interconnected._