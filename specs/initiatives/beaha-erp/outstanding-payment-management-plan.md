# BEAHA ERP — Customer & Supplier Outstanding Payment Management

**Status:** DRAFT_SCOPE_PROPOSAL / NOT_APPROVED_FOR_DEVELOPMENT  
**Date:** 17 December 2026  
**Product:** jasiqlabs/BEAHA_ERP  
**Branch:** `feature/beaha-outstanding-payment-management-20261217`  
**Base main:** `4b745699a48a42849905067f0499ee7c32ef63fa`  
**Authority:** Owner's 17 December instruction to save the preceding implementation plan in a separate feature branch; documentation only. This is not approval of additional client scope, changed finance rules, source development, merge or release.  
**Harness:** authenticated central main and existing recorded scoped pin `d9e705611a1f4127c0d7c0c9fafab2f52b1aacf1`; product AGENTS, pinned central root, PRD and Planning skills consulted. Existing BE-06-specific adoption is not extended to this finance initiative by this document. Confirm scoped adoption and exact approvals before engineering.  
**Canonical relationship:** a change proposal within the existing initiative, not a second PRD, task tracker or approval record. Existing approved BR/BRD/PRD/HLD/QA definitions remain unchanged. After scope confirmation, amend those owning artifacts and existing module tasks/approval records under normal gates.

## 1. Business objective and boundaries

Provide practical customer receivables and supplier payables management in the existing profiles, payment workflows and reports. Keep the 21 business modules, modular monolith, repository, responsive browser-only application, existing authentication and role/location model. No new Parties or accounting module, navigation duplication, parallel ledger, arbitrary balance editor or full accounting engine.

Actors: authorized cashier/collection employee, purchase operator, finance/accounting employee, branch manager, authorized administrator. Actual grants are subject to approval; role titles alone never confer access. The retail business needs to know outstanding amounts, receive or record later payments, view transaction history and reconcile financial records without re-posting sales, purchases or stock.

## 2. Contract and existing scope

Primary source: Software Development Deal Agreement dated 25 November 2026, Schedule A, transcribed in [br.md](br.md); approved changes in [br-addendum.md](br-addendum.md), [prd.md](prd.md), [hld.md](hld.md). Client screenshots of Petpooja show party-wise amount, sales summary, receipts/invoices as debit/credit transactions, date filter, opening and closing balances; these are workflow inspiration, not approval of every feature or evidence of internal architecture. Do not copy protected client screenshots or identifiable data into Git.

| Agreement / PRD | Existing requirement | Proposed delta / authority |
| --- | --- | --- |
| §8.4 Customer Management / BE-06 | Profiles, history, invoice and wallet records | Party-wise financial summary and statement: confirm scope |
| §§8.5, 8.8 / FR-020, FR-023 / BE-13 | Partial and split payments, invoice-linked receipts; PRD outstanding = payable less recorded allocations | Subsequent invoice-linked collection is a reasonable extension, not an explicit contract workflow; confirm rule/approval |
| §8.11 / FR-027 / BE-08 | Supplier details, purchase payment details and history | Later supplier settlement, payable summary and statements: confirm scope |
| §§8.9–8.10 / FR-025–026 / BE-14/11 | Finance DO and store credit | Preserve distinctions; no new lender settlement or wallet expansion |
| §§8.12–8.13 / BE-16/17 | Returns, refunds and credits | Outstanding treatment requires approved settlement rules |
| §9 / FR-031 / BE-21 | Sales, purchase, party-wise and payment-mode reports | Additional outstanding reports and payment history: confirm scope |
| §11 / FR-033 / BE-20 | Basic accounts and manual balanced journal entries only | Retain unchanged; no automatic GL |
| §8.3 | Scope changes need mutual written approval; cost/timeline may change | Obtain confirmation where beyond Schedule A |

PRD D04 excludes an unapproved collections module; D05 preserves distinct actual customer payments and expected lender disbursement. Original requirements and existing legal/operational gates remain binding. No assumption that the supplied agreement copy alone proves both-party execution.

## 3. As-is evidence (source review, not live verification)

