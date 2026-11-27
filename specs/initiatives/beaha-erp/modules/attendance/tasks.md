# BE-04 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — attendance setup and roster
Outcome: Versioned valid settings, no absence without configured roster.
Requirements: FR-014, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Authorized HR configures branch working start and optional geofence, roster. No new scope.
Acceptance: US-001-QA01 | Employee; HR/Attendance Administrator; authorized test fixture | Authorized HR configures branch working start and optional geofence, roster | Valid operation or review with business-readable confirmed state | Versioned valid settings, no absence without configured roster | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Employee; HR/Attendance Administrator; invalid or conflicting test fixture | Invalid coordinates/radius or unauthorized branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Versioned valid settings, no absence without configured roster | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | HR; geofence disabled and unset coordinates | Save settings | Disabled; no coordinates needed | No fake location | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | HR; invalid enabled geofence coordinates | Save | Enter valid workplace coordinates | No invalid policy | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Developer; isolated test database and delivered BE-04 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Invalid coordinates/radius or unauthorized branch specifically tested.
Dependencies: None.

### US-002 — own selfie attendance
Outcome: One server timestamp/date mark, protected file; no fake success.
Requirements: FR-014, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Employee captures/upload selfie at assigned workplace, marks attendance. No new scope.
Acceptance: US-002-QA01 | Employee; HR/Attendance Administrator; authorized test fixture | Employee captures/upload selfie at assigned workplace, marks attendance | Valid operation or review with business-readable confirmed state | One server timestamp/date mark, protected file; no fake success | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Employee; HR/Attendance Administrator; invalid or conflicting test fixture | Camera/location denied, outside geofence, invalid upload or concurrent duplicate | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One server timestamp/date mark, protected file; no fake success | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Employee; required GPS permission denied | Mark with selfie | Allow location access | No mark | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Employee; outside permitted radius | Confirm | Outside permitted workplace | No attendance insert | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Employee; unsupported file | Upload | Choose supported image | No executable attachment | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Two simultaneous marks same employee/date | Confirm both | One confirmed; already marked | Unique day record | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Employee opened mark form before local midnight; server business date changes before submit | Submit stale expected date | Working day changed; refresh before recording | No mark against previous date; server authoritative | Desktop Web, Tablet Web, Mobile Web
US-002-QA10 | Required geofence; distance near radius and reported accuracy exceeds safe boundary | Confirm selfie and position | Improve location accuracy or move closer | No attendance mark while distance plus accuracy exceeds radius | Desktop Web, Tablet Web, Mobile Web
US-002-QA11 | Employee A uses another employee's private staged selfie reference | Submit mark | Image unavailable; select your own selfie | No file bind or mark; actor/employee/branch mismatch denied | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Camera/location denied, outside geofence, invalid upload or concurrent duplicate specifically tested.
Dependencies: US-001.

### US-003 — history and HR dashboard
Outcome: Denied access, accurate present/absent and actual records.
Requirements: FR-014, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Employee views own history, HR views allowed branch attendance and selfie. No new scope.
Acceptance: US-003-QA01 | Employee; HR/Attendance Administrator; authorized test fixture | Employee views own history, HR views allowed branch attendance and selfie | Valid operation or review with business-readable confirmed state | Denied access, accurate present/absent and actual records | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Employee; HR/Attendance Administrator; invalid or conflicting test fixture | Direct other employee photo/branch request, unconfigured schedule | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Denied access, accurate present/absent and actual records | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | HR; no configured roster | View absence | Schedule not configured | No fabricated absent count | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Employee; another employee private photo URL | Open | Image unavailable | Authorized download guard | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | HR; scheduled previous day elapsed, no mark; current day scheduled and not elapsed | Inspect attendance | Prior scheduled day absent; current day not yet marked | No premature absence or fabricated mark | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Direct other employee photo/branch request, unconfigured schedule specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
