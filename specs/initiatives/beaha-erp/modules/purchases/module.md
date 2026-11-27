# BE-08 — Purchase & Supplier Management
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
| FR-027 M8.11 | Create, view and manage eligible purchase entries (edit before completion, after completion use approved corrections); supplier selection and basic supplier details, supplier invoice/date, branch/warehouse, product/qty/purchase rate, serial/barcode/IMEI when applicable, tax/discount/total/payment and history/search/filter. | Completed purchase adds stock exactly once; duplicate/invalid serial, invoice or unauthorized location handled per approved rules; purchase records reconcile. |

## HLD ownership and dependencies
| BE-08 | Supplier master, purchase header/lines, supplier invoice, purchase-side recorded payments; FR-027 | BE-02, BE-05, BE-07 | Complete eligible purchase atomically with stock; purchase history and receipts as agreed. Uses shared pure monetary functions, not BE-13 billing table/config. Purchase-side supplier document and transaction-specific tax inputs belong to BE-08; shared applicable tax classification/rules from BE-05 and location registration facts from BE-02; no duplicate tax-policy, registration or seller invoice authority. |
Backend `apps/api/src/modules/purchases`; frontend `apps/web/src/modules/purchases`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-02, BE-05, BE-07; universal identity/scope foundation as HLD. Independent core: Complete eligible purchase atomically with stock; purchase history and receipts as agreed. Uses shared pure monetary functions, not BE-13 billing table/config. Purchase-side supplier document and transaction-specific tax inputs belong to BE-08; shared applicable tax classification/rules from BE-05 and location registration facts from BE-02; no duplicate tax-policy, registration or seller invoice authority. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D04 tax/registration actual input gates posting; no dependency on BE-13. BE-17 owns return.

## Actors and acceptance
Purchase Operator; authorized accountant/viewer; protected admin. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Supplier minimal directory/details and eligible create/edit; purchase entry and unposted edit, supplier invoice/date/location, products/qty/cost/serial/IMEI/tax/discount/payment; completion review; history/search/filter/detail and applicable recorded payment detail.
Original HLD screen mapping (retain full minimum details):
| Purchase | FR-027 | BE-08 | Purchase entry, supplier lookup/basic details, invoice/date/location, product/qty/cost, serial/barcode/IMEI, tax/discount/total, payment details; history/detail/filter; Completed purchase adds stock; allowed location and cost visibility |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D04 tax/registration actual input gates posting; no dependency on BE-13. BE-17 owns return.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-027/016/021; direct module prerequisites: BE-02, BE-05, BE-07. Identity/scope foundation inherited via approved earlier contracts. Supplier and purchase draft work with local configuration; completion adds stock atomically through BE-07. Use BE-02 registration and BE-05 shared tax facts; never seller series or BE-13 payment data. Missing actual approved purchase tax configuration blocks affected posting. Prefix acceptance: US-001-QA07; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.
