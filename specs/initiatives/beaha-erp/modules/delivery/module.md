# BE-12 — Booking & Delivery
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
| FR-007 M2 | Delivery staff create/manage bookings with generated number, customer name/mobile/address, delivery date/type, optional photo, description/instructions. Search/edit by branch/date; pending/dispatched/delivered and history. | Valid booking persists with correct location, schedule and history; authorized status actions reflect actual state; invalid date/input/upload/denial handled. |
| FR-008 M2/M8.5 | Applicable completed POS sale automatically generates/synchronizes delivery booking using authorized customer/invoice details and approved applicability rule. | One eligible sale creates one linked booking, retries do not duplicate, unrelated sale not forced into delivery; visible success/pending/failure of downstream result. |

## HLD ownership and dependencies
| BE-12 | Delivery type and booking records, status/history and source sale link; FR-007/008 | BE-02, BE-06 | Independent manual bookings/delivery dashboard. Later sale owner creates exactly one linked booking. No invoice/finance prerequisite. |
Backend `apps/api/src/modules/delivery`; frontend `apps/web/src/modules/delivery`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-02, BE-06; universal identity/scope foundation as HLD. Independent core: Independent manual bookings/delivery dashboard. Later sale owner creates exactly one linked booking. No invoice/finance prerequisite. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D08 client-configured delivery types; no courier/fleet integration. Independent manual booking before BE-13.

## Actors and acceptance
Delivery Executive; Branch Manager; authorized booking admin. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Delivery dashboard with total/pending/completed/scheduled; booking list/search/date/branch filters; create/edit date/type/customer/address/instructions/photo; detail/history; pending→dispatched→delivered; later POS-linked booking.
Original HLD screen mapping (retain full minimum details):
| Booking | FR-007/008 | BE-12 | Delivery dashboard; booking list; create/edit booking; date/type, customer/address, optional photo/instructions; booking detail/history; pending/dispatched/delivered actions and POS link; Date/branch filters and counts; mobile delivery layout; automatic applicable POS booking |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D08 client-configured delivery types; no courier/fleet integration. Independent manual booking before BE-13.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-007/008/006; direct module prerequisites: BE-02, BE-06. Identity/scope foundation inherited via approved earlier contracts. Manual booking, type configuration, dispatch/delivery and dashboard work with no invoice/finance table. Scheduled is a subset of future pending, completion counts use actual delivered state. Actual sale-linked booking only at BE-13. Prefix acceptance: US-001-QA11; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
