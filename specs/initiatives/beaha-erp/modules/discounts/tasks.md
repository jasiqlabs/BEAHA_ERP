# BE-10 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — manage rules
Outcome: Valid versioned policy and audit.
Requirements: FR-032, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create/edit valid item/bill/role rule and coupon validity/limit. No new scope.
Acceptance: US-001-QA01 | Protected admin/explicit discount administrator; eligible cashier later; authorized test fixture | Create/edit valid item/bill/role rule and coupon validity/limit | Valid operation or review with business-readable confirmed state | Valid versioned policy and audit | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Protected admin/explicit discount administrator; eligible cashier later; invalid or conflicting test fixture | Duplicate code, invalid percentage/date, unauthorized config | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Valid versioned policy and audit | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Admin; existing coupon ABC | Create equivalent normalized code | Coupon already exists | Unique normalized code | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Admin; invalid validity or negative discount | Save rule | Enter valid dates/discount | No invalid policy | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate code, invalid percentage/date, unauthorized config specifically tested.
Dependencies: HLD hard prerequisites and exact approved designs.

### US-002 — validate discount eligibility
Outcome: Readable rejection; quote never consumes usage.
Requirements: FR-032, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Evaluate eligible and ineligible quote with synthetic product/role/rates. No new scope.
Acceptance: US-002-QA01 | Protected admin/explicit discount administrator; eligible cashier later; authorized test fixture | Evaluate eligible and ineligible quote with synthetic product/role/rates | Valid operation or review with business-readable confirmed state | Readable rejection; quote never consumes usage | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Protected admin/explicit discount administrator; eligible cashier later; invalid or conflicting test fixture | Expired, inactive or incompatible coupon/minimum | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Readable rejection; quote never consumes usage | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Cashier; expired coupon | Apply | Coupon has expired | No discount/use | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Cashier; combined discount below minimum | Review quote | Reduce discount; minimum price required | Rejected before post | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Cashier; one coupon applied | Apply second | One coupon per bill | No stacking | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Expired, inactive or incompatible coupon/minimum specifically tested.
Dependencies: US-001 and delivered prerequisite contracts.

### US-003 — checkout integration
Outcome: Exactly one usage with committed sale, no below-minimum override.
Requirements: FR-032, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Later BE-13 posts last available coupon with valid sale. No new scope.
Acceptance: US-003-QA01 | Protected admin/explicit discount administrator; eligible cashier later; authorized test fixture | Later BE-13 posts last available coupon with valid sale | Valid operation or review with business-readable confirmed state | Exactly one usage with committed sale, no below-minimum override | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Protected admin/explicit discount administrator; eligible cashier later; invalid or conflicting test fixture | Concurrent last-use conflict or failed sale | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Exactly one usage with committed sale, no below-minimum override | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Two cashiers; one use remains | Complete concurrently | One accepted, other usage limit | One consumption | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Cashier; sale stock posting fails | Complete with coupon | Bill not saved | Coupon use rolls back | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Admin; prior use recorded | Edit rule, view history | Original applied value retained | Immutable snapshot | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Concurrent last-use conflict or failed sale specifically tested.
Dependencies: US-002 and delivered prerequisite contracts.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
