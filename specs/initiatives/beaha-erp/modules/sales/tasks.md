# BE-13 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — billing quote prerequisites, fast POS cart and customer
Outcome: Accurate quote, no stock movement until completion; readable correction.
Requirements: FR-019, FR-020, FR-021, FR-023, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. First implement BE-13 owned minimum approved series/binding/document setup and current config validation using delivered BE-02/05 owner facts; expose authorized setup UI and then search/scan eligible goods/service, add serial/qty, select/create customer, review quote. No invoice allocation or posting until US-003. Actual D04 facts remain gated. No new scope.
Acceptance: US-001-QA01 | Cashier; protected admin with billing setup; Accountant authorized records; authorized test fixture | Search/scan eligible goods/service, add serial/qty, select/create customer, review quote | Valid operation or review with business-readable confirmed state | Accurate quote, no stock movement until completion; readable correction | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Cashier; protected admin with billing setup; Accountant authorized records; invalid or conflicting test fixture | Unavailable/duplicate serial, stale price, unauthorized cost/price or mixed tax | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Accurate quote, no stock movement until completion; readable correction | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Cashier; same physical unit has two IMEIs | Scan both | Item already added; qty one | Resolve canonical physical unit | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Cashier; service SKU selected | Add service and quote | Valid service line | No stock reservation/deduction | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Cashier; serial in transit/unavailable | Add serial | Item unavailable for sale | No eligible line | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Cashier; price changed after quote | Confirm old quote | Price changed; review updated quote | No stale-price posting | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-001-QA08: DEFERRED_TO_OWNER sales/US-003 — same-module receiving story; original acceptance retained; not a prerequisite for earlier story or PASS.
US-001-QA09 | Cashier without cost grant | Inspect item/quote response | No cost disclosed | Scoped projection | Desktop Web, Tablet Web, Mobile Web
Receiving acceptance (original ID, not new QA): discounts/US-002-QA05 | Cashier; expired coupon | Apply | Coupon has expired | No discount/use | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-001; Actual cashier coupon interaction delivered by BE-13.
Receiving acceptance (original ID, not new QA): discounts/US-002-QA06 | Cashier; combined discount below minimum | Review quote | Reduce discount; minimum price required | Rejected before post | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-001; actual cashier cart minimum-price check after combined discount/coupon.
Receiving acceptance (original ID, not new QA): discounts/US-002-QA07 | Cashier; one coupon applied | Apply second | One coupon per bill | No stacking | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-001; Actual cart one-coupon rule delivered by BE-13.
US-001-QA10 | Developer; isolated test database and delivered BE-13 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unavailable/duplicate serial, stale price, unauthorized cost/price or mixed tax specifically tested.
Dependencies: None.

### US-002 — billing tax and minimum setup
Outcome: No posting on invalid values, separate lawful series and exact totals.
Requirements: FR-019, FR-020, FR-021, FR-023, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Authorized admin selects/reviews BE-13 series/binding using BE-02/05 approved registration/tax facts; cashier reviews discount and intra/interstate quote result. No foreign setup write. No new scope.
Acceptance: US-002-QA01 | Cashier; protected admin with billing setup; Accountant authorized records; authorized test fixture | Authorized admin sets legally approved registration/series/tax; cashier reviews discount and intra/interstate result | Valid operation or review with business-readable confirmed state | No posting on invalid values, separate lawful series and exact totals | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Cashier; protected admin with billing setup; Accountant authorized records; invalid or conflicting test fixture | Unconfigured tax, illegal non-GST, below minimum or mixed invoice | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; No posting on invalid values, separate lawful series and exact totals | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Admin; GST setup incomplete | Attempt taxable sale | Complete legal tax setup | No fictitious tax or posting | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-002-QA05: DEFERRED_TO_OWNER sales/US-003 — same-module receiving story; original acceptance retained; not a prerequisite for earlier story or PASS.
US-002-QA06 | Cashier; lawful non-GST and GST mixed | Confirm | Create separate bills | No mixed posting | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-002-QA06: DEFERRED_TO_OWNER sales/US-003 — same-module receiving story; original acceptance retained; not a prerequisite for earlier story or PASS.
US-002-QA07 | Cashier; approved intra/interstate fixtures | Review tax | Correct respective tax components | Exact approved rule and registration snapshot | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Cashier; discounts reduce effective price below minimum | Confirm | Reduce discount | No minimum override | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-002-QA08: DEFERRED_TO_OWNER sales/US-003 — same-module receiving story; original acceptance retained; not a prerequisite for earlier story or PASS.
US-002-QA09 | Two cashiers; same series | Complete distinct eligible sales | Two unique invoice numbers | Serialized series allocation; no duplicate | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-002-QA09: DEFERRED_TO_OWNER sales/US-003 — same-module receiving story; original acceptance retained; not a prerequisite for earlier story or PASS.
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unconfigured tax, illegal non-GST, below minimum or mixed invoice specifically tested.
Dependencies: US-001.

