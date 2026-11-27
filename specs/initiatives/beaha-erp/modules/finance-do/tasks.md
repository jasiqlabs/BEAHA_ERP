# BE-14 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — lender setup and mailbox lookup
Outcome: Only matched approved facts; inactive provider blocks finance, normal POS unaffected.
Requirements: FR-024, FR-025, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Configure verified institution using actual sample and authorized sender/access; select DO and retrieve. No new scope.
Acceptance: US-001-QA01 | Cashier with finance payment grant; authorized finance configuration actor; Accountant restricted history; authorized test fixture | Configure verified institution using actual sample and authorized sender/access; select DO and retrieve | Valid operation or review with business-readable confirmed state | Only matched approved facts; inactive provider blocks finance, normal POS unaffected | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Cashier with finance payment grant; authorized finance configuration actor; Accountant restricted history; invalid or conflicting test fixture | Missing, wrong sender/DO, ambiguous modified email, unsupported format, timeout | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only matched approved facts; inactive provider blocks finance, normal POS unaffected | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Cashier; lender Bajaj Finance configured with approved actual sample | Enter DO, search | Matched approved extracted details | Sender/exact DO and sample-backed parser | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Cashier; Samsung Finance approved fixture | Search DO | Correct Samsung fields populated | Separate approved adapter | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Cashier; HDBFS approved fixture | Search DO | Correct HDBFS fields populated | Separate approved adapter | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Cashier; IDFC FIRST approved fixture | Search DO | Correct IDFC fields populated | Separate approved adapter | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Cashier; email from wrong sender with same DO | Search | No verified matching email | Wrong sender rejected | Desktop Web, Tablet Web, Mobile Web
US-001-QA10 | Cashier; similar but not exact DO | Search | DO not found | No fuzzy match | Desktop Web, Tablet Web, Mobile Web
US-001-QA11 | Cashier; conflicting modified DO emails | Search | Conflicting records; check with admin | Fail closed, no guessed precedence | Desktop Web, Tablet Web, Mobile Web
US-001-QA12 | Cashier; malformed/missing required amount | Search | Could not read required details | No fabricated zero/amount | Desktop Web, Tablet Web, Mobile Web
US-001-QA13 | Cashier; mailbox timeout/revoked access | Search | Finance lookup unavailable; retry when restored | No sale/DO consumption | Desktop Web, Tablet Web, Mobile Web
US-001-QA14 | Cashier; lender disabled/unconfigured | Select lender | Configuration unavailable | Ordinary POS unaffected | Desktop Web, Tablet Web, Mobile Web
US-001-QA15 | Developer; isolated test database and delivered BE-14 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Missing, wrong sender/DO, ambiguous modified email, unsupported format, timeout specifically tested.
Dependencies: None.

### US-002 — finance review and billing
Outcome: Exact reconciled allocation and separate receipts, one sale/DO use.
Requirements: FR-024, FR-025, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Review retrieved net disbursement and approved calculated financed amount/down payment; complete sale with unique DO use, separate receipts and durable email intention in the same transaction. No transport call in the transaction. No new scope.
Acceptance: US-002-QA01 | Cashier with finance payment grant; authorized finance configuration actor; Accountant restricted history; authorized test fixture | Review retrieved net disbursement and approved calculated financed amount/down payment; complete sale | Valid operation or review with business-readable confirmed state | Exact reconciled allocation and separate receipts, one sale/DO use | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Cashier with finance payment grant; authorized finance configuration actor; Accountant restricted history; invalid or conflicting test fixture | Mismatched cart, missing rule, same DO concurrent bill or failed posting | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Exact reconciled allocation and separate receipts, one sale/DO use | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Cashier; actual approved sample with different net/finance/DP/deductions | Review | Distinct correctly reconciled amounts | No deduction-as-DP formula | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Cashier; cart or customer changed after DO review | Complete | Review finance details again | Prior review invalidated | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Two cashiers; same lender and DO | Complete concurrently | One committed; DO already used for other | Unique lender+DO in sale transaction | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Finance sale participant or receipt insert fails | Complete | Bill not saved | No partial sale/DO/receipt/stock | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Cashier; lost response after commit | Retry original sale key | Original invoice and separate receipts | No duplicate invoice/DO | Desktop Web, Tablet Web, Mobile Web
US-002-QA10 | Lender sample matched but approved calculation strategy not configured | Review and try complete | Finance setup incomplete; ordinary payment options remain | No finance contribution, DO use, sale or receipts from unsupported rule | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Mismatched cart, missing rule, same DO concurrent bill or failed posting specifically tested.
Dependencies: US-001.

### US-003 — invoice submission and recovery
Outcome: Committed sale unchanged, bounded safe recovery, no duplicate bill or false delivery.
Requirements: FR-024, FR-025, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Claim the existing durable email intention created by US-002, generate invoice PDF from committed sale and send to the approved lender recipient after commit; inspect status and recover without reposting. No new scope.
Acceptance: US-003-QA01 | Cashier with finance payment grant; authorized finance configuration actor; Accountant restricted history; authorized test fixture | Generate invoice PDF and send to approved lender recipient after commit, inspect status | Valid operation or review with business-readable confirmed state | Committed sale unchanged, bounded safe recovery, no duplicate bill or false delivery | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Cashier with finance payment grant; authorized finance configuration actor; Accountant restricted history; invalid or conflicting test fixture | Confirmed failure, unknown acknowledgement, restart or duplicate retry | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Committed sale unchanged, bounded safe recovery, no duplicate bill or false delivery | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Completed finance bill; verified configured recipient | Run authorized send | Invoice email status confirmed when evidence received | One durable intent and correct PDF/recipient | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Email provider confirmed not sent | Retry bounded job | Pending/failed then confirmed sent | No sale repost; retry only safe failure | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Email provider acknowledgment unknown | Process intent | Email outcome unknown; review | No blind duplicate send | Desktop Web, Tablet Web, Mobile Web
US-003-QA08 | Recipient configuration revoked before send | Process intent | Recipient configuration requires review | No unauthorized send | Desktop Web, Tablet Web, Mobile Web
US-003-QA09 | Authorized finance viewer vs wrong branch | Open DO details/receipts/email status | Only permitted records and fields | No mailbox body or PII leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA10 | Finance bill committed; configured recipient changed after review and before send | Execute email intent | Send blocked pending authorized recipient review | No delivery to unverified address; no sale repost | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Confirmed failure, unknown acknowledgement, restart or duplicate retry specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
