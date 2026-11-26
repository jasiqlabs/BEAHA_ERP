# BE-20 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — account and draft setup
Outcome: Valid draft, meaningful difference displayed.
Requirements: FR-033, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create authorized basic account and enter debit/credit journal lines with tags/narration. No new scope.
Acceptance: US-001-QA01 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; authorized test fixture | Create authorized basic account and enter debit/credit journal lines with tags/narration | Valid operation or review with business-readable confirmed state | Valid draft, meaningful difference displayed | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; invalid or conflicting test fixture | Duplicate account, invalid amount or wrong branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Valid draft, meaningful difference displayed | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate account, invalid amount or wrong branch specifically tested.
Dependencies: HLD hard prerequisites and exact approved designs.

### US-002 — balanced posting
Outcome: Only balanced posted entry, one audit and no duplicate journal.
Requirements: FR-033, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Post equal positive debit and credit totals. No new scope.
Acceptance: US-002-QA01 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; authorized test fixture | Post equal positive debit and credit totals | Valid operation or review with business-readable confirmed state | Only balanced posted entry, one audit and no duplicate journal | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; invalid or conflicting test fixture | Unbalanced/zero/both-side line or concurrent stale post | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only balanced posted entry, one audit and no duplicate journal | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unbalanced/zero/both-side line or concurrent stale post specifically tested.
Dependencies: US-001 and delivered prerequisite contracts.

### US-003 — history and correction
Outcome: Immutable original and separately traceable correction.
Requirements: FR-033, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. View scoped journal and create approved linked balanced correction. No new scope.
Acceptance: US-003-QA01 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; authorized test fixture | View scoped journal and create approved linked balanced correction | Valid operation or review with business-readable confirmed state | Immutable original and separately traceable correction | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; invalid or conflicting test fixture | Attempt edit posted journal or unrelated branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Immutable original and separately traceable correction | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Attempt edit posted journal or unrelated branch specifically tested.
Dependencies: US-002 and delivered prerequisite contracts.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
