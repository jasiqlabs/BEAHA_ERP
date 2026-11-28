# BE-06 — Approved planning stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness exact 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d, NONPRODUCTION_ENGINEERING; approved PRD/HLD unchanged. Owner-delegated same-agent specialist planning review, not independent source QA. Actual delivered earlier-owner prerequisite contracts and runtime tests required. No source or deployment.
Original story/QA IDs retained; exact static reference bindings accepted; all tests NOT_RUN.

## Approved task definitions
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
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Normalized duplicate and malformed mobile specifically required at execution; NOT_RUN.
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
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. View-only or duplicate new mobile/stale edit specifically required at execution; NOT_RUN.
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
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Direct other-branch invoice/wallet/serial request specifically required at execution; NOT_RUN.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | IN_PROGRESS | Independent customer create/exact lookup validation and isolated tests committed; Node22 10/10 PASS and strict isolated typecheck PASS. Integration gate BLOCKED pending verified predecessor alignment. Original QA all NOT_RUN end-to-end; no routes, DB or UI yet. |
| US-002 | BLOCKED | Planning approved; actual delivered BE-01/BE-02 prerequisites and preceding local stories required; all QA NOT_RUN. |
| US-003 | BLOCKED | Planning approved; actual delivered BE-01/BE-02 prerequisites and preceding local stories required; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-003-QA05 → sales/US-003: BE-13 owns invoice history projection and cross-branch invoice denial. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA06 → wallet/US-002: BE-11 owns wallet balance/history distinction. Status DEFERRED_TO_OWNER; not PASS.

### Client evidence reuse checkpoint — 27 November 2026 (execution metadata only)
Mandatory: before affected source or QA, read [canonical initiative](../../initiative.json), prd_review.client_configuration_response_20261127, finance_email_amendment_20261127 and client_evidence_reuse_policy_20261127; reopen applicable exact protected sample bytes and reuse confirmed answers. Use approved customer/bill-to/ship-to fields only, do not seed customer PII or widen history access; link sample customer identity display via sales owner. Original cases: US-001-QA01, US-003-QA05. All existing acceptance/approval and dependency gates unchanged; this evidence link is not a test result or a new task. Do not ask again for received formats or settled rules; HDBFS only outstanding document request, actual lawful/financial and inbound access validations remain with relevant owner. Review/reapprove any materially changed design before affected implementation.


### BE06 entry — 28 November 2026
Owner-authorized successor feature/beaha-be06-customers-20261128, frozen base ada39ab8f78955407cf3ccf448f133d7855aabe8, observed main b87da68c9d73ad2cb8552de4fec011d7e0e121d1, exact current reviewed Harness e5d98db5d263baa1e13800b051bc642308c341a7. HLD BE01/02 direct prerequisites merged; predecessor consolidated handoff verification outstanding. Strict dual gate remains, no acceptance inferred. Current DLD/module/UIUX/reference blobs and immutable task-definition prefix compared with approved revisions and matched. Read canonical BR Schedule A M8.4, PRD FR018/D04, HLD owner dependency and client evidence reuse checkpoint. Original protected agreement and sample bytes not found on attempted file search, no new sample-specific behavior. US001 independent DTO input validation/test only, no shared imports, migration/route/action/UI integration, no QA PASS or subsequent story. Same-agent review, actual independent review unavailable; resolver/hash standalone NOT_RUN. Align after authenticated developer merge and review affected contracts before wiring.


### US001 dependency-independent backend preparation — 28 November 2026
Committed exact source `apps/api/preparation/customers/customer-input.ts` (Git blob 6c111bade455a6eee2c57c37f0854d826fa8738a) and isolated tests `customer-input.test.mjs` (blob 9941dc069399c4f90d0ce1242fc4cdcb8cd7f056), verified against local git hash-object. Source/test revision 146847d61192263d849f29e11ad4be2de9a2452e. Same-agent source review: strict allowlisted create and exact mobile lookup inputs; approved India-first formatting only; field-specific validation; name/address character limits, valid multiline address, no unsafe controls or malformed Unicode; UUID selector/key syntax only (not scope authorization); unknown or mass-assigned fields rejected. Existing identity normalizer accepts parentheses, but approved customer DLD strips only spaces/hyphens; preserve stricter customer input rule without changing predecessor behavior. No predecessor imports or production registration. Executed Node v22.16.0 `node --experimental-strip-types --test customer-input.test.mjs` 10/10 PASS; TypeScript 5.8.3 strict isolated ES2022 NodeNext noEmit PASS. This is input-layer evidence only for QA01/02/05/06, not duplicate persistence, permissions, lookup rate-limit, UI or original integrated QA PASS. QA01–07 remain NOT_RUN end-to-end; actual DB/HTTP/UI and independent review pending. No US002 or future-owner integration; await verified main alignment before wiring.
