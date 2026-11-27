# BE-21 — Central Dashboards & Reports: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Role-scoped dashboard and report hub; sales, purchase, customer-wise sales, supplier-wise purchase, sales return, purchase return, product/inventory, branch-wise stock, warehouse-wise stock, stock transfer, payment mode, Finance DO, wallet, GST/non-GST, estimates, booking/delivery, leads, complaints, attendance; date/location/customer/supplier/product filters as applicable; scoped totals and authorized drilldowns; empty/loading/error.

| Dashboard | FR-006 | BE-21 | Central dashboard; role/branch-scoped operational overview; applicable delivery and complaint dashboards; links to records; Authorized real metrics; counts and report filters agree; no invented charts or dummy data |
| Reports | FR-031 | BE-21 | Reports hub; individual report views: sales, purchase, customer-wise sales, supplier-wise purchase, sales return, purchase return, product/inventory, branch-wise stock, warehouse-wise stock, stock transfer, payment mode, Finance DO, wallet, GST, non-GST, estimates, booking/delivery, leads, complaints, attendance; applicable date/location/customer/supplier/product filters and scoped totals; Same report visual family; all report categories and original filters, no unauthorized export or unapproved new report |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- report access and filters: Open authorized report hub/dashboard, apply date/location and valid dimensions; expected result Only allowed reports/rows/totals, counts match source predicate. Invalid state: Forged branch, unauthorized report/field, invalid filter; provide specific safe explanation, correction and no false commit.
- financial and inventory reports: Run each sales/purchase/return/payment/DO/wallet/GST/non-GST/stock/STN report on reconciled fixture; expected result Exact owner-derived totals and no leakage; each category separately verified. Invalid state: Duplicate transit, estimate counted as sale, unauthorized cost; provide specific safe explanation, correction and no false commit.
- operational reports and drilldown: Run customer/supplier/product/estimate/booking/lead/complaint/attendance reports and authorized links; expected result Truthful state, scoped detail; target p95 and no POS starvation. Invalid state: Empty vs timeout, denied drilldown, mixed load; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. FR-006/031; all prior delivered owner read contracts required for final integration, local delivery/complaint dashboards already owned; no fabricated totals or unapproved exports.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `fd30f9dc5d7db396a3d1e1d82cb07e1aa1f762e84e3911ae78722cd90d202d99`; 8 targets, 24 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Role-scoped dashboard | 1 | 24 / 1488 / 2280 | 36 |
| Commercial report catalogue | 2 | 24 / 1488 / 2280 | 1108 |
| Stock and finance reports | 3 | 24 / 1488 / 2280 | 2180 |
| Operations reports | 4 | 24 / 1488 / 2280 | 3252 |
| Report filters | 5 | 24 / 1488 / 2280 | 4324 |
| Financial report detail | 6 | 24 / 1488 / 2280 | 5396 |
| Stock report detail | 7 | 24 / 1488 / 2280 | 6468 |
| Failure or no data | 8 | 24 / 1488 / 2280 | 7540 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 8d7a67de0ad51473b6416f2d8a2cb80c01fa3a9f85ba75917b3468397f1f8204; current draft fd30f9dc5d7db396a3d1e1d82cb07e1aa1f762e84e3911ae78722cd90d202d99. Replaced 8 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract alignment review — 27 November 2026
Removed uncontracted journal register from BE-21 catalogue (manual journals history stays BE-20). Dashboard tile replaced with contracted delivery. Failure screen no longer conflates confirmed empty, denied and unavailable; separate empty and denied variants still required. Draft asset digest fd30f9dc5d7db396a3d1e1d82cb07e1aa1f762e84e3911ae78722cd90d202d99. Actual reference source/text reviewed against approved design, not rendered or accepted in this step. All required screen/state variants, responsive review and original QA bindings remain pending.
