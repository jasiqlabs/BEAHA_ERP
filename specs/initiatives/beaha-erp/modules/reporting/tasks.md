# BE-21 — Draft stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d; NONPRODUCTION_ENGINEERING. Same-agent design review, not independent. Actual tests NOT_RUN.
Original QA preserved plus four risk cases; execution NOT_RUN.

## Approved task definitions
### US-001 — report access and filters
Outcome: Only allowed reports/rows/totals, counts match source predicate.
Requirements: FR-006, FR-031, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Open authorized report hub/dashboard, apply date/location and valid dimensions. No new scope.
Acceptance: US-001-QA01 | Authorized managers, accountants, operators and protected admin per action/location; authorized test fixture | Open authorized report hub/dashboard, apply date/location and valid dimensions | Valid operation or review with business-readable confirmed state | Only allowed reports/rows/totals, counts match source predicate | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Authorized managers, accountants, operators and protected admin per action/location; invalid or conflicting test fixture | Forged branch, unauthorized report/field, invalid filter | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Only allowed reports/rows/totals, counts match source predicate | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | Actor has report-view only for A; B and restricted fields exist | Open permitted report, attempt unauthorized report action or direct B/detail/export request | Allowed read only; unavailable or denied unauthorized action/location | Same current action, location and field guards before aggregation; unsupported export denied; reporting has no source-record mutation authority | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized viewer; report request times out or permission changes before retry | Retry same filter or refresh after access change | Truthful unavailable or newly scoped result; no stale result presented as confirmed | Bounded read/retry; reauthorize current scope; no financial or stock mutation | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Authorized dashboard viewer; A grant only | Choose B filter or forge B report query | Location unavailable | Scope before aggregation | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | View-only actor without sensitive cost grant | Open stock/sales report | Only permitted fields | No cost/PII leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Authorized viewer; valid date/location with no data | Run report | No records in selected period | Actual empty result; no fabricated KPI | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Authorized viewer; report owner query fails | Run report | Report unavailable; retry safely | Not reported as zero | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | A+B non-root; W2 unassigned; actual report data in A, B and W2 | Select all authorized reporting locations, then try forged W2 | Report includes A+B only; no W2 choice or data | Same scope predicate for rows/counts/totals; all-scope never posting authority | Desktop Web, Tablet Web, Mobile Web
US-001-QA10 | Developer; isolated test database and delivered BE-21 prefix only | Boot all delivered owners and the report registry; check public read projection versus forbidden private foreign import/write | No user UI assertion; architectural verification | No undeclared schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA11 | Query starts under A; authorization changes before response; old filter cursor | Return query and reuse cursor under changed scope/filter | Access changed; restart permitted report | Discard old result; reject cursor; no leakage | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Forged branch, unauthorized report/field, invalid filter specifically tested.
Dependencies: None.

### US-002 — financial and inventory reports
Outcome: Exact owner-derived totals and no leakage; each category separately verified.
Requirements: FR-006, FR-031, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Run each sales/purchase/return/payment/DO/wallet/GST/non-GST/stock/STN report on reconciled fixture. No new scope.
Acceptance: US-002-QA01 | Authorized managers, accountants, operators and protected admin per action/location; authorized test fixture | Run each sales/purchase/return/payment/DO/wallet/GST/non-GST/stock/STN report on reconciled fixture | Valid operation or review with business-readable confirmed state | Exact owner-derived totals and no leakage; each category separately verified | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Authorized managers, accountants, operators and protected admin per action/location; invalid or conflicting test fixture | Duplicate transit, estimate counted as sale, unauthorized cost | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Exact owner-derived totals and no leakage; each category separately verified | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | Actor has report-view only for A; B and restricted fields exist | Open permitted report, attempt unauthorized report action or direct B/detail/export request | Allowed read only; unavailable or denied unauthorized action/location | Same current action, location and field guards before aggregation; unsupported export denied; reporting has no source-record mutation authority | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized viewer; report request times out or permission changes before retry | Retry same filter or refresh after access change | Truthful unavailable or newly scoped result; no stale result presented as confirmed | Bounded read/retry; reauthorize current scope; no financial or stock mutation | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Accountant; completed sales fixture | Run sales report | Posted invoice counts/amounts reconcile | No draft/estimate/replay duplication | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Accountant; completed purchase fixture | Run purchase report | Posted totals reconcile | No duplicate supplier invoice | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Accountant; sales return and original sale fixture | Run sales-return report | Separate exact return totals | No original-sale rewrite | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Accountant; purchase return fixture | Run purchase-return report | Exact source return totals | No double deduction | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Inventory viewer; available/transit/damaged units | Run stock report | Separate actual eligible quantities | No transit counted available | Desktop Web, Tablet Web, Mobile Web
US-002-QA10 | Inventory viewer; completed STN | Run transfer report | One transfer with state/source/destination | No double stock aggregate | Desktop Web, Tablet Web, Mobile Web
US-002-QA11 | Accountant; split/partial payments | Run payment report | Receipts and outstanding reconcile | No duplicate allocations | Desktop Web, Tablet Web, Mobile Web
US-002-QA12 | Finance viewer; approved distinct DO fields | Run Finance DO report | Net, financed, DP and deductions distinct | No assumed settlement/formula | Desktop Web, Tablet Web, Mobile Web
US-002-QA13 | Accountant with A-only scope; wallet credit/debit fixture in A and B | Run wallet report | Scoped A credit/debit flow totals reconcile to immutable A entries; no global balance or B running balance shown | No duplicate/replayed movement or cross-scope disclosure | Desktop Web, Tablet Web, Mobile Web
US-002-QA14 | Tax viewer; GST/non-GST posted fixtures | Run tax summaries | Separate lawful totals and series | No mixed/fake tax | Desktop Web, Tablet Web, Mobile Web
US-002-QA15 | Authorized accountant; posted sales for two customers in A and B, A-only grant | Run customer-wise sales report for one customer and authorized date range | Only A customer sales and exact totals, no B disclosure | BE-13 scoped posted sales, no estimate/draft/duplicate | Desktop Web, Tablet Web, Mobile Web
US-002-QA16 | Authorized purchase viewer; two suppliers and completed purchases in A and W1, A-only grant | Run supplier-wise purchase report | Scoped supplier totals and matching purchase records | BE-08 exact posted purchase predicate, no W1 leak | Desktop Web, Tablet Web, Mobile Web
US-002-QA17 | Authorized stock viewer; product with two SKUs and available, transit, damaged units | Run product/inventory report | Product/SKU quantities separated correctly, only authorized rows | BE-07 quantity truth and BE-05 labels, transit not available | Desktop Web, Tablet Web, Mobile Web
US-002-QA18 | A+B branch viewer with no W1 grant; distinct stock fixtures | Run branch-wise stock report | A and B actual quantities, no warehouse or unrelated branch rows | BE-07 authorized branch-type scope and matching totals | Desktop Web, Tablet Web, Mobile Web
US-002-QA19 | W1-only operator; W1/W2 and branch stock fixtures | Run warehouse-wise stock report | W1 only, no W2 or branch disclosure | BE-07 authorized warehouse-type scope, no implicit branch access | Desktop Web, Tablet Web, Mobile Web
US-002-QA20 | Tax viewer; verified lawful non-GST invoice and unconfigured draft exist | Run non-GST report | Only actual lawful posted non-GST transaction | Missing tax config is not non-GST; no draft amount | Desktop Web, Tablet Web, Mobile Web
US-002-QA21 | Sale has two SKU lines and two payment allocations; filter one SKU | Run sales report | Matching line subtotal and unique invoice count; no inflated payment totals | Header/receipt joins do not multiply amounts; no unsupported payment attribution | Desktop Web, Tablet Web, Mobile Web
US-002-QA22 | Delivered BE-14 owner; no verified lender configuration or active integration | Open permitted finance report | Unavailable, not zero transactions | No fabricated finance totals or inferred disbursement | Desktop Web, Tablet Web, Mobile Web
US-002-QA23 | Current stock report; forged historical date filter | Submit unsupported date | Current stock does not support that date | No fake reconstruction or ignored filter | Desktop Web, Tablet Web, Mobile Web
US-002-QA24 | Both transfer endpoints authorized; incompatible SKU/base units and retained unavailable stock | Run inventory and transfer reports | Unique transfer; compatible quantities separate | No duplicate transit, incompatible sum or removed stock counted | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Duplicate transit, estimate counted as sale, unauthorized cost specifically tested.
Dependencies: US-001.

