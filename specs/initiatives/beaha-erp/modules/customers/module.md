# BE-06 — Customer Management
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
| FR-018 M8.4 | Create, view and edit authorized customer master records with name/mobile/address, search by mobile, purchase and invoice records, associated serial/IMEI and wallet balance; shared central identity with scoped detail. | One authoritative customer under approved identity rules; minimal authorized lookup for billing; no financial or other branch data leak. |

## HLD ownership and dependencies
| BE-06 | Central customer identity, normalized mobile and allowed profile fields; FR-018 | BE-01, BE-02 | Authorized create/edit/search and minimal lookup. BE-07/11/13/16 later add own permitted links/history via composition. |
Backend `apps/api/src/modules/customers`; frontend `apps/web/src/modules/customers`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-01, BE-02; universal identity/scope foundation as HLD. Independent core: Authorized create/edit/search and minimal lookup. BE-07/11/13/16 later add own permitted links/history via composition. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D04 central customer rules. No external wallet, CRM integration or unapproved data fields.

## Actors and acceptance
Authorized cashier, Sales Executive, service/finance role as granted. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Customer directory/mobile search; create/edit/detail; minimal POS lookup; address/name/mobile validation; history/invoice/serial/wallet sections only from delivered owners and permissions; no results/duplicate.
Original HLD screen mapping (retain full minimum details):
| Customer | FR-018 | BE-06 | Customer list/mobile lookup, create/edit/details; purchase history, invoices, serial/IMEI, wallet balance as allowed; One authoritative customer; scoped records/least-privilege lookup |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D04 central customer rules. No external wallet, CRM integration or unapproved data fields.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-018; direct module prerequisites: BE-01, BE-02. Identity/scope foundation inherited via approved earlier contracts. Central customer and minimal lookup work without inventory, wallet or sales. History and balance contributions remain unavailable until actual owner registration; no guessed zero or foreign records. Prefix acceptance: US-001-QA07; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
