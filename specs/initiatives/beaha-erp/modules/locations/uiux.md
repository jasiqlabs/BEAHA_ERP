# BE-02 — Branch & Warehouse Management: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Location directory (branch and warehouse); location create/edit/detail; registration facts; user location assignment; active working-location selector; all-authorized report selector; deactivation confirmation; scope denied/stale.

| Branches / warehouses | FR-002/005 | BE-02 | Branch directory, create/edit/details; warehouse directory, create/edit/details; current location selector; authorized location assignment in user editor; Separate location permissions, fixed location read-only, all-scope reporting |
| Accounts and roles | FR-003/004/005 | BE-01/02 | User list/create/edit/details, activation/deactivation; role list/create/edit/details, empty/copy role, permission matrix, assigned users, scope selector, grant review/save, access denied; Protected admin safety; default roles editable, specific view/edit/action/portal/locations |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- location list/create/edit and legal registration configuration: Create a branch and warehouse with distinct business names; edit eligible details; expected result Location rows remain unique, registration not invented; no future stock dependency. Invalid state: Duplicate name and invalid registration facts; provide specific safe explanation, correction and no false commit.
- user-location assignments and scope switching: Grant A+B but not W2; sign in, switch A to B and inspect authorized location choices (actual reporting at BE-21); expected result Only explicit grants; revocation serialized with affected writes, no silent draft reassignment. Invalid state: Forge W2, revoke B while a write is pending; provide specific safe explanation, correction and no false commit.
- location status and history: Deactivate a location with no unresolved obligations and view history; expected result Historical rows retained, new posting denied; later BE-09 obligation check reuses original QA. Invalid state: Try deactivation with in-transit transfer in later integration; unknown owner check denies; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. Default root all-location; non-root selected current locations only, no automatic future location access; no fake registration values. D02/D04. BE-02 receiving integration on BE-01 user editor; later owners provide obligation checks.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/locations/uiux-assets/responsive-draft.svg`, SHA-256 `f6fa8adf6be8a3f5ba5e953076329222008c990a7a9a08d41246d4215e87cb6f`. 7 distinct layout targets, 21 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Branch directory
- Panel 02: Warehouse directory
- Panel 03: Location details
- Panel 04: Legal registration facts
- Panel 05: User location assignments
- Panel 06: Working location
- Panel 07: Deactivation blocked


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 3643fc15e6ca1916087a027836614adbda9b26c9763e1e04d753ec0d291f24e7; current draft f6fa8adf6be8a3f5ba5e953076329222008c990a7a9a08d41246d4215e87cb6f. Replaced 7 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 7 repeated mobile sticky primary button(s) to 46px nominal height. Actual extracted first mobile branch directory panel (390×844) rendered before/after with CairoSVG 2.8.2 and both PNGs opened; exact wrapper hashes fb64ed2cc902c1b4aa8e499085c762081b50fdda10bf0f3995613feebbf78e80 and 5a8f19223f9ee6a50e23a2e163965963ce30a9fb161b4d4ab1ce2830135f2471. Broken glyph visibly resolved and footer button increased from 42 to 46 pixels; no live interaction or full atlas proof. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract alignment review — 27 November 2026
Corrected stale future-report workflow in UIUX; no reporting functionality in BE-02. Draft asset digest f6fa8adf6be8a3f5ba5e953076329222008c990a7a9a08d41246d4215e87cb6f. Actual reference source/text reviewed against approved design, not rendered or accepted in this step. All required screen/state variants, responsive review and original QA bindings remain pending.
