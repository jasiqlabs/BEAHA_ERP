# BE-08 — Purchase & Supplier Management: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Supplier minimal directory/details and eligible create/edit; purchase entry and unposted edit, supplier invoice/date/location, products/qty/cost/serial/IMEI/tax/discount/payment; completion review; history/search/filter/detail and applicable recorded payment detail.

| Purchase | FR-027 | BE-08 | Purchase entry, supplier lookup/basic details, invoice/date/location, product/qty/cost, serial/barcode/IMEI, tax/discount/total, payment details; history/detail/filter; Completed purchase adds stock; allowed location and cost visibility |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- purchase draft and supplier: Create supplier and entry with lines, rates, tax and payment, edit draft; expected result Valid draft with no stock or payment posting. Invalid state: Invalid cost/qty, inactive item, unauthorized location; provide specific safe explanation, correction and no false commit.
- complete purchase: Complete valid nonserialized and serial purchase; expected result Exactly one posted record + stock addition; all rollback on failure. Invalid state: Concurrent duplicate supplier invoice or serial, missing lawful tax setup; provide specific safe explanation, correction and no false commit.
- purchase history and trace: Find invoice by date/supplier/location; inspect amounts and inventory movement; expected result Reconciled stored facts, no duplicate stock or purchase. Invalid state: Unauthorized cost/other-branch access or lost response retry; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D04 tax/registration actual input gates posting; no dependency on BE-13. BE-17 owns return.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/purchases/uiux-assets/responsive-draft.svg`, SHA-256 `a2a61be2394cc28fec2f453305cadce3eb473d42d174ab5790d7fc23de0a84e6`. 7 distinct layout targets, 21 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Supplier directory
- Panel 02: Purchase entry
- Panel 03: Purchase lines and serials
- Panel 04: Payment and completion
- Panel 05: Purchase history
- Panel 06: Purchase detail and receipt
- Panel 07: Duplicate or missing setup


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 6941449be0d9fdb2361481c40b912ad64ddecb5b769d87b15ec8f6315ccd749b; current draft a2a61be2394cc28fec2f453305cadce3eb473d42d174ab5790d7fc23de0a84e6. Replaced 7 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 7 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
