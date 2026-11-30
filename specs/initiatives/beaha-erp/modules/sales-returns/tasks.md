# BE-16 — Draft stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d; NONPRODUCTION_ENGINEERING. Same-agent design review, not independent. Actual tests NOT_RUN.
Original QA preserved plus four risk cases; execution NOT_RUN.

## Approved task definitions
### US-001 — eligible return and review
Outcome: Only actual eligible return and lawful reviewed amounts.
Requirements: FR-028, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Lookup original sale, select full/partial eligible items/serial and reason/condition. No new scope.
Acceptance: US-001-QA01 | Explicit sales-return/refund/credit actor; authorized accountant/viewer; authorized test fixture | Lookup original sale, select full/partial eligible items/serial and reason/condition | Valid operation or review with business-readable confirmed state | Only actual eligible return and lawful reviewed amounts | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Explicit sales-return/refund/credit actor; authorized accountant/viewer; invalid or conflicting test fixture | Wrong serial, other branch, excess quantity or unauthorized refund | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only actual eligible return and lawful reviewed amounts | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Return actor; invoice B, current scope A | Search/return | Use authorized original location | No cross-branch return | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Return actor; serial not from original invoice | Select unit | Choose eligible original serial | No return | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Return actor; prior partial return | Enter excess remaining qty | Only remaining eligible quantity allowed | Cumulative cap | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Developer; isolated test database and delivered BE-16 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA09 | Authorized source; foreign invoice line | Submit return | Select eligible original line | No return/stock/settlement write | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Wrong serial, other branch, excess quantity or unauthorized refund specifically tested.
Dependencies: None.

### US-002 — complete condition-based return
Outcome: One return; available vs unavailable stock correctly, exact credit/refund record.
Requirements: FR-028, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Complete resalable and damaged examples with approved refund/credit. No new scope.
Acceptance: US-002-QA01 | Explicit sales-return/refund/credit actor; authorized accountant/viewer; authorized test fixture | Complete resalable and damaged examples with approved refund/credit | Valid operation or review with business-readable confirmed state | One return; available vs unavailable stock correctly, exact credit/refund record | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Explicit sales-return/refund/credit actor; authorized accountant/viewer; invalid or conflicting test fixture | Concurrent cumulative overreturn, failed wallet or inventory effect | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One return; available vs unavailable stock correctly, exact credit/refund record | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Return actor; resalable item | Confirm approved return | Available stock increases | One return/stock addition | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Return actor; damaged item | Confirm approved return | Recorded unavailable for sale | No available increase | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Two actors; last eligible unit | Complete concurrently | One return; other already returned | Unique lineage/cumulative cap | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Return actor; no refund/credit authority | Select refund/credit | Permission required | No partial commit | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Eligible wallet credit fails | Confirm return | Return not saved; review setup | Stock/return rollback | Desktop Web, Tablet Web, Mobile Web
Receiving acceptance (original ID, not new QA): wallet/US-003-QA07 | Return credit repeated | Retry same return | Original result | Unique credit source | Desktop Web, Tablet Web, Mobile Web | Owner sales-returns/US-002; BE-16 owns real original sale return and wallet credit.
Receiving acceptance (original ID, not new QA): wallet/US-003-QA01 | Authorized return-credit actor; eligible original wallet-linked sale | Complete approved return credit and retry same logical return | Original return confirmation and exact credited balance | Exactly one eligible return credit linked to original return; rollback on failure | Desktop Web, Tablet Web, Mobile Web | Owner sales-returns/US-002; return-credit portion only; original compound ID closes only after BE-13 sale debit portion.
US-002-QA10 | Isolated return calculator; original 3 units and component 100 paise; approved synthetic proportional half-up | Return one unit three times | No UI; increments 33,34,33 paise | Cumulative amount 100; no rounding overreturn | BACKEND_ONLY (pure design case; actual approved tax policy later)
US-002-QA11 | Partially paid original sale; proposed refund exceeds actual approved eligible received amount | Confirm return | Refund amount not eligible; review approved return policy | No unpaid refund or silent outstanding mutation | Desktop Web, Tablet Web, Mobile Web
US-002-QA12 | Eligible 80000 paise; refund 30000, credit 50000 | Complete; attempt duplicate credit allocation | One refund/credit; duplicate denied | One exact wallet entry; no over-settlement | Desktop Web, Tablet Web, Mobile Web
US-002-QA13 | Eligible retired SKU and service line | Return original physical unit and service | Valid lineage; service no stock effect | Condition stock only for goods | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Concurrent cumulative overreturn, failed wallet or inventory effect specifically tested.
Dependencies: US-001.

