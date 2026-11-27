# BE-06 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — customer lookup/create
Outcome: One authoritative customer, no duplicate identity.
Requirements: FR-018, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Find existing customer by mobile or create new authorized record. No new scope.
Acceptance: US-001-QA01 | Authorized cashier, Sales Executive, service/finance role as granted; authorized test fixture | Find existing customer by mobile or create new authorized record | Valid operation or review with business-readable confirmed state | One authoritative customer, no duplicate identity | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Authorized cashier, Sales Executive, service/finance role as granted; invalid or conflicting test fixture | Normalized duplicate and malformed mobile | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One authoritative customer, no duplicate identity | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Cashier; existing mobile entered with allowed formatting | Search | Existing customer selected | No duplicate identity | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Cashier has minimal lookup but not directory view | Open broad search/list | Only authorized lookup; directory denied | No enumeration | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Developer; isolated test database and delivered BE-06 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Normalized duplicate and malformed mobile specifically tested.
Dependencies: None.

### US-002 — customer detail and correction
Outcome: Versioned correction and audit, original linked history preserved.
Requirements: FR-018, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Authorized actor edits name/address; authorized admin corrects mobile. No new scope.
Acceptance: US-002-QA01 | Authorized cashier, Sales Executive, service/finance role as granted; authorized test fixture | Authorized actor edits name/address; authorized admin corrects mobile | Valid operation or review with business-readable confirmed state | Versioned correction and audit, original linked history preserved | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Authorized cashier, Sales Executive, service/finance role as granted; invalid or conflicting test fixture | View-only or duplicate new mobile/stale edit | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Versioned correction and audit, original linked history preserved | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Admin; new mobile already belongs to other customer | Save correction | Mobile already assigned | Unique constraint | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Two editors same version | Save second | Refresh details | Stale change rejected | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Sales Executive has edit but no directory grant; permitted customer and branch selected | Open allowed specific edit then attempt broad directory | Specific edit fields available; directory denied | No implicit view/history grant | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Authorized editor saved customer in A; A revoked afterward | Check/replay original operation from B | Access to original operation denied | Same-key result reauthorizes original A; no second write or disclosure | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. View-only or duplicate new mobile/stale edit specifically tested.
Dependencies: US-001.

### US-003 — Customer detail and permission-safe history extension
Outcome: Minimal identity only; no fake history or leaked data.
Requirements: FR-018, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. View authorized customer identity; later history contributions registered by receiving owners. No new scope.
Acceptance: US-003-QA01 | Authorized cashier, Sales Executive, service/finance role as granted; authorized test fixture | Open authorized customer detail with later history providers absent | Current customer identity and permitted fields; unavailable history sections hidden or clearly unavailable | No future query, fabricated history or ledger | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Authorized cashier, Sales Executive, service/finance role as granted; invalid or conflicting test fixture | Attempt to request unauthorized customer detail or unavailable history contribution | Safe denial or feature unavailable; no unrelated data | BE-06 does not query future owners; later direct API checks at receiving owner | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | A-only staff; shared customer has B invoice | Open history | Only permitted records | No B invoice disclosure | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA05: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA06 | Cashier balance lookup but no ledger grant | View wallet after BE-11 | Balance only | Ledger separate authorization | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA06: DEFERRED_TO_OWNER wallet/US-002 — original acceptance retained; not a prerequisite for standalone core or PASS.
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Direct other-branch invoice/wallet/serial request specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-003-QA05 → sales/US-003: BE-13 owns invoice history projection and cross-branch invoice denial. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA06 → wallet/US-002: BE-11 owns wallet balance/history distinction. Status DEFERRED_TO_OWNER; not PASS.
