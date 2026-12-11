# BEAHA ERP — Enterprise UI/UX Improvement Guide

**Revision:** 0.1 · 11 December 2026  
**Status:** DRAFT_DESIGN / REVIEW_REQUIRED — documentation baseline only  
**Authorized scope:** Owner requested a separate feature branch and to first add the preceding enterprise UI/UX guide. No source implementation, new business scope, visual acceptance, merge, deployment or CI is authorized by this checkpoint.  
**Branch:** `feature/beaha-enterprise-uiux-20261211`  
**Base:** `main` at `72a2f01f9b8a1625e6c40330fb32693f9c834c4a`  
**Reviewed JASIQ Harness:** `e39cba886c663b5bd94deee2b2715ccdfc8bb88e` (existing NONPRODUCTION_ENGINEERING pin; no new adoption). Planning / conditional UIUX; [UI quality standard](https://github.com/jasiqlabs/jasiq-harness/blob/e39cba886c663b5bd94deee2b2715ccdfc8bb88e/standards/PRODUCT_UI_QUALITY_STANDARD.md).

## 1. Purpose and authority

Make BEAHA a polished, compact, accessible, business-oriented multi-location retail ERP, not a basic CRUD panel. Improve how owners, administrators, managers, and operational staff understand the business, find records, identify attention items and perform permitted tasks. Keep the existing business capabilities, security and reliability intact.

The original [BR](br.md), [owner addendum](br-addendum.md), [BRD](brd.md), [PRD](prd.md), [HLD](hld.md), [initiative](initiative.json), exact module approvals and original QA cases remain normative. This guide captures the owner suggestions and expert proposal of 11 December; it is not a replacement for approved requirements, module UIUX, visual assets or task definitions. Proposed metrics, actions, new filters, dashboards and layouts must be mapped to approved scope and actual contracts. No new business rule, module or entitlement is implied. Existing approved light/default, dark and system modes and two-palette direction must be preserved; review exact token changes and references before implementation. Responsive desktop/tablet/mobile browsers only; native apps out of scope.

## 2. Current visual findings

Source: seven screenshots supplied by the owner on 11 December 2026 (Users listing; user details at two scroll positions; Roles listing; Locations/Branches listing; branch details; Create branch). Screenshots contain private user information and technical route identifiers; do not publish originals or their contents in this public repository. Use authorized Project originals when preparing references; identity/digest and redaction must be checked then. Current screenshots are observations, not approved target designs. No runtime or source behavior was verified from them.

| Observation | Design response |
| --- | --- |
| Lists look like basic CRUD screens; no immediate business statistics | Meaningful scoped KPI summary and attention filters |
| Search and filtering are limited in visible views | Contextual filters, branch/warehouse where relevant, clear/reset |
| Tall rows, sparse information, Open action wraps | Compact readable tables and reserved Actions column |
| User detail hides important actions near page bottom | Summary header with primary and contextual actions |
| Duplicate Back/Return links; sticky header appears to overlap title while scrolling | Single coherent breadcrumb/Back pattern, compact non-obscuring header |
| Wide, sparse forms (e.g. Create branch) | Balanced section-based form widths and responsive grid |
| Branch/warehouse links and user access not immediately clear | Permission-safe relationship and access summaries |
| Roles show counts with little explanation | Descriptions and categorized effective permissions |
| Navigation foundation is reasonable but hierarchy and icons need refinement | Consistent dark sidebar, clear role-filtered destinations and adaptive shell |

Verify the actual location type when business name includes “Warehouse”; name alone does not establish warehouse classification. Never silently change stored location type or infer incorrect data.

## 3. Design language

Retain blue/navy identity and restrained enterprise appearance. Prefer existing maintained tokens, icons and components; do not introduce a new UI library or font dependency without reviewed need. Candidate light palette (subject to existing palette/theme compatibility and contrast review): primary #2854E8, sidebar #101C30, canvas #F5F7FA, surface #FFFFFF, text #172033, border #E2E8F0. Use semantic success/warning/error/info/neutral colors in both themes; status must also have human-readable text. Inter is a suggested typography direction; reuse an equivalent existing font if appropriate. No random gradients, excessive shadows, decorative animations, or oversized cards.

| Element | Proposed baseline (adapt to content and accessible zoom) |
| --- | --- |
| Page heading | 24–28 px |
| Body/table text | 13–14 px, readable line height |
| Inputs/buttons | 40–44 px; adequate touch targets on mobile |
| Standard table rows | 48–56 px, allow content wrap when necessary |
| Cards | 8–12 px radius, restrained borders/elevation |
| Desktop content padding | 24 px; reduce at narrower sizes |
| Spacing | Shared consistent spacing rhythm, aligned grid |

Use one primary action per page purpose, secondary outline/text actions, destructive actions visually differentiated with meaningful confirmation. Preserve keyboard focus, contrast, screen-reader semantics, reduced motion and accessible zoom (WCAG 2.2 AA aim). Icons must have accessible names and tooltips where needed; icon-only menus must remain keyboard/touch usable.

## 4. Standard page families

| Page family | Layout and purpose |
| --- | --- |
| Dashboard | Role-appropriate KPIs, actionable attention items, trends/comparisons when useful |
| Management listing | Breadcrumb/title/context + primary actions → meaningful KPIs → filters → search/table toolbar → table → pagination |
| Record details | Summary header/status and actions; grouped overview, related data, permissions/history tabs where useful |
| Create/edit | Compact form, logical headings, validation and accessible Save/Cancel |
| Transactions | Task-first workflow, line items, authoritative totals/calculations, safe confirmation and outcome |
| Reports | Scoped filters, summaries, useful tables/charts and permitted exports/PDF |

Not all screens need cards, tabs, charts, bulk actions or filters. Apply the family only where the business task benefits. For complex operational workflows (POS, stock movements, returns, payroll, journal posting), prioritize task speed and correctness over forced listing layouts. Preserve existing navigation and actions, including consequential dialogs, drawers, print/PDF and error states.

## 5. KPI cards and business insights

Three to six useful KPIs on major management pages; avoid meaningless metrics on small reference/configuration tables. Display actual authorized backend data, not synthetic counts, placeholders masquerading as zero, or counts of current paginated rows. Use concise labels, values, relevant icons and optional attention state. Distinguish loading, confirmed zero, unavailable and stale data. Clickable KPI cards, where appropriate, apply the corresponding documented table filter and show selected state; no decorative fake interaction.

Define each metric in applicable Planning/DLD/UIUX: data owner, business meaning, authorized scope, lifecycle statuses, date field/range, inclusion/exclusion and deduplication, currency/units, aggregate query and drilldown behavior. KPIs update with applicable filter changes. Recommended facet behavior: apply shared branch, warehouse, role, date and search filters; total and status breakdown retain a meaningful common denominator, while selected KPI/status narrows the table. Explicitly label and document any status-filter exception; no misleading totals. Do not sum overlapping buckets. Use one consistent report cutoff/read snapshot where material; count unique entities in all-location views even when assigned to several locations. Never sum serial/stock counts or finance amounts across incompatible units, states or scopes; use authoritative valuation/calculation rules.

Candidate KPIs (not additional approved business features; verify existing status/meaning and contract before use):

| Page | Candidate metrics |
| --- | --- |
| Users | Total, active, inactive, protected accounts, missing required location access |
| Roles | Total, active/inactive, assigned/unassigned roles |
| Branches | Total, active/inactive, missing required registration linkage |
| Warehouses | Total, active/inactive, associated branches (clearly defined unique counts) |
| Legal registration | Total, linked/unlinked registrations or linked locations (label unit) |
| Products | Total, active, low/out-of-stock products where scoped stock/threshold exists |
| Inventory | Stock quantity by compatible unit, authorized stock value, low/out-of-stock |
| Purchases | Purchase count/value, pending receipts, outstanding payable |
| Sales | Sales count/value, amount received, outstanding amount |
| Customers | Total, active if supported, outstanding receivables if permitted |
| Suppliers | Total, active if supported, outstanding payables if permitted |
| Employees | Total, active/inactive |
| Attendance | Present, absent, leave and unresolved attendance per approved calendar/status |
| Payroll | Eligible/processed/pending/paid runs or amounts per approved workflow |
| Delivery | Pending, scheduled, delivered, overdue where defined |
| Service | Open/in progress/resolved/overdue where defined |
| Finance | Income, expenses, receivables, payables from approved financial owners |

Pending users must NOT be introduced: PRD D01 specifies admin-created active accounts and OTP-only login; no public registration or password reset. Only display lifecycle states actually supported. Missing access excludes users whose role does not require a location or whose authorized root scope is sufficient. Registration linking, low-stock and overdue metrics depend on approved requiredness/thresholds/date semantics. No new approval, status, payment, accounting or registration workflow to populate a card.

## 6. Location-aware management and filters

Distinguish global **working location** (operational context for authorized work/posting) from page-level **analytical filters** (permitted records, potentially multiple locations). Page filters cannot grant access, silently move drafts or change global posting context. Show clear location scope, including all authorized locations, fixed scope and explicit branch/warehouse distinction. Use separate independently authorized branch and warehouse selectors; associations do not grant access, move stock, imply legal linkage, or expand permissions. A new location is not implicitly granted to ordinary users.

Support search, role, status, date range and applicable module-specific filters. Keep common filters visible, advanced filters collapsed/drawer where useful, active filter chips and clear/reset. Meaningful date defaults and date labels only; distinguish created date, business/transaction date, attendance period, posted date, etc. Preserve list/search/filter/sort/page state on appropriate Back navigation; reset page after query changes; avoid stale results on rapid input. Reauthorize and invalidate cached data when roles/location rights change. Filter options, results, KPI totals, related records, exports and detail views must enforce the same field/action/record/scope authorization on the backend. Avoid revealing unauthorized location names or counts through empty states or filters.

Owner scenario: selecting an authorized branch immediately updates user count, active/inactive breakdown and matching user records; multi-branch users counted once in all-location view. Warehouse filters remain independent. Never show all-company financial totals to users without that permission.

## 7. Data table and record actions

Reuse/extend existing directory/table components before creating another. Dense but readable columns, meaningful business names/references, consistent date/money formats, right-aligned numeric values, readable truncation with safe full-value access, responsive actions and accessible sortable headers. Stable server-side sorting/pagination for large datasets (use existing cursor/page contract; page-size options 10/25/50/100 only if supported and bounded). Debounced search or explicit submit depending on cost, server-side search/filter, clear reset, truthful total/result range, stable tie-breaker, retry/empty/loading states. Preserve cursor/page correctness after mutations and empty final page. No fetching all rows to compute statistics. Sticky header only if it never overlays content/focus. Column visibility and row selection only where genuinely useful.

Reserve a dedicated Actions column with accessible three-dot menu. Typical permitted actions: View details, Edit, Manage location access, Change mobile number, Activate/Deactivate, View history and module-specific approved commands. Do not add generic Delete, bulk mutation or exports to all tables. Show only actions supported by actual feature/action permission, record state and scope; backend must reject direct unauthorized requests. Keep protected Master Admin and last-root safety. Confirm destructive or consequential operations with real record name/effect, preserve history, show busy/unknown outcomes, avoid duplicate submission. Prefer View details via clickable named link where useful without making keyboard access dependent on row click.

Page header: clear title, short context, primary Create/Add or approved business action. Secondary actions (Export, Bulk actions, etc.) visible only if applicable and authorized. Exports use actual permitted rows/fields and active filters, correct format and bounded workload; never expand disclosure. Do not introduce departments/committees or another module unless explicitly in approved BEAHA scope.

## 8. Reference pilot: Administration

### Users
List proposed columns: name with permitted masked mobile secondary text; role; branch access summary; warehouse access summary; account type/protected indicator where useful; status; Actions. Use authorized real projections only, not fabricated assignments. Accessible details for multiple assignments. Preserve account type and available existing search. Create user remains an authorized admin-created account; one active role; location access managed in existing approved workflow, not an implicit grant on creation. Mobile correction retains identity verification outside application and session revocation per D01. No public enrollment or password UI.

Detail header: name, role, status and permitted Edit/More actions. Sections/tabs: Overview (account information), Location access (actual branch/warehouse assignments), Permissions (effective authorized grants), History (existing audit timeline). Preserve mobile number masking rules, protection invariants, revocation and audit.

### Roles and permissions
KPI and filters appropriate to a global role catalogue; do not pretend roles themselves are branch-scoped if only assignments are. Table: role, useful description, type/protection, permission count, assigned users, status, Actions. Group actual permission catalogue by business module and approved action; searchable sections, counts and clearly labeled checked/partial selection. Avoid accidentally granting hidden/sensitive rights via select-all. No invented permission keys, hardcoded role-title grants, editable protected role or escalation beyond actor authority. Audit and reauthorize effective changes. Role editor and assignment UX must preserve original role templates and approved backend policy.

### Locations: Branches, Warehouses, Legal registration
Retain distinct pages/tabs and filters, accurate type and status, registration linkage status, authorized counts of associated locations and assigned users where supported. Branch detail: overview, related warehouses, authorized users, legal registration, history; warehouse detail analogous with related branches. Header actions include only existing permitted edit, association/link/unlink, view registration, deactivation/history commands. Associations remain optional, many-to-many, independently scoped; no automatic grant/stock movement. Respect deactivation restrictions and unresolved obligations. Preserve registration validation, privacy and legal/invoice scope; do not infer GST or legal facts.

### Forms
Create branch/warehouse: compact business name, fixed location type as context, optional address; type immutable. Keep real existing required/optional fields and separate existing registration and association flows. Do not add a required input for a value derived/known by backend. Create/edit user, role, registration and assignment forms follow same design rules with their own actual field and validation contracts. No real personal information in design fixtures.

## 9. Production-ready forms and detail pages

Use a balanced two-column desktop grid when appropriate; short form can use compact single column or dialog if safe, complex form dedicated page, quick edit side panel where appropriate, mobile single column. Group fields by actual task with section headings. Label all controls; mark required/optional; use field-specific widths, readable selectors, searchable lookups, consistent height and spacing, accessible focus/tab order, meaningful errors. Long addresses/notes can span grid; avoid stretching all fields across full screen. Default only known safe values. Hide redundant controls for fixed/server-derived values; no UUIDs or implementation keys.

Primary Save and Cancel available without excessive scroll (sticky footer only if unobtrusive); preserve inputs on validation/network failure, dirty-form handling, pending feedback and safe retry. Unknown write outcome is not failure: check actual status before retry where relevant. Show specific business validation with next action; never raw error/SQL/provider output. Use single breadcrumb/back pattern and a compact record summary header with actions. Related tabs/drawers only where useful; keep selected tab, filters and Back behavior. Activity history from real authorized audit data, not invented events.

## 10. Application shell, navigation and responsive behavior

Retain recognizable navy sidebar and blue active state with consistent icon family, readable section titles and role-filtered module groups. Keep Home/workspace and all existing approved destinations; organize Sales & customers, Stock & purchasing, Delivery & service, People & payroll, Accounts & reports and Administration without changing access. Search modules, collapsible groups, desktop compact mode and mobile drawer; keyboard/focus/Escape, close on navigation/logout/privacy suspension; clear active nested route. Compact header with breadcrumb/title, current working location and account controls. Avoid duplicate navigation or sticky header covering heading/fields; long names wrap/clamp safely with full accessible name. Preserve account/session controls and theme modes.

Desktop: full/collapsed sidebar, up to four or more appropriately sized KPI cards per row, compact wide table, two-column forms. Tablet: adaptive/collapsible sidebar, usually two-column KPI grid, responsive table. Phone browser: drawer, one/two-column KPIs as space permits, record cards or controlled horizontal table scroll for dense ledgers, single-column forms, accessible touch-friendly actions/filters. Do not remove authorized functionality on narrower viewports; use prioritization and alternate layout, not hidden business capabilities. Verify representative widths including 1440, 1024, 768, 390 and 320 CSS px, zoom and all approved theme/palette variants; exact viewport matrix set by applicable module references/QA. Preserve print/PDF paper-friendly output.

## 11. Role-specific business dashboard

Owner/Master Admin: permitted company and branch performance, sales/purchase totals, receivables/payables, stock value, alerts and approved pending work. Admin/General Manager: scoped operational performance and actionable work. Branch Manager: authorized branch operations. Purchase Operator: own permitted purchases and receipts. Warehouse Operator: permitted stock/receiving/transfers. Cashier/Sales Executive: permitted billing, collections and sales work. Accountant: permitted finance, balances and reports. Customer Service Executive: authorized service/customer tasks. Delivery Executive: assigned deliveries. HR/Attendance Administrator: permitted workforce/attendance/payroll tasks. Employee: own approved attendance/payroll portal. These are role-template examples, not hardcoded role-name authorization; derive from actual effective permissions and approved landing rules. Do not expose protected financial, stock cost or HR data to other roles.

Use time range and location filters where applicable. Charts only for meaningful trend/comparison (e.g. monthly sales/purchases, branch performance) with labeled currency/units, accessible table equivalent and real data. Actionable attention items (low stock, pending receipts, overdue deliveries, outstanding payments) only if backed by approved definitions and actual rights. Drill down without losing scope. No fabricated alerts, amounts, trends or notifications. No new business workflow implied.

## 12. Functional and non-functional safeguards

- Reuse existing APIs, domain owners, theme/layout/table/form/feedback components and contracts. Inspect actual source and prior global modernization evidence in initiative before extending. No wholesale rewrite, new package or generic abstraction merely for polish.
- If current endpoint lacks an authorized aggregate/filter/sort/export, first verify actual projection and owner boundary. Propose minimum typed backend contract/query change only when necessary; review applicable DLD, approval and QA before implementation. No bypass, frontend-only fake KPI or full table client download.
- Backend RBAC and separate branch/warehouse authorization on every read/write/search/filter/aggregate/report/export/PDF, lookup and direct route. Scope-aware caches, deny by default, revoke access promptly; audit all existing governed mutations. No technical identifiers, credentials, raw exceptions or unapproved PII in visible UI, fixtures or logs.
- Keep approved OTP/session, roles, protected account, financial calculations/GST/DO/payroll/journal, transactional and serialized inventory/returns/stock transfers, idempotency, concurrency, rollback and auditability intact. No unapproved finance/provider activation. Exact PRD decisions and approved amendments govern.
- Bounded/paginated queries, efficient scoped aggregates, stable sorting, request cancellation/stale-result protection, no N+1, unnecessary network calls or expensive global refresh. Reuse existing NFR acceptance envelopes (PRD §7/D07); measure actual authorized environment before claims. Security/financial/data integrity never sacrificed for speed.
- Real loading/skeleton, confirmed empty, denied, expired session, validation, stale conflict, rate limit, success, partial/unavailable report, transient/error, and unknown-write states. Keep inputs and safe next steps. Use centralized safe human-readable errors and existing redacted diagnostic pathways.
- Keyboard navigation, semantic HTML, visible focus, proper form labels/errors, contrast, accessible tables/menus/dialogs and screen reader announcements; test responsive layout, no unexpected overflow/clipping and theme parity.

## 13. Reusable component foundation

Review and extend actual maintained shared shell, navigation/working-location selector, page headers, design tokens, KPI/summary cards, filters/chips, directory/table/pager, contextual actions, status chips, form/section/field controls, detail summaries/tabs, confirmation dialogs and safe feedback components. Reuse actual approved behavior and handler contracts; extract only demonstrably repeated patterns. No duplicate toolkit, fake generic permission model or frontend business logic. Prefer explicit typed owner data projections; keep real names/status and hide technical keys.

## 14. Implementation roadmap — proposed, not started

1. Inventory actual existing shared components, theme/palette, current pages and approved module UIUX/task mappings across BE01–BE21; compare prior global modernization work, preserve working source and identify exact gaps. Confirm meaningful metrics and available authorized endpoints; separate UX fixes from business-scope requests.
2. Finalize and review design system and shared page-family specifications. Produce implementation-ready high-fidelity references for materially changed layouts/states, matching desktop/tablet/phone and approved modes. Use synthetic, non-PII design fixtures only; record actual asset bytes/digests, permitted pattern reuse and original QA mappings in existing module artifacts. Obtain exact applicable design and planning approvals. This text guide is not an accepted visual reference.
3. Implement shared reusable foundation and pilot Administration: Users, Roles & Permissions, Branches, Warehouses, Legal registration. Complete list/detail/create/edit, actual filters/aggregates/actions and existing states. If backend changes necessary: approved DLD/owner contract → backend implementation → expert review/fix/re-review → frontend using approved references → visual/interaction review/fix/retest → integrated original QA trace. Do not add dummy metrics or unused components.
4. Review the pilot as owner, administrator and restricted roles. Verify both visual quality and real data/action behavior; receive reference approval before rolling shared patterns across remaining modules. Keep affected source/visual/QA evidence in canonical existing artifacts.
5. Apply approved patterns to all applicable BE01–BE21 pages, forms, transaction flows, reports, dashboards, dialogs and states in canonical dependency/ownership order. Preserve full existing capabilities and prior evidence; no duplicate tracker.
6. Role-specific dashboard and attention views after required actual data contracts and scope are verified. Prioritize owner and location-level insight without privilege expansion.
7. Consolidated manual/integrated QA and independent review; address findings, build and test exact locked toolchain; actual responsive browser/interaction tests, permissions, scoped KPI and table/export reconciliation, mutations, DB/inventory/finance regression and performance. No CI or unattended execution; no merge/deploy or production mutation unless separately authorized and gates satisfied.

## 15. Acceptance checklist for each affected page

Map to existing original QA IDs; add reviewed cases only for genuinely new approved requirements. Do not replace prior test definitions or create a second backlog.

- [ ] Task purpose and visible hierarchy clear; consistent theme/tokens, typography, spacing and icons.
- [ ] All applicable approved navigation/actions/fields and dependent workflows preserved.
- [ ] Meaningful KPIs reconcile with complete authorized filtered dataset; zero distinct from loading/unavailable; multi-location deduplication and appropriate drilldown.
- [ ] Search, filters/reset, sorting, pagination, export/selection if applicable work with real data; no cross-scope or stale data leakage.
- [ ] Action menu and primary actions usable; direct API denial, protected admin, revoked access, state restrictions and safe confirmations verified.
- [ ] Forms responsive and compact, meaningful validation, retained input, safe retry/unknown result.
- [ ] Desktop/tablet/mobile browser and supported theme/palette visual/interaction parity; keyboard, focus, contrast, long content, zoom and no layout overlap.
- [ ] Actual data/authorization correctness, performance, error recovery, audit, financial and stock integrity verified where applicable.
- [ ] Approved reference and existing QA mapping, actual command/results/revision and review evidence recorded; independent QA/release gates explicit.

## 16. Deliberate scope decisions

No pending-user KPI without approved lifecycle; no public registration. No generic Delete, unsafe bulk operations, speculative finance/stock metric, unapproved role grant or export. No branch filter on globally owned records unless meaningful and authorized. No departments/committees scope inferred. No chart/KPI/two-column form for its own sake. Preserve existing modes and palette compatibility; proposed values are not silently substituted for approved tokens. No hardcoded business data, additional platform, architectural rewrite or duplicate tracker.

## 17. Documentation checkpoint and next action

Read the authenticated current repository AGENTS, initiative/pin, approved PRD D01/D02/D07 and location amendments, HLD security/scale/UI guidance, pinned Harness root, Planning/UIUX skills and UI quality standard. Prior BE01–03 modernization is recorded in existing initiative and must be reused rather than duplicated. Current branch is documentation-only; no approved PRD/HLD/module/task bytes or existing source changed by this guide. Same-agent proposal review against the seven provided screenshots and relevant product rules, not independent review. Corrected proposal risks around pending accounts, overlapping KPI/status filters, theme compatibility, global roles, scope filters, fixed location type, financial/stock invariants and approval gates. Actual source inventory, client reference digest/approval, per-module mappings, resolver, runtime build/tests and independent QA not performed for this documentation checkpoint. No claim of production readiness. Preserve existing Batch 4 verification and release status.

**Next:** review actual shared Web components and authorized current screen inventory, then prepare high-fidelity Administration reference designs and exact applicable approval/mapping before any implementation. This is the next proposed step; the current owner request ends at adding this guide.

## 18. Administration read-contract refinement — 11 December 2026

Owner directed implementation of points 1–9 and then explicitly authorized continuation. This is an additive, existing-scope nonproduction read refinement of BE-01/02, reviewed against current identity/location DLD, HLD, authorization transaction, cursor and existing owner projections. Original approvals, immutable stories and QA definitions remain unchanged. Same-agent design review, not independent. No production/merge approval.

- Existing GET /identity/users, /identity/roles, /locations and /locations/registrations accept an optional strict `includeSummary=true` query parameter. Omitted (or explicit false) preserves the previous payload and list query cost. When true, append `summary: {total:number,active:number,inactive:number}`, all safe nonnegative integers, total equals active + inactive. Counts represent the entire current authorized filtered result, including search, role, type and status filters, before cursor and limit. The status metric describes the stored account/record status, not successful sign-in or business readiness. No fake pending accounts. An empty authorized set returns zero; malformed/unrepresentable counts fail safely, not zero.
- Reuse the exact pre-pagination row query predicate and authorized transaction. Clone only for opted-in counts, clear its select list, aggregate COUNT and conditional COUNT; no extra list fetch, per-row query, cache, new index/migration, write or new action grant. Role aggregate uses the base role visibility predicate before adding existing one-row-per-role grant/member projections. Identity/location mutations use the existing exclusive security guard while this read holds the shared guard; keep both aggregate and page in that transaction. Verify actual query plans and contention in isolated PG before production.
- Users directory optionally accepts branchId and warehouseId; each is a validated location reference, independently type-checked by the location owner and bound to cursor filters. Initial pilot filters are protected Master Admin only, also requiring delivered identity.users.view and locations.view. This deliberately does not expand ordinary administrators' existing ability to discover other users' assignments; ordinary administrators retain the previous role-ceiling directory and summary. A later permission-safe delegated-assignment analytical view needs an explicit reviewed policy. Selected filters mean explicit historical/current assignment, not operational authorization; inactive accounts and inactive assigned locations may be counted, root's implicit all-location authority is not an explicit grant. Both filters mean intersection of explicit grant sets, no association-based inference, no duplicate user rows. Use the location owner's injected read-only query port; missing port fails closed only for the new filtered request, preserving identity-only bootstrap and existing unfiltered clients. The filter does not change working location. Use the existing bounded location directory for eligible selector choices; no fetch-all or technical IDs rendered.
- Do not put generic role/registration branch filters where they have no approved meaning. Keep all existing action, audit, session, OTP, protected-root, registration and stock/finance rules. No raw data/identifiers in errors. Backend implementation and review first; actual frontend KPI cards/menu and filter controls still require reviewed visual target and tested typed parser. The draft preview is not accepted and must not be treated as runtime evidence.
- Existing QA mapping: Identity US-004-QA01, QA05 and US-003-QA05 (filtering, read-only and revoked rights); US-006 role catalogue/protected and view-only cases; Locations US-001-QA03, US-002-QA03/05/10/13 and US-003-QA03 (current scope, wrong type/out-of-scope, no hidden membership, view-only). Add focused opt-in/legacy compatibility, malformed flag/ID, empty, multi-page, multi-grant intersection, cursor tamper, ordinary-actor denial, zero and aggregate reconciliation tests without replacing original cases. Local component/static or scripted query tests are not full PG or integrated QA. Release requires exact locked build, isolated PostgreSQL verification with actual grants and query plans, measured D07 latency/concurrency, responsive interaction tests and genuine independent review.

### Focused design approval — directory totals and location filter controls (11 Dec 2026)
Owner-delegated self-review (not independent): accept the focused synthetic reference [directory summary](uiux-assets/enterprise-admin-summary-reference.html), exact SHA-256 `dfe60d5b7f90299aa8fe98892785eb64baa99e631932b6d3bcf7ffccf7fd2bb4`. Chromium static reference checked without horizontal overflow at 1440, 390 and 320 pixels, desktop and phone screenshots inspected. This is approval only for three real authorized filtered counts, loading/unavailable presentation and protected-admin location filtering; no additional metric, action menu, export or expanded access approval. Server-derived optional `locationFiltersAvailable` accompanies opted-in user totals; absent/false means do not render location controls. Existing directory layout and controls remain. Implementation uses existing semantic theme tokens and no added dependency. Actual component, database and integrated verification remain separate.

## 19. Focused action-menu, details, form and mobile refinement — 11 December 2026

Owner requested completion of the remaining pilot items after generating five Administration visual concepts. Owner-delegated UX pattern review (same agent, not independent): use the stored [Administration visual fixture](modules/identity/uiux-assets/enterprise-admin-reference.html) (blob 343265ea21ed144c833693593f4fdafca413c72d; SHA256 b75b2270a8dd0cd289e5996c97c878b4185f0db9d99b9b7a70940c87f477cb10) for the focused three-dot action trigger, bounded contextual panel, compact detail header, section grouping, two-column form and mobile card patterns only. The wider draft is NOT approved wholesale. The five generated concept images were inspected in chat and are aesthetic references only (Users SHA256 0977379e8cd372029655725cf381d69a7372c6cd29c0c0163b3a0d599f5f4a29; Roles 0b1ebc3a2ce5fe7f8f1bbdb5d091d1ea957a4466a81395c73788b6f94648ef42; Branches 92876f1d48adc0c265aa3aec2ffa28cd642ad1b18711ec5d0258e474dfa44696; Warehouses b91c7bd9a32cbb1c129057d72b76c7514559b5556f3ecebd538464b02da83842; Registration 71fdfc4d72b16ccadf25759e3cd6097550d52d0cced77d697dac1380424cd4c3). Do not commit images with real or plausible personal data. Reject unsupported invitations, email/last-login, branch codes/regions/managers, warehouse capacities, legal document/expiry/verification fields, generic Delete, bulk/export or other unapproved features in these concepts. Existing approved UIUX and data/permission contracts remain normative; focused KPI approval in §18 remains.

- All five major list routes use an accessible three-dot trigger and a compact contextual action panel anchored near the trigger, bounded by viewport; on narrow screens adapt positioning without clipping. Reuse native dialog modality/focus/Escape, visible Close, backdrop dismissal, privacy suspension and policy-change dismissal. Fetch current authorized detail only when opening a record menu (role catalogue only when needed to evaluate copying). No list-wide detail fan-out, mutation in menu, new grant or extra backend endpoint. Show safe loading/error/retry. Actions use current server-returned allowedActions and existing effective permissions/protected/record-state checks; navigate to existing edit/confirmation/history/association/assignment screens, not direct mutations. View details remains available through menu. Existing read-only and denied states remain. No delete.
- Details use record-name heading, clear status/context, primary Edit at header where allowed, secondary actions in a compact More panel; preserve existing history, role permission matrix, related warehouses/branches and working-access section. Detail forms continue using original server-backed validation/confirmation/audit; two columns on suitable desktop, single column on phone, logical headings, constrained widths. No field or action removed. Retain visible back navigation once; avoid header duplication only on pilot routes that already supply Back. Mobile working location uses its existing independent second row; keep full accessible location name/type/fixed status and 44px action target.
- Filter refinements must remain accurate and bounded: apply/reset search/status/role/assignment, visible scope and current-filter state, server-authorized totals, original keyset paging. Do not claim unsupported global sort or export. Any new sort requires an explicitly validated and cursor-bound contract. Match actual fields and statuses; do not fabricate branch assignment names or metrics. Map to original identity US-003/004/005/006 and locations US-001/002/003, including view-only, protected root, action denial, role/grant revocation, current scope, immutable type and registration gates. Actual full application, DB/API, original-case and independent verification remain separate.

### Bounded directory ordering and page controls

Complete the approved search/filter/sort intent without altering visibility or mutations. Existing owner-approved scope; this is an additive read-contract refinement. The four primary directory endpoints accept optional `sort=asc|desc` (business name order; existing ascending default). Keep existing name expression and ID tie-breaker; reverse BOTH for descending; keyset predicate uses < for descending and > for ascending. Bind descending to authenticated cursor filters, retain the legacy ascending cursor shape, reject all other directions (including arrays/column names). Aggregate totals remain calculated before cursor/page order. Existing association, assigned-user, role-option and history endpoints retain their exact contracts. No new schema/index unless actual measurement establishes need. UI offers A–Z/Z–A and 10/25/50 per page (50 is existing backend limit), resets pagination on change, shows matching totals and result range; all controls accessible, not only in desktop table header. Users' role filter may use existing paginated role directory only when role-view permission is present; otherwise keep observed roles from authorized user results and label that limitation. No unapproved date/last-login, arbitrary sorting, export or bulk action. Same-agent design/contract review, actual integration and NFR acceptance pending.

## 20. Owner screenshot correction — compact reference fidelity and zero-request menus

Owner supplied nine actual screenshots and explicitly requested closer matching to the BrickOps-inspired/BEAHA generated reference, visible filters and instant menus. Approved existing-scope correction: tinted semantic icon KPI cards, compact single white filter panel with labeled controls, compact table and avatar/name hierarchy, consistent detail grid, compact searchable grouped permission editor, plus existing blue/navy identity and responsive modes. Do not copy unsupported generated email, password, pending activation, capacity, expiry, export or delete controls. Screenshot evidence remains private. Design is owner-directed, same-agent review, final rendered acceptance pending.

Directory action metadata: on opted-in primary directory reads (includeSummary=true), return only already-authorized action flags per visible row. Users reuse exact identity detail action predicate, role-active status and scope-target checks (ordinary actor: delivered role ceiling plus no sensitive grants; active nonprotected target and active role; not self). Use one bounded role-grant projection across the page, never N+1. Roles reuse exact mutable-role predicate; compute copy eligibility from delivered assignable catalogue and bounded page-role grants; no grant keys exposed in list. Locations already deliver action flags. Registration uses visible rows and all-linked-location grant coverage, max 1000 links, and current grant context for unlinked ordinary actor; batch aggregate once for page, no per-row detail. Existing details and writes reauthorize independently, metadata is presentation not an authorization token. Legacy response shape without summary retained. On missing metadata show View details only (not speculative mutations). Menu opens synchronously from row data with no network call, no loading state; retain accessible dismissal, privacy/policy invalidation and direct record navigation.

Filters: show search, status, role and authorized branch/warehouse selectors visibly by default. Keep assignment filters protected-admin-only per §18; never infer scope from associations. Compact searchable/paginated options, no unbounded fetch. Add protected/ordinary account or role type where useful, legal registration linked/unlinked filter only with registration view, GST configured/not configured and state code for legal registrations; all filters server-side before summary/cursor, strictly validated and cursor bound. Existing status summary semantics retained and clearly labeled. Date/other unsupported workflow fields not invented. No schema change or new dependency. No main/CI/deployment. Existing original QA and independent verification gates remain. 

Reference completion refinement: Users opt-in directory includes created date and, only for protected Master Admin with location-view permission, a bounded location-owner assignment summary per visible user (actual branch/warehouse counts and first names; root labeled implicit All locations; no grant expansion). Created date range is optional, explicitly labeled India Standard Time, inclusive from/to calendar dates; validate actual ISO dates, reversed range and bind cursor before query. Locations accept an optional opposite-type associated location filter only when both endpoints are currently visible, require existing association schema; never treat association as a grant. The existing location type is immutable and visible; associated branch on warehouses and associated warehouse on branches are real relationship filters. No new dates, metadata or lifecycle states stored. Owner-directed reference implementation; same-agent review, independent QA pending.
