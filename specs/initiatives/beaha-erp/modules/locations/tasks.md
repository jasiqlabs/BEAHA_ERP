# BE-02 — Approved stories and QA
Version 1.0 | FINAL_REVIEWED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d NONPRODUCTION_ENGINEERING
Original IDs preserved and exact definitions approved through delegated Planning. Two new scope-security regressions. Actual tests NOT_RUN. Accepted visual patterns in uiux.md and exact mappings in module.md.

## Approved task definitions
### US-001 — location list/create/edit and legal registration configuration
Outcome: Location rows remain unique, registration not invented; no future stock dependency.
Requirements: FR-002, FR-005, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create a branch and warehouse with distinct business names; edit eligible details. No new scope.
Acceptance: US-001-QA01 | Master Admin; explicitly delegated location administrator; scoped staff; authorized test fixture | Create a branch and warehouse with distinct business names; edit eligible details | Valid operation or review with business-readable confirmed state | Location rows remain unique, registration not invented; no future stock dependency | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Master Admin; explicitly delegated location administrator; scoped staff; invalid or conflicting test fixture | Duplicate name and invalid registration facts | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Location rows remain unique, registration not invented; no future stock dependency | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Root; existing normalized branch name | Create duplicate branch | Name already in use | Unique type/name key | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Root; registration facts absent | Try enable legal registration | Complete required registration details | No fake legal identifier | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Delegated registration administrator has A only; same legal registration also linked to B | Attempt change registration details through direct API | Registration cannot be changed with current access | No edit to shared registration; all linked locations must be authorized | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Developer; isolated test database and delivered BE-02 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/visual tests and delegated expert source review required for nonproduction acceptance; independent formal release closure later, NOT_RUN. Duplicate name and invalid registration facts specifically tested.
Dependencies: None.

### US-002 — user-location assignments and scope switching
Outcome: Only explicit grants; revocation serialized with affected writes, no silent draft reassignment.
Requirements: FR-002, FR-005, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Grant A+B but not W2 with reviewed manageable-set fingerprint and target revision; sign in, switch A to B and inspect authorized location choices. Preserve hidden outside grants. Reporting and posting UIs are not installed by this module; BE-21 verifies report filtering and BE-13 verifies real sale submission. No new scope.
Acceptance: US-002-QA01 | Master Admin; explicitly delegated location administrator; scoped staff; authorized test fixture | Grant A+B but not W2; sign in, switch A to B and inspect authorized location choices | Only A and B are selectable; W2 absent | Independent explicit grants and fixed context; report scope tested by BE-21 | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Master Admin; explicitly delegated location administrator; scoped staff; invalid or conflicting test fixture | Forge W2 context; revoke B while a scoped location-master edit is pending | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only explicit grants; revocation serialized with affected writes, no silent draft reassignment | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | A-only staff; B and W1 exist | Open selector and request B/W1 directly | Only A selectable; other access denied | Independent explicit grants | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | A+B non-root; C newly created | Refresh selector | Only A+B | No automatic expansion | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Warehouse-only operator; W1 grant | Attempt branch posting | Branch posting unavailable; contact administrator for required access | Branch-only context/action rejected; W1 grant does not imply any branch; owner posting API tests later | Desktop Web, Tablet Web, Mobile Web
Disposition for US-002-QA07: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-002-QA08 | Grant admin with A only | Assign B to another account | Cannot grant this location | No overgrant | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Staff with open A draft; A revoked | Submit old draft | Access removed; reselect permitted location | No write or silent draft reassignment | Desktop Web, Tablet Web, Mobile Web
Disposition for US-002-QA09: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-002-QA10 | Warehouse-only operator with W1 grant; A exists; no POS delivered | Open location selector and request A context directly | Only W1 available; branch context denied | BE-02 scope facade rejects A; no implicit branch access | Desktop Web, Tablet Web, Mobile Web
US-002-QA11 | Delegated location admin editing authorized B; B grant revoked before submit | Submit previously opened location edit | Access removed; refresh permitted locations; no silent reassignment | Current guard rejects mutation and retains original B row | Desktop Web, Tablet Web, Mobile Web
US-002-QA12 | Delegated admin saved a location grant; original context later revoked | Check previous operation or replay key | Access no longer available; contact administrator | No original scoped result disclosed and no new grant mutation | Desktop Web, Tablet Web, Mobile Web
US-002-QA13 | Delegated grant admin has A only; target has A+B; B is outside actor authority | Edit A assignment, then repeat with actor authority changed after review | Only A visible; B unchanged; stale review requires refresh | Scoped replacement preserves hidden B, no outside existence leak, current manageable fingerprint and target revision reject stale or forged update | Desktop Web, Tablet Web, Mobile Web
US-002-QA14 | Authorized admin; target has historical inactive C grant and no inactive D grant | Remove C explicitly; try adding D through direct request | Historical C removal confirmed; adding inactive D denied | Current authorized inactive grant can be revoked; no new inactive grant, audit atomic | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/visual tests and delegated expert source review required for nonproduction acceptance; independent formal release closure later, NOT_RUN. Forge W2 and revoke B while current-owner mutation is pending; actual posting acceptance remains at BE-13.
Dependencies: US-001.

