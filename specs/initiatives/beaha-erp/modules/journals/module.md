# BE-20 — Basic Accounts & Manual Journals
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
| FR-033 §11 | Authorized manual accounting journal entries with debit/credit lines, narration, reference date and branch/account tags for adjustments, expenses, reversals and reconciliation; basic account management. | Total debit equals total credit before posting, no duplicate journal, correct scope/reference/history; no automatic full general ledger/tax filing invented. |

## HLD ownership and dependencies
| BE-20 | Basic accounts and balanced manual journal records; FR-033 | BE-02, BE-01 | Scoped journal and manual corrections; no automatic GL entry or finance-ledger dependency. |
Backend `apps/api/src/modules/journals`; frontend `apps/web/src/modules/journals`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-02, BE-01; universal identity/scope foundation as HLD. Independent core: Scoped journal and manual corrections; no automatic GL entry or finance-ledger dependency. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D04 basic manual journals only, no general ledger/tax filing.

## Actors and acceptance
Accountant/Finance Executive with explicit journal actions; protected admin; scoped viewer. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Basic account directory/create/edit/detail; manual journal list/search/date/branch; new journal debit/credit lines, narration/date/account tags, balance/difference; confirm/post/detail/history; balanced reversal/correction via approved manual entry.
Original HLD screen mapping (retain full minimum details):
| Manual journals | FR-033 | BE-20 | Basic accounts directory/manage; journal entry list/create/detail, debit/credit lines, narration/date/branch/account tags, balance/difference, validation and record; Manual adjustments/expenses/reversals/reconciliations only; total debits=credits; no full accounting suite |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D04 basic manual journals only, no general ledger/tax filing.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-033; direct module prerequisites: BE-02, BE-01. Identity/scope foundation inherited via approved earlier contracts. Manual basic accounts, drafts, balanced posting and linked manual corrections depend only on identity/location. No sales/finance/purchase GL integration or reporting service required. Prefix acceptance: US-001-QA09; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and undeclared owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
