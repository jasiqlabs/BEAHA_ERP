# BE-20 — Basic Accounts & Manual Journals: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Basic account directory/create/edit/detail; manual journal list/search/date/branch; new journal debit/credit lines, narration/date/account tags, balance/difference; confirm/post/detail/history; balanced reversal/correction via approved manual entry.

| Manual journals | FR-033 | BE-20 | Basic accounts directory/manage; journal entry list/create/detail, debit/credit lines, narration/date/branch/account tags, balance/difference, validation and record; Manual adjustments/expenses/reversals/reconciliations only; total debits=credits; no full accounting suite |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- account and draft setup: Create authorized basic account and enter debit/credit journal lines with tags/narration; expected result Valid draft, meaningful difference displayed. Invalid state: Duplicate account, invalid amount or wrong branch; provide specific safe explanation, correction and no false commit.
- balanced posting: Post equal positive debit and credit totals; expected result Only balanced posted entry, one audit and no duplicate journal. Invalid state: Unbalanced/zero/both-side line or concurrent stale post; provide specific safe explanation, correction and no false commit.
- history and correction: View scoped journal and create approved linked balanced correction; expected result Immutable original and separately traceable correction. Invalid state: Attempt edit posted journal or unrelated branch; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D04 basic manual journals only, no general ledger/tax filing.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `e86c9bdfb0d80b47d71c04a6dbac73bc4c2a12a4d05d24868a8f69428c07868f`; 7 targets, 21 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Basic accounts | 1 | 24 / 1488 / 2280 | 36 |
| Account setup | 2 | 24 / 1488 / 2280 | 1108 |
| Journal entry | 3 | 24 / 1488 / 2280 | 2180 |
| Debit and credit lines | 4 | 24 / 1488 / 2280 | 3252 |
| Posting confirmation | 5 | 24 / 1488 / 2280 | 4324 |
| Journal history and correction | 6 | 24 / 1488 / 2280 | 5396 |
| Unbalanced journal | 7 | 24 / 1488 / 2280 | 6468 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest d9e8aebc17ab9221179d9631a445d28465395919e6f52063060827b3224ac421; current draft e86c9bdfb0d80b47d71c04a6dbac73bc4c2a12a4d05d24868a8f69428c07868f. Replaced 7 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract alignment review — 27 November 2026
Account code replaces unapproved account-type field; correction is linked to an original journal, not a third posting state. Draft/Posted only; line account tags remain a required reference expansion. Draft asset digest e86c9bdfb0d80b47d71c04a6dbac73bc4c2a12a4d05d24868a8f69428c07868f. Actual reference source/text reviewed against approved design, not rendered or accepted in this step. All required screen/state variants, responsive review and original QA bindings remain pending.
