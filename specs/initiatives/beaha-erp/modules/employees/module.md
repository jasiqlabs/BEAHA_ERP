# BE-03 — Employee Management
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
| FR-013 M7 employee | Authorized employee profile creation, viewing and editing, employee account/mobile, branch assignment, active/inactive, roles, custom rules/access; profile created when eligible portal access assigned. | One profile per eligible account/relationship, correct scope, profile status visible; no duplicate identity or inappropriate HR access. |

## HLD ownership and dependencies
| BE-03 | Employee profiles and account linkage; FR-013 | BE-01, BE-02 | Authorized employee directory/profile and account-role/branch linkage; one profile per eligible account. Later owner installs eligible-portal assignment use case and same-tx link with BE-01 facade. No attendance dependency. |
Backend `apps/api/src/modules/employees`; frontend `apps/web/src/modules/employees`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-01, BE-02; universal identity/scope foundation as HLD. Independent core: Authorized employee directory/profile and account-role/branch linkage; one profile per eligible account. Later owner installs eligible-portal assignment use case and same-tx link with BE-01 facade. No attendance dependency. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. HR does not grant roles/locations by default; those actions require explicit identity/location authority. BE-04 owns attendance. D02.

## Actors and acceptance
HR/Attendance Administrator; protected admin; authorized employee. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Employee directory and filters; create/edit/profile; role/account/mobile/branch linkage; employee portal assignment; active/inactive and access history; duplicate/no permission states.
Original HLD screen mapping (retain full minimum details):
| Employees | FR-013 | BE-03 | Employee directory/profile, create/edit, role/branch assignment, active/inactive, employee portal access; Auto-profile on eligible assignment; custom employee roles/rules/access |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. HR does not grant roles/locations by default; those actions require explicit identity/location authority. BE-04 owns attendance. D02.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-013/003; direct module prerequisites: BE-01, BE-02. Identity/scope foundation is inherited only via approved earlier contracts. Create profile for an existing authorized account/branch without attendance or automatic grants. US-002 owns role/user grant composition and atomic profile linkage; only BE-04 adds attendance. Prefix acceptance: US-001-QA08; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