| Capability | Source at reviewed main | Status and preservation |
| --- | --- | --- |
| Customer directory/profile | apps/web/src/modules/customers/CustomerManagement.tsx, CustomerActivity.tsx, CustomerDetail.tsx | IMPLEMENTED profile, purchase KPIs, invoice/product/wallet and returns history; extend without removing fields/actions |
| Sales payment at completion | apps/api/src/modules/sales/sales-document-store.ts, sales-checkout-core.ts | IMPLEMENTED initial allocations; preserve immutable sales facts and permissions |
| Sales balance/receipts | apps/api/src/modules/sales/sales-history-store.ts, sales.controller.ts; apps/web/src/modules/sales/SalesRegister.tsx | IMPLEMENTED invoice payable/paid/outstanding and original receipts; subsequent payment command not found in reviewed routes; PARTIAL |
| Purchase payment | apps/api/src/modules/purchases/purchase-completion-service.ts, purchase-draft-read.ts, purchases.controller.ts, purchase-quote-policy.ts; apps/web/src/modules/purchases/PurchaseCompleted.tsx | IMPLEMENTED at completion, paid/payable/outstanding and payment history; subsequent payment command not found in reviewed routes; PARTIAL |
| Reports | apps/api/src/modules/sales/sales-report.ts, purchases/purchase-report.ts, reporting/report-presentation.ts | IMPLEMENTED invoice-level outstanding; grouped party reports show billed amount/count, not consolidated outstanding; PARTIAL |
| Finance DO | sales-history-store.ts, SalesRegister.tsx, report-presentation.ts | IMPLEMENTED expected finance and remaining customer distinction; actual lender settlement not established |
| Party statement and payment reversals | reviewed affected routes and profile/report readers | Proposed; detailed repository/test inventory and runtime confirmation required before final DLD |
| Actual live deployment/data | Not inspected | UNVERIFIED; no production reads/writes or tests for this proposal |

## 4. Customer workspace (BE-06)

### Directory
Keep existing search by name/mobile, address, mobile, status, location filters, add/edit and action menu, pagination and existing visual patterns. Add permission-scoped customer outstanding column, customers with dues, total receivable, collected-this-month (actual external customer collection, not wallet use or expected lender allocation), balance status/range filters and appropriate billed summary. Preserve existing KPIs; don't overcrowd small screens. Clearly label authorized branch scope and as-of date; do not expose central customer financial history across unauthorized locations. Financial totals are unavailable rather than zero when permission/data is missing.

### Profile
Keep existing Overview, Invoices, Purchased Products (serial/IMEI), Wallet, Returns & Warranty and associated functionality. Add Transactions tab, financial summary (total billed/purchases, settled, customer outstanding, invoice count, last purchase, wallet balance) and Receive Payment action. Distinguish gross billed, return-adjusted amount, external collections, wallet allocations, credit adjustments and finance allocations; final labels/formulas require approved DLD. Invoice list supports current Paid/Partially paid/Unpaid and distinct finance status, applicable return/cancellation state, invoice detail and receipt actions. Do not falsely label a return-adjusted invoice as cash-paid.

### Transaction statement
Read-only projection from original sales invoices, receipt allocations and approved return/reversal effects. Show business date/time, type, branch, human-readable voucher/invoice reference, debit, credit, running balance, permitted original record actions, date/search filters, opening and closing balance. Calculate opening balance from prior authorized transactions; no manual opening balance input. Stable event ordering, date-range and pagination rules; search must not silently change the financial running balance. Customer debit increases dues; eligible credits reduce dues. Expose external collections separately from other settlement effects. No arbitrary ledger edits. Approved export only if separately authorized.

### Receive Payment
From customer profile or outstanding invoice, use one BE-13 payment owner command. Choose one eligible invoice in its original authorized location, show current payable, actual prior settlements and customer remaining due. Enter positive amount, approved payment mode (cash/UPI/card; bank transfer subject to approval), meaningful external reference when required, optional remarks. System generates receipt/reference and actor/time/location; never asks for technical IDs. Review resulting remaining balance, submit once, show loading/disabled duplicate state, durable success with view/download/print receipt and updated balance, or actionable validation/conflict/unknown outcome with recovery. Existing checkout payment modes, tax/price rules and initial receipts remain intact.

## 5. Supplier workspace (BE-08)

Preserve supplier directory, identity fields, purchase history, stock receipt and supplier maintenance. Add authorized payable column, summary and filters. Supplier Profile tabs: Overview, Purchase Invoices, Transactions, Purchase Returns. Show total purchase, total settled, outstanding payable, pending invoices and existing details. Transaction rows show purchase invoice (credit/increase payable), supplier payment (debit/reduce payable), approved return/correction effects, location, date, reference and running payable balance. Same opening/closing semantics and authorization as customer statements. Record Payment from profile or completed purchase, select one eligible invoice, amount, approved mode, reference and optional notes. Generate internal payment voucher/record, not a claim of bank transfer or supplier acknowledgement. Preserve original invoice, tax, purchase price, stock/serial history and receipt records. Supplier payment recording is a new scope decision; do not enable before approval.

