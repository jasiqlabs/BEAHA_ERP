# BE-10 — Discounts & Promotions: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Discount configuration/list/create/edit/detail; item/bill/role eligibility; promo/coupon code rules, validity/usage; read-only usage history; invalid/expired/limit/minimum price feedback during later POS.

| Discounts | FR-032 | BE-10 | Discount configuration/list/detail/edit, item/bill/role rules, coupon create/validate/apply/validity/usage records, POS invalid/expired/minimum-price feedback; Minimum price remains invariant after all applicable discounts |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- manage rules: Create/edit valid item/bill/role rule and coupon validity/limit; expected result Valid versioned policy and audit. Invalid state: Duplicate code, invalid percentage/date, unauthorized config; provide specific safe explanation, correction and no false commit.
- validate discount eligibility: Evaluate eligible and ineligible quote with synthetic product/role/rates; expected result Readable rejection; quote never consumes usage. Invalid state: Expired, inactive or incompatible coupon/minimum; provide specific safe explanation, correction and no false commit.
- checkout integration: Later BE-13 posts last available coupon with valid sale; expected result Exactly one usage with committed sale, no below-minimum override. Invalid state: Concurrent last-use conflict or failed sale; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D04 stacking/minimum price; actual promotion values configured by authorized admin, no promotion engine or fake consumption.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/discounts/uiux-assets/responsive-draft.svg`, SHA-256 `d592ea6f1e9a149b9ddf3a9e4546fdd6c76ba570104ffd9b537a8c02821a85b3`. 6 distinct layout targets, 18 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Discount directory
- Panel 02: Discount rule
- Panel 03: Coupon setup
- Panel 04: Usage history
- Panel 05: Coupon review in POS
- Panel 06: Coupon blocked


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 6dc8f402d24a3ecd1504a72c2e213c168f004ed1e40785cdcf957edb4397879d; current draft d592ea6f1e9a149b9ddf3a9e4546fdd6c76ba570104ffd9b537a8c02821a85b3. Replaced 6 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 6 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract alignment review — 27 November 2026
Rule type is item/bill only, role is eligibility; active/inactive rather than invented Draft status. POS coupon review and usage are receiving-owner examples, not available before BE-13. Draft asset digest d592ea6f1e9a149b9ddf3a9e4546fdd6c76ba570104ffd9b537a8c02821a85b3. Actual reference source/text reviewed against approved design, not rendered or accepted in this step. All required screen/state variants, responsive review and original QA bindings remain pending.
