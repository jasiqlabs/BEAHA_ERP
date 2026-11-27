# BE-15 — Estimates & Quotations: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Estimate list/search/create/edit/detail; customer/products/qty/rate/discount/tax/date/notes; generated number and PDF download/print; convert to sales invoice; stale/unavailable or already converted.

| Estimate | FR-030 | BE-15 | Estimate list/create/edit/details, customer/products/qty/rate/discount/tax/date/notes, PDF download/print, convert to sales invoice; No stock deduction or recorded sale until invoice completed |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- create and edit estimate: Create quote with customer/items/rate/tax/notes; edit open record; expected result Saved estimate and accurate PDF, zero stock/payment movement. Invalid state: Invalid qty/rate or missing lawful required input; provide specific safe explanation, correction and no false commit.
- convert estimate: Review current cart and complete allowed sale from estimate; expected result One linked invoice, estimate marked converted only on sale commit. Invalid state: Price/stock changed, concurrent conversion or replay; provide specific safe explanation, correction and no false commit.
- estimate history: Search/filter and print authorized estimate, view linked invoice; expected result Scoped historical snapshot, no duplicate conversion. Invalid state: Unauthorized branch, converted edit or forged PDF; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D04 document/CA sample gates where applicable; BE-13 sole sales authority.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `6fc2a06fc174e2e9739c1acdb5592f089b3e96d96fe2992d861cf3f92e46e0ed`; 5 targets, 15 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Estimate directory | 1 | 24 / 1488 / 2280 | 36 |
| Create or edit estimate | 2 | 24 / 1488 / 2280 | 1108 |
| Estimate print preview | 3 | 24 / 1488 / 2280 | 2180 |
| Convert to invoice | 4 | 24 / 1488 / 2280 | 3252 |
| Stale or converted estimate | 5 | 24 / 1488 / 2280 | 4324 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 8927a36a67deff350fb4e0ee66f5d6622aa9791ffb32b237e92a113f84224667; current draft 6fc2a06fc174e2e9739c1acdb5592f089b3e96d96fe2992d861cf3f92e46e0ed. Replaced 5 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