### US-003 — operational reports and drilldown
Outcome: Truthful state, scoped detail; target p95 and no POS starvation.
Requirements: FR-006, FR-031, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Run customer/supplier/product/estimate/booking/lead/complaint/attendance reports and authorized links. No new scope.
Acceptance: US-003-QA01 | Authorized managers, accountants, operators and protected admin per action/location; authorized test fixture | Run customer/supplier/product/estimate/booking/lead/complaint/attendance reports and authorized links | Valid operation or review with business-readable confirmed state | Truthful state, scoped detail; target p95 and no POS starvation | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Authorized managers, accountants, operators and protected admin per action/location; invalid or conflicting test fixture | Empty vs timeout, denied drilldown, mixed load | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Truthful state, scoped detail; target p95 and no POS starvation | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | Actor has report-view only for A; B and restricted fields exist | Open permitted report, attempt unauthorized report action or direct B/detail/export request | Allowed read only; unavailable or denied unauthorized action/location | Same current action, location and field guards before aggregation; unsupported export denied; reporting has no source-record mutation authority | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized viewer; report request times out or permission changes before retry | Retry same filter or refresh after access change | Truthful unavailable or newly scoped result; no stale result presented as confirmed | Bounded read/retry; reauthorize current scope; no financial or stock mutation | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Viewer; customer/supplier/product reports | Filter and drill down | Authorized source details match | Current field/branch guards | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Sales viewer; open/converted estimates | Run estimate report | Separate estimates and conversion links | No estimate revenue | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Manager; delivery fixtures | Run booking report | State/date counts reconcile | Same local owner predicate | Desktop Web, Tablet Web, Mobile Web
US-003-QA08 | Manager; five lead statuses | Run lead report | Actual counts by approved status | No invented state | Desktop Web, Tablet Web, Mobile Web
US-003-QA09 | Service manager; complaint fixture | Run complaint report | Pending/resolved counts reconcile | Same owner predicate | Desktop Web, Tablet Web, Mobile Web
US-003-QA10 | HR viewer; scheduled and unconfigured roster | Run attendance report | Actual marked/eligible absence; unknown schedule | No fabricated absences or private photos | Desktop Web, Tablet Web, Mobile Web
US-003-QA11 | Manager; mixed report and POS load | Run bounded report during billing | Truthful pending/timeout or results | Measured p95 and no POS starvation | Desktop Web, Tablet Web, Mobile Web
US-003-QA12 | Viewer; drill-down link outside scope | Open source detail | Record unavailable | Reauthorize at owner endpoint | Desktop Web, Tablet Web, Mobile Web
US-003-QA13 | Finance unverified; separate actual delivered verified empty fixture after BE-14 | Open report; later test genuine configured empty | Unavailable before verification; empty only on actual query | No fake zero; BE-14 receiving re-review required | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Empty vs timeout, denied drilldown, mixed load specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-002 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
| US-003 | BLOCKED | Actual delivered prerequisites and preceding stories required; all QA NOT_RUN. |