## 6. Financial design and ownership (proposal; DLD REQUIRED, database impact CRITICAL)

- BE-13 owns customer invoice settlement and receipts; BE-08 owns supplier invoice settlement and payment vouchers. BE-06 consumes purpose-bound authorized financial read projections. BE-21 uses the same owning calculations, not separate balance logic. Preserve HLD owner boundaries; no new circular dependency or direct cross-module writes.
- Preserve original completed sales/purchase document facts, including original recorded paid amount, tax, discount, quantities, numbering, and original invoice/receipt PDF snapshots. Subsequent payment records link to the completed invoice. Do not overwrite checkout allocations or use original paid_minor as a mutable lifetime paid field without explicit reviewed compatibility contract.
- Derive current outstanding from original payable less eligible initial allocations, later allocations and approved return/correction effects. Never clamp unexplained negative values to zero; report inconsistent data for authorized reconciliation. Separate historical-at-issue totals from live settlement projections and current as-of summaries.
- Use existing authoritative financial rows wherever compatible. Extend with append-only settlement/reversal records, appropriate foreign keys, unique business references, constraints and indexes only as necessary after DLD. No duplicate ledger or user-editable balances. Explicit invoice allocation initially; no unallocated advances, automatic FIFO or multi-invoice payment in this scope.
- One transaction for permission/location recheck, invoice lock, latest eligible balance and validation, payment/allocation, receipt/voucher numbering and audit. Use deterministic lock order across payments and returns, idempotency bound to actor/operation/payload, safe unknown-result lookup, conflict recovery and exact integer paise. Reject invalid amounts, currency precision, overpayment, stale state, duplicate or forbidden allocation; preserve valid input.
- Reversal/correction: separately approved restricted action, reason, linked original transaction, immutable historical record, compensating effect, unique/idempotent reversal, no deletion or overwrite. Define allowed financial period, dependencies/refund interaction, provider/evidence rules and limits before activation. No automatic bank refund or chargeback.
- Current payment status derived from approved outstanding and settlement state; finance obligations and return credits distinguished from cash receipts. Zero due does not always mean fully cash-paid.
- Initial state examples (synthetic INR): invoice 30,000 with 20,000 received => 10,000 due; 45,000 invoice, 20,000 initial + 10,000 + 5,000 later => 10,000 due, final 10,000 settles; three invoices 30,000/45,000/15,000 with 20,000/30,000/10,000 allocated => 30,000 combined due; supplier 5,00,000 with 2,00,000 initial + 1,00,000 later => 2,00,000 payable; no inventory movements for any settlement.

## 7. Integration and real-world financial rules

| Owner | Preserve / integrate |
| --- | --- |
| BE-01, BE-02 | Separate view, payment and correction grants; deny by default; independent branch/warehouse permissions; revoke and recheck at write |
| BE-03/04 | Employee/attendance/payroll unchanged; actual authorized actor attribution only |
| BE-05/07/09/10 | Product/price, stock, serial/IMEI, STN and discount/coupon behavior unchanged; no new stock, serial, tax or coupon movement on later payment |
| BE-06/08/13 | Party identity, invoice links, initial and subsequent payment owner contracts |
| BE-11 | Wallet store credit remains separate; actual applied debit settles invoice once, not new external cash; unused credit does not offset dues; no new wallet settlement mode without approval |
| BE-12 | Existing booking/delivery rules unchanged |
| BE-14 | Expected lender amount separate from customer receivable and actual cash; no inference of lender settlement from DO/email; existing provider gates remain |
| BE-15 | Estimates never contribute to outstanding until eligible sale completed |
| BE-16/17 | Approved return and refund/credit handling; avoid double adjustment; reconcile actual receipts and entitlement with later settlements |
| BE-18/19 | Leads and complaint/warranty workflows unchanged; preserve invoice/party/serial links |
| BE-20 | Manual balanced journals unchanged; no automatic posting or arbitrary balance adjustment |
| BE-21 | Report and transaction projections use same authorized authoritative data |

Finance example: 50,000 invoice, 8,000 actual customer payment and 40,000 expected lender allocation => customer due 2,000, expected lender amount 40,000 separately; do not collect 42,000 from customer. A DO is not evidence of received funds. Actual lender settlement remains a separate approval gate.

Wallet example: 20,000 invoice, 5,000 applied store credit + 10,000 UPI => 5,000 due, external cash collection 10,000; wallet debit occurs once.

