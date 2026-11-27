# BE-19 — Complaints & Warranty: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Complaint dashboard total/pending/resolved; list/search/filter branch/category/brand; create/edit customer/contact/address/product/brand/company/category/serial/IMEI, description; lookup permitted original device/customer/invoice; detail/history/resolution; pending/resolved.

| Complaint | FR-011 | BE-19 | Dashboard; complaint list/search/filter; create/edit; lookup by serial/IMEI, customer/product/brand/company/category; complaint detail and resolution history/action; Pending/resolved; warranty and service; branch scope |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- register complaint: Search permitted serial/customer or enter agreed complaint details, save pending record; expected result Scoped pending complaint with actual history. Invalid state: Invalid linkage, other branch, missing description; provide specific safe explanation, correction and no false commit.
- resolve complaint: Authorized service actor records resolution and confirms; expected result One resolution and accurate pending/resolved history. Invalid state: Unauthorized resolution, stale/repeated update; provide specific safe explanation, correction and no false commit.
- dashboard/search/detail: Filter by branch/date/product/brand and view authorized record; expected result Counts reconcile with permitted list, no unrelated finance data. Invalid state: Forged cross-branch serial/invoice/details; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. FR-011 and local FR-006 dashboard, no warranty contract engine.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `85b6132f51c2abb975b3f0be7e91ea6f3713f778afe3e2855e13c2b3589b0f9e`; 6 distinct targets plus one mobile scroll continuation, 19 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Complaint dashboard | 1 | 24 / 1488 / 2280 | 36 |
| Complaint directory | 2 | 24 / 1488 / 2280 | 1108 |
| Register complaint | 3 | 24 / 1488 / 2280 | 2180 |
| Complaint detail | 4 | 24 / 1488 / 2280 | 3252 |
| Resolution review | 5 | 24 / 1488 / 2280 | 4324 |
| Denied or stale resolution | 6 | 24 / 1488 / 2280 | 5396 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 640fdc8b8a62a9015dc673e865ac4cd86a377d4a8850b67458d1781ca9a59eaa; current draft 85b6132f51c2abb975b3f0be7e91ea6f3713f778afe3e2855e13c2b3589b0f9e. Replaced 6 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract form and state correction — 27 November 2026
Corrected unsupported Open/In progress/priority/owner fields to Pending/Resolved, actual required customer/device/complaint fields and total/pending/resolved counts. Synthetic total 14 = 6 pending + 8 resolved. Desktop/tablet 12 fields; mobile row 3 upper and row 7 lower of same scrollable form, not a wizard. Row 7 phone x=2280 y=6468. Manual versus verified linkage; no warranty entitlement engine. Visual review/QA bindings pending. Updated draft SHA256 85b6132f51c2abb975b3f0be7e91ea6f3713f778afe3e2855e13c2b3589b0f9e. Source layout geometry and field inventory checked; no visual approval or runtime proof. Original QA cases unchanged and unapproved.


## Rendered form review — 27 November 2026
Rendered and opened actual 390×844 Light form panel(s) with CairoSVG 2.8.2. Authenticated current atlas SHA256 85b6132f51c2abb975b3f0be7e91ea6f3713f778afe3e2855e13c2b3589b0f9e; exact extracted standalone wrapper hashes matched local rendered bytes: x=2280 y=2180: 85f39799926214bc29de63b19582f411579d6dd878631e69c74c5f8250955291; x=2280 y=6468: 4309218cb7ec5425caa74d3fedbc8442a6a5eb75dde678091fc36fd35673f356. Observed all listed fields readable within viewport and 44px nominal inputs/primary action; no broken menu glyph or footer overlap on these samples. Complaint upper/lower depict scroll positions of one form. Remaining work: multiline description/notes behavior, accessible selector and focus/keyboard, error/empty/denied/pending state variants, both palettes and full desktop/tablet/phone reference review and QA mapping. This is partial static design review, not full acceptance or runtime PASS.
