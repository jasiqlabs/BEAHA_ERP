# BE-05 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — master and product setup
Outcome: Unique authoritative master and eligible product visible.
Requirements: FR-012, FR-015, FR-022, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create brand/category/unit, goods/service and variant with valid code and image. No new scope.
Acceptance: US-001-QA01 | Master Admin; authorized price/catalog administrator; cashier/sales/product viewers; Purchase Operator permitted cost lookup; authorized test fixture | Create brand/category/unit, goods/service and variant with valid code and image | Valid operation or review with business-readable confirmed state | Unique authoritative master and eligible product visible | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Master Admin; authorized price/catalog administrator; cashier/sales/product viewers; Purchase Operator permitted cost lookup; invalid or conflicting test fixture | Duplicate code/barcode or invalid service serialization | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Unique authoritative master and eligible product visible | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Admin; code exists on another SKU | Save duplicate | Code already used | Unique SKU identity | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Admin; service selected | Mark serialized | Services do not use physical serial stock | Incompatible classification rejected | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Product has actual stock movement after BE-07 | Change base unit/serialization | Existing stock requires approved correction | No historical reinterpretation | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-001-QA07: DEFERRED_TO_OWNER inventory/US-001 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-001-QA08 | Product admin; SKU uses barcode with leading zero and different item code | Save and search barcode | Correct SKU found; leading zero preserved | One canonical SKU; no numeric truncation | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Developer; isolated test database and delivered BE-05 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate code/barcode or invalid service serialization specifically tested.
Dependencies: None.

### US-002 — pricing and applicable tax settings
Outcome: Versioned values, no fake rate or tax; old snapshots retained.
Requirements: FR-012, FR-015, FR-022, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Set authorized rate/MRP/minimum and lawful configured tax policy. No new scope.
Acceptance: US-002-QA01 | Master Admin; authorized price/catalog administrator; cashier/sales/product viewers; Purchase Operator permitted cost lookup; authorized test fixture | Set authorized rate/MRP/minimum and lawful configured tax policy | Valid operation or review with business-readable confirmed state | Versioned values, no fake rate or tax; old snapshots retained | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Master Admin; authorized price/catalog administrator; cashier/sales/product viewers; Purchase Operator permitted cost lookup; invalid or conflicting test fixture | Unauthorized price/cost or inconsistent minimum; missing tax facts | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Versioned values, no fake rate or tax; old snapshots retained | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Price admin; minimum exceeds sale rate | Save | Review minimum and selling price | No invalid policy | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Cashier view rates only | Request cost/edit API | Restricted access | Field/action guard | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Tax admin; required approved legal data missing | Enable classification | Tax setup incomplete | No fake rate/exemption | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Admin; product created without selling/minimum rate | Open catalog and request sale pricing | Price not configured; cannot bill this item | No fake zero price or active pricing rule | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Actor may edit selling price but lacks purchase-cost permission | Submit cost field with rate patch | Cost change denied | No unauthorized field change | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unauthorized price/cost or inconsistent minimum; missing tax facts specifically tested.
Dependencies: US-001.

### US-003 — catalog and minimal lookup
Outcome: Field-scoped real data, availability unavailable before BE-07; later live stock projection verified.
Requirements: FR-012, FR-015, FR-022, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Search brand/category/product, view permitted rate and detail. No new scope.
Acceptance: US-003-QA01 | Master Admin; authorized price/catalog administrator; cashier/sales/product viewers; Purchase Operator permitted cost lookup; authorized test fixture | Search brand/category/product, view permitted rate and detail | Valid operation or review with business-readable confirmed state | Field-scoped current product and price; availability explicitly unavailable before BE-07; no future query | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Master Admin; authorized price/catalog administrator; cashier/sales/product viewers; Purchase Operator permitted cost lookup; invalid or conflicting test fixture | Attempt cost disclosure or future inventory lookup | Specific correction/denial, preserve valid input; no false success | No unauthorized cost or invented stock; BE-05 does not call missing inventory | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | BE-07 not delivered | View branch availability | Availability not yet available | No fabricated zero | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Cashier; rate changed after quote | Submit old cart in BE-13 | Price changed; review | Current rate validation | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA06: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Attempt cost disclosure or future inventory lookup specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-001-QA07 → inventory/US-001: BE-07 owns actual movement evidence and installs product identity-change check; BE-05 prefix checks contract only. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA06 → sales/US-003: BE-13 owns sale-time current price check. Status DEFERRED_TO_OWNER; not PASS.
