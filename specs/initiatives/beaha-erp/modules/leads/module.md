# BE-18 — Customer Leads & Follow-ups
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
| FR-009 M3 | Sales employee creates, views and manages eligible inquiries (including edit) with name/mobile/alternate contact, inquiry date, product interest, expected purchase timeline and notes; assign employee, schedule follow-up, search/filter branch. Exact states New, In Progress, Follow-Up Scheduled, Converted, Lost. | Scoped record/history and next follow-up visible; authorized assignment/status changes recorded; no unsupported marketing automation or silent conversion to bill. |

## HLD ownership and dependencies
| BE-18 | Inquiry, assignment, follow-up date/status/history; FR-009 | BE-02, BE-03, BE-05 | Leads without POS; customer reference via BE-06 only if an approved inquiry uses existing customer identity (already delivered, not mandatory new customer). No marketing automation. |
Backend `apps/api/src/modules/leads`; frontend `apps/web/src/modules/leads`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-02, BE-03, BE-05; universal identity/scope foundation as HLD. Independent core: Leads without POS; customer reference via BE-06 only if an approved inquiry uses existing customer identity (already delivered, not mandatory new customer). No marketing automation. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D02 scoped roles; five exact contracted states. No campaign automation or reminders beyond follow-up record.

## Actors and acceptance
Sales Executive; scoped Branch Manager. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Lead list/filter/search; create/edit inquiry customer name/mobile/alternate, inquiry date/product/timeline/notes; detail/history; assigned employee; follow-up scheduling; five status choices; no conversion to invoice.
Original HLD screen mapping (retain full minimum details):
| Leads | FR-009 | BE-18 | Lead list, inquiry create/edit, detail, assign employee, schedule follow-up and status update, search/filter; Customer/alternate contact, product, timeline, notes; five contracted statuses |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D02 scoped roles; five exact contracted states. No campaign automation or reminders beyond follow-up record.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-009; direct module prerequisites: BE-02, BE-03, BE-05. Identity/scope foundation inherited via approved earlier contracts. Manual inquiry with no customer record or invoice, employee assignment and follow-up independent of POS/complaints. Optional customer identity link via already earlier BE-06 only if delivered. Converted status has no implicit invoice or stock effect. Prefix acceptance: US-001-QA08; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
