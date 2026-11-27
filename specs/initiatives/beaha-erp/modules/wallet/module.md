# BE-11 — Customer Wallet / Store Credit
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
| FR-026 M8.10 | Internal store-credit wallet linked customer/mobile; admin-controlled credit addition, balance enquiry, credit/debit history, available balance shown in permitted POS, full/partial combined payment; deduct actual utilized amount and link invoice. | Cannot exceed available balance even concurrently; exact debit/history and invoice link; unauthorized credit denied; no external wallet, transfer/cash-out or bank behavior. |

## HLD ownership and dependencies
| BE-11 | Customer wallet balance and immutable credit/debit ledger; FR-026 | BE-06, BE-02 | Authorized credit and balance/history; sale debit later BE-13; eligible refund credit later BE-16. |
Backend `apps/api/src/modules/wallet`; frontend `apps/web/src/modules/wallet`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-06, BE-02; universal identity/scope foundation as HLD. Independent core: Authorized credit and balance/history; sale debit later BE-13; eligible refund credit later BE-16. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D04 internal credit only; no transfer, cash-out or external provider. Actual return credit authority BE-16.

## Actors and acceptance
Protected admin/explicit wallet-credit actor; scoped cashier balance lookup; authorized accountant history. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Customer wallet enquiry/balance; authorized credit add; credit/debit ledger and linked invoice; insufficient balance; future POS wallet full/partial/split use and eligible return credit.
Original HLD screen mapping (retain full minimum details):
| Wallet | FR-026 | BE-11 | Wallet balance/enquiry, restricted credit addition, credit/debit transaction history, linked invoice, POS wallet use/full/partial/split and insufficient balance validation; Internal store credit; separate credit grant; no overdraft |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D04 internal credit only; no transfer, cash-out or external provider. Actual return credit authority BE-16.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-026; direct module prerequisites: BE-06, BE-02. Identity/scope foundation inherited via approved earlier contracts. Manual store-credit addition and authorized balance/history work before POS. Isolated transaction commands prove balance nonnegativity; actual debit and return credit are BE-13/16 receiving regressions, preserving compound original QA. No global running balance in a scoped ledger. Prefix acceptance: US-001-QA09; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
