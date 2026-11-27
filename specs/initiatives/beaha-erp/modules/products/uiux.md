# BE-05 — Product Master, Catalog & Pricing: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Brand/group/category/tag/unit masters; product list/search/create/edit/details; goods/services and variants; image upload; price/cost/minimum/MRP and tax/classification/discount fields; visual catalog and product detail; authorized branch availability (later BE-07); inactive/duplicate/stale validation.

| Catalog | FR-012 | BE-05 | Brand/category catalog, brand management, product search/detail, branch stock view, restricted rate update; Real-time synchronization with POS/inventory, separate view/edit price |
| Product master | FR-015 | BE-05 | Product list/search, create/edit/details; goods/services, item code/barcode/HSN; brand/group/category/tags/units selectors and applicable master management; variants/images; MRP/purchase/sale/minimum rate; tax/discount/status; Conditional fields and cost/price permission; shared catalog master |
| Minimum price | FR-022 | BE-05/13 | Admin product minimum price field/edit; cashier price/discount UI and post-discount validation; No override below minimum unless contract changed; human-readable denial |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- master and product setup: Create brand/category/unit, goods/service and variant with valid code and image; expected result Unique authoritative master and eligible product visible. Invalid state: Duplicate code/barcode or invalid service serialization; provide specific safe explanation, correction and no false commit.
- pricing and applicable tax settings: Set authorized rate/MRP/minimum and lawful configured tax policy; expected result Versioned values, no fake rate or tax; old snapshots retained. Invalid state: Unauthorized price/cost or inconsistent minimum; missing tax facts; provide specific safe explanation, correction and no false commit.
- catalog and minimal lookup: Search brand/category/product, view permitted rate and detail; expected result Field-scoped real data, availability unavailable before BE-07; later live stock projection verified. Invalid state: Attempt cost disclosure or future inventory lookup; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D03/D04: lawful tax/MRP and sample billing inputs pending; no tax exemption or external statutory portal. BE-13 enforces post-discount minimum. BE-07 consumes product identity.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/products/uiux-assets/responsive-draft.svg`, SHA-256 `fbf72cab143ee6974a4c7ebbdfafabd662fcf0d89f4e282c3f6d14facc36a164`. 7 distinct layout targets, 21 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Product directory
- Panel 02: Product master
- Panel 03: Variant and serial rules
- Panel 04: Prices and minimum
- Panel 05: Tax classification
- Panel 06: Catalogue and availability
- Panel 07: Duplicate or stale product


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest c2a76736cad2b7acf08a6f9324a7affba3baec9c4738d99f25813403f2120e78; current draft fbf72cab143ee6974a4c7ebbdfafabd662fcf0d89f4e282c3f6d14facc36a164. Replaced 7 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 7 repeated mobile sticky primary button(s) to 46px nominal height. Same exact repeated source defects corrected; this module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
