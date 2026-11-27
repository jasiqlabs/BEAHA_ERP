# BE-18 — Customer Leads & Follow-ups: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Lead list/filter/search; create/edit inquiry customer name/mobile/alternate, inquiry date/product/timeline/notes; detail/history; assigned employee; follow-up scheduling; five status choices; no conversion to invoice.

| Leads | FR-009 | BE-18 | Lead list, inquiry create/edit, detail, assign employee, schedule follow-up and status update, search/filter; Customer/alternate contact, product, timeline, notes; five contracted statuses |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- lead creation and search: Create inquiry with required fields, product interest and date/timeline; search branch; expected result Valid scoped record and readable history. Invalid state: Invalid mobile/date, view-only or wrong branch; provide specific safe explanation, correction and no false commit.
- assignment and follow-up: Assign eligible employee and schedule date; expected result Only valid assignment; scheduled status and history. Invalid state: Inactive/unassigned employee or missing follow-up date; provide specific safe explanation, correction and no false commit.
- status update and filter: Move among approved statuses as allowed; mark converted/lost; expected result Current status/audit consistent; no invoice/payment created. Invalid state: Stale edit or direct unauthorized status; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D02 scoped roles; five exact contracted states. No campaign automation or reminders beyond follow-up record.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `236f4901ffd1ed30df6f21edeb735c7e267051bcb8813e5a66e332f8e8327e9d`; 6 targets, 18 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Lead directory | 1 | 24 / 1488 / 2280 | 36 |
| Create or edit lead | 2 | 24 / 1488 / 2280 | 1108 |
| Assign and follow up | 3 | 24 / 1488 / 2280 | 2180 |
| Lead detail and history | 4 | 24 / 1488 / 2280 | 3252 |
| Lead status change | 5 | 24 / 1488 / 2280 | 4324 |
| Invalid assignment or date | 6 | 24 / 1488 / 2280 | 5396 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest 1ab3633767bd3135db160dfb4db859c47b52723276dce49dc331f26c1a1432cd; current draft 236f4901ffd1ed30df6f21edeb735c7e267051bcb8813e5a66e332f8e8327e9d. Replaced 6 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Approved-contract form and state correction — 27 November 2026
Replaced unapproved lead source/reason input with inquiry date, alternate contact, expected purchase timeline and optional existing customer link. Eight-field form in each viewport; exact scheduled status. Additional state and theme variants require inspection. Updated draft SHA256 236f4901ffd1ed30df6f21edeb735c7e267051bcb8813e5a66e332f8e8327e9d. Source layout geometry and field inventory checked; no visual approval or runtime proof. Original QA cases unchanged and unapproved.


## Rendered form review — 27 November 2026
Rendered and opened actual 390×844 Light form panel(s) with CairoSVG 2.8.2. Authenticated current atlas SHA256 236f4901ffd1ed30df6f21edeb735c7e267051bcb8813e5a66e332f8e8327e9d; exact extracted standalone wrapper hashes matched local rendered bytes: x=2280 y=1108: 77c617de4e3b046aaea920487a1fb78108b2fc94f9cbeeb7c3436e8d31ef06e9. Observed all listed fields readable within viewport and 44px nominal inputs/primary action; no broken menu glyph or footer overlap on these samples. Complaint upper/lower depict scroll positions of one form. Remaining work: multiline description/notes behavior, accessible selector and focus/keyboard, error/empty/denied/pending state variants, both palettes and full desktop/tablet/phone reference review and QA mapping. This is partial static design review, not full acceptance or runtime PASS.
