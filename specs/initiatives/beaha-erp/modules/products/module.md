# BE-05 — Product Master, Catalog & Pricing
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
Harness exact 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d, NONPRODUCTION_ENGINEERING; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.

## Original requirement trace
| FR-012 M6 | Authorized brand management; brand/category catalog, product and brand search, product details, selling rates, branch availability; admin controls pricing and authorized rate updates with separate view/edit rights. | Current authorized rate and stock synchronized with POS/inventory; stale price reviewed/revalidated at completion; unauthorized cost/price edit denied. |
| FR-015 M8.1 | Admin product master creates/edits/manages goods/services; name/item code/barcode/HSN; brand/group/category/tags/purchase units; variants/images/MRP; purchase/sale/minimum price; tax/discount, active/inactive and filters. | Valid product searchable in relevant catalog/POS with approved field visibility; cost/minimum/price controlled; inactive item unavailable for new sale as approved, history intact. |
| FR-022 M8.7/§10 | Admin minimum price per product; cashier selling price at or above approved minimum after applicable discounts (item/bill/coupon). | Boundary price accepted, below-minimum rejected regardless of UI/API or permission unless written contract change; meaningful price hint without exposing unauthorized cost. |

## HLD ownership and dependencies
| BE-05 | Product/master/catalog/rates/cost/minimum/MRP, shared tax classification and approved applicable tax policy settings; FR-012/015/022 | BE-01, BE-02 | Central master and authorized pricing/tax configuration independent of stock and sales; availability entry unavailable until actual BE-07 integration. Never show fabricated zero. |
Backend `apps/api/src/modules/products`; frontend `apps/web/src/modules/products`; database owner prefix/migrations and typed public facade per HLD §2.1–2.3. Hard prerequisites: BE-01, BE-02; universal identity/scope foundation as HLD. Independent core: Central master and authorized pricing/tax configuration independent of stock and sales; availability entry unavailable until actual BE-07 integration. Never show fabricated zero. Future integrations remain receiving-owner responsibilities; no direct foreign repository access. D03/D04: lawful tax/MRP and sample billing inputs pending; no tax exemption or external statutory portal. BE-13 enforces post-discount minimum. BE-07 consumes product identity.

## Actors and acceptance
Master Admin; authorized price/catalog administrator; cashier/sales/product viewers; Purchase Operator permitted cost lookup. Role defaults from BRD §5/PRD D02, explicit action grants only, no role-name shortcut. BR-001 scope, BR-003 exact money where applicable, BR-006 audit, BR-007 responsive parity, BR-008 scope; FR-034/035, PRD NFR-01/04–08/10–14/18–23 as applicable. Same actor/actions Desktop Web, Tablet Web, Mobile Web; no native. Human-readable field/action/next-step errors; no UUID, raw SQL, stack, provider secrets or false success. Actual applicable latency/load/recovery targets per approved PRD D07.

## Screen inventory and conditional designs
Brand/group/category/tag/unit masters; product list/search/create/edit/details; goods/services and variants; image upload; price/cost/minimum/MRP and tax/classification/discount fields; visual catalog and product detail; authorized branch availability (later BE-07); inactive/duplicate/stale validation.
Original HLD screen mapping (retain full minimum details):
| Catalog | FR-012 | BE-05 | Brand/category catalog, brand management, product search/detail, branch stock view, restricted rate update; Real-time synchronization with POS/inventory, separate view/edit price |
| Product master | FR-015 | BE-05 | Product list/search, create/edit/details; goods/services, item code/barcode/HSN; brand/group/category/tags/units selectors and applicable master management; variants/images; MRP/purchase/sale/minimum rate; tax/discount/status; Conditional fields and cost/price permission; shared catalog master |
| Minimum price | FR-022 | BE-05/13 | Admin product minimum price field/edit; cashier price/discount UI and post-discount validation; No override below minimum unless contract changed; human-readable denial |
[dld.md](dld.md) and [uiux.md](uiux.md) are draft contracts; [tasks.md](tasks.md) is draft individual QA. No accepted actual screen references yet; no qa-reference lines until actual reviewed bytes. Complete design approvals and verify dependency contracts before task finalization. Draft user stories have stable proposed IDs; no READY or PASS.

## Scoped review checkpoint
Compared approved FR text, HLD primary owner and dependency rows, BRD/HLD UI inventory, PRD D01–D09 and affected transaction rules. Selected proposed schemas/facades/state guards and original vertical acceptance cases. Remaining exact DLD validation, applicable provider/client facts, UI reference creation/render/inspection, individual QA-reference binding and exact approval pending. Continue authorized downstream draft preparation; do not claim module complete. D03/D04: lawful tax/MRP and sample billing inputs pending; no tax exemption or external statutory portal. BE-13 enforces post-discount minimum. BE-07 consumes product identity.


## 27 November — dependency and readiness re-review
HLD §2.1–2.3/§4 and approved PRD FR-012/015/022/021; direct module prerequisites: BE-01, BE-02. Identity/scope foundation inherited via approved earlier contracts. Product master and pricing work without stock/POS. Inventory availability is unavailable until BE-07; actual movement-based identity protection and sale-time minimum/price checks belong to receiving owners. Actual tax policy setup fails closed. Prefix acceptance: US-001-QA09; use isolated disposable PostgreSQL, synthetic data, actual registered API/Web paths and earlier migrations only; run import/DI/migration checks including forbidden private and future owner paths. No independently deployed service. Same-agent second-pass design review, not independent. Actual application tests NOT_RUN (no source); UIUX and exact Planning approval pending; no source or deployment authorization. All original QA IDs preserved.

## BE-05 current-pin design re-review — 27 November 2026
Earlier exact DLD approval retained; no change to approved DLD, PRD or HLD. Reconciled draft story definitions with normative nullable rate, field-level authority, rational unit conversion, cross-identifier ambiguity and private image lifecycle. Three new QA cases US-001-QA10–12 cover missing owner risks; all original 24 retained (27 total). Two deferred original IDs unchanged. UIUX includes explicit 25-target preparation plus common state and receiving-owner dispositions. Draft only: actual new reference bytes, rendered review, final mappings and exact approvals pending; no frontend/source readiness. Current NONPRODUCTION_ENGINEERING adoption is already authorized; earlier BE-01/02 actual contracts remain required. No additional business scope, tax facts or application tests asserted.
