# BEAHA ERP — Global Branch & Warehouse Selection Improvement

Date: 11 December 2026
Status: DOCUMENTED_PROPOSAL — documentation-only; source implementation and detailed acceptance pending.
Owner direction: simplify branch/warehouse selection safely; explain the approach first, then create a separate feature branch and add this document.
Branch: feature/beaha-global-location-switcher-20261211
Base: b36ba5ad8f0dd7859b1a7ee283045880637c4a8e
Reviewed Harness pin: e39cba886c663b5bd94deee2b2715ccdfc8bb88e (unchanged, NONPRODUCTION_ENGINEERING).
Applicable workflow: pinned Handoff for existing-scope improvement; Planning/DLD/UIUX and exact approval where affected requirements/contracts/references require revision.

## 1. Objective

Make BEAHA as simple as a single-shop ERP for a small business while retaining full multi-branch and multi-warehouse capability when the business expands. Reuse the existing working-location architecture rather than creating a second system. This is one business, not a new multi-company or multi-tenant feature.

A branch can purchase directly from suppliers, receive and maintain stock, sell, bill, and process applicable returns and customer operations. A warehouse is optional and supports permitted purchasing, storage, stock movements and distribution. Do not force creation of a warehouse, a branch–warehouse association or a transfer for a direct branch purchase/sale.

## 2. Current foundation and proposed header

The current source already has a working-location indicator in Workspace.tsx, app-level location state in App.tsx, a separate WorkingLocation.tsx selection screen, automatic fixed selection for single-location users, and backend context validation. Reuse the current location owner, permissions, typed location identity and policy version; inspect the actual route and module contracts before changing them.

Proposed responsive header (illustrative names, not client data):

    BEAHA ERP             [Branch: BEAHA Main Store  v] [Account]
                           Switch working location
                           [Search location...]
                           BRANCHES
                           ✓ BEAHA Main Store
                             Hadapsar Store
                             Kondhwa Store
                           WAREHOUSES
                             Central Warehouse

One combined searchable selector, grouped by Branch and Warehouse; display selected location type and name. One working location at a time, not a mandatory branch/warehouse pair. Use the existing shared accessible searchable-control patterns where compatible. No separate Find button. Desktop popover, responsive tablet/mobile browser treatment, readable names, keyboard/focus/touch support, light/dark/system appearance. The sample is a design proposal, not an accepted high-fidelity reference or actual rendered screenshot.

## 3. Automatic selection

| Configuration | Expected behavior |
| --- | --- |
| Single branch, no warehouse | Auto-select the branch for authorized operational users; no repetitive prompts |
| Only one permitted active branch | Fixed branch label, no switch required |
| Only one permitted active warehouse | Fixed warehouse label; no implied retail permissions |
| Multiple permitted branches | Searchable branch choices |
| Multiple permitted branches/warehouses | One grouped searchable location selector |
| No permitted active location | Helpful access message; block unauthorized operational transactions; preserve authorized administration/self-service |
| Employee with only self-service permissions | No unnecessary operational selector |

Choose or restore a previously selected location only after verifying current user, current policy, active location, and actual authorization. Remember only a minimal user-bound preference, never sensitive records or an authorization decision. Clear or invalidate on logout, actor change, revocation, policy change or invalid location. Do not silently choose a different location when a draft or unknown transaction exists. Single-location behavior refers to actual permitted active locations, not only the number configured in the business.

## 4. Module integration and selector inventory

Review every applicable screen in all 21 approved modules. The following are intended defaults, not permission grants or confirmation that every current screen already supports them. Preserve current approved owner contracts and historical record location.

