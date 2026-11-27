# BE-19 — Complaints & Warranty
Version 0.1 | DESIGN DRAFT | 26 November 2026
planning_contract: REFERENCE_QA_V1
uiux_decision: REQUIRED
uiux_reason: New business screens, states and responsive interaction targets; actual accepted references required.
dld_decision: REQUIRED
dld_reason: New owner persistence, authorization, business rules and typed API contracts.
database_impact: SCHEMA
database_reason: New scoped schema and lifecycle constraints; DB design and migration review.
mobile_store_impact: NOT_APPLICABLE
mobile_store_reason: Responsive Web only, no native.
Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Original requirement trace
| FR-011 M5 | Service employee creates, views and manages eligible complaint records (including edit where permitted) with customer name/mobile/address, product/brand/company/category, serial/IMEI, description, warranty/service complaint; pending/resolved, resolution history, search/filter by branch. | Permitted device/customer lookup avoids repeated input; complaint registered and resolved with traceable history, dashboard counts consistent. |

## HLD ownership and dependencies
| BE-19 | Complaint/warranty records and resolution history; FR-011 | BE-02, BE-06, BE-05, BE-07, BE-13 | Manual complaint and permitted serial/invoice lookup, local dashboard; no extended warranty contract engine. |
Backend `apps/api/src/modules/complaints`; frontend `apps/web/src/modules/complaints`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-02, BE-06, BE-05, BE-07, BE-13; universal identity/scope foundation as HLD. Independent core: Manual complaint and permitted serial/invoice lookup, local dashboard; no extended warranty contract engine. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. FR-011 and local FR-006 dashboard, no warranty contract engine.

## Actors and acceptance
Customer Service Executive; scoped Branch Manager. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Complaint dashboard total/pending/resolved; list/search/filter branch/category/brand; create/edit customer/contact/address/product/brand/company/category/serial/IMEI, description; lookup permitted original device/customer/invoice; detail/history/resolution; pending/resolved.
Original HLD screen mapping (retain full minimum details):
| Complaint | FR-011 | BE-19 | Dashboard; complaint list/search/filter; create/edit; lookup by serial/IMEI, customer/product/brand/company/category; complaint detail and resolution history/action; Pending/resolved; warranty and service; branch scope |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. FR-011 and local FR-006 dashboard, no warranty contract engine.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-011/006; direct module prerequisites: BE-02, BE-06, BE-05, BE-07, BE-13. Identity/scope foundation inherited via approved earlier contracts. Manual complaint works without linked invoice/serial or reporting; verified source linkage uses earlier actual scope-minimal owner lookups, not return/finance or future report tables. Pending/Resolved only, local dashboard before BE-21. Prefix acceptance: US-001-QA10; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and undeclared owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