### US-003 — location status and history
Outcome: Historical rows retained, new posting denied; later BE-09 obligation check reuses original QA.
Requirements: FR-002, FR-005, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Deactivate a location with no unresolved obligations and view history. No new scope.
Acceptance: US-003-QA01 | Master Admin; explicitly delegated location administrator; scoped staff; authorized test fixture | Deactivate a location with no unresolved obligations and view history | Valid operation or review with business-readable confirmed state | Historical location attribution retained; new posting context denied; no future owner required | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Root; delivered obligation check returns unresolved or unavailable in isolated location contract test | Try deactivation with blocked or unknown obligation | Resolve outstanding work or retry when available; location remains active | No status change; safe owner check denies, without requiring future module | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Root; inactive location with location master audit history; no later posting modules installed | Open location audit history then inspect available operational context | History retained; inactive location not selectable for new posting | Original attribution retained; current location context guard denies new posting context | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Root; BE-09 in-transit obligation delivered | Deactivate location | Resolve outstanding transfer first | No status mutation | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA06: DEFERRED_TO_OWNER stock-transfers/US-001 — original acceptance retained; not a prerequisite for standalone core or PASS.
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/visual tests and delegated expert source review required for nonproduction acceptance; independent formal release closure later, NOT_RUN. Actual in-transit transfer only at receiving BE-09; isolated current-owner CLEAR/BLOCKED/UNKNOWN checker tests planned. NOT_RUN.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | IN_PROGRESS | Dependency gate BLOCKED; independently reviewed location/registration shape validation implemented, 7/7 actual Node22 unit tests PASS (field-specific error fixed and regression rerun). No registered API, DB, scope or UI. Exact approved definitions/references unchanged; all original acceptance NOT_RUN. Align accepted BE-01 main before dependent implementation. |
| US-002 | BLOCKED | US-001 delivered predecessor and BE-01 account ownership required. |
| US-003 | BLOCKED | US-002 delivered predecessor required. |
All 28 QA NOT_RUN; no application code or testing. No prerequisite fabricated.

### Deferred integration disposition (not executed)
- US-003-QA06 → stock-transfers/US-001: Actual unresolved STN checker registered by BE-09; BE-02 tests owner-check interface without future schema. DEFERRED_TO_OWNER; not PASS.
- US-002-QA07 → sales/US-003: Actual branch-only POS submission delivered by BE-13; BE-02 tests location context and scope without POS. DEFERRED_TO_OWNER; not PASS.
- US-002-QA09 → sales/US-003: Actual stale sale draft submission delivered by BE-13; BE-02 tests current access and scope revocation. DEFERRED_TO_OWNER; not PASS.