| Module / functionality | Proposed behavior |
| --- | --- |
| BE01 Identity, users and roles | Keep explicit location-access assignment and authorized administration filters; no inferred permission from selected location |
| BE02 Branches, warehouses, legal registration | Own the context and switcher; retain independent master records, grants, associations and legal setup |
| BE03 Employee management | Retain explicit employee workplace assignment; default eligible scoped operational views only |
| BE04 Attendance and payroll | Apply authorized workplace/employee scope; preserve recorded workplace, attendance controls, payroll privacy and self-service |
| BE05 Product/catalogue | Keep central master semantics; scope location-specific availability/pricing only as approved |
| BE06 Customers | Apply existing central customer identity and authorized visibility rules; do not reassign customers |
| BE07 Inventory, inward/outward, serial/IMEI | Default eligible operational views and entries to selected location; preserve serial and stock owner invariants |
| BE08 Purchases | Default eligible purchase/receiving location; direct branch purchasing without warehouse dependency |
| BE09 Stock transfers | Default source where appropriate; retain explicit source/destination and authorized dispatch/receipt flows |
| BE10 Discounts and coupons | Preserve configured rule applicability and redemption controls; only default approved location-specific filters |
| BE11 Wallet | Preserve authorized branch/customer access and original financial ownership |
| BE12 Delivery | Default applicable branch scope; preserve assignment and dispatch ownership |
| BE13 Sales/POS/billing | Use selected eligible branch and applicable statutory/billing configuration; never warehouse retail posting |
| BE14 Finance DO | Use selected eligible branch; preserve lender/provider controls and original transaction relationships |
| BE15 Estimates | Default eligible branch; preserve existing estimate and conversion ownership |
| BE16 Sales returns | Preserve original invoice ownership, eligibility and authorized return rules |
| BE17 Purchase returns | Preserve original purchase ownership, eligibility and authorized return rules |
| BE18 Leads | Apply eligible branch context without reassigning records |
| BE19 Complaints and warranty | Apply approved location scope and original sale/serial relationships |
| BE20 Basic accounts/manual journals | Default only where the approved account/journal contract is location-scoped; preserve financial ownership and balancing |
| BE21 Reports and dashboard | Default eligible reports to selected location; retain authorized analytical/multi-location filters |

Module IDs are aligned to the current HLD; reconcile exact original task and QA IDs before implementation. Remove only redundant operational location fields after verifying all routes, payloads, permissions, and positive/negative cases. Keep a visible context label if needed for safe operation.

## 5. Explicit location controls that must remain

- User/role location grants, employee workplace assignments, branch and warehouse master management, legal registrations and approved administrative association controls.
- Stock transfer source and destination, distinct eligible active locations, all four approved directions, exact dispatch/receipt and no implicit authority from association. Source may default from header when appropriate, without eliminating existing authorized transfer workflows.
- Original invoice/purchase/estimate/return/document locations and any applicable legal or financial transaction-specific fields.
- Authorized analytical filters for multi-location comparisons and reports.
- Any existing eligible explicit choice necessary to complete a business operation that cannot safely infer its location.

Example transfer: source Central Warehouse (defaulted where eligible); destination selected Hadapsar Store. A context switch never moves stock or reassigns an existing record.

## 6. Safe switching

1. Select a permitted active location in the header.
2. Check unsaved changes, pending transactions and unknown outcomes using existing navigation/draft/recovery guards. Block unresolved changes; warn and obtain confirmation before discarding an unsaved draft.
3. Revalidate selected location against current backend permissions and policy. On failure keep safe state, show human-readable feedback and require a permitted selection; never retain stale unauthorized content.
4. Update shared working-location state atomically.
5. Clear prior scoped data, selections, cursors and cached/private views; reject or cancel obsolete in-flight responses and invalidate scoped queries.
6. Load new location's authorized records with immediate loading feedback. Stay on the same valid module when possible; otherwise guide to a permitted location/route. No full browser reload.
7. Preserve transaction ownership and recovery: no silent draft/cart relocation, re-posting or implicit financial/stock mutation.

Treat context as a UI preference, not an authorization token. Back/forward, deep links, multiple tabs, session refresh, policy revocation and concurrent changes must not expose previous scope or redirect pending writes.

## 7. All-location reporting

All authorized locations is a read-only analytical scope for users with applicable report permissions. It is not a selectable posting location, not a grant, and not an unrestricted company-wide bypass. Retain applicable individual, subset, branch-only and warehouse-only filters. Do not double count shared warehouses or overlapping assignments; use existing owner-defined reporting semantics. Do not change operational working location when applying an analytical filter.

## 8. Performance and security