Return example: 30,000 invoice, 20,000 collected, 5,000 eligible return. If approved return treatment applies 5,000 specifically against debt, remaining due becomes 5,000. If refunded or credited to wallet instead, apply approved entitlement and reconciliation rule; do not apply same value twice. Existing PRD return rules do not authorize automatic outstanding write-off. Until exact return allocation/tax/credit-note/refund and finance rules are approved, block affected new settlement combinations, preserve existing safe behavior. No developer-invented financial rules.

Cross-branch example: shared customer master does not grant access to other branch invoices or financial balances. Only original authorized invoice location may be settled; cross-location collection deferred. Warehouse supplier payment context independent of branch selection. Changing working location does not confer permissions.

## 8. Reports (BE-21)

Add approved customer outstanding, supplier outstanding, outstanding sales/purchase invoices, customer collections and supplier payment history within Reports. Enhance existing Sales/Purchase and Payment Mode reports with clearly labeled current vs original figures and actual transaction dates; customer/supplier grouped reports can expose approved billed/settled/outstanding values. Preserve original report semantics or explicitly version additive fields; no silent historical reinterpretation. Filters: applicable authorized location, party, date, mode, status; distinguish current from historical as-of balances and invoice-date versus payment-date flow filters. Opening, movement and closing must reconcile across pages and filtered period. No invented due dates or overdue classification; invoice age only if approved. Report drilldown and permitted PDF/export access checked at backend. No separate accounting dashboard beyond agreed views.

## 9. Nonfunctional and UI requirements

Premium responsive web following accepted Users/Roles/customer patterns, light/dark/system, accessible labels/focus/keyboard, mobile adaptive cards/tables and payment dialog/page pattern. Preserve entered data on validation; loading, empty, denied, unconfigured, stale, saving, failure, unknown, retry, success and print states. Safe human-readable business errors with actionable next step; no raw IDs, exceptions, SQL, credentials, or fake data in production. Preserve AiSensy default/MSG91 configurable alternative and unchanged auth policies.

Server-side RBAC for every read/write/search/report/PDF; separate sensitive financial grants, no role-name assumptions, protected audit history. Recheck grants/location inside consequential operations. Financial reads are purpose-bound; return only permitted fields. Protected redacted diagnostics and actual audit actor/time/location/operation. Server-side pagination, indexed filtered aggregates, deterministic order, no N+1 or frontend full-history calculation. Reuse existing infrastructure; measure under representative volume/concurrency. Proposed p95: directory/summary/history API <500ms, durable payment <1s, visible confirmation <2s, standard report <2s; targets only, subject to approved D07/load envelope and actual benchmarks. Never weaken integrity to meet speed.

## 10. Migration and compatibility

Additive, ordered, non-destructive migration only after DLD approval. Inventory existing schema, constraints, grants, immutable snapshots, report readers and original tests; allocate migration after actual highest combined prefix. Back up and validate restore in authorized environment; test migration from current historical prefix with representative synthetic rows, then reconcile counts and exact paise totals before/after. Reuse original payment and receipt rows; do not generate duplicate historical transactions to populate statements. Do not silently rewrite old paid amounts, prices, taxes, invoice numbers, receipts or stock. Detect inconsistent history, fail closed or route for authorized reconciliation. No importing Petpooja data or opening balances. Rollback plan must preserve any committed new payments and their audit records; no destructive down migration after financial posting. Verify compatible old readers and deployment sequence; if necessary retain backward-compatible schema with controlled activation. No production data mutation in planning/QA.

## 11. Delivery sequence and gates

1. Confirm scope under agreement §8.3, existing business requirements vs additions; decide explicit invoice allocation, modes/references, financial grants, correction authority, current/as-of balance semantics, return rules, finance exclusions and reporting scope. Revalidate exact main, branch and reviewed Harness adoption.
2. PRD amendment -> exact approval; HLD amendment -> exact approval. Keep all original accepted requirements and immutable QA evidence. Update existing owning module plans, required DLD/UIUX, original tasks with new approved story/QA IDs and exact approvals, not a duplicate tracker. DLD REQUIRED (money, state, permissions, API/data, migration, concurrency); UIUX REQUIRED (new transaction and payment journeys); native N/A.
3. Customer settlement vertical story: backend/DB/typed contract and expert review/fix/re-review, then approved customer/invoice UI, visual inspection/fix/retest, integrated QA. Do not expose a partial financial workflow before real prerequisites.
4. Supplier settlement vertical story with equivalent review/verification and approved voucher semantics.
5. Integrate approved return/wallet/finance behavior and owner projections; validate affected original flows and each new story. Sequence dependency-ready slices; no unapproved finance activation.
6. Extend customer/supplier directories, profile statements, reports and receipt viewing using reviewed owner contracts; approved responsive visuals and actual checks.
7. Locked Node24 dependency install/build/contracts check, backend and web unit suites, real nonproduction Neon PostgreSQL migrations/grants/transaction tests, HTTP/API and responsive browser checks, original and added QA traces, fix and retest, genuine independent review, client UAT, explicit merge and separate deployment approval. No CI/GitHub Actions or unattended work. Confirm current feature branch/main alignment and auto-deploy implications before any later merge. Record actual results in existing initiative/module trackers; no false independent approval or QA PASS.

