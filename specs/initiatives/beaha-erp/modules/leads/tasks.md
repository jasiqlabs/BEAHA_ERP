# BE-18 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — lead creation and search
Outcome: Valid scoped record and readable history.
Requirements: FR-009, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create inquiry with required fields, product interest and date/timeline; search branch. No new scope.
Acceptance: US-001-QA01 | Sales Executive; scoped Branch Manager; authorized test fixture | Create inquiry with required fields, product interest and date/timeline; search branch | Valid operation or review with business-readable confirmed state | Valid scoped record and readable history | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Sales Executive; scoped Branch Manager; invalid or conflicting test fixture | Invalid mobile/date, view-only or wrong branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Valid scoped record and readable history | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Sales actor; valid contact and product interest | Create inquiry without existing customer link | New inquiry saved | No forced customer or sale creation | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Sales actor; invalid mobile/date | Save | Correct required fields | No invalid lead | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | A-only staff; branch B filter | Search | No permitted B records | Scoped search/count | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Developer; isolated test database and delivered BE-18 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Invalid mobile/date, view-only or wrong branch specifically tested.
Dependencies: None.

### US-002 — assignment and follow-up
Outcome: Only valid assignment; scheduled status and history.
Requirements: FR-009, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Assign eligible employee and schedule date. No new scope.
Acceptance: US-002-QA01 | Sales Executive; scoped Branch Manager; authorized test fixture | Assign eligible employee and schedule date | Valid operation or review with business-readable confirmed state | Only valid assignment; scheduled status and history | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Sales Executive; scoped Branch Manager; invalid or conflicting test fixture | Inactive/unassigned employee or missing follow-up date | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only valid assignment; scheduled status and history | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Manager; inactive employee | Assign lead | Select eligible employee | No invalid assignment | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Manager; employee assigned to wrong location | Assign | Employee unavailable for location | Scope checked | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Sales actor; no follow-up date | Set Follow-up Scheduled | Enter follow-up date/time | No inconsistent scheduled status | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Two actors; same current version | Assign concurrently | One saved; refresh other | One current assignment and accurate history | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Employee active in A but relevant lead permission removed before assignment | Assign inquiry | Employee unavailable for assignment | Current target eligibility checked; no invalid assignment | Desktop Web, Tablet Web, Mobile Web
US-002-QA10 | Authorized actor sets follow-up date then changes status to Lost | Inspect active follow-up and history | Lost status; prior date retained in history, not active follow-up | No reminder, sale or false schedule created | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Inactive/unassigned employee or missing follow-up date specifically tested.
Dependencies: US-001.

### US-003 — status update and filter
Outcome: Current status/audit consistent; no invoice/payment created.
Requirements: FR-009, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Move among approved statuses as allowed; mark converted/lost. No new scope.
Acceptance: US-003-QA01 | Sales Executive; scoped Branch Manager; authorized test fixture | Move among approved statuses as allowed; mark converted/lost | Valid operation or review with business-readable confirmed state | Current status/audit consistent; no invoice/payment created | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Sales Executive; scoped Branch Manager; invalid or conflicting test fixture | Stale edit or direct unauthorized status | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Current status/audit consistent; no invoice/payment created | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Authorized actor; valid lead | Mark Converted | Converted status | No invoice/payment/customer side effect | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Authorized actor; valid lead | Mark Lost | Lost status and history | Exact approved state | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | View-only actor | Direct status write | Permission required | No state/audit mutation | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Stale edit or direct unauthorized status specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
