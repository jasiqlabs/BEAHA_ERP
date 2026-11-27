# BE-17 — Purchase Returns: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Purchase return list/history/detail; original purchase lookup; supplier/items/eligible qty/serial/reason; tax and amount/supplier refund-credit review; confirm return record; insufficient stock and duplicate.

| Purchase return | FR-029 | BE-17 | Return list/history/detail, original purchase lookup, supplier/product/qty/serial/reason, tax/refund/credit review, confirmation; Full/partial eligible/available quantity cap, stock deduction; supplier refund/credit recorded |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- select eligible purchase return: Find original purchase and full/partial eligible qty/serial; expected result Only eligible available stock shown, no write. Invalid state: Wrong source, serial sold/transferred, other location or overreturn; provide specific safe explanation, correction and no false commit.
- complete return: Confirm supplier return and approved refund/credit; expected result One exact deduction and supplier record, rollback on failure. Invalid state: Concurrent return/stock removal or invalid tax; provide specific safe explanation, correction and no false commit.
- return history/replay: Inspect original purchase and return history, retry same key; expected result Scoped immutable source trace, no double deduction. Invalid state: Unauthorized access or duplicate return; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D03/D04 real tax/credit rules pending before live posting; no external settlement integration.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `859ae923fa62e733b09b5d763223fcf63ab7fbb618c0d31dd3ed6f52fbd565dd`; 6 targets, 18 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Purchase return directory | 1 | 24 / 1488 / 2280 | 36 |
| Find original purchase | 2 | 24 / 1488 / 2280 | 1108 |
| Select goods and quantity | 3 | 24 / 1488 / 2280 | 2180 |
| Supplier credit review | 4 | 24 / 1488 / 2280 | 3252 |
| Purchase return record | 5 | 24 / 1488 / 2280 | 4324 |
| Unavailable or excessive quantity | 6 | 24 / 1488 / 2280 | 5396 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 572817495841c85c4d6bdb60bee8d96dac1a1249713335d2fb1acccd0012e1a4; current draft 859ae923fa62e733b09b5d763223fcf63ab7fbb618c0d31dd3ed6f52fbd565dd. Replaced 6 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
