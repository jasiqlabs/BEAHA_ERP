# BE-15 — Draft stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d; NONPRODUCTION_ENGINEERING; source/runtime not run.
Original IDs preserved; added risk cases; approved definitions, actual execution NOT_RUN.

## Approved task definitions
### US-001 — create and edit estimate
Outcome: Saved estimate and accurate PDF, zero stock/payment movement.
Requirements: FR-030, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create quote with customer/items/rate/tax/notes; edit open record. No new scope.
Acceptance: US-001-QA01 | Authorized cashier/sales role as granted; scoped viewer; authorized test fixture | Create quote with customer/items/rate/tax/notes; edit open record | Valid operation or review with business-readable confirmed state | Saved estimate and accurate PDF, zero stock/payment movement | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Authorized cashier/sales role as granted; scoped viewer; invalid or conflicting test fixture | Invalid qty/rate or missing lawful required input | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Saved estimate and accurate PDF, zero stock/payment movement | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Sales staff; estimate with eligible goods | Save estimate | Estimate number and PDF | No stock/payment/wallet/coupon/revenue movement | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Staff; required approved quote tax missing | Save/print | Review required tax setup | No fabricated tax | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Sales actor; serialized SKU has no available physical unit; verified quote price/tax | Save estimate for desired quantity | Estimate saved, no stock reservation or serial selection required | No stock, coupon, wallet or payment write | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Developer; isolated test database and delivered BE-15 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA09 | Authorized estimate actor; reviewed quote; applicable verified place-of-supply input changes | Attempt save old quote | Review updated quote; valid fields retained | Stale fingerprint rejected; no estimate update or stock/payment/coupon effects | Desktop Web, Tablet Web, Mobile Web
US-001-QA10 | Estimate actor; forged checkout coupon, wallet, payment or serial reservation input | Quote/save through direct API | Unsupported estimate input | Purpose ESTIMATE rejects checkout-only fields; no owner write or sale capability | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Invalid qty/rate or missing lawful required input specifically tested.
Dependencies: None.

### US-002 — convert estimate
Outcome: One linked invoice, estimate marked converted only on sale commit.
Requirements: FR-030, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Review current cart and complete allowed sale from estimate. No new scope.
Acceptance: US-002-QA01 | Authorized cashier/sales role as granted; scoped viewer; authorized test fixture | Review current cart and complete allowed sale from estimate | Valid operation or review with business-readable confirmed state | One linked invoice, estimate marked converted only on sale commit | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Authorized cashier/sales role as granted; scoped viewer; invalid or conflicting test fixture | Price/stock changed, concurrent conversion or replay | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One linked invoice, estimate marked converted only on sale commit | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Staff permitted estimates not billing | Convert | Billing permission required | No sale | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Cashier; current rate/stock changed | Convert | Review updated eligibility and total | No stale sale | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Two requests for same estimate | Convert concurrently | One invoice; other already converted | One sale/link | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Open estimate; eligible conversion fails during sale stock write | Confirm conversion | Sale not completed; estimate remains open | No linked invoice, stock, payment or conversion change | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Estimate actor with sale permission; original customer and branch A | Submit conversion replacing customer or branch | Original customer/location required | No sale, source change or stock effect; original estimate stays open | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Price/stock changed, concurrent conversion or replay specifically tested.
Dependencies: US-001.

### US-003 — estimate history
Outcome: Scoped historical snapshot, no duplicate conversion.
Requirements: FR-030, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Search/filter and print authorized estimate, view linked invoice. No new scope.
Acceptance: US-003-QA01 | Authorized cashier/sales role as granted; scoped viewer; authorized test fixture | Search/filter and print authorized estimate, view linked invoice | Valid operation or review with business-readable confirmed state | Scoped historical snapshot, no duplicate conversion | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Authorized cashier/sales role as granted; scoped viewer; invalid or conflicting test fixture | Unauthorized branch, converted edit or forged PDF | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Scoped historical snapshot, no duplicate conversion | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Viewer; converted estimate | Attempt edit | Converted estimate cannot be edited | Original snapshot immutable | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | A-only viewer; B estimate PDF | Open | Estimate unavailable | Document scope guard | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Authorized estimate printer; saved estimate; catalog price subsequently changes | Preview/download saved revision | Original quote amounts shown | Stored snapshot not repriced; no new sale, payment or numbering | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unauthorized branch, converted edit or forged PDF specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Delivered prerequisite owner/story evidence pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Delivered prerequisite owner/story evidence pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Delivered prerequisite owner/story evidence pending; all QA NOT_RUN. |

### Client evidence reuse checkpoint — 27 November 2026 (execution metadata only)
Mandatory: before affected source or QA, read [canonical initiative](../../initiative.json), prd_review.client_configuration_response_20261127, finance_email_amendment_20261127 and client_evidence_reuse_policy_20261127; reopen applicable exact protected sample bytes and reuse confirmed answers. Revalidate existing pricing facade and estimate-to-sale re-quote; no stock/payment effect. Original cases: US-001-QA01, US-001-QA06, US-002-QA01. All existing acceptance/approval and dependency gates unchanged; this evidence link is not a test result or a new task. Do not ask again for received formats or settled rules; HDBFS only outstanding document request, actual lawful/financial and inbound access validations remain with relevant owner. Review/reapprove any materially changed design before affected implementation.
