# BE-10 — Discounts & Promotions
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
| FR-032 §10 | Item-level, bill-level and role/permission discounts; create, validate and apply promo/coupon codes with discount rules, validity and usage records. | Eligibility, validity and applicable usage enforced at checkout including concurrent usage; discounts never violate minimum price; readable invalid/expired/limit feedback; exact stacking and limits approved in PRD decision. |

## HLD ownership and dependencies
| BE-10 | Discount/coupon definitions and usage; FR-032 | BE-01, BE-02, BE-05 | Configure and validate actual rules; consumption only when BE-13 posts. No synthetic redemption. |
Backend `apps/api/src/modules/discounts`; frontend `apps/web/src/modules/discounts`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-01, BE-02, BE-05; universal identity/scope foundation as HLD. Independent core: Configure and validate actual rules; consumption only when BE-13 posts. No synthetic redemption. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D04 stacking/minimum price; actual promotion values configured by authorized admin, no promotion engine or fake consumption.

## Actors and acceptance
Protected admin/explicit discount administrator; eligible cashier later. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Discount configuration/list/create/edit/detail; item/bill/role eligibility; promo/coupon code rules, validity/usage; read-only usage history; invalid/expired/limit/minimum price feedback during later POS.
Original HLD screen mapping (retain full minimum details):
| Discounts | FR-032 | BE-10 | Discount configuration/list/detail/edit, item/bill/role rules, coupon create/validate/apply/validity/usage records, POS invalid/expired/minimum-price feedback; Minimum price remains invariant after all applicable discounts |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D04 stacking/minimum price; actual promotion values configured by authorized admin, no promotion engine or fake consumption.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-032/022; direct module prerequisites: BE-01, BE-02, BE-05. Identity/scope foundation inherited via approved earlier contracts. Item and bill rule definitions with role eligibility, coupon configuration, isolated quote checks and genuine empty usage history work before checkout. Actual coupon consumption and minimum-price cashier tests belong to BE-13; no fabricated sale data. Prefix acceptance: US-001-QA07; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
