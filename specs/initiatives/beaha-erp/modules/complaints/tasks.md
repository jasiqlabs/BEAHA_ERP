# BE-19 — Draft stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d; NONPRODUCTION_ENGINEERING. Same-agent design review, not independent. Actual tests NOT_RUN.
Original QA preserved plus four risk cases; execution NOT_RUN.

## Approved task definitions
### US-001 — register complaint
Outcome: Scoped pending complaint with actual history.
Requirements: FR-011, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Search permitted serial/customer or enter agreed complaint details, save pending record. No new scope.
Acceptance: US-001-QA01 | Customer Service Executive; scoped Branch Manager; authorized test fixture | Search permitted serial/customer or enter agreed complaint details, save pending record | Valid operation or review with business-readable confirmed state | Scoped pending complaint with actual history | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Customer Service Executive; scoped Branch Manager; invalid or conflicting test fixture | Invalid linkage, other branch, missing description | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Scoped pending complaint with actual history | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Service actor; manual eligible complaint without linked invoice | Register complaint | Pending complaint saved | No forced invoice lookup | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Service actor; permitted original serial and customer | Lookup and register | Only authorized minimal details populated | Correct source reference/snapshot | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Service actor; serial belongs to B, actor A only | Lookup | No permitted result | No customer/invoice disclosure | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Service actor; missing description | Save | Enter complaint description | No incomplete complaint | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Authorized service actor selects verified sold unit linked to customer X but submits customer Y | Save linked complaint | Review customer/device match | No mismatched verified source linkage | Desktop Web, Tablet Web, Mobile Web
US-001-QA10 | Developer; isolated test database and delivered BE-19 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No undeclared schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA11 | Two authorized mobile matches; invalid lookup type separately | Submit typed lookup and choose exact candidate | Choose authorized match or correct identifier | No implicit match or foreign/finance data | Desktop Web, Tablet Web, Mobile Web
US-001-QA12 | Verified linked complaint; manual serial differs from source unit | Alter identifier without revalidation | Review source or use manual mode | No false verified linkage | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Invalid linkage, other branch, missing description specifically tested.
Dependencies: None.

### US-002 — resolve complaint
Outcome: One resolution and accurate pending/resolved history.
Requirements: FR-011, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Authorized service actor records resolution and confirms. No new scope.
Acceptance: US-002-QA01 | Customer Service Executive; scoped Branch Manager; authorized test fixture | Authorized service actor records resolution and confirms | Valid operation or review with business-readable confirmed state | One resolution and accurate pending/resolved history | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Customer Service Executive; scoped Branch Manager; invalid or conflicting test fixture | Unauthorized resolution, stale/repeated update | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One resolution and accurate pending/resolved history | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Service actor; pending complaint | Resolve with required details | Resolved and history visible | One atomic resolution | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | View-only actor | Resolve via direct action | Permission required | No status mutation | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Two resolvers; same pending version | Resolve concurrently | One resolved; other refresh | One resolution record | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Resolution response lost | Replay same key | Original resolved result | No duplicate resolution | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Resolved record; separate pending fixture with injected audit failure | Edit resolved; resolve pending with audit failure | Read-only; failed resolution not confirmed | No duplicate; state and audit rollback | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unauthorized resolution, stale/repeated update specifically tested.
Dependencies: US-001.

### US-003 — dashboard/search/detail
Outcome: Counts reconcile with permitted list, no unrelated finance data.
Requirements: FR-011, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Filter by branch/date/product/brand and view authorized record. No new scope.
Acceptance: US-003-QA01 | Customer Service Executive; scoped Branch Manager; authorized test fixture | Filter by branch/date/product/brand and view authorized record | Valid operation or review with business-readable confirmed state | Counts reconcile with permitted list, no unrelated finance data | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Customer Service Executive; scoped Branch Manager; invalid or conflicting test fixture | Forged cross-branch serial/invoice/details | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Counts reconcile with permitted list, no unrelated finance data | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Manager; branch/date/status filters | Compare dashboard and list | Pending/resolved counts reconcile | Same authorized predicates | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Service viewer; original linked invoice | Open complaint detail | No unrelated price/cost/payment | Minimal projection only | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Service actor may view complaint but lacks invoice finance and cost rights | Lookup verified device and open complaint | Required customer/device facts only; finance and cost hidden | Owner projection never returns restricted payment/finance/cost | Desktop Web, Tablet Web, Mobile Web
US-003-QA08 | Scoped pending/resolved; grant revoked in-flight | Filter and refresh after revocation | Consistent labeled counts; old data removed | Same scoped predicate; no stale leakage | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Forged cross-branch serial/invoice/details specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-002 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-003 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |

