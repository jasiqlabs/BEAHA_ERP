# BE-07 — Inventory, Serial Number & IMEI
Version 0.2 | DESIGN DRAFT | 26 November 2026
planning_contract: REFERENCE_QA_V1
uiux_decision: REQUIRED
uiux_reason: New business screens, states and responsive interaction targets; actual accepted references required.
dld_decision: REQUIRED
dld_reason: New owner persistence, authorization, business rules and typed API contracts.
database_impact: CRITICAL
database_reason: Critical authorization, financial, stock or integrity boundary; delegated expert design review allowed, independent source/runtime review retained.
mobile_store_impact: NOT_APPLICABLE
mobile_store_reason: Responsive Web only, no native.
Harness exact 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d, NONPRODUCTION_ENGINEERING; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Original requirement trace
| FR-010 M4 | Dedicated serial/IMEI portal: manual entry, barcode/IMEI scan, optional photo, search and manage records; links product, inventory, customer, sales invoice, POS/complaint and branch/warehouse. | Unique eligible unit tracked; invalid/duplicate serial or duplicate sale denied; related data only visible with permission; history reflects actual movement. |
| FR-016 M8.2 | Warehouse/branch authorized inventory product availability, serialized units and stock inward/outward/barcode entries/history. Completed sale deducts stock; completed purchase adds; real-time availability across authorized portals. | Correct scoped on-hand/eligible/in-transit amounts and movement history; no negative or duplicate eligible stock; service items follow approved nonstock classification; committed changes reflected, stale writes revalidated. |

## HLD ownership and dependencies
| BE-07 | Stock balances, movements, physical serialized units, serial/IMEI identity and condition/location; FR-010/016 | BE-02, BE-05 | Inward/outward, barcode/serial portal and stock views; owns all available/in-transit/sold/unavailable unit transitions. Later purchase/sale/STN/return invokes owner commands, not second stock table. |
Backend `apps/api/src/modules/inventory`; frontend `apps/web/src/modules/inventory`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-02, BE-05; universal identity/scope foundation as HLD. Independent core: Inward/outward, barcode/serial portal and stock views; owns all available/in-transit/sold/unavailable unit transitions. Later purchase/sale/STN/return invokes owner commands, not second stock table. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D03, BR-002/004. Exact global lock ordering refined with BE-08/09/13/16/17 receiving designs, no future import. Real scanner and serial format fixtures pending.

## Actors and acceptance
Warehouse/Inventory Operator; authorized stock viewer; protected admin. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Stock overview/list/detail by location; inward/outward entry and history; dedicated serial portal list/manual/barcode/IMEI scan/photo; unit detail and authorized linked history; scanner and duplicate/ineligible states; catalog availability contribution.
Original HLD screen mapping (retain full minimum details):
| Serial | FR-010/016 | BE-07 | Dedicated serial/IMEI portal, list/search, manual entry, barcode/IMEI scan, photo upload, unit detail with links to product/stock/customer/invoice and complaint; Branch/warehouse scope; duplicate validation, duplicate-sale prevention, authorized links |
| Inventory | FR-016 | BE-07 | Stock overview, product/location list and detail, stock inward/outward entries and history, barcode lookup, serialized unit selection and movement history; Automatic completed-sale deduction; real-time scoped availability |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D03, BR-002/004. Exact global lock ordering refined with BE-08/09/13/16/17 receiving designs, no future import. Real scanner and serial format fixtures pending.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-010/016; direct module prerequisites: BE-02, BE-05. Identity/scope foundation inherited via approved earlier contracts. Standalone inward/outward and serial/IMEI portal own all physical units and stock movements. No purchase, sale, STN, return or complaint tables in the prefix. Later owner commands preserve physical identity; original product identity-change receiving QA retained. Prefix acceptance: US-001-QA09; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.

## 27 November — supplemental critical-risk draft review
Re-read normative approved DLD round 3 and exact re-review disposition against current BE-05 accepted planning. Existing DLD bytes retained; 26 original QA IDs and products/US-001-QA07 receiving trace retained; eight explicit risk scenarios added (34 original owner QA total). Clarified successful multi-line inward/outward, cross-location duplicate actor, aggregate concurrency and audit rollback. Added exact conversion/bounds, multi-line atomic rejection, entry limits, unavailable-reason conservation, replay conflict, private photo eligibility/cleanup, context-switch isolation and D07 measured lookup/list/freshness. All are existing contract checks, not new business features. No earlier/future owner source presumed. UIUX remains draft pending actual rendered review and exact case/client bindings. All QA NOT_RUN, all three stories BLOCKED; no final Planning/UIUX approval. Actual DB/provider/physical scanner and independent release evidence remain required.
