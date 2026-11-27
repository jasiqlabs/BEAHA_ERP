# BE-05 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d, NONPRODUCTION_ENGINEERING; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — master and product setup
Outcome: Unique authoritative master and eligible product visible.
Requirements: FR-012, FR-015, FR-022, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create brand/category/unit, goods/service and variant with valid code and image. No new scope.
Acceptance: US-001-QA01 | Catalog administrator with master create permission; empty authorized master | Create a brand, group, category, tag and base unit; create a goods family with one uniquely coded SKU and a nonserialized service in separate saves; reopen each | Named masters and both saved products are searchable; no stock figure is displayed | Each save is atomic; family and at least one SKU committed together; service has no serial or physical stock; private image handling tested separately below | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Catalog administrator; SKU exists with barcode 00123 and service selected for second draft | Save a different SKU using barcode 00123; then attempt service serialization | Duplicate barcode and incompatible service classification are explained separately; entered permitted fields remain | No duplicate SKU, no invalid service or partial family write | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | Catalog viewer without master create/edit/status or image upload; permitted catalog context | Open master list and attempt create, edit, deactivate and upload via direct API | Permitted read only; no write controls; safe denial | Current action authorization denies every mutation; no image stage, master change or audit success | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Admin; code exists on another SKU | Save duplicate | Code already used | Unique SKU identity | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Admin; service selected | Mark serialized | Services do not use physical serial stock | Incompatible classification rejected | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Product has actual stock movement after BE-07 | Change base unit/serialization | Existing stock requires approved correction | No historical reinterpretation | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-001-QA07: DEFERRED_TO_OWNER inventory/US-001 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-001-QA08 | Product admin; SKU uses barcode with leading zero and different item code | Save and search barcode | Correct SKU found; leading zero preserved | One canonical SKU; no numeric truncation | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Developer; isolated test database and delivered BE-05 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA10 | Authorized product administrator; family with two distinct variants and base unit | Add alternate unit with exact ratio, save unique variants; try duplicate attributes and nonrepresentable conversion | Named variants and valid conversion; duplicate and precision errors | Unique family attribute key, exact rational conversion, no rounded stock quantity | Desktop Web, Tablet Web, Mobile Web
US-001-QA11 | Authorized image uploader; valid synthetic JPEG and invalid oversized file; another actor's private stage | Stage valid image, bind once, retry same key, attempt oversized or foreign stage | Preview and confirmed saved image; invalid/foreign upload rejected | Exactly one owned bound image; no public object URL; invalid/foreign stage not linked; expired unbound cleanup cannot remove committed image | Desktop Web, Tablet Web, Mobile Web
US-001-QA12 | Catalog administrator; two distinct SKU identifiers collide across item code/barcode types | Search exact shared scanner token | Choose matching item by human-readable product/variant or refine search; no automatic selection | Explicit ambiguous match; no silent selection or duplicate identifier within one type | Desktop Web, Tablet Web, Mobile Web
Verification: trace every original QA through API/authorization/master constraints and Web; isolated exact conversion, duplicate, staged-image bind/cleanup race and identifier ambiguity tests; execute prior-owner prefix test QA09. QA07 transferred to BE-07. All execution NOT_RUN.
Dependencies: None.

### US-002 — pricing and applicable tax settings
Outcome: Versioned values, no fake rate or tax; old snapshots retained.
Requirements: FR-012, FR-015, FR-022, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Set authorized rate/MRP/minimum and lawful configured tax policy. No new scope.
Acceptance: US-002-QA01 | Authorized pricing administrator; existing SKU with no rate; synthetic test values only | Set sale ₹1,000 and minimum ₹900, save and reopen; then edit to ₹1,100 using current version | Confirmed current rates and changed version; missing tax remains Not configured | Exact minor units 100000/90000 then 110000/90000; version increments; no fabricated tax or retrospective change of immutable consumer snapshots | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Price administrator without cost edit; tax administrator without approved legal verification | Attempt cost field change, then minimum above sale, then tax activation without approved evidence | Separate permission, validation and configuration messages; no claimed save | Each invalid request fails atomically; existing rate and classification remain unchanged | Desktop Web, Tablet Web, Mobile Web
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
Acceptance: US-003-QA01 | Catalog viewer with authorized branch A and selling-price permission; active goods and service; BE-07 absent | Search by name, brand, category, item code and exact leading-zero barcode; open matching detail | Only matching permitted products and configured sale price; availability unavailable, not zero | Bounded authorized lookup uses canonical SKU and current field-filtered rate; no future inventory dependency | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Catalog viewer without cost/minimum permission or branch B grant; BE-07 absent | Request protected fields and branch B catalog via direct API | No protected fields; branch unavailable | Server rejects unauthorized scope and omits restricted cost/minimum in allowed projection; no future owner calls | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | Catalog viewer permitted branch A only; inactive SKU and unauthorized branch B | Switch scope or request inactive item for new operational selection | Branch B unavailable; inactive item unavailable for new selection | No cross-location response or inactive selection; historical product reference retained | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Catalog viewer; search pending while authorized branch context changes | Change location then receive delayed response from prior location; retry current search | Old results discarded; current scoped results or safe retry shown | Current scope rechecked, no previous context shown or cached as current | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | BE-07 not delivered | View branch availability | Availability not yet available | No fabricated zero | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Cashier; rate changed after quote | Submit old cart in BE-13 | Price changed; review | Current rate validation | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA06: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Attempt cost disclosure or future inventory lookup specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval and delivered prerequisites pending; NONPRODUCTION_ENGINEERING pin adopted; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval and delivered prerequisites pending; NONPRODUCTION_ENGINEERING pin adopted; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval and delivered prerequisites pending; NONPRODUCTION_ENGINEERING pin adopted; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-001-QA07 → inventory/US-001: BE-07 owns actual movement evidence and installs product identity-change check; BE-05 prefix checks contract only. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA06 → sales/US-003: BE-13 owns sale-time current price check. Status DEFERRED_TO_OWNER; not PASS.
