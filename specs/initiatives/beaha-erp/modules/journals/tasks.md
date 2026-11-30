# BE-20 — Draft stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d; NONPRODUCTION_ENGINEERING. Same-agent design review, not independent. Actual tests NOT_RUN.
Original QA preserved plus four risk cases; execution NOT_RUN.

## Approved task definitions
### US-001 — account and draft setup
Outcome: Valid draft, meaningful difference displayed.
Requirements: FR-033, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create authorized basic account and enter debit/credit journal lines with tags/narration. No new scope.
Acceptance: US-001-QA01 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; authorized test fixture | Create authorized basic account and enter debit/credit journal lines with tags/narration | Valid operation or review with business-readable confirmed state | Valid draft, meaningful difference displayed | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; invalid or conflicting test fixture | Duplicate account, invalid amount or wrong branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Valid draft, meaningful difference displayed | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Account admin; existing normalized account code/name | Create duplicate | Account already exists | Unique account identity | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Journal actor; one line both debit and credit positive | Save line | Enter one side only | Invalid line rejected | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Journal actor; negative or invalid amount | Save | Enter valid positive amount | No invalid amount | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | A-only journal actor; B location | Create draft | Location unavailable | No cross-branch journal | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Developer; isolated test database and delivered BE-20 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No undeclared schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate account, invalid amount or wrong branch specifically tested.
Dependencies: None.

### US-002 — balanced posting
Outcome: Only balanced posted entry, one audit and no duplicate journal.
Requirements: FR-033, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Post equal positive debit and credit totals. No new scope.
Acceptance: US-002-QA01 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; authorized test fixture | Post equal positive debit and credit totals | Valid operation or review with business-readable confirmed state | Only balanced posted entry, one audit and no duplicate journal | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; invalid or conflicting test fixture | Unbalanced/zero/both-side line or concurrent stale post | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only balanced posted entry, one audit and no duplicate journal | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Journal actor; debit ≠ credit | Post | Balance difference shown; correct entries | No unbalanced post | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Journal actor; all zero lines | Post | Enter positive balanced totals | No zero post | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Journal actor; account inactive after draft | Post | Select active account | Current eligibility checked | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Two requests same journal/version | Post concurrently | One posted; other original result or conflict | One posting/audit | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Balanced posting audit fails | Post | Journal not posted | Atomic rollback | Desktop Web, Tablet Web, Mobile Web
US-002-QA10 | Authorized isolated DB test actor using effective app role; posted journal exists | Attempt direct insert/update/delete of posted lines and unbalanced post | No UI; DB constraint rejects mutation | Posted totals/snapshots unchanged; transaction rolls back | BACKEND_ONLY (actual PG17 invariant test)
US-002-QA11 | Accountant with draft using account X; another administrator deactivates X concurrently | Post after deactivation commits | Choose active account; posting not confirmed | Current account locked and revalidated; draft retained | Desktop Web, Tablet Web, Mobile Web
US-002-QA12 | Valid individual lines; balanced mathematical sum exceeds int64 | Review and post | Total exceeds supported amount | Numeric sum checked before conversion; no posted record | Desktop Web, Tablet Web, Mobile Web
US-002-QA13 | Balanced draft; concurrent edit and posting; separate audit failure fixture | Race edit/post; inject audit failure | Consistent result or stale edit; failed audit not posted | Parent lock; audit failure rolls back all | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unbalanced/zero/both-side line or concurrent stale post specifically tested.
Dependencies: US-001.

### US-003 — history and correction
Outcome: Immutable original and separately traceable correction.
Requirements: FR-033, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. View scoped journal and create approved linked balanced correction. No new scope.
Acceptance: US-003-QA01 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; authorized test fixture | View scoped journal and create approved linked balanced correction | Valid operation or review with business-readable confirmed state | Immutable original and separately traceable correction | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer; invalid or conflicting test fixture | Attempt edit posted journal or unrelated branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Immutable original and separately traceable correction | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Viewer; posted journal | Attempt edit/delete | Posted record cannot be changed | Original immutable | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Authorized correction actor; original posted record | Post linked balanced correction | Original and correction visible | Two balanced immutable records | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Completed posting response lost | Replay same key | Original journal | No duplicate entry | Desktop Web, Tablet Web, Mobile Web
US-003-QA08 | Correction actor created linked draft; correction permission revoked before posting | Submit correction | Permission required; no posting | Current correction action rechecked, original unchanged | Desktop Web, Tablet Web, Mobile Web
US-003-QA09 | Posted journal; admin renames account | Open original history | Original account code/name shown | No historical mutation | Desktop Web, Tablet Web, Mobile Web
US-003-QA10 | Correction actor authorized A; original is B or draft | Attempt linked correction | Select permitted same-branch posted original | No cross-branch or draft-source link/post | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Attempt edit posted journal or unrelated branch specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | IN_PROGRESS | Exact approved definitions, DLD, module and UI reference blobs matched; backend input/paise validation candidate only. Service/migration/route/Web and original QA pending; not a story completion. |
| US-002 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-003 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |

### Client evidence reuse checkpoint — 27 November 2026 (execution metadata only)
Mandatory: before affected source or QA, read [canonical initiative](../../initiative.json), prd_review.client_configuration_response_20261127, finance_email_amendment_20261127 and client_evidence_reuse_policy_20261127; reopen applicable exact protected sample bytes and reuse confirmed answers. Manual balanced journal only; no automatic GL from finance DO or receipt sample, no inferred lender settlement; actual amounts must reconcile. Original cases: US-002-QA01, US-002-QA05. All existing acceptance/approval and dependency gates unchanged; this evidence link is not a test result or a new task. Do not ask again for received formats or settled rules; HDBFS only outstanding document request, actual lawful/financial and inbound access validations remain with relevant owner. Review/reapprove any materially changed design before affected implementation.

### BE20 entry and input checkpoint — 30 November 2026
Current source-first batch authorization and exact Harness e39cba886c663b5bd94deee2b2715ccdfc8bb88e; formal predecessor acceptance remains pending. Compared current module, DLD, UIUX, immutable task definitions and journals-v1.svg against approved revision 546acdc4f22b679a9463ee99428a858a55d823e8: all match. Actual identity and location public contracts inspected. Client evidence reused: manual balanced journal only, no inferred lender settlement, automatic GL, statutory posting or new accounting scope. Input candidate covers strict envelopes, UUID selectors, date/version, labels, exact integer paise, one positive side, signed draft difference, aggregate overflow; does not authorize references, persist or post. Actual local Node22.16.0 focused tests 7/7 PASS using synthetic identity adapter; exact blob readback check required. No original QA case accepted; full service, migrations, permissions, Web, both source walkthroughs and actual integration/independent acceptance pending. Visual NOT_RUN_OWNER_DIRECTED. No production or QA data changes.
