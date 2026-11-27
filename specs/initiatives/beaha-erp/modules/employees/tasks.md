# BE-03 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — employee directory/profile
Outcome: One profile, scoped directory; identity fields authoritative.
Requirements: FR-013, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create or edit a profile for an existing authorized account with valid assigned branch; search and inspect role/mobile, without requiring the portal-grant workflow of US-002. No new scope.
Acceptance: US-001-QA01 | HR/Attendance Administrator; protected admin; authorized employee; authorized test fixture | Create or edit linked employee with valid assigned branch; search and inspect role/mobile | Valid operation or review with business-readable confirmed state | One profile, scoped directory; identity fields authoritative | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | HR/Attendance Administrator; protected admin; authorized employee; invalid or conflicting test fixture | Duplicate user link or forged other branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One profile, scoped directory; identity fields authoritative | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | HR without identity create grant | Create profile for unknown account | Select eligible account or contact admin | No unauthorized account creation | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Admin; account already linked | Create second profile | Employee already exists | Unique user_id | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | HR has A only; employee belongs to A and proposed B reassignment | Submit branch change | Cannot assign this branch | No profile or account grant changed | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Developer; isolated test database and delivered BE-03 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate user link or forged other branch specifically tested.
Dependencies: None.

### US-002 — eligible portal grant
Outcome: Exactly one employee profile and atomic grant; rollback on failure.
Requirements: FR-013, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Grant eligible employee portal access through user editor. No new scope.
Acceptance: US-002-QA01 | HR/Attendance Administrator; protected admin; authorized employee; authorized test fixture | Grant eligible employee portal access through user editor | Valid operation or review with business-readable confirmed state | Exactly one employee profile and atomic grant; rollback on failure | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | HR/Attendance Administrator; protected admin; authorized employee; invalid or conflicting test fixture | Repeat/concurrent assignment or profile insert failure | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Exactly one employee profile and atomic grant; rollback on failure | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Admin; user has no authorized branch | Grant employee portal | Assign valid branch first | No partial grant | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Eligible user; injected profile insertion failure | Grant portal | Could not save access | Profile/grant rollback | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Root edits a role assigned to two active users; one has no authorized branch | Grant employee portal action to role | Review affected users and assign permitted branch first | No partial role grant or profile creation for either user | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Repeat/concurrent assignment or profile insert failure specifically tested.
Dependencies: US-001.

### US-003 — employee status and role/access history
Outcome: No new employee actions; historical actor/branch preserved.
Requirements: FR-013, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Deactivate employee then check own portal and history. No new scope.
Acceptance: US-003-QA01 | HR/Attendance Administrator; protected admin; authorized employee; authorized test fixture | Deactivate employee then check own portal and history | Valid operation or review with business-readable confirmed state | No new employee actions; historical actor/branch preserved | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | HR/Attendance Administrator; protected admin; authorized employee; invalid or conflicting test fixture | Attempt change by view-only actor or unassigned branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; No new employee actions; historical actor/branch preserved | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Employee holds unrelated cashier role | Deactivate employee profile | Employee portal disabled; account separate | No unrelated role revocation | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | A-only HR; employee belongs to B | Open employee detail | Record unavailable | No PII leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Active employee has assigned branch A; grant A revoked | Open employee portal directly | Access removed; contact administrator | Effective portal guard denies, profile/history retained | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Attempt change by view-only actor or unassigned branch specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