Use one shared working-location state and reuse authorized choices safely; avoid duplicate context/list calls and unbounded reads. Debounce text search where remote search is necessary; local filtering of already authorized bounded data is appropriate. Preserve privacy suspension, stale-response rejection, meaningful loading/empty/error states and retry. No persistent sensitive cache. Measure actual navigation, switch latency and request counts before/after; do not invent performance results.

Retain backend RBAC and independent branch/warehouse authorization on every relevant read/write/search/report/export/PDF and direct route. Preserve financial precision, GST/non-GST configuration and invoice sequencing, atomic inventory/serial transactions, idempotency, concurrency controls, original ownership, audit history, protected employee/customer data and existing business workflows. No new public authentication or unrelated scope. No new infrastructure, dependency or schema change by default; demonstrate and review any necessary contract/schema change before implementation. Responsive web only; native mobile apps out of scope.

## 9. Implementation sequence

1. Verify latest authenticated branch, AGENTS.md, reviewed exact Harness pin, PRD/HLD and relevant approved references/tasks.
2. Inventory all 21 modules' existing selectors, routes, current context consumers and backend permissions; classify each field as redundant operational, transaction-specific, administrative or analytical.
3. Confirm applicable requirements/contract/reference changes and exact approvals; use existing Handoff for bounded repairs, Planning/DLD/UIUX if material change requires it.
4. Review existing backend context, scope and mutation guards; implement only necessary approved fixes; expert review, fix, re-review.
5. Implement shared header switcher and safe automatic/fixed selection using approved responsive references.
6. Integrate applicable modules incrementally; remove redundant selectors, preserve necessary controls and transaction ownership.
7. Optimize context loading and scoped refresh; inspect actual desktop/tablet/mobile light/dark/system states; fix deviations.
8. Trace original QA cases forward and reverse and perform relevant executable tests; review security, stock, finance and integrated behavior.
9. Record exact revision, actual evidence, findings/fixes, remaining checks and next action in the existing product initiative and affected task/QA records. Independent review and actual integrated QA remain required.

## 10. Acceptance and regression scenarios

| Scenario | Expected outcome |
| --- | --- |
| Single branch, zero warehouses | All authorized retail operations work without warehouse creation or repetitive selection |
| Direct supplier purchase and customer sale in branch | Stock and billing use correct branch; no warehouse dependency |
| Single permitted location among many configured | Auto-select authorized fixed location only |
| Multiple branches | Correct data on each switch; no leakage |
| Warehouse-only user | Authorized stock/purchase/transfer work; no retail posting |
| All four transfer directions | Correct eligible source/destination and exact stock/serial receipt |
| Unauthorized direct API request or forged location | Denied; no data or mutation leakage |
| Switch with unfinished billing/form | Protected draft, explicit discard where safe; no silent relocation |
| Pending/unknown transaction | Switching/submission safeguards preserved; no duplicate posting |
| Revoked/deactivated location | Stale selection/data cleared; no subsequent unauthorized work |
| Slow/out-of-order requests | Only current context response may render |
| Logout, new actor, multi-tab/back/deep link | No previous actor/scope leakage |
| New branch or warehouse added later | Newly authorized choices available without historical record changes |
| All-location reporting | Permission-scoped aggregate, no posting or double counts |
| Responsive and accessibility | Usable header and module states on desktop/tablet/mobile and all themes |
| Existing workflows and performance | Locked build/contracts, unit, actual scoped API/DB/UI tests and measured latency; no regressions |

These supplemental scenarios do not replace original approved QA IDs. No tests, implementation, independent review, migration, merge or deployment are claimed by this document.

## 11. Scope and next action

Documentation-only checkpoint. No application code or existing approval changes. Main remains untouched. No CI/GitHub Actions, deployment, production mutation or unattended execution. Next: on owner-authorized continuation, review exact current code and produce the affected selector/contract inventory and applicable approved visual reference before implementation. Preserve existing canonical tracker and all unresolved acceptance gates.

References: [approved PRD](prd.md), [approved HLD](hld.md), [enterprise UI/UX guide](enterprise-uiux-guide.md), [initiative](initiative.json), product AGENTS.md, current Workspace/App/WorkingLocation source. Existing scope and owner-approved requirements govern any conflict with this proposal.
