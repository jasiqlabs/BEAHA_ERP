# BE-11 — Customer Wallet / Store Credit: approved story definitions
Version 1.0 | PLANNING_APPROVED_WAITING_DELIVERED_PREREQUISITES | Harness exact 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d, NONPRODUCTION_ENGINEERING; delegated design review, not independent execution. All actual tests NOT_RUN; original receiving dispositions preserved.

## Approved task definitions
### US-001 — authorized credit
Outcome: One ledger entry and exact balance, no duplicate credit.
Requirements: FR-026, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Add positive store credit to eligible customer at allowed location. No new scope.
Acceptance: US-001-QA01 | Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history; authorized test fixture | Add positive store credit to eligible customer at allowed location | Valid operation or review with business-readable confirmed state | One ledger entry and exact balance, no duplicate credit | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history; invalid or conflicting test fixture | Invalid amount, unauthorized credit, replay | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One ledger entry and exact balance, no duplicate credit | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Credit actor; zero/negative amount | Save | Enter positive store credit | No ledger/balance change | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Credit actor; response lost | Retry same logical key | Original credit result | One entry | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Cashier without credit authority | Credit via API | Credit permission required | No mutation | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Credit actor completed in A; scope A revoked | Replay original credit key from B | Access removed; original result unavailable | No second credit or original A result leak | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Developer; isolated test database and delivered BE-11 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA10 | Explicit credit authority without balance or history grant | Add allowed positive credit; inspect review, response, receipt and operation status | Confirmed credited amount only, no available balance or ledger | Entry posted once; separate permission applied before projection | Desktop Web, Tablet Web, Mobile Web
US-001-QA11 | Authorized credit actor; overprecision, exponent, zero, negative or overflow input | Submit each invalid input including account near bigint limit | Enter valid positive INR amount; no confirmation | Canonical integer paise and checked bound; no rounding/truncation or partial account/entry | Desktop Web, Tablet Web, Mobile Web
US-001-QA12 | Authorized actor, first credit posted and a later distinct credit changes balance | Replay same original key and then altered amount/context | Original confirmed amount and separately current authorized balance; changed request conflict | No second entry, no stale available balance, digest covers original scope/customer/amount | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Invalid amount, unauthorized credit, replay specifically tested.
Dependencies: None.

### US-002 — balance and history
Outcome: Only required balance or authorized scoped details.
Requirements: FR-026, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Lookup wallet for permitted customer, view authorized history. No new scope.
Acceptance: US-002-QA01 | Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history; authorized test fixture | Lookup wallet for permitted customer, view authorized history | Valid operation or review with business-readable confirmed state | Only required balance or authorized scoped details | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history; invalid or conflicting test fixture | Cashier requests unrestricted ledger or other branch entry | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only required balance or authorized scoped details | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Cashier; shared customer | Lookup permitted balance | Current available balance only | No unrelated ledger | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | A-only accountant; B ledger entries exist | View history | Only authorized entries | No B disclosure | Desktop Web, Tablet Web, Mobile Web
Receiving acceptance (original ID, not new QA): customers/US-003-QA06 | Cashier balance lookup but no ledger grant | View wallet after BE-11 | Balance only | Ledger separate authorization | Desktop Web, Tablet Web, Mobile Web | Owner wallet/US-002; BE-11 owns wallet balance/history distinction.
US-002-QA07 | A-only ledger viewer without global balance permission; B credit exists | Inspect entries and filtered totals | Only A entries and A-filtered totals; no global balance-after | No inference of B amounts through running balance | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Authorized existing customer with no account; separate nonexistent/forged customer or unauthorized location; history-only scope with no rows | Read permitted balance and filtered history, then forged lookup | Actual zero only for verified existing permitted customer; scoped empty distinct from global zero; forged access denied | No dummy account created, no false balance or cross-scope inference | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Cashier requests unrestricted ledger or other branch entry specifically tested.
Dependencies: US-001.

