# BE-04 — Attendance & Roster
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
| FR-014 M7 attendance | Employee captures selfie using device camera or uploads image; automatic actual date/time recording and protected attendance image storage, attendance history, present/absent; applicable geofence/location validation, working start time and basic roster; admin authorized records/selfies by branch. | Clear camera/location permission and validation result; server-confirmed attendance only; authorized image access and date/time, no fabricated present/absent or biometric recognition. |

## HLD ownership and dependencies
| BE-04 | Attendance facts, selfie references, roster and workplace geofence/start settings; FR-014 | BE-03, BE-02 | Own attendance and HR views with protected image access, one per business day; no tracking/biometric recognition. |
Backend `apps/api/src/modules/attendance`; frontend `apps/web/src/modules/attendance`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-03, BE-02; universal identity/scope foundation as HLD. Independent core: Own attendance and HR views with protected image access, one per business day; no tracking/biometric recognition. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D06 privacy/retention and actual camera/GPS/device tests pending before production. No biometric recognition or shift engine.

## Actors and acceptance
Employee; HR/Attendance Administrator. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Own attendance mark: selfie camera/upload, location check, confirmation; own history; admin dashboard/list/date/branch filters; detail/selfie; present/absent; work start, roster and geofence configuration; denied camera/location and failed upload states.
Original HLD screen mapping (retain full minimum details):
| Attendance | FR-014 | BE-04 | Own attendance capture selfie camera/upload, location validation, timestamp/result, history; admin attendance dashboard/list/details with selfie view; present/absent; roster/start-time/geofence configuration; Phone-first capture, camera/location denial, authorized images, branch scope; no new biometric recognition |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D06 privacy/retention and actual camera/GPS/device tests pending before production. No biometric recognition or shift engine.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-014; direct module prerequisites: BE-03, BE-02. Identity/scope foundation inherited via approved earlier contracts. Set up authorized workplace/roster, mark own selfie attendance and inspect actual history without any later reporting or product module. Unconfigured schedule is unknown, not absent; image/location access remains protected. Prefix acceptance: US-001-QA07; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
