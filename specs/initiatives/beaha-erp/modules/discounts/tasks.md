# BE-10 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — manage rules
Outcome: Valid versioned policy and audit.
Requirements: FR-032, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create/edit valid item or bill rule with eligible roles and coupon validity/limit. No new scope.
Acceptance: US-001-QA01 | Protected admin/explicit discount administrator; eligible cashier later; authorized test fixture | Create/edit valid item/bill/role rule and coupon validity/limit | Valid operation or review with business-readable confirmed state | Valid versioned policy and audit | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Protected admin/explicit discount administrator; eligible cashier later; invalid or conflicting test fixture | Duplicate code, invalid percentage/date, unauthorized config | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Valid versioned policy and audit | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Admin; existing coupon ABC | Create equivalent normalized code | Coupon already exists | Unique normalized code | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Admin; invalid validity or negative discount | Save rule | Enter valid dates/discount | No invalid policy | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Developer; isolated test database and delivered BE-10 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate code, invalid percentage/date, unauthorized config specifically tested.
Dependencies: None.

### US-002 — validate discount eligibility
Outcome: Readable rejection; quote never consumes usage.
Requirements: FR-032, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Evaluate eligible and ineligible quote with synthetic product/role/rates. No new scope.
Acceptance: US-002-QA01 | Authorized developer; isolated rule evaluator with synthetic approved role/product/rates | Evaluate eligible and ineligible quotes | No UI; typed quote or specific rejection | No consumption; pure calculation, no sale tables | BACKEND_ONLY (discount owner pure quote contract; cashier UI BE-13)
US-002-QA02 | Authorized developer; isolated rule evaluator, expired/inactive coupon and minimum-price input | Evaluate each invalid case | No UI; typed expired/ineligible/minimum conflict | No consumption or unauthorized discount | BACKEND_ONLY (owner quote contract)
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Cashier; expired coupon | Apply | Coupon has expired | No discount/use | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-002-QA05: DEFERRED_TO_OWNER sales/US-001 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-002-QA06 | Cashier; combined discount below minimum | Review quote | Reduce discount; minimum price required | Rejected before post | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-002-QA06: DEFERRED_TO_OWNER sales/US-001 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-002-QA07 | Cashier; one coupon applied | Apply second | One coupon per bill | No stacking | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-002-QA07: DEFERRED_TO_OWNER sales/US-001 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-002-QA08 | Authorized developer; isolated discount evaluator; synthetic approved selling price and minimum | Evaluate combined item/bill discount and coupon that would reduce effective rate below minimum | No UI; typed minimum-price conflict | Quote rejected; no usage or posting mutation | BACKEND_ONLY (owner quote contract; actual cashier interaction at BE-13)
US-002-QA09 | Isolated evaluator; remaining eligible amounts 9000 and 5000 paise; bill discount 1000 | Allocate proportionally | No UI; exact allocations 643 and 357 paise | Sum equals 1000, stable deterministic remainder | BACKEND_ONLY (pure calculation contract)
US-002-QA10 | Isolated evaluator; actor has apply action but role not in rule eligibility | Evaluate selected rule | No UI; typed ineligible | No discount or use | BACKEND_ONLY (actual cashier integration at BE-13)
US-002-QA11 | Isolated evaluator; item rule selected, coupon links a different item rule on same line | Evaluate without explicit replacement review | No UI; typed incompatible selection | No same-layer silent stacking | BACKEND_ONLY (actual cashier integration at BE-13)
US-002-QA12 | Isolated evaluator; same SKU and price, fixed 100 paise per base unit; quantity 2 as one line vs two equivalent lines | Quote both | No UI; both total discounts 200 paise | Grouped calculation prevents row-splitting inflation; minimum remains enforced | BACKEND_ONLY (pure calculation contract)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Expired, inactive or incompatible coupon/minimum specifically tested.
Dependencies: US-001.

### US-003 — Coupon usage contract and history (no POS dependency)
Outcome: Owner coupon-use contract prevents duplicate/over-limit consumption; authorized usage history is readable even before checkout delivery. Real sale redemption is BE-13's receiving integration.
Requirements: FR-032, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Validate the owner coupon-use contract in isolated DB and authorized usage history; actual checkout belongs to BE-13. No new scope.
Acceptance: US-003-QA01 | Protected admin/explicit discount administrator; eligible cashier later; authorized test fixture | Later BE-13 posts last available coupon with valid sale | Valid operation or review with business-readable confirmed state | Exactly one usage with committed sale, no below-minimum override | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA01: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA02 | Protected admin/explicit discount administrator; eligible cashier later; invalid or conflicting test fixture | Concurrent last-use conflict or failed sale | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Exactly one usage with committed sale, no below-minimum override | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA02: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Two cashiers; one use remains | Complete concurrently | One accepted, other usage limit | One consumption | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA05: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA06 | Cashier; sale stock posting fails | Complete with coupon | Bill not saved | Coupon use rolls back | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA06: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA07 | Admin; prior use recorded | Edit rule, view history | Original applied value retained | Immutable snapshot | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA07: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA08 | Authorized developer; actual isolated BE-10 tables and one-use coupon; no sale owner registered | Call reserve/consume owner facade twice concurrently with distinct synthetic caller references, rollback one test UoW | No UI; typed eligible/limit outcome | One committed use at most; owner lock and uniqueness; no actual sale claimed or fake production use | BACKEND_ONLY (owner contract and isolated DB)
US-003-QA09 | Authorized administrator; BE-13 absent and no actual redemption | Open coupon usage history | No usage yet; no invented sale or disabled configuration | Actual empty owner usage ledger, no future dependency | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Concurrent last-use conflict or failed sale specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-002-QA05 → sales/US-001: Actual cashier coupon interaction delivered by BE-13. Status DEFERRED_TO_OWNER; not PASS.
- US-002-QA07 → sales/US-001: Actual cart one-coupon rule delivered by BE-13. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA01 → sales/US-003: BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA02 → sales/US-003: BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA05 → sales/US-003: BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA06 → sales/US-003: BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA07 → sales/US-003: BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite. Status DEFERRED_TO_OWNER; not PASS.
- US-002-QA06 → sales/US-001: Actual cashier minimum-price rejection in POS. Status DEFERRED_TO_OWNER; not PASS.
