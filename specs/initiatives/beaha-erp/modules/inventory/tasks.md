# BE-07 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — stock and serial inward
Outcome: One movement, one unit and accurate balance, no partial insert.
Requirements: FR-010, FR-016, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Add nonserialized goods and one physical serialized unit with IMEIs, inspect scoped stock and history. No new scope.
Acceptance: US-001-QA01 | Warehouse/Inventory Operator; authorized stock viewer; protected admin; authorized test fixture | Add nonserialized goods and one physical serialized unit with IMEIs, inspect scoped stock and history | Valid operation or review with business-readable confirmed state | One movement, one unit and accurate balance, no partial insert | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Warehouse/Inventory Operator; authorized stock viewer; protected admin; invalid or conflicting test fixture | Duplicate serial across locations, duplicate IMEI, service quantity or wrong location | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One movement, one unit and accurate balance, no partial insert | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | W1 operator; serial exists on another SKU of the same base product | Enter normalized duplicate serial at W2 | Serial already recorded | Unique base-product serial across locations and variants | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Operator; new unit has two different unique IMEIs | Save one unit | Both IMEIs identify one item | One unit and one stock increment | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Operator; IMEI already attached to another product | Save inbound unit | IMEI already used | Global unique IMEI; rollback entire inward | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Operator; service product | Attempt stock inward | Service does not require stock | No physical movement | Desktop Web, Tablet Web, Mobile Web
Receiving acceptance (original ID, not new QA): products/US-001-QA07 | Product has actual stock movement after BE-07 | Change base unit/serialization | Existing stock requires approved correction | No historical reinterpretation | Desktop Web, Tablet Web, Mobile Web | Owner inventory/US-001; BE-07 owns actual movement evidence and installs product identity-change check; BE-05 prefix checks contract only.
US-001-QA09 | Developer; isolated test database and delivered BE-07 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate serial across locations, duplicate IMEI, service quantity or wrong location specifically tested.
Dependencies: None.

### US-002 — outward and eligibility
Outcome: One succeeds, other safe conflict; no negative stock.
Requirements: FR-010, FR-016, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Authorized operator removes eligible units with reason and scans code. No new scope.
Acceptance: US-002-QA01 | Warehouse/Inventory Operator; authorized stock viewer; protected admin; authorized test fixture | Authorized operator removes eligible units with reason and scans code | Valid operation or review with business-readable confirmed state | One succeeds, other safe conflict; no negative stock | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Warehouse/Inventory Operator; authorized stock viewer; protected admin; invalid or conflicting test fixture | Two simultaneous last-unit removals or ineligible unit | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One succeeds, other safe conflict; no negative stock | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Inventory contract test actor; isolated owner unit state seeded IN_TRANSIT | Invoke eligible outward command for this unit | No UI (owner contract test); safe item unavailable result | No stock movement; BE-09 later validates actual dispatched unit | BACKEND_ONLY (isolated inventory owner transition contract; real STN UI in BE-09)
US-002-QA06 | Two operators; one available unit | Confirm both removals | One succeeds; other unavailable | Nonnegative balance; single unit transition | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Authorized operator; audit insertion fails | Confirm inward | Stock entry could not be saved | Unit, balance and movement all rollback | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Isolated inventory facade; nonserialized dispatch 5 then receive same full line 5 | Execute both owner legs and replay receipt | No UI; inspect exact transaction result | Source −5, transit 5 then 0, destination +5 once | BACKEND_ONLY (owner contract, actual STN integration at BE-09)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Two simultaneous last-unit removals or ineligible unit specifically tested.
Dependencies: US-001.

### US-003 — serial portal and owner boundary
Outcome: No leakage; later sale/purchase/STN/return consumers use owner commands, not foreign table writes.
Requirements: FR-010, FR-016, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Search normalized serial/IMEI/barcode and inspect permitted unit history. No new scope.
Acceptance: US-003-QA01 | Warehouse/Inventory Operator; authorized stock viewer; protected admin; authorized test fixture | Search normalized serial/IMEI/barcode and inspect permitted unit history | Valid operation or review with business-readable confirmed state | Scoped serial/unit movement facts from BE-07 only; future customer/invoice/complaint links not fabricated | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Warehouse/Inventory Operator; authorized stock viewer; protected admin; invalid or conflicting test fixture | Forged other-branch direct link/photo and unauthorized cost | Specific correction/denial, preserve valid input; no false success | No unauthorized serial, photo or cost disclosure; absent links not queried | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | A-only operator; serial and private photo belong to B | Search IMEI and open detail/photo URL | No permitted result | Scope enforced on identifier and file | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Inventory QA; completed movements fixture | Reconcile balances and serial states | Eligible totals match stock history | No negative or double-counted transit | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Authorized stock viewer; BE-07 delivered and BE-13/19 absent | Open serial detail and catalog availability | Actual permitted stock counts and movement history; unavailable future invoice/complaint links not shown | BE-07 owns projection, no future import or foreign writes | Desktop Web, Tablet Web, Mobile Web
US-003-QA08 | Two authorized product families have same serial text; distinct physical units | Search serial | Select correct product and unit; no automatic match | Scoped candidate set; no false unique unit | Desktop Web, Tablet Web, Mobile Web
US-003-QA09 | Authorized photo editor; existing unit with image | Replace with valid staged image; try unrelated photo ref | New image only after save; unrelated photo denied | Bind once; previous reference retained protected | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Forged other-branch direct link/photo and unauthorized cost specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |

### Receiving-owner integration disposition
- products/US-001-QA07 assigned to US-001; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
