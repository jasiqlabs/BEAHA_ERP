# BE-14 — Finance DO & EMI: UI/UX design specification draft
Version 0.1 | REFERENCE_CREATION_AND_REVIEW_PENDING | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Screen and interaction inventory
Four lender setup/activation; POS Paper Finance selection and DO number/Verify DO popup; lookup loading/missing/ambiguous/parse/outage; retrieved details review; down payment, financed amount, net disbursement and deductions separate; separate receipts; linked invoice PDF download/print, optional email setting OFF and ON result/history/retry; scoped finance report detail.

| Finance DO | FR-024/025 | BE-14 | Institution configuration/selection, DO-number popup and search, retrieved details review; net disbursement/down payment/financed amount; unavailable/no match/extraction error; separate receipts, optional invoice email result/history, OFF not required; finance transaction report/detail; Four named lenders; all ten source steps and nine integration terms; approved formulas; email not live lender approval; no automatic deduction-as-down-payment |

## Visual and behavior contract
Use approved HLD Modern Enterprise Retail direction and BE-01 draft shared shell as direction only, not accepted reference. Desktop 1440×900, tablet 768×1024, phone 390×844 (also verify 360/320, 1024 and zoom). Desktop sidebar and responsive tables/detail/forms; tablet rail and touch, phone drawer/stacked fields and readable list cards; sticky critical action/total where appropriate; no missing action by viewport. Light default, Dark/System, consistent semantic status and paper-light printable docs where contracted. Real keyboard/scanner/camera/print path where applicable; visible focus, meaningful touch targets, accessible form labels and status; no fake logo or synthetic data in production. Role and active location evident; authorized menu only; preserve permitted draft fields on validation, scope switch requires reauthorization, no silent reassignment. Every distinct page/form/dialog/history/status and actual report/PDF variant needs accepted reference or explicitly approved pattern adaptation.

## Primary user journeys and consequential states
- lender setup and mailbox lookup: Configure verified institution using actual sample and authorized sender/access; select DO and retrieve; expected result Only matched approved facts; inactive provider blocks finance, normal POS unaffected. Invalid state: Missing, wrong sender/DO, ambiguous modified email, unsupported format, timeout; provide specific safe explanation, correction and no false commit.
- finance review and billing: Review retrieved net disbursement and approved calculated financed amount/down payment; complete sale; expected result Exact reconciled allocation and separate receipts, one sale/DO use. Invalid state: Mismatched cart, missing rule, same DO concurrent bill or failed posting; provide specific safe explanation, correction and no false commit.
- invoice submission and recovery: Generate invoice PDF for authorized download/print; when auto-email is ON send to verified recipient after commit and inspect status; OFF displays Not required; expected result Committed sale unchanged, bounded safe recovery, no duplicate bill or false delivery. Invalid state: Confirmed failure, unknown acknowledgement, restart or duplicate retry; provide specific safe explanation, correction and no false commit.
Common loading vs empty/no result, validation, forbidden, session expired, conflict/stale, duplicate, unavailable/network, pending/unknown, confirmed result; no raw technical IDs. D05: actual inbound samples/formulas/mailbox access mandatory per lender; outgoing recipient only if ON. HLD §7.1 all ten agreement steps/nine terms retained; screenshot workflow only (not official branding or direct API). This module DLD cannot finalize sample-dependent parser or calculation before actual evidence.

## Reference acceptance gate
Static responsive draft atlas authored; actual rendered inspection and reference acceptance pending. Source screen inventory is explicit; map each applicable QA/client/state to real product-relative reference bytes and SHA-256 in module.md/uiux.md after render/inspection/fix, with allowed pattern differences. No inferred visual PASS or exact approval. Finance client workflow reference if applicable is authorized email-based mechanism only; protect private screenshots and real sample data. No frontend readiness until complete.

## Draft visual assets — source inventory (not acceptance)
- `uiux-assets/responsive-draft.svg` — SHA-256 `ddf12c38cd7ccd553e052ee7b391733a1617329d358d46b1253ecf0d3ac65b5e`; 7 targets, 21 viewport panels. Desktop 1440×900, tablet 768×1024, phone 390×844; final alert dark example. All data illustrative. No rendered visual evidence or exact QA-reference binding yet.

| Target | Atlas row | Desktop / tablet / phone x offsets | y offset |
|---|---:|---|---:|
| Lender configuration | 1 | 24 / 1488 / 2280 | 36 |
| Finance payment and DO lookup | 2 | 24 / 1488 / 2280 | 1108 |
| Retrieved finance review | 3 | 24 / 1488 / 2280 | 2180 |
| Finance completion | 4 | 24 / 1488 / 2280 | 3252 |
| Finance transactions | 5 | 24 / 1488 / 2280 | 4324 |
| Invoice email result | 6 | 24 / 1488 / 2280 | 5396 |
| DO not found or ambiguous | 7 | 24 / 1488 / 2280 | 6468 |

All required states, roles, accessibility and actual print variants require review before approval. These are layout drafts, not final accepted references.


