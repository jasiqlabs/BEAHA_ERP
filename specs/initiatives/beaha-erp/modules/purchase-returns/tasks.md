# BE-17 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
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
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unauthorized access or duplicate return specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
