# BE-16 — Sales Returns: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Sales return list/detail/history; original invoice lookup; eligible items/qty/serial; reason/condition; return tax/amount/refund or wallet credit review; confirm, generated return record; invalid/overreturn/stale scope.

| Sales return | FR-028 | BE-16 | Return list/history/detail, original invoice lookup, eligible items/qty/serial, reason/condition, tax/refund/credit review, confirmation; Full/partial, original quantity cap, condition-based stock adjustment, explicit refund/credit authority |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- eligible return and review: Lookup original sale, select full/partial eligible items/serial and reason/condition; expected result Only actual eligible return and lawful reviewed amounts. Invalid state: Wrong serial, other branch, excess quantity or unauthorized refund; provide specific safe explanation, correction and no false commit.
- complete condition-based return: Complete resalable and damaged examples with approved refund/credit; expected result One return; available vs unavailable stock correctly, exact credit/refund record. Invalid state: Concurrent cumulative overreturn, failed wallet or inventory effect; provide specific safe explanation, correction and no false commit.
- return history and retry: View original invoice link and generated return; repeat same key after unknown response; expected result Original invoice unchanged, no duplicate stock/credit, scoped trace. Invalid state: Unauthorized history or duplicate serial return; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D03/D04: original location only, actual CA return documentation/refund rules required; no payment gateway refund.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `c898df5dadb002cb70803dba3a6c2a17fdb42392fc7529af04a65c809220435a`; 6 targets, 18 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Sales return directory | 1 | 24 / 1488 / 2280 | 36 |
| Find original invoice | 2 | 24 / 1488 / 2280 | 1108 |
| Select items and condition | 3 | 24 / 1488 / 2280 | 2180 |
| Refund review | 4 | 24 / 1488 / 2280 | 3252 |
| Return record | 5 | 24 / 1488 / 2280 | 4324 |
| Over-return or wrong serial | 6 | 24 / 1488 / 2280 | 5396 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 431f800e6ed4be83b3844a65f850d9274ef68ad652d5cab9d5f81caa7b138b43; current draft c898df5dadb002cb70803dba3a6c2a17fdb42392fc7529af04a65c809220435a. Replaced 6 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.
