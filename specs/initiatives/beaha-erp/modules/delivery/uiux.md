# BE-12 — Booking & Delivery: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Delivery dashboard with total/pending/completed/scheduled; booking list/search/date/branch filters; create/edit date/type/customer/address/instructions/photo; detail/history; pending→dispatched→delivered; later POS-linked booking.

| Booking | FR-007/008 | BE-12 | Delivery dashboard; booking list; create/edit booking; date/type, customer/address, optional photo/instructions; booking detail/history; pending/dispatched/delivered actions and POS link; Date/branch filters and counts; mobile delivery layout; automatic applicable POS booking |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- manual booking and types: Configure delivery type, create/edit valid booking with optional photo; expected result Unique booking and actual pending history. Invalid state: Invalid date/type or unauthorized location/file; provide specific safe explanation, correction and no false commit.
- delivery state: Dispatch pending then deliver with proper permission; expected result One transition per state, accurate history and counts. Invalid state: Skip dispatch, replay or unauthorized action; provide specific safe explanation, correction and no false commit.
- dashboard and POS link: Filter counts/list by allowed branch/date; later post eligible POS delivery; expected result Scoped reconciled totals and exactly one linked booking, no fake booking. Invalid state: Unrelated branch or retry same sale; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D08 client-configured delivery types; no courier/fleet integration. Independent manual booking before BE-13.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `4b8a9eb812a5b247bccdae43892aaec3c13177df730c2df227a362afd0b711db`; 7 targets, 21 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Delivery dashboard | 1 | 24 / 1488 / 2280 | 36 |
| Booking directory | 2 | 24 / 1488 / 2280 | 1108 |
| Create or edit booking | 3 | 24 / 1488 / 2280 | 2180 |
| Delivery type settings | 4 | 24 / 1488 / 2280 | 3252 |
| Booking detail and history | 5 | 24 / 1488 / 2280 | 4324 |
| Delivery confirmation | 6 | 24 / 1488 / 2280 | 5396 |
| Invalid status or scope | 7 | 24 / 1488 / 2280 | 6468 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest cb6912cad4122e8e602855a5897eedafd3eb5e2ab735a45560e299b8cdae2136; current draft 4b8a9eb812a5b247bccdae43892aaec3c13177df730c2df227a362afd0b711db. Replaced 7 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract alignment review — 27 November 2026
Dashboard displays required total/pending/completed/scheduled counts. Synthetic total 14 includes 4 pending, 2 dispatched, 8 completed; 3 scheduled is a subset of pending, never added again. Actual dispatch state preserved in records. Draft asset digest 4b8a9eb812a5b247bccdae43892aaec3c13177df730c2df227a362afd0b711db. Actual reference source/text reviewed against approved design, not rendered or accepted in this step. All required screen/state variants, responsive review and original QA bindings remain pending.