## 12. Acceptance coverage (draft scenario inventory; not approved story IDs)

| Scenario | Expected result |
| --- | --- |
| Fully paid POS and purchase | Existing flow and receipt behavior unchanged; zero due |
| Split/partial/unpaid where permitted | Accurate initial due; existing policy remains |
| Multiple later receipts | Each allocation/receipt once; precise remaining amount |
| Multiple customer or supplier invoices | Authorized consolidated balance equals eligible invoice sum |
| Select wrong party/invoice/location | Deny without leakage or mutation |
| Supplier subsequent payment | Payable reduced; no stock addition |
| Finance sale | Customer due separate from expected lender disbursement; no fake confirmed funds |
| Wallet applied / unused | Applied debit once; no external cash inflation or auto-offset |
| Sales and purchase returns | Approved eligible debt/credit/refund treatment exactly once; unresolved rule blocked |
| Payment reversal | Authorized compensating effect, history and audit retained; no duplicate reversal |
| Zero/negative/fractional/overpayment | Validation, no financial mutation |
| Double click/retry/replay/conflicting key | One logical result or safe denial |
| Two cashiers and payment/return race | Locking prevents over-settlement and invalid return entitlement |
| Timeout after commit | Recover original result before retry |
| Transaction/receipt/audit failure | Atomic rollback; no partial payment |
| Unauthorized financial role and direct API | Deny all affected reads/writes/print/report |
| Location switch/revoked permission | Current scope enforced; stale request safely denied |
| Historical rows and migration | Original facts retained, no duplicated receipts; reconciled totals |
| Date cutoff, same-time events, pagination/search | Stable ordering, correct opening/running/closing balances |
| Reports and receipt print | Reconcile against authoritative source and display correct historical/current semantics |
| Error/empty/denied/unknown/success states | Clear user messages and recovery; no premature success |
| Desktop/tablet/mobile browser, light/dark | Usable, accessible, approved visual fidelity |
| Existing original QA regression | No changed inventory, auth, prices, tax, wallet, returns, finance, delivery, customer or purchasing behavior outside approved delta |
| Load and concurrent usage | Actual measured p95 against approved workload; correctness maintained |

Each scenario must later be mapped to concrete story acceptance, real UI/API/authorization/DB/consumer outcomes and actual verification evidence. Preserve original IDs; no case promoted to PASS from this proposal.

## 13. Exclusions

Full accounting/double-entry GL, P&L/balance sheet/trial balance, bank reconciliation/gateway capture, advance or unallocated payments, automatic/multi-invoice allocation, credit limits/terms/due dates/overdue aging, automated reminders, cross-branch collection, actual lender settlement automation, imported opening balances, arbitrary balance edits, unapproved exports and native apps. These require separately agreed scope if requested.

## 14. Deliverables and readiness

Customer and supplier directory financial summaries, existing profiles with transaction statements, explicit invoice-linked subsequent payment collection/recording, receipts/vouchers and approved correction flow, outstanding and collection/payment reports, compatible owner projections, migration and audit controls, real integrated QA and independent review. All are proposed deliverables, not completed features.

**Current blocker:** exact scope and finance decisions are not yet approved (especially supplier later payment, party statements/reports, return/debt allocation, reversal, payment modes and permissions). No new branch-specific engineering Harness adoption, formal PRD/HLD/DLD/UIUX or story approvals. No development, migration, deployment, production data access, build, runtime test, benchmark, resolver execution or independent review has occurred for this proposal. This plan records the preceding discussion; self-review only. Next action: owner/client scope confirmation and exact approved PRD amendments; then proceed with gated planning.

## 15. 17 December owner approval and implementation sequence
Owner explicitly approved the bounded proposal and requested planning then implementation. PRD/HLD internal approval recorded. Six owner-module planning amendments, nine new stories and 64 QA cases authored. Original agreement scope and previous QA retained. Exact amendment review and dependency gates remain; first backend work is private arithmetic only. Client written scope/CA verification of debt/return, correction entitlement, actual payment modes and document format still required before related activation/release. No public route or database migration in the first checkpoint.
