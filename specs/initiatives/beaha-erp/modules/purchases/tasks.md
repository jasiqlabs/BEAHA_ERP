# BE-08 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — purchase draft and supplier
Outcome: Valid draft with no stock or payment posting.
Requirements: FR-027, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Create supplier and entry with lines, rates, tax and payment, edit draft. No new scope.
Acceptance: US-001-QA01 | Purchase Operator; authorized accountant/viewer; protected admin; authorized test fixture | Create supplier and entry with lines, rates, tax and payment, edit draft | Valid operation or review with business-readable confirmed state | Valid draft with no stock or payment posting | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Purchase Operator; authorized accountant/viewer; protected admin; invalid or conflicting test fixture | Invalid cost/qty, inactive item, unauthorized location | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Valid draft with no stock or payment posting | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Purchase actor; serialized qty 2 with one serial | Attempt completion | Enter or scan remaining serial | No purchase or stock posting | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Purchase actor; lawful service line | Complete service purchase | Purchase recorded without physical stock | Service classification respected | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Developer; isolated test database and delivered BE-08 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Invalid cost/qty, inactive item, unauthorized location specifically tested.
Dependencies: None.

### US-002 — complete purchase
Outcome: Exactly one posted record + stock addition; all rollback on failure.
Requirements: FR-027, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Complete valid nonserialized and serial purchase. No new scope.
Acceptance: US-002-QA01 | Purchase Operator; authorized accountant/viewer; protected admin; authorized test fixture | Complete valid nonserialized and serial purchase | Valid operation or review with business-readable confirmed state | Exactly one posted record + stock addition; all rollback on failure | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Purchase Operator; authorized accountant/viewer; protected admin; invalid or conflicting test fixture | Concurrent duplicate supplier invoice or serial, missing lawful tax setup | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Exactly one posted record + stock addition; all rollback on failure | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Two requests same supplier invoice/legal scope | Complete concurrently | One saved; duplicate invoice guidance | One completed purchase and stock addition | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Purchase actor; required legal registration missing | Complete | Configure required registration/tax | No posting | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Purchase actor; entered payment exceeds payable | Complete | Payment exceeds total | No inconsistent payment or stock | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Valid purchase; inventory insert rejects duplicate IMEI | Complete | Correct duplicate unit details | Purchase/payment/stock all rollback | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Purchase draft quoted with verified applicable tax policy; policy revision changes before completion | Confirm original quote | Review updated tax/total before posting | No stale policy posting or stock addition | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Concurrent duplicate supplier invoice or serial, missing lawful tax setup specifically tested.
Dependencies: US-001.

### US-003 — purchase history and trace
Outcome: Reconciled stored facts, no duplicate stock or purchase.
Requirements: FR-027, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Find invoice by date/supplier/location; inspect amounts and inventory movement. No new scope.
Acceptance: US-003-QA01 | Purchase Operator; authorized accountant/viewer; protected admin; authorized test fixture | Find invoice by date/supplier/location; inspect amounts and inventory movement | Valid operation or review with business-readable confirmed state | Reconciled stored facts, no duplicate stock or purchase | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Purchase Operator; authorized accountant/viewer; protected admin; invalid or conflicting test fixture | Unauthorized cost/other-branch access or lost response retry | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Reconciled stored facts, no duplicate stock or purchase | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Authorized actor; completed purchase | Attempt edit cost | Use permitted correction/return | Original facts immutable | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | A-only viewer; B purchase link | Open detail | Record unavailable | Scoped cost/document projection | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | Isolated delivered BE-01/02/05/07/08 prefix; BE-13 absent | Start application and complete eligible synthetic approved-config purchase | Purchase usable without POS | No future import/table/series dependency | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unauthorized cost/other-branch access or lost response retry specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
