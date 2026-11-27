# BE-13 — Sales POS, GST Billing & Payments: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Focused POS: category grid, barcode/name/code/serial/IMEI search, scanner and keyboard, cart/quantity/unit, customer lookup/create, price/discount/tax/minimum review; payment split/partial/wallet; invoice and receipt result; delivery fields/result; sales history/invoice details; legal tax/series settings and GST/non-GST PDF/print. Finance mode inactive until BE-14.

| POS | FR-019/020 | BE-13 | Dedicated new bill workspace; category product list/grid and barcode/name/code/serial/IMEI lookup; cart, quantity/serial, customer selection/create, pricing/discount/tax review, payment, bill completion, delivery generation result, sales history/invoice lookup/detail; Fast keyboard/touch interaction, persistent amount, no invalid posting, stock updated only when completed |
| GST | FR-021 | BE-13 | Billing tax/series display, applicable tax and classification settings, interstate/intrastate tax, mixed-item denial, invoice PDF view/download/print as applicable; Separate GST/non-GST series and lawful approved client rules; no mixed bill |
| Minimum price | FR-022 | BE-05/13 | Admin product minimum price field/edit; cashier price/discount UI and post-discount validation; No override below minimum unless contract changed; human-readable denial |
| Payments | FR-023 | BE-13 | Cash/UPI/card/finance/wallet selection; split/partial allocation, remaining balance, confirmed receipt view and invoice-linked payment history/detail; Payment recording, no live gateway claim; distinguish unknown/pending from confirmed |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- fast POS cart and customer: Search/scan eligible goods/service, add serial/qty, select/create customer, review quote; expected result Accurate quote, no stock movement until completion; readable correction. Invalid state: Unavailable/duplicate serial, stale price, unauthorized cost/price or mixed tax; provide specific safe explanation, correction and no false commit.
- billing tax and minimum setup: Authorized admin sets legally approved registration/series/tax; cashier reviews discount and intra/interstate result; expected result No posting on invalid values, separate lawful series and exact totals. Invalid state: Unconfigured tax, illegal non-GST, below minimum or mixed invoice; provide specific safe explanation, correction and no false commit.
- atomic completion and receipts: Complete ordinary split/partial cash/UPI/card/wallet bill with optional delivery; expected result One invoice/payment/stock/wallet/booking outcome, no oversell/overpay; history/PDF reconcile. Invalid state: Concurrent last unit/coupon/wallet or lost commit response; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D04 real tax/CA, invoice/receipt sample gates before production; BE-14 later Finance DO. BR-002/003/005. Define exact global lock order and tax fixture in final DLD; no new accounting/gateway.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `a2c498d556270c5716009e6202298db0da33933c1aae3e5062d844f43f722821`; 9 targets, 27 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| POS workspace | 1 | 24 / 1488 / 2280 | 36 |
| Serial and customer selection | 2 | 24 / 1488 / 2280 | 1108 |
| Quote review | 3 | 24 / 1488 / 2280 | 2180 |
| Tax and series setup | 4 | 24 / 1488 / 2280 | 3252 |
| Split and partial payment | 5 | 24 / 1488 / 2280 | 4324 |
| Sale completion review | 6 | 24 / 1488 / 2280 | 5396 |
| Sales history | 7 | 24 / 1488 / 2280 | 6468 |
| Invoice and receipt preview | 8 | 24 / 1488 / 2280 | 7540 |
| Price or tax blocked | 9 | 24 / 1488 / 2280 | 8612 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest f51f64612b117238a285051020a9c88fc25df32e781785354c8a831665ba1355; current draft a2c498d556270c5716009e6202298db0da33933c1aae3e5062d844f43f722821. Replaced 9 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
