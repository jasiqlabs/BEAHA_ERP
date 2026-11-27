# BE-07 — Inventory, Serial Number & IMEI: UI/UX design specification draft
Version 0.2 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d, NONPRODUCTION_ENGINEERING; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Stock overview/list/detail by location; inward/outward entry and history; dedicated serial portal list/manual/barcode/IMEI scan/photo; unit detail and authorized linked history; scanner and duplicate/ineligible states; catalog availability contribution.

| Serial | FR-010/016 | BE-07 | Dedicated serial/IMEI portal, list/search, manual entry, barcode/IMEI scan, photo upload, unit detail with links to product/stock/customer/invoice and complaint; Branch/warehouse scope; duplicate validation, duplicate-sale prevention, authorized links |
| Inventory | FR-016 | BE-07 | Stock overview, product/location list and detail, stock inward/outward entries and history, barcode lookup, serialized unit selection and movement history; Automatic completed-sale deduction; real-time scoped availability |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- stock and serial inward: Add nonserialized goods and one physical serialized unit with IMEIs, inspect scoped stock and history; expected result One movement, one unit and accurate balance, no partial insert. Invalid state: Duplicate serial across locations, duplicate IMEI, service quantity or wrong location; provide specific safe explanation, correction and no false commit.
- outward and eligibility: Authorized operator removes eligible units with reason and scans code; expected result One succeeds, other safe conflict; no negative stock. Invalid state: Two simultaneous last-unit removals or ineligible unit; provide specific safe explanation, correction and no false commit.
- serial portal and owner boundary: Search normalized serial/IMEI/barcode and inspect permitted unit history; expected result No leakage; later sale/purchase/STN/return consumers use owner commands, not foreign table writes. Invalid state: Forged other-branch direct link/photo and unauthorized cost; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D03, BR-002/004. Exact global lock ordering refined with BE-08/09/13/16/17 receiving designs, no future import. Real scanner and serial format fixtures pending.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/inventory/uiux-assets/responsive-draft.svg`, SHA-256 `26030f7a54106497c939498f92e346bdc3911ab1d697ec26dbaa140cc2916438`. 7 distinct layout targets, 21 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Stock overview
- Panel 02: Stock and serial list
- Panel 03: Stock inward
- Panel 04: Stock outward
- Panel 05: Serial / IMEI details
- Panel 06: Movement history
- Panel 07: Duplicate or unavailable


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 6bbfed1ac13e55ca8ecca46a7c122520250ca34c8b6b76f51610d2d406271efb; current draft 26030f7a54106497c939498f92e346bdc3911ab1d697ec26dbaa140cc2916438. Replaced 7 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 7 repeated mobile sticky primary button(s) to 46px nominal height. Same exact repeated source defects corrected; this module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.

## 27 November — critical-state reference brief (draft, not visual acceptance)
Extend the seven initial layouts with distinct interaction/state targets below. Use the accepted earlier shared shell and controls only within explicit pattern boundaries; location permission and current selection visible. No new routes or permissions implied. Render each target in light/dark at 1440×900, 768×1024 and 390×844; inspect actual panels and correct errors before exact acceptance. Retain permitted local input on rejected/unknown requests; never display synthetic results as actual production data.

| Target | Required visual distinction |
| --- | --- |
| Stock overview/list/detail | Eligible vs in-transit vs physically retained unavailable; removed/supplier-returned excluded from retained total; location scope, bounded list, no cost leakage |
| Inward aggregate | Product/SKU selection, purchase/base unit conversion, exact quantity, reason, lines and confirmation |
| Inward serialized | Manual/scan, multiple IMEIs for one physical unit, optional private stage, count and line limits |
| Inward rejection | Duplicate serial vs duplicate IMEI vs ambiguous match vs service vs invalid quantity/conversion; whole-entry rejection without false success |
| Outward aggregate | Available quantity, quantity/reason, review, confirmed entry number |
| Outward serialized | Available physical units, selected unit count/reason; ineligible unit unavailable and no arbitrary state edit |
| Concurrent/unknown result | Insufficient aggregate quantity, stale serialized selection, lost response status lookup, changed-payload conflict and retry |
| Serial search/results | Exact serial/IMEI/barcode, ambiguous permitted candidate selection, no result and unauthorized denial |
| Serial detail/history | Actual product/unit/location/state and scoped movement history; sold/transit read-only; no links to undelivered owner data |
| Photo interaction | Private upload preview, replace eligible unit, expired/claimed/wrong-scope error, denied sold/transit/removed edit; no public URL |
| Movement history | Business entry number, reason/state, signed quantities and scope/date filters; real reconciliation, pagination |
| Catalog contribution | Actual permitted availability only after inventory owner delivery; no fake counts |
| Context and common states | Context switch discards stale lookup; no cross-scope totals, accessible loading/empty/forbidden/session expired/network/pending/confirmed states |

Exact QA-reference mappings must include all 30 UI-bearing original owner cases across the three Web clients plus receiving-owner products/US-001-QA07, with four backend-only cases explicitly exempt. Actual render review, responsive/accessibility checks and delegated approval remain pending.
