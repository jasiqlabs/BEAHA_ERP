# BE-02 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — location list/create/edit and legal registration configuration
Outcome: Location rows remain unique, registration not invented; no future stock dependency.
Requirements: FR-002, FR-005, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create a branch and warehouse with distinct business names; edit eligible details. No new scope.
Acceptance: US-001-QA01 | Master Admin; explicitly delegated location administrator; scoped staff; authorized test fixture | Create a branch and warehouse with distinct business names; edit eligible details | Valid operation or review with business-readable confirmed state | Location rows remain unique, registration not invented; no future stock dependency | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Master Admin; explicitly delegated location administrator; scoped staff; invalid or conflicting test fixture | Duplicate name and invalid registration facts | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Location rows remain unique, registration not invented; no future stock dependency | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate name and invalid registration facts specifically tested.
Dependencies: HLD hard prerequisites and exact approved designs.

### US-002 — user-location assignments and scope switching
Outcome: Only explicit grants; revocation serialized with affected writes, no silent draft reassignment.
Requirements: FR-002, FR-005, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Grant A+B but not W2; sign in, switch A to B and view all permitted reports. No new scope.
Acceptance: US-002-QA01 | Master Admin; explicitly delegated location administrator; scoped staff; authorized test fixture | Grant A+B but not W2; sign in, switch A to B and view all permitted reports | Valid operation or review with business-readable confirmed state | Only explicit grants; revocation serialized with affected writes, no silent draft reassignment | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Master Admin; explicitly delegated location administrator; scoped staff; invalid or conflicting test fixture | Forge W2, revoke B while a write is pending | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only explicit grants; revocation serialized with affected writes, no silent draft reassignment | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Forge W2, revoke B while a write is pending specifically tested.
Dependencies: US-001 and delivered prerequisite contracts.

### US-003 — location status and history
Outcome: Historical rows retained, new posting denied; later BE-09 obligation check reuses original QA.
Requirements: FR-002, FR-005, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Deactivate a location with no unresolved obligations and view history. No new scope.
Acceptance: US-003-QA01 | Master Admin; explicitly delegated location administrator; scoped staff; authorized test fixture | Deactivate a location with no unresolved obligations and view history | Valid operation or review with business-readable confirmed state | Historical rows retained, new posting denied; later BE-09 obligation check reuses original QA | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Master Admin; explicitly delegated location administrator; scoped staff; invalid or conflicting test fixture | Try deactivation with in-transit transfer in later integration; unknown owner check denies | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Historical rows retained, new posting denied; later BE-09 obligation check reuses original QA | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Try deactivation with in-transit transfer in later integration; unknown owner check denies specifically tested.
Dependencies: US-002 and delivered prerequisite contracts.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
