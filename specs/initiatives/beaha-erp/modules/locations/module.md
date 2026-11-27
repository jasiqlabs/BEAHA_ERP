# BE-02 — Branch & Warehouse Management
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
| FR-002 M1 BR-L01 | Authorized administrator manages multiple retail branch and warehouse names, details and applicable status. Central records and authorized branches/warehouses accessible by assigned scope. | Each location individually identifiable; permitted list/detail/edit only; unavailable locations cannot silently receive new transactions; historical attribution retained. |
| FR-005 M1 BR-L02–06 | Explicit one/multiple branches and one/multiple warehouses; authorized all-location access separate from protected root. Select active authorized working location; fixed location read-only, all-location reporting not ambiguous posting context. Shared master lookup minimal and permission-safe. | A-only, A+B, warehouse-only, non-root all-scope and denied actors see correct lists/counts/options/reports/PDF and writes; switching/revocation clears stale data, no silent reassignment of open transaction. |

## HLD ownership and dependencies
| BE-02 | Branch/warehouse master and user-location assignments, operational context, applicable organization/location registration facts used by billing and purchase; FR-002/005 | BE-01 | Manage independent actual locations/grants; no implicit relation. Own shared legal registration facts for the location; invoice rules are not duplicated here. Resolve scope through real BE-02 facade; BE-01 not dependent on future storage. Deactivation protects unresolved obligations via delivered owner checks registered by later modules; default deny when status cannot be safely determined. |
Backend `apps/api/src/modules/locations`; frontend `apps/web/src/modules/locations`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-01; universal identity/scope foundation as HLD. Independent core: Manage independent actual locations/grants; no implicit relation. Own shared legal registration facts for the location; invoice rules are not duplicated here. Resolve scope through real BE-02 facade; BE-01 not dependent on future storage. Deactivation protects unresolved obligations via delivered owner checks registered by later modules; default deny when status cannot be safely determined. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. Default root all-location; non-root selected current locations only, no automatic future location access; no fake registration values. D02/D04. BE-02 receiving integration on BE-01 user editor; later owners provide obligation checks.

## Actors and acceptance
Master Admin; explicitly delegated location administrator; scoped staff. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Location directory (branch and warehouse); location create/edit/detail; registration facts; user location assignment; active working-location selector; all-authorized report selector; deactivation confirmation; scope denied/stale.
Original HLD screen mapping (retain full minimum details):
| Branches / warehouses | FR-002/005 | BE-02 | Branch directory, create/edit/details; warehouse directory, create/edit/details; current location selector; authorized location assignment in user editor; Separate location permissions, fixed location read-only, all-scope reporting |
| Accounts and roles | FR-003/004/005 | BE-01/02 | User list/create/edit/details, activation/deactivation; role list/create/edit/details, empty/copy role, permission matrix, assigned users, scope selector, grant review/save, access denied; Protected admin safety; default roles editable, specific view/edit/action/portal/locations |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. Default root all-location; non-root selected current locations only, no automatic future location access; no fake registration values. D02/D04. BE-02 receiving integration on BE-01 user editor; later owners provide obligation checks.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-002/005/003; direct module prerequisites: BE-01. Identity/scope foundation is inherited only via approved earlier contracts. Location directory and grants run on identity only. No registered future obligation contributor is not an error; a delivered applicable contributor that cannot prove safety denies deactivation. Actual STN, report and POS tests remain with their receiving owners. Prefix acceptance: US-001-QA08; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