## Responsive reference correction — 27 November 2026
Exact authorized design-only pin de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52. Previous draft digest c350be79569ea3f18a405350bee96f77a8296f1607208f1692ccf8dbd10f10e8; current draft ddf12c38cd7ccd553e052ee7b391733a1617329d358d46b1253ecf0d3ac65b5e. Replaced 7 unsupported mobile menu glyph(s) with a theme-aware vector icon; increased 0 repeated mobile sticky primary button(s) to 46px nominal height. Same exact template defect confirmed by rendered BE-02 branch directory before/after. This module atlas has not been visually rendered/reviewed in this pass. All distinct screen/interaction/theme variants, actual visual inspection, original QA bindings and final acceptance remain pending. This correction is design evidence, not runtime, accessibility or independent QA acceptance.


## Owner-authorized screenshot/video sample route
Screenshots or video frames can be accepted as readable representative source/format evidence when actual original bytes are inspected; workflow-only images do not prove mailbox parsing or calculation. Current original visual sample unavailable after Project/Library/prior-chat retrieval; previous workflow interpretation retained as unverified reference lead, no invented values. Lender setup remains unavailable/disabled until actual per-lender format, rules and access accepted. See DLD for exact disposition. Actual UIUX reference acceptance remains pending.


## Current predecessor alignment
Ordinary POS accepted at b7ef022420932e930c710fd464bd74f906ffb1ee. Finance entry/selection, verified result, separate receipt and email outcomes are disabled/unavailable until relevant lender facts accepted. Do not fabricate sample amounts, sender, rule or send outcome. Actual visual acceptance remains pending.


## 27 November 2026 — owner-approved optional invoice email (current, supersedes earlier draft statements)
PRD/HLD v1.1 and br-addendum.md are authoritative. Auto email per lender is OFF by default, independent of lender inbound lookup/finance activation. Authorized admin alone can enable with verified recipient and sending config. OFF: invoice PDF and separate receipts available to authorized actors, download/print; no outgoing recipient/credentials, intent, send attempt, retry, or failed status; show Not required / Auto email off. ON: only future eligible sales create a durable email intention in the same UoW as sale/DO use; actual send after commit with current scope/setting/recipient guard. Disable blocks unsent work and retries; acknowledged/unknown/in-flight history remains truthful; no automatic replay on re-enable. No arbitrary recipient or manual send when OFF. No sale/stock/payment dependency on outbound transport; no new module. Inbound sender/access/format and finance allocation verification still required. Client DP due = final invoice total minus explicit net disbursement; distinguish lender DP, deductions, actual collection and financed amount; sample discrepancies and lawful receipt mapping remain gated. Three sample PDFs received (Bajaj, IDFC and Samsung Finance+ / DMI); HDBFS pending. See initiative.json prd_review.client_configuration_response_20261127. All draft references/definitions require exact review and approval; all source/runtime QA NOT_RUN.

Required draft reference corrections before approval: lender configuration separate inbound enable and auto-email OFF toggle, reveal recipient/transport verification only when ON, no retry affordance while OFF; completion/transactions/receipt history show Not required and download/print action; ON show pending, acknowledged, failed, unknown and suppressed outcomes. Existing atlas is historical draft only, not accepted visual evidence. Re-render desktop/tablet/mobile and both themes; bind original QA IDs plus new OFF/ON regressions.


Samsung sample review: existing finance review shows separately labelled verified net DO, lender-stated DP/customer collection and calculated BEAHA DP due; display raw source precision separately from authorized posted currency precision, and a human-readable setup/review block if quantization, fee reconciliation, validity or source match cannot be established. No additional screen or lender key; update draft atlas and inspect applicable viewports before approval. See initiative.json D05.samsung_sample and DLD. HDBFS sample remains pending.

## 29 November 2026 — configurable provider master interaction proposal
Owner requests no-code onboarding of additional providers. Propose reusing the existing protected ERP master list/detail and edit patterns for Finance Providers: Add provider, edit display name, copy mapping, edit literal semantic field labels, test representative protected sample (clearly preview only), verified setup status, enable/disable and archive with confirmation. Existing finance settings screen is extended, not a new module. Used providers retain history; disabled/archived providers cannot be selected in POS. Auto-email OFF independent of inbound configuration; no recipient field required when OFF. Show current verification and version conflict feedback; edits invalidate old review, never show a fabricated finance success. New lender with unsupported source format/financial policy must display setup required. Same desktop/tablet/mobile, light/dark and permission gating. Existing draft atlas needs actual revisions and reference approval before frontend code; this is a design direction, not visual acceptance.


## 29 November 2026 — current admin UX acceptance requirements
Finance Providers settings list: name, code, setup status, auto-email state, authorized Add, Edit, Copy mapping, Test sample, Enable/Disable, Archive; no UUIDs, no raw credentials or email content in ordinary list. Create/edit detail uses labeled field mapping controls, source-specific preview (candidate, not verified), revision conflict and validation feedback; copy never enables, disabled/archive confirmation clearly describes history retention; stale review prompts re-review. Archived provider remains readable in historical finance detail and not selectable in new POS. Admin-only writes, view-only safe read and no hidden bypass. Reuse existing protected master patterns, responsive desktop/tablet/mobile and light/dark, with actual reference revision/inspection before implementation. Bind US001-QA16–22, US002-QA11, US003-QA15 to relevant states. Draft reference not yet approved; no visual PASS.
