# BE-21 — Central Dashboards & Reports
Version 0.1 | DESIGN DRAFT | 26 November 2026
planning_contract: REFERENCE_QA_V1
uiux_decision: REQUIRED
uiux_reason: New business screens, states and responsive interaction targets; actual accepted references required.
dld_decision: REQUIRED
dld_reason: New scoped multi-owner report query contracts.
database_impact: QUERY
database_reason: Read-only scoped report projections, consistency and resource bounds.
mobile_store_impact: NOT_APPLICABLE
mobile_store_reason: Responsive Web only, no native.
Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Original requirement trace
| FR-006 M1/2/5 §9 BR-U | Central and role-scoped dashboards and operational record views cover branch/warehouse management, sales/billing, stock availability/transfers, leads/follow-ups, delivery bookings, complaints, serial/IMEI, attendance, finance, wallet, purchases, sales/purchase returns and estimates. Show real operational counts/records as relevant to each role, without requiring all metrics on one page; branch/date selection as permitted; navigate to corresponding filtered records. Delivery total/pending/completed/scheduled; complaint total/pending/resolved. | Counts reconcile with underlying permitted list; empty/loading/error differentiated; no invented KPIs or cross-location leakage. |
| FR-031 §9 | Reports: sales, purchase, customer-wise sales, supplier-wise purchase, sales return, purchase return, product/inventory, branch-wise and warehouse-wise stock, stock transfer, payment mode-wise, Finance DO, customer wallet, GST/non-GST summaries, estimate, booking/delivery, leads, complaints, employee attendance. Applicable date/branch/warehouse/customer/supplier/product filters. | Each contracted report displays correct scoped totals, rows, date boundaries and drilldown only if authorized; reconcile source records, no misleading estimates as sales or transfers as duplicate stock. No unapproved export functionality. |

## HLD ownership and dependencies
| BE-21 | Read-only dashboard/report queries and filter presentation; FR-006/031 | BE-01 through BE-20 | Reconcile all contracted reports to delivered owners' read facades; no duplicate financial/stock authority or fabricated metrics. Operational list/count views delivered in each owner, not delayed until reporting. |
Backend `apps/api/src/modules/reporting`; frontend `apps/web/src/modules/reporting`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-01 through BE-20; universal identity/scope foundation as HLD. Independent core: Reconcile all contracted reports to delivered owners' read facades; no duplicate financial/stock authority or fabricated metrics. Operational list/count views delivered in each owner, not delayed until reporting. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. FR-006/031; all prior delivered owner read contracts required for final integration, local delivery/complaint dashboards already owned; no fabricated totals or unapproved exports.

## Actors and acceptance
Authorized managers, accountants, operators and protected admin per action/location. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Role-scoped dashboard and report hub; sales, purchase, customer-wise sales, supplier-wise purchase, sales return, purchase return, product/inventory, branch-wise stock, warehouse-wise stock, stock transfer, payment mode, Finance DO, wallet, GST/non-GST, estimates, booking/delivery, leads, complaints, attendance; date/location/customer/supplier/product filters as applicable; scoped totals and authorized drilldowns; empty/loading/error.
Original HLD screen mapping (retain full minimum details):
| Dashboard | FR-006 | BE-21 | Central dashboard; role/branch-scoped operational overview; applicable delivery and complaint dashboards; links to records; Authorized real metrics; counts and report filters agree; no invented charts or dummy data |
| Reports | FR-031 | BE-21 | Reports hub; individual report views: sales, purchase, customer-wise sales, supplier-wise purchase, sales return, purchase return, product/inventory, branch-wise stock, warehouse-wise stock, stock transfer, payment mode, Finance DO, wallet, GST, non-GST, estimates, booking/delivery, leads, complaints, attendance; applicable date/location/customer/supplier/product filters and scoped totals; Same report visual family; all report categories and original filters, no unauthorized export or unapproved new report |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. FR-006/031; all prior delivered owner read contracts required for final integration, local delivery/complaint dashboards already owned; no fabricated totals or unapproved exports.
