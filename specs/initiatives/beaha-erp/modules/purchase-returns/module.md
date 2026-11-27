# BE-17 — Purchase Returns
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
| FR-029 M8.13 | Purchase return against original purchase lookup, supplier/product, full/partial qty/serial/reason, tax/amount and supplier refund/credit, automatically deduct stock upon completion, generate purchase return record and retain history. | Never exceed eligible purchased quantity or available stock; correct serial and scope, exact deduction and refund/credit record, no duplicate return. |

## HLD ownership and dependencies
| BE-17 | Purchase return header/lines, supplier credit/refund record and source purchase linkage; FR-029 | BE-08, BE-07 | Original location, eligible and available quantity, one deduction. No dependency on sales return. |
Backend `apps/api/src/modules/purchase-returns`; frontend `apps/web/src/modules/purchase-returns`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-08, BE-07; universal identity/scope foundation as HLD. Independent core: Original location, eligible and available quantity, one deduction. No dependency on sales return. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D03/D04 real tax/credit rules pending before live posting; no external settlement integration.

## Actors and acceptance
Explicit purchase-return actor; authorized supplier refund/credit actor; scoped accountant. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Purchase return list/history/detail; original purchase lookup; supplier/items/eligible qty/serial/reason; tax and amount/supplier refund-credit review; confirm return record; insufficient stock and duplicate.
Original HLD screen mapping (retain full minimum details):
| Purchase return | FR-029 | BE-17 | Return list/history/detail, original purchase lookup, supplier/product/qty/serial/reason, tax/refund/credit review, confirmation; Full/partial eligible/available quantity cap, stock deduction; supplier refund/credit recorded |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D03/D04 real tax/credit rules pending before live posting; no external settlement integration.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-029; direct module prerequisites: BE-08, BE-07. Identity/scope foundation inherited via approved earlier contracts. Original completed purchase and current available stock suffice; no sale, finance or sales-return dependency. Actual refund/credit/tax policy gates affected posting, never original history. Prefix acceptance: US-001-QA09; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