### US-003 — Wallet debit/credit owner contract (no POS dependency)
Outcome: Authoritative wallet contracts enforce nonnegative balance, replay protection and rollback independent of later callers. Actual sale debit and return credit belong to BE-13 and BE-16.
Requirements: FR-026, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Verify owner commands with isolated synthetic caller refs and authorized history; actual bill and return posting belong to receiving modules. No new scope.
Acceptance: US-003-QA01 | Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history; authorized test fixture | Use partial/full wallet in sale and approved return credit | Valid operation or review with business-readable confirmed state | One eligible debit only, rollback on failure, never negative | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA01: DEFERRED_TO_OWNER sales/US-003, sales-returns/US-002 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA02 | Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history; invalid or conflicting test fixture | Two simultaneous debits exceed balance or failed bill | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One eligible debit only, rollback on failure, never negative | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA02: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Two cashiers; combined debit exceeds balance | Complete concurrently | Insufficient balance for ineligible sale | Balance never negative | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA05: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA06 | Sale fails after proposed debit | Check balance | Credit remains unchanged | Debit rolled back | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA06: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA07 | Return credit repeated | Retry same return | Original result | Unique credit source | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA07: DEFERRED_TO_OWNER sales-returns/US-002 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA08 | Authorized developer; actual isolated wallet with ₹100 synthetic credit; no sale owner registered | Invoke two debit contracts for ₹70 each in isolated UoWs; replay original key | No UI; one typed insufficient-balance outcome and stable replay | Exactly one debit, balance ₹30; no real invoice fabricated; owner contract only | BACKEND_ONLY (owner contract/DB test)
US-003-QA09 | Authorized developer; isolated wallet with approved credit | Invoke debit in transaction then force rollback; invoke same eligible return-credit contract twice with synthetic source | No UI; typed rollback/replay | Rollback unchanged; one credit per synthetic reference; real sale/return integration remains later | BACKEND_ONLY (owner contract/DB test)
US-003-QA10 | Disposable DB; authorized test participant and new customer | Force audit or ledger insert failure on first credit, then concurrent valid first credits; test duplicate source across distinct keys | No UI; atomic rollback and exact committed sum | No orphan account after failure; one account, signed ledger sum equals balance, source uniqueness, no overflow | BACKEND_ONLY (owner persistence and transaction test)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Two simultaneous debits exceed balance or failed bill specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | IN_PROGRESS | Named owner Batch 1 candidate authorization; BE02/06 merged, actual public scope/customer contracts reopened. Begin authorized credit, no balance/history action until its applicable story. |
| US-002 | BLOCKED | Exact planning approved; actual prerequisites or preceding story undelivered; all QA NOT_RUN. |
| US-003 | BLOCKED | Exact planning approved; actual prerequisites or preceding story undelivered; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-003-QA01 → sales/US-003: BE-13 owns actual bill debit, split/full wallet and sale rollback; return-credit part separately exercised by BE-16. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA02 → sales/US-003: BE-13 owns actual bill debit, split/full wallet and sale rollback; return-credit part separately exercised by BE-16. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA05 → sales/US-003: BE-13 owns actual bill debit, split/full wallet and sale rollback; return-credit part separately exercised by BE-16. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA06 → sales/US-003: BE-13 owns actual bill debit, split/full wallet and sale rollback; return-credit part separately exercised by BE-16. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA07 → sales-returns/US-002: BE-16 owns real original sale return and wallet credit. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA01 → sales-returns/US-002: Return-credit portion of same original compound case; BE-13 owns sale debit portion. Origin closes only after both portions. Status DEFERRED_TO_OWNER; not PASS.

### Receiving-owner integration disposition
- customers/US-003-QA06 assigned to US-002; NOT_RUN. Preserve source ID and evidence link; no extra original case count.

### Client evidence reuse checkpoint — 27 November 2026 (execution metadata only)
Mandatory: before affected source or QA, read [canonical initiative](../../initiative.json), prd_review.client_configuration_response_20261127, finance_email_amendment_20261127 and client_evidence_reuse_policy_20261127; reopen applicable exact protected sample bytes and reuse confirmed answers. Keep actual recorded wallet credit/debit distinct from down-payment due and external disbursement; paise-ledger remains authoritative; no new wallet financing workflow. Original cases: US-001-QA11, US-002-QA05, US-002-QA07. All existing acceptance/approval and dependency gates unchanged; this evidence link is not a test result or a new task. Do not ask again for received formats or settled rules; HDBFS only outstanding document request, actual lawful/financial and inbound access validations remain with relevant owner. Review/reapprove any materially changed design before affected implementation.
