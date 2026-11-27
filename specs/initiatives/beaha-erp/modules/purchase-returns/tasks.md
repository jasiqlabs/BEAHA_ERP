# BE-17 — Draft stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d; NONPRODUCTION_ENGINEERING. Same-agent design review, not independent. Actual tests NOT_RUN.
Original QA preserved plus four risk cases; execution NOT_RUN.

## Approved task definitions
### US-001 — select eligible purchase return
Outcome: Only eligible available stock shown, no write.
Requirements: FR-029, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Find original purchase and full/partial eligible qty/serial. No new scope.
Acceptance: US-001-QA01 | Explicit purchase-return actor; authorized supplier refund/credit actor; scoped accountant; authorized test fixture | Find original purchase and full/partial eligible qty/serial | Valid operation or review with business-readable confirmed state | Only eligible available stock shown, no write | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Explicit purchase-return actor; authorized supplier refund/credit actor; scoped accountant; invalid or conflicting test fixture | Wrong source, serial sold/transferred, other location or overreturn | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only eligible available stock shown, no write | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Purchase return actor; original purchase in B, actor A only | Lookup purchase | Use authorized source location | No source disclosure or cross-location return | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Actor; acquired serial subsequently sold | Select serial | Unit no longer available | No return | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Actor; acquired unit transferred/in transit | Select serial | Unit unavailable at original location | No stock mutation | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Actor; partial prior return | Enter more than remaining eligible qty | Only remaining eligible quantity allowed | Cumulative cap | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Developer; isolated test database and delivered BE-17 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA10 | Original purchase A; foreign child B | Submit return | Select eligible original line | No cross-source mutation | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Wrong source, serial sold/transferred, other location or overreturn specifically tested.
Dependencies: None.

### US-002 — complete return
Outcome: One exact deduction and supplier record, rollback on failure.
Requirements: FR-029, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Confirm supplier return and approved refund/credit. No new scope.
Acceptance: US-002-QA01 | Explicit purchase-return actor; authorized supplier refund/credit actor; scoped accountant; authorized test fixture | Confirm supplier return and approved refund/credit | Valid operation or review with business-readable confirmed state | One exact deduction and supplier record, rollback on failure | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Explicit purchase-return actor; authorized supplier refund/credit actor; scoped accountant; invalid or conflicting test fixture | Concurrent return/stock removal or invalid tax | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One exact deduction and supplier record, rollback on failure | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Two actors; last available eligible unit | Return concurrently | One return; other unavailable | One stock deduction | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Actor; refund/credit authority absent | Confirm supplier credit | Permission required | No partial return | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Actor; approved tax/credit setup missing | Confirm | Complete required configuration | No fictitious amount | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Valid return; supplier record or audit insertion fails | Complete | Return not saved | Stock and return rollback | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Original purchase remaining qty 5; two concurrent nonserialized return requests of 4 | Complete both | One succeeds; other remaining quantity conflict | Cumulative return <=5 and exact stock deduction | Desktop Web, Tablet Web, Mobile Web
US-002-QA10 | Isolated return calculator; original 3 units and component 100 paise; approved synthetic half-up policy | Allocate three partial returns | No UI; 33,34,33 paise | Exact original total preserved | BACKEND_ONLY (pure calculation; actual approved rule later)
US-002-QA11 | Remaining 5, available 3; concurrent movement leaves 1 | Confirm qty 2 | Review changed eligibility | No overdraw or settlement | Desktop Web, Tablet Web, Mobile Web
US-002-QA12 | Part-paid purchase; eligible settlement 80000 paise | Propose refund plus credit 80001 | Eligible amount exceeded | No posting or unpaid refund | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Concurrent return/stock removal or invalid tax specifically tested.
Dependencies: US-001.

### US-003 — return history/replay
Outcome: Scoped immutable source trace, no double deduction.
Requirements: FR-029, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Inspect original purchase and return history, retry same key. No new scope.
Acceptance: US-003-QA01 | Explicit purchase-return actor; authorized supplier refund/credit actor; scoped accountant; authorized test fixture | Inspect original purchase and return history, retry same key | Valid operation or review with business-readable confirmed state | Scoped immutable source trace, no double deduction | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Explicit purchase-return actor; authorized supplier refund/credit actor; scoped accountant; invalid or conflicting test fixture | Unauthorized access or duplicate return | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Scoped immutable source trace, no double deduction | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Completed return response lost | Replay original key | Original return result | No repeated stock deduction or credit | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Viewer; original purchase with returns | Inspect history | Original and returns separate | Original immutable | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Committed return; source price changes; separate service return | View history | Original amounts; service no stock | Immutable components; no service movement | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unauthorized access or duplicate return specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-002 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-003 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |

### Client evidence reuse checkpoint — 27 November 2026 (execution metadata only)
Mandatory: before affected source or QA, read [canonical initiative](../../initiative.json), prd_review.client_configuration_response_20261127, finance_email_amendment_20261127 and client_evidence_reuse_policy_20261127; reopen applicable exact protected sample bytes and reuse confirmed answers. Use original supplier invoice taxable/tax/discount components and paise totals for eligible returns; do not apply retail rounding or invent supplier credit. Original cases: US-001-QA01, US-002-QA07, US-002-QA12. All existing acceptance/approval and dependency gates unchanged; this evidence link is not a test result or a new task. Do not ask again for received formats or settled rules; HDBFS only outstanding document request, actual lawful/financial and inbound access validations remain with relevant owner. Review/reapprove any materially changed design before affected implementation.
