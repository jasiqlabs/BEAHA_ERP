# BE-15 — Estimates & Quotations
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
| FR-030 M8.14 | Create/view/edit eligible estimates with generated number, customer details, products/qty/rate/discount/tax/total/date/notes; search, PDF generate/download/print, convert to sales invoice. | Estimate never deducts stock or records sale; conversion follows current eligible sale/tax/price/stock checks; completed invoice linked and not duplicated. |

## HLD ownership and dependencies
| BE-15 | Estimate records, sequence, printable output and conversion link; FR-030 | BE-05, BE-06, BE-13 | Estimate independent of stock posting; later conversion invokes existing sale owner and commits link atomically. |
Backend `apps/api/src/modules/estimates`; frontend `apps/web/src/modules/estimates`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-05, BE-06, BE-13; universal identity/scope foundation as HLD. Independent core: Estimate independent of stock posting; later conversion invokes existing sale owner and commits link atomically. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D04 document/CA sample gates where applicable; BE-13 sole sales authority.

## Actors and acceptance
Authorized cashier/sales role as granted; scoped viewer. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Estimate list/search/create/edit/detail; customer/products/qty/rate/discount/tax/date/notes; generated number and PDF download/print; convert to sales invoice; stale/unavailable or already converted.
Original HLD screen mapping (retain full minimum details):
| Estimate | FR-030 | BE-15 | Estimate list/create/edit/details, customer/products/qty/rate/discount/tax/date/notes, PDF download/print, convert to sales invoice; No stock deduction or recorded sale until invoice completed |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D04 document/CA sample gates where applicable; BE-13 sole sales authority.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-030; direct module prerequisites: BE-05, BE-06, BE-13. Identity/scope foundation inherited via approved earlier contracts. Saved estimate and paper-friendly PDF require delivered sale pricing facade, not available stock, serial allocation or Finance DO. Conversion invokes already-delivered ordinary sale once and atomically links estimate; no dependency on later returns. Prefix acceptance: US-001-QA08; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