### Successor source preparation

- US-001 IN_PROGRESS; entry cf18ddf19c59c138f83f98109bc6e909dd929e58; current successor branch feature/beaha-batch-4-be19-be21-20261130; exact reviewed Harness pin e9790436c302eb4b18a610dd6647b9b995244ccb. Original cases unchanged. Private complaint input boundary and focused tests authored; manual registration no required link, strict permitted fields, kind, bounded text, shared contact normalization, typed lookup, immutable branch edit envelope and version. QA01/02/05/08/11/12 partial input source only; no end-to-end disposition. Missing owner lookup/proof, DB, service, API, Web and all dual traces remain. Input adapter tests executed as recorded below; independent unavailable; no approval of predecessor; next complete owner projections and backend transaction. 

Actual Node v24.11.1 (existing Playwright driver executable, no browser): node --test apps/api/test/complaint-input.test.mjs, 5 tests passed / 0 failed. Exact committed Git blobs verified locally via git hash-object: input d1c8b0ef820ad53bf1152c9a51fd75f14dfc75aa and test 8d89d855b04957775cdac910758b592788e80fb7. Synthetic identity/customer boundary adapters only; full application compile, real owners, routes, DB, Web and independent review NOT_RUN. First local copy had a line-break mismatch; corrected to exact committed blob before final rerun.

- US-001 successor source increment, entry 53e65e7667859cffb558b85066073387fbd3954f: added purpose-bound BE06 exact customer lookup (existing shared rate window), BE05 safe SKU snapshot, BE07 exact scoped physical lookup/identity, BE13 completed sale line/unit identity and private receiving linkage validator. No financial facts, return permissions, foreign writes or unscoped queries. Manual path remains without mandatory reference; linked path current view/lookup/action and branch, exact original sale customer/SKU/unit and serial/IMEI checks. QA02/06/07/09/11/12 partial backend source only; no final trace or API runtime. Architecture allowlist recognizes private complaints draft owner only and predecessor public facades (no bootstrap). Same-agent source review, not independent. Schema, create/history/operation service, lookup composition, controller, Web and actual integrated QA pending; no migration, grants or exposed HTTP routes. Existing predecessor runtime acceptance pending; source-only successor preparation retained.

Actual Node24.11.1 local exact-file linkage test: 5/5 PASS, 0 fail. Git hash-object verified linkage f31df4ac5b42e4c15d9bc07a426049e88bf78705, test 2ab10d085467f945612e1ac03227403a1681071e. Uses synthetic owner adapters; validates manual/no owner lookup, call order/no money, wrong scope and missing action, mismatch and forged identifiers. No actual owner query/API/DB integration claimed. Added architecture regression for approved draft owner dependencies; full architecture suite NOT_RUN (locked TypeScript dependencies unavailable).

- US001 entry 65ec894e2a3e7514f3335c028e00e04cc78c98df: authored forward 105 complaint registration schema and explicit restricted grant file, immutable creation history/operation/deferred reconciliation, exact DB FK and linked device/sale consistency checks, branch owner lock/projection, atomic create, current-authorized idempotency receipt, typed lookup and shared rate admission, scoped detail/history/list. Scope registration PENDING only; no future resolution/edit action, no delivered permission registration or exposed route at this checkpoint. QA01–12 partial backend source; Web/controller, runtime and independent review remain pending. Existing tests unchanged. Migration NOT_RUN, actual persistent QA records untouched. 
