# BE-11 — Customer Wallet / Store Credit: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Customer wallet enquiry/balance; authorized credit add; credit/debit ledger and linked invoice; insufficient balance; future POS wallet full/partial/split use and eligible return credit.

| Wallet | FR-026 | BE-11 | Wallet balance/enquiry, restricted credit addition, credit/debit transaction history, linked invoice, POS wallet use/full/partial/split and insufficient balance validation; Internal store credit; separate credit grant; no overdraft |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- authorized credit: Add positive store credit to eligible customer at allowed location; expected result One ledger entry and exact balance, no duplicate credit. Invalid state: Invalid amount, unauthorized credit, replay; provide specific safe explanation, correction and no false commit.
- balance and history: Lookup wallet for permitted customer, view authorized history; expected result Only required balance or authorized scoped details. Invalid state: Cashier requests unrestricted ledger or other branch entry; provide specific safe explanation, correction and no false commit.
- later sale/return consumption: Use partial/full wallet in sale and approved return credit; expected result One eligible debit only, rollback on failure, never negative. Invalid state: Two simultaneous debits exceed balance or failed bill; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D04 internal credit only; no transfer, cash-out or external provider. Actual return credit authority BE-16.

## Reference acceptance gate
Initial product-owned responsive static atlas authored; rendered review and acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft reference checkpoint
[Responsive draft atlas](uiux-assets/responsive-draft.svg), product-relative `specs/initiatives/beaha-erp/modules/wallet/uiux-assets/responsive-draft.svg`, SHA-256 `9d8ea8468a814a0701fca01a86baefe42470508d8031793cbe9b295eb26821a3`. 6 distinct layout targets, 18 actual viewport panels: desktop 1440×900 (x=24), tablet 768×1024 (x=1488), phone 390×844 (x=2280); y=36 + 1072 × (panel−1). Synthetic fixtures only; final panel dark example, others light. Actual rendered inspection, all state/interaction/theme variants, accessibility, exact QA-reference mapping and delegated acceptance remain pending. No visual PASS.

- Panel 01: Wallet lookup
- Panel 02: Credit wallet
- Panel 03: Credit confirmation
- Panel 04: Wallet ledger
- Panel 05: Wallet use in POS
- Panel 06: Insufficient balance


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest e6bc6bb03d9b43638c6db8a07e6a489b4af0a7e88f72ee87bc350bd7ce47bb91; current draft 9d8ea8468a814a0701fca01a86baefe42470508d8031793cbe9b295eb26821a3. Replaced 6 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 6 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract alignment review — 27 November 2026
Scoped ledger no longer exposes global balance-after; replaces it with entry location. Manual credit shows internal store credit, not a new mandatory reason field. Actual global balance remains separately permission-gated. Draft asset digest 9d8ea8468a814a0701fca01a86baefe42470508d8031793cbe9b295eb26821a3. Actual reference source/text reviewed against approved design, not rendered or accepted in this step. All required screen/state variants, responsive review and original QA bindings remain pending.
