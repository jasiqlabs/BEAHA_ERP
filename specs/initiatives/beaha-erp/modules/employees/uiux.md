# BE-03 — Employee Management: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Employee directory and filters; create/edit/profile; role/account/mobile/branch linkage; employee portal assignment; active/inactive and access history; duplicate/no permission states.

| Employees | FR-013 | BE-03 | Employee directory/profile, create/edit, role/branch assignment, active/inactive, employee portal access; Auto-profile on eligible assignment; custom employee roles/rules/access |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- employee directory/profile: Create or edit linked employee with valid assigned branch; search and inspect role/mobile; expected result One profile, scoped directory; identity fields authoritative. Invalid state: Duplicate user link or forged other branch; provide specific safe explanation, correction and no false commit.
- eligible portal grant: Grant eligible employee portal access through user editor; expected result Exactly one employee profile and atomic grant; rollback on failure. Invalid state: Repeat/concurrent assignment or profile insert failure; provide specific safe explanation, correction and no false commit.
- employee status and role/access history: Deactivate employee then check own portal and history; expected result No new employee actions; historical actor/branch preserved. Invalid state: Attempt change by view-only actor or unassigned branch; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. HR does not grant roles/locations by default; those actions require explicit identity/location authority. BE-04 owns attendance. D02.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/employees/uiux-assets/responsive-draft.svg`, SHA-256 `bf03af56e02fd4569d6efabc4d31f9ff6d644fd2c2609a0d4aac5d33960d20c9`. 5 distinct layout targets, 15 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Employee directory
- Panel 02: Employee profile
- Panel 03: Employee portal assignment
- Panel 04: Employee details
- Panel 05: Duplicate or ineligible profile


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 8ddb73f24acfb8746f51e1e8792cad4f5183a9ee32eda97daf67c626932626ea; current draft bf03af56e02fd4569d6efabc4d31f9ff6d644fd2c2609a0d4aac5d33960d20c9. Replaced 5 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 5 repeated mobile sticky primary button(s) to 46px nominal height. Same exact repeated source defects corrected; this module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