### US-003 — atomic completion and receipts
Outcome: One invoice/payment/stock/wallet/booking outcome, no oversell/overpay; history/PDF reconcile.
Requirements: FR-019, FR-020, FR-021, FR-023, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Complete ordinary split/partial cash/UPI/card/wallet bill with optional delivery. No new scope.
Acceptance: US-003-QA01 | Cashier; protected admin with billing setup; Accountant authorized records; authorized test fixture | Complete ordinary split/partial cash/UPI/card/wallet bill with optional delivery | Valid operation or review with business-readable confirmed state | One invoice/payment/stock/wallet/booking outcome, no oversell/overpay; history/PDF reconcile | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Cashier; protected admin with billing setup; Accountant authorized records; invalid or conflicting test fixture | Concurrent last unit/coupon/wallet or lost commit response | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One invoice/payment/stock/wallet/booking outcome, no oversell/overpay; history/PDF reconcile | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Cashier; partial allowed payment | Complete | Exact paid and outstanding | Invoice and receipts reconcile | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Cashier; split allocations exceed payable | Complete | Payment exceeds total | No invoice/stock/payment mutation | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Two cashiers; last serial | Complete concurrently | One confirmed, other unavailable | One stock deduction and invoice | Desktop Web, Tablet Web, Mobile Web
US-003-QA08 | Two cashiers; one coupon use or limited wallet | Complete competing sales | Ineligible sale rejected | No negative balance or excess use | Desktop Web, Tablet Web, Mobile Web
US-003-QA09 | Eligible delivery booking insert fails | Complete | Bill not saved; retry safely | Invoice/stock/wallet/coupon rollback | Desktop Web, Tablet Web, Mobile Web
US-003-QA10 | Completed sale response lost | Replay original key | Original invoice and receipt | No duplicate invoice/stock/payment | Desktop Web, Tablet Web, Mobile Web
US-003-QA11 | Cashier; BE-14 not delivered | Inspect allowed payment modes and submit a forged finance allocation | Finance option absent; unsupported allocation rejected; ordinary modes usable | No unverified lender participation | Desktop Web, Tablet Web, Mobile Web
US-003-QA12 | A-only viewer; B invoice PDF URL | Open document | Invoice unavailable | No cross-branch document disclosure | Desktop Web, Tablet Web, Mobile Web
Receiving acceptance (original ID, not new QA): locations/US-002-QA07 | Warehouse-only operator; W1 grant | Attempt branch posting | Branch posting unavailable; contact administrator for required access | Branch-only context/action rejected; W1 grant does not imply any branch; owner posting API tests later | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; Actual branch-only POS submission is delivered by BE-13; BE-02 tests location context and scope without POS.
Receiving acceptance (original ID, not new QA): locations/US-002-QA09 | Staff with open A draft; A revoked | Submit old draft | Access removed; reselect permitted location | No write or silent draft reassignment | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; Actual stale sale draft submission is delivered by BE-13; BE-02 tests current location access and concurrent scope revocation.
Receiving acceptance (original ID, not new QA): products/US-003-QA06 | Cashier; rate changed after quote | Submit old cart in BE-13 | Price changed; review | Current rate validation | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 owns sale-time current price check.
Receiving acceptance (original ID, not new QA): customers/US-003-QA05 | A-only staff; shared customer has B invoice | Open history | Only permitted records | No B invoice disclosure | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 owns invoice history projection and cross-branch invoice denial.
Receiving acceptance (original ID, not new QA): discounts/US-003-QA01 | Protected admin/explicit discount administrator; eligible cashier later; authorized test fixture | Later BE-13 posts last available coupon with valid sale | Valid operation or review with business-readable confirmed state | Exactly one usage with committed sale, no below-minimum override | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite.
Receiving acceptance (original ID, not new QA): discounts/US-003-QA02 | Protected admin/explicit discount administrator; eligible cashier later; invalid or conflicting test fixture | Concurrent last-use conflict or failed sale | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Exactly one usage with committed sale, no below-minimum override | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite.
Receiving acceptance (original ID, not new QA): discounts/US-003-QA05 | Two cashiers; one use remains | Complete concurrently | One accepted, other usage limit | One consumption | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite.
Receiving acceptance (original ID, not new QA): discounts/US-003-QA06 | Cashier; sale stock posting fails | Complete with coupon | Bill not saved | Coupon use rolls back | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite.
Receiving acceptance (original ID, not new QA): discounts/US-003-QA07 | Admin; prior use recorded | Edit rule, view history | Original applied value retained | Immutable snapshot | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 real sale/coupon redemption or applied history requires committed invoice, not a BE-10 prerequisite.
Receiving acceptance (original ID, not new QA): wallet/US-003-QA01 | Authorized cashier; customer has sufficient wallet credit and valid eligible sale | Complete partial/full wallet payment | Confirm exact wallet amount, paid/outstanding and resulting balance; on failure no false success | Exactly one eligible debit on committed sale; rollback on failure; nonnegative balance | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; sale debit portion only; original compound ID closes only after BE-16 return-credit portion.
Receiving acceptance (original ID, not new QA): wallet/US-003-QA02 | Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history; invalid or conflicting test fixture | Two simultaneous debits exceed balance or failed bill | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One eligible debit only, rollback on failure, never negative | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 owns actual bill debit, split/full wallet and sale rollback; this case is sale-only.
Receiving acceptance (original ID, not new QA): wallet/US-003-QA05 | Two cashiers; combined debit exceeds balance | Complete concurrently | Insufficient balance for ineligible sale | Balance never negative | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 owns actual bill debit, split/full wallet and sale rollback; this case is sale-only.
Receiving acceptance (original ID, not new QA): wallet/US-003-QA06 | Sale fails after proposed debit | Check balance | Credit remains unchanged | Debit rolled back | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 owns actual bill debit, split/full wallet and sale rollback; this case is sale-only.
Receiving acceptance (original ID, not new QA): delivery/US-003-QA06 | Cashier; sale with no delivery | Complete sale | Sale confirmed; no delivery booking | No unintended booking | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 owns completed non-delivery sale.
Receiving acceptance (original ID, not new QA): delivery/US-003-QA07 | Cashier; eligible delivery sale retried | Complete same logical sale | Original sale/booking | Exactly one linked booking | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; BE-13 owns sale-linked exactly-one booking.
US-003-QA13 | Cashier posts sale at A; response lost; A grant revoked before status check | Query original key from B | Access removed; no prior bill data or duplicate post | Reauthorize original A, exactly one original committed invoice | Desktop Web, Tablet Web, Mobile Web
US-003-QA14 | Delivered BE-01–13 prefix; Finance DO not delivered | Complete ordinary eligible synthetic-config bill | Ordinary billing works; finance unavailable | No future table/import/participant requirement | Desktop Web, Tablet Web, Mobile Web
US-003-QA15 | Isolated sale policy; payable 10000 paise; cash 3000, wallet 2000 | Evaluate allocations | No UI; paid 5000, outstanding 5000 | Exact conservation; no gateway confirmation | BACKEND_ONLY (pure calculation; actual checkout in QA01/05)
Receiving acceptance (original ID, not new QA): sales/US-001-QA08 | Cashier; price changed after quote | Confirm old quote | Price changed; review updated quote | No stale-price posting | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; Actual completion belongs to US-003; earlier quote validation has no invoice or movement.
Receiving acceptance (original ID, not new QA): sales/US-002-QA05 | Admin; GST setup incomplete | Attempt taxable sale | Complete legal tax setup | No fictitious tax or posting | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; Actual completion belongs to US-003; earlier quote validation has no invoice or movement.
Receiving acceptance (original ID, not new QA): sales/US-002-QA06 | Cashier; lawful non-GST and GST mixed | Confirm | Create separate bills | No mixed posting | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; Actual completion belongs to US-003; earlier quote validation has no invoice or movement.
Receiving acceptance (original ID, not new QA): sales/US-002-QA08 | Cashier; discounts reduce effective price below minimum | Confirm | Reduce discount | No minimum override | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; Actual completion belongs to US-003; earlier quote validation has no invoice or movement.
Receiving acceptance (original ID, not new QA): sales/US-002-QA09 | Two cashiers; same series | Complete distinct eligible sales | Two unique invoice numbers | Serialized series allocation; no duplicate | Desktop Web, Tablet Web, Mobile Web | Owner sales/US-003; Actual completion belongs to US-003; earlier quote validation has no invoice or movement.
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Concurrent last unit/coupon/wallet or lost commit response specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |

