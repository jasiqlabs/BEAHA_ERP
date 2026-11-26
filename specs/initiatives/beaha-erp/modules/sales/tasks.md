# BE-13 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — fast POS cart and customer
Outcome: Accurate quote, no stock movement until completion; readable correction.
Requirements: FR-019, FR-020, FR-021, FR-023, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Search/scan eligible goods/service, add serial/qty, select/create customer, review quote. No new scope.
Acceptance: US-001-QA01 | Cashier; protected admin with billing setup; Accountant authorized records; authorized test fixture | Search/scan eligible goods/service, add serial/qty, select/create customer, review quote | Valid operation or review with business-readable confirmed state | Accurate quote, no stock movement until completion; readable correction | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Cashier; protected admin with billing setup; Accountant authorized records; invalid or conflicting test fixture | Unavailable/duplicate serial, stale price, unauthorized cost/price or mixed tax | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Accurate quote, no stock movement until completion; readable correction | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Cashier; same physical unit has two IMEIs | Scan both | Item already added; qty one | Resolve canonical physical unit | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Cashier; service SKU selected | Add service and quote | Valid service line | No stock reservation/deduction | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Cashier; serial in transit/unavailable | Add serial | Item unavailable for sale | No eligible line | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Cashier; price changed after quote | Confirm old quote | Price changed; review updated quote | No stale-price posting | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Cashier without cost grant | Inspect item/quote response | No cost disclosed | Scoped projection | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unavailable/duplicate serial, stale price, unauthorized cost/price or mixed tax specifically tested.
Dependencies: HLD hard prerequisites and exact approved designs.

### US-002 — billing tax and minimum setup
Outcome: No posting on invalid values, separate lawful series and exact totals.
Requirements: FR-019, FR-020, FR-021, FR-023, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Authorized admin sets legally approved registration/series/tax; cashier reviews discount and intra/interstate result. No new scope.
Acceptance: US-002-QA01 | Cashier; protected admin with billing setup; Accountant authorized records; authorized test fixture | Authorized admin sets legally approved registration/series/tax; cashier reviews discount and intra/interstate result | Valid operation or review with business-readable confirmed state | No posting on invalid values, separate lawful series and exact totals | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Cashier; protected admin with billing setup; Accountant authorized records; invalid or conflicting test fixture | Unconfigured tax, illegal non-GST, below minimum or mixed invoice | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; No posting on invalid values, separate lawful series and exact totals | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Admin; GST setup incomplete | Attempt taxable sale | Complete legal tax setup | No fictitious tax or posting | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Cashier; lawful non-GST and GST mixed | Confirm | Create separate bills | No mixed posting | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Cashier; approved intra/interstate fixtures | Review tax | Correct respective tax components | Exact approved rule and registration snapshot | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Cashier; discounts reduce effective price below minimum | Confirm | Reduce discount | No minimum override | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Two cashiers; same series | Complete distinct eligible sales | Two unique invoice numbers | Serialized series allocation; no duplicate | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unconfigured tax, illegal non-GST, below minimum or mixed invoice specifically tested.
Dependencies: US-001 and delivered prerequisite contracts.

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
US-003-QA11 | Cashier; finance not configured | Select Finance | Finance unavailable; ordinary modes usable | No unverified lender participation | Desktop Web, Tablet Web, Mobile Web
US-003-QA12 | A-only viewer; B invoice PDF URL | Open document | Invoice unavailable | No cross-branch document disclosure | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Concurrent last unit/coupon/wallet or lost commit response specifically tested.
Dependencies: US-002 and delivered prerequisite contracts.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
