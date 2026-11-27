# BE-09 — Stock Transfer (STN)
Version 0.1 | DESIGN DRAFT | 26 November 2026
planning_contract: REFERENCE_QA_V1
uiux_decision: REQUIRED
uiux_reason: New business screens, states and responsive interaction targets; actual accepted references required.
dld_decision: REQUIRED
dld_reason: New owner persistence, authorization, business rules and typed API contracts.
database_impact: CRITICAL
database_reason: Critical authorization, financial, stock or integrity boundary; delegated expert design review allowed, independent source/runtime review retained.
mobile_store_impact: NOT_APPLICABLE
mobile_store_reason: Responsive Web only, no native.
Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Original requirement trace
| FR-017 M8.3 | Create generated STN warehouse→branch, branch→branch, branch→warehouse; product/quantity/serial selection, dispatch, in-transit, destination barcode inward and receipt confirmation. | Only permitted source dispatch deducts; in-transit unavailable for sale; only permitted destination receipt adds exactly eligible units; replay no duplicate movement; accurate history and safe mismatch handling per approved rules. |

## HLD ownership and dependencies
| BE-09 | STN document, dispatch/receipt lifecycle and references; FR-017 | BE-02, BE-05, BE-07 | Transfer in approved three directions with exact receipt; BE-07 alone changes stock/serial state. |
Backend `apps/api/src/modules/stock-transfers`; frontend `apps/web/src/modules/stock-transfers`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-02, BE-05, BE-07; universal identity/scope foundation as HLD. Independent core: Transfer in approved three directions with exact receipt; BE-07 alone changes stock/serial state. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D03 full receipt only. No transfer cancellation/discrepancy workflow invented. BE-02 deactivation receiving check.

## Actors and acceptance
Warehouse/Inventory Operator with independent dispatch/receive grants; authorized manager. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Transfer list/detail/history; new STN source/destination and product/qty/serial; dispatch review; in-transit view; destination barcode scan/full matching receipt; mismatch/no scope/duplicate and status result.
Original HLD screen mapping (retain full minimum details):
| STN | FR-017 | BE-09 | Transfer list/detail/history; new STN source/destination/products/quantity/serial; dispatch action, in-transit view, barcode inward scan/receipt confirmation; Three directions; separate source and destination permissions; correct stock movements |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D03 full receipt only. No transfer cancellation/discrepancy workflow invented. BE-02 deactivation receiving check.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-017/016; direct module prerequisites: BE-02, BE-05, BE-07. Identity/scope foundation inherited via approved earlier contracts. Create STN, dispatch and exact receipt only through the delivered inventory owner; no sales or future module dependency. Install actual BE-02 unresolved-obligation contribution on delivery of this module; no future owner required by earlier location setup. Prefix acceptance: US-001-QA09; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