### Receiving-owner integration disposition
- discounts/US-002-QA06 assigned to US-001; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- locations/US-002-QA09 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- locations/US-002-QA07 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- products/US-003-QA06 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- customers/US-003-QA05 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- discounts/US-002-QA05 assigned to US-001; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- discounts/US-002-QA07 assigned to US-001; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- discounts/US-003-QA01 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- discounts/US-003-QA02 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- discounts/US-003-QA05 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- discounts/US-003-QA06 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- discounts/US-003-QA07 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- wallet/US-003-QA01 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- wallet/US-003-QA02 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- wallet/US-003-QA05 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- wallet/US-003-QA06 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- delivery/US-003-QA06 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.
- delivery/US-003-QA07 assigned to US-003; NOT_RUN. Preserve source ID and evidence link; no extra original case count.

Receiving BE-06 customer detail invoice/history contribution and BE-05/10/11/12 contracts verified only when actual BE-13 source delivered. No finance integration before BE-14.

### Deferred integration disposition (not executed)
- US-001-QA08 → sales/US-003: Same-module actual completed-sale acceptance, not prerequisite for quote/setup. Status DEFERRED_TO_OWNER; not PASS.
- US-002-QA05 → sales/US-003: Same-module actual completed-sale acceptance, not prerequisite for quote/setup. Status DEFERRED_TO_OWNER; not PASS.
- US-002-QA06 → sales/US-003: Same-module actual completed-sale acceptance, not prerequisite for quote/setup. Status DEFERRED_TO_OWNER; not PASS.
- US-002-QA08 → sales/US-003: Same-module actual completed-sale acceptance, not prerequisite for quote/setup. Status DEFERRED_TO_OWNER; not PASS.
- US-002-QA09 → sales/US-003: Same-module actual completed-sale acceptance, not prerequisite for quote/setup. Status DEFERRED_TO_OWNER; not PASS.

### Same-module receiving assignments (not executed)
- sales/US-001-QA08 assigned to US-003; NOT_RUN. Original ID retained; no extra original case count.
- sales/US-002-QA05 assigned to US-003; NOT_RUN. Original ID retained; no extra original case count.
- sales/US-002-QA06 assigned to US-003; NOT_RUN. Original ID retained; no extra original case count.
- sales/US-002-QA08 assigned to US-003; NOT_RUN. Original ID retained; no extra original case count.
- sales/US-002-QA09 assigned to US-003; NOT_RUN. Original ID retained; no extra original case count.
