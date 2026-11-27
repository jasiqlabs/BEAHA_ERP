# BE-09 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — create and dispatch
Outcome: One dispatch, source reduced, units only in transit.
Requirements: FR-017, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create allowed W1→A, B→C or A→W2 transfer and dispatch with eligible stock. No new scope.
Acceptance: US-001-QA01 | Warehouse/Inventory Operator with independent dispatch/receive grants; authorized manager; authorized test fixture | Create allowed W1→A, B→C or A→W2 transfer and dispatch with eligible stock | Valid operation or review with business-readable confirmed state | One dispatch, source reduced, units only in transit | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Warehouse/Inventory Operator with independent dispatch/receive grants; authorized manager; invalid or conflicting test fixture | Same source/destination, W→W, missing source permission or stale quantity | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One dispatch, source reduced, units only in transit | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Operator; W1 and W2 selected | Create warehouse→warehouse STN | Choose supported direction | No unsupported transfer | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Operator; identical source and destination | Create STN | Choose different locations | No invalid draft | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Actor has destination receive but lacks source dispatch | Dispatch | Dispatch permission required | No source deduction | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Root; actual STN dispatched between W1 and A | Try deactivating source and destination separately | Resolve outstanding transfer first | Registered BE-09 checker blocks BE-02 status change for both endpoints | Desktop Web, Tablet Web, Mobile Web
Receiving acceptance (original ID, not new QA): locations/US-003-QA06 | Root; BE-09 in-transit obligation delivered | Deactivate location | Resolve outstanding transfer first | No status mutation | Desktop Web, Tablet Web, Mobile Web | Owner stock-transfers/US-001; Actual unresolved STN checker registered by BE-09; BE-02 tests the owner-check interface without future schema.
US-001-QA09 | Developer; isolated test database and delivered BE-09 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Same source/destination, W→W, missing source permission or stale quantity specifically tested.
Dependencies: None.

### US-002 — receive exact transfer
Outcome: No partial receipt; remains in transit until exact match.
Requirements: FR-017, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Destination authorized actor scans all expected units and confirms. No new scope.
Acceptance: US-002-QA01 | Warehouse/Inventory Operator with independent dispatch/receive grants; authorized manager; authorized test fixture | Destination authorized actor scans all expected units and confirms | Valid operation or review with business-readable confirmed state | No partial receipt; remains in transit until exact match | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Warehouse/Inventory Operator with independent dispatch/receive grants; authorized manager; invalid or conflicting test fixture | Wrong/missing/extra serial or partial qty, forged destination | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; No partial receipt; remains in transit until exact match | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Receiving actor; item has two IMEIs | Scan both identifiers | Item already scanned; count one | Resolve same physical unit | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Destination actor; expected 10, received 9 | Confirm | Receive full matching quantity | No partial movement; remains transit | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Destination actor; unexpected serial | Confirm all lines | Scan expected serials | Whole receipt blocked | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Actual dispatched STN; destination-only receiver has no source stock permission | Receive exact full unit set; attempt general source stock query | Receipt permitted; unrelated source stock denied | One destination addition; no implicit source grant | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Actual nonserialized STN for 5 base units; dispatch then exact receive | Confirm and retry receipt | One completed STN, no second addition | Source −5, transit 5 then 0, destination +5 once | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Wrong/missing/extra serial or partial qty, forged destination specifically tested.
Dependencies: US-001.

### US-003 — transfer history and race
Outcome: One destination addition, immutable history, no duplicate stock.
Requirements: FR-017, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Inspect source/destination view; retry lost receipt or concurrent confirmation. No new scope.
Acceptance: US-003-QA01 | Warehouse/Inventory Operator with independent dispatch/receive grants; authorized manager; authorized test fixture | Inspect source/destination view; retry lost receipt or concurrent confirmation | Valid operation or review with business-readable confirmed state | One destination addition, immutable history, no duplicate stock | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Warehouse/Inventory Operator with independent dispatch/receive grants; authorized manager; invalid or conflicting test fixture | Two simultaneous receipt attempts or unrelated branch | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One destination addition, immutable history, no duplicate stock | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Two destination staff same STN | Confirm simultaneously | One receipt; other already received | One destination addition | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Actor unrelated to source/destination | Open transfer URL | Transfer unavailable | No scope leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Root; in-transit STN exists | Deactivate either location | Resolve transfer first | Delivered obligation checker rejects | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Two simultaneous receipt attempts or unrelated branch specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |

### Receiving-owner integration disposition
- locations/US-003-QA06 assigned to US-001; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
