# BE-09 — Stock Transfer (STN): UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Transfer list/detail/history; new STN source/destination and product/qty/serial; dispatch review; in-transit view; destination barcode scan/full matching receipt; mismatch/no scope/duplicate and status result.

| STN | FR-017 | BE-09 | Transfer list/detail/history; new STN source/destination/products/quantity/serial; dispatch action, in-transit view, barcode inward scan/receipt confirmation; Three directions; separate source and destination permissions; correct stock movements |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- create and dispatch: Create allowed W1→A, B→C or A→W2 transfer and dispatch with eligible stock; expected result One dispatch, source reduced, units only in transit. Invalid state: Same source/destination, W→W, missing source permission or stale quantity; provide specific safe explanation, correction and no false commit.
- receive exact transfer: Destination authorized actor scans all expected units and confirms; expected result No partial receipt; remains in transit until exact match. Invalid state: Wrong/missing/extra serial or partial qty, forged destination; provide specific safe explanation, correction and no false commit.
- transfer history and race: Inspect source/destination view; retry lost receipt or concurrent confirmation; expected result One destination addition, immutable history, no duplicate stock. Invalid state: Two simultaneous receipt attempts or unrelated branch; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D03 full receipt only. No transfer cancellation/discrepancy workflow invented. BE-02 deactivation receiving check.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/stock-transfers/uiux-assets/responsive-draft.svg`, SHA-256 `b0fa150b72ecfd0b1d634a5b437baf11a6e9daf11935ccd972f6d93021fce454`. 6 distinct layout targets, 18 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Transfer directory
- Panel 02: Create transfer
- Panel 03: Dispatch confirmation
- Panel 04: In-transit detail
- Panel 05: Receive full transfer
- Panel 06: Receipt mismatch


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 87ede1d84de63b9f5ad252f476772808ffd51a8a8474a32e4ba643c0aba67106; current draft b0fa150b72ecfd0b1d634a5b437baf11a6e9daf11935ccd972f6d93021fce454. Replaced 6 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 6 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