### US-003 — return history and retry
Outcome: Original invoice unchanged, no duplicate stock/credit, scoped trace.
Requirements: FR-028, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. View original invoice link and generated return; repeat same key after unknown response. No new scope.
Acceptance: US-003-QA01 | Explicit sales-return/refund/credit actor; authorized accountant/viewer; authorized test fixture | View original invoice link and generated return; repeat same key after unknown response | Valid operation or review with business-readable confirmed state | Original invoice unchanged, no duplicate stock/credit, scoped trace | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Explicit sales-return/refund/credit actor; authorized accountant/viewer; invalid or conflicting test fixture | Unauthorized history or duplicate serial return | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Original invoice unchanged, no duplicate stock/credit, scoped trace | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Viewer; original invoice and partial returns | Inspect history | Original and returns distinct | Original immutable | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Return response lost | Retry same key | Original return record | No duplicate stock/refund | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Committed return; actor permission revoked | Retry original key | Access unavailable | No duplicate write or disclosure | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unauthorized history or duplicate serial return specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | IN_PROGRESS | Original sale scoped lookup, immutable snapshot/header lock and still-sold unit projection implemented as receiving-owner candidate seams; current cumulative return policy, owner service/API/UI and actual integration remain pending. All 9 integrated QA NOT_RUN. |
| US-002 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-003 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |

### Receiving-owner integration disposition
- wallet/US-003-QA07 assigned to US-002; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- wallet/US-003-QA01 assigned to US-002; NOT_RUN. Preserve source ID and evidence link; no extra original case count.

### Client evidence reuse checkpoint — 27 November 2026 (execution metadata only)
Mandatory: before affected source or QA, read [canonical initiative](../../initiative.json), prd_review.client_configuration_response_20261127, finance_email_amendment_20261127 and client_evidence_reuse_policy_20261127; reopen applicable exact protected sample bytes and reuse confirmed answers. Revalidate return calculations against stored original invoice/rounding, no recomputation against new rate. Original cases: US-002-QA10, US-003-QA05. All existing acceptance/approval and dependency gates unchanged; this evidence link is not a test result or a new task. Do not ask again for received formats or settled rules; HDBFS only outstanding document request, actual lawful/financial and inbound access validations remain with relevant owner. Review/reapprove any materially changed design before affected implementation.

### Batch 3 entry — 29 November 2026 (execution metadata only)
- Authorized feature branch: `feature/beaha-batch-3-be16-be18-20261129`; merged main baseline `0e7966bff5c2c1f0d3ad6e03d794ed78937b2e9a`; reviewed Harness `e9790436c302eb4b18a610dd6647b9b995244ccb` (actual central main identical). Original approval revision `2643dc670695648e728035b29efb0867ad12906e`; exact DLD/module/UIUX/reference Git blob matches and immutable task-definition byte comparison: dld.md=true; module.md=true; uiux.md=true; tasks.md=true; uiux-assets/sales-returns-v1.svg=true. Resolver and independent SHA-256 guard NOT_RUN.
- Actual source inspection: BE13 `sales/public.ts` lacks original-sale eligibility and lock facade; BE07 `inventory/public.ts` lacks `returnUnits`; BE11 `wallet/public.ts` exposes `creditForReturn`. Reconcile actual owners, no direct private reads/writes. Batch 2 branch merged, no merge file changes; recorded full build/unit success not established. No independent acceptance inferred.
- Next: owner-contract reconciliation with original sale/location/line/serial lineage and cumulative eligibility; then US001 read/review, no stock or wallet mutation. Keep actual D04 refund/credit/tax policy gate for affected posting. All 29 original QA and two receiving assignments preserved; execution NOT_RUN; no frontend/source implementation, main write, deployment or merge.

### US001 backend receiving-owner checkpoint — 30 November 2026
Aligned baseline 297bf1221f087228a056518cbc4b4b2ac10d9ed7, central Harness pin unchanged. Exact module/DLD/UIUX/reference blobs and immutable tasks match approval revision 2643dc670695648e728035b29efb0867ad12906e. Added BE13 originalSaleCandidates/originalSaleEligibility (explicit current branch, return action, COMPLETED invoice, bounded exact lookup, actual immutable source line/component/unit facts, optional completion header lock); BE07 eligibleSoldReturnUnits (exact original sale/line/SKU/location and SOLD state, actual serial/IMEI only). No source mutation or registered route, no actual financial eligibility or stock effect. Same-agent source review only; actual types/unit/DB/HTTP and independent review NOT_RUN at this commit. Need cumulative eligibility and return-owned read/quote service, action/schema readiness, original case trace, Web and actual checks; no posting before verified policy. Resolver NOT_RUN. Original cases unchanged.
