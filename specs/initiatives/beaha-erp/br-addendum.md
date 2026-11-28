# BR addendum — Owner instruction (26 November 2026)

Source: BEAHA ERP Project owner message, 26 November 2026. This is separate from the verbatim agreement in [br.md](br.md).

> Aisensy api use for OTP (login register forgot password etc).
>
> MSG91 should also be supported but default should be AIsensy.

Record as explicit project-owner direction for PRD traceability: AiSensy default; MSG91 supported. The owner has not defined enrollment eligibility or password/recovery semantics; preserve the original words and resolve these in PRD. Do not infer public registration or client approval of a new workflow. No API/architecture choices or implementation approval in this addendum.


## 27 November 2026 — approved finance invoice submission amendment
Source: product owner relayed that the client does not want invoices automatically sent to finance companies. Owner approved the proposed configurable alternative: "Yeah, update everything and I hope that now all questions are resolved". This is the explicit product-owner approved change to original Schedule A 8.9 automatic invoice submission, workflow step 10 and associated recipient terms; preserve original br.md verbatim. No direct client signature or lender acceptance inferred.

- Keep authorized inbound DO retrieval/extraction, cashier review, down-payment calculation, finance billing, invoice PDF, separate receipts and authorized download/print. Inbound verification and approved financial allocation rules remain mandatory for each lender.
- Automatic outgoing invoice email is OPTIONAL, OFF by default for each of the four named lenders; authorized finance configuration administrator alone may enable it with verified recipient and authorized sending configuration. No recipient, send credential, email job, send attempt or retry required for OFF billing; no automatic sending of old OFF invoices when switched ON. No manual email action while OFF. Show Not required / Auto email off, not failure or sent. On enable, use existing bounded post-commit safe-send design; current setting and recipient authorization rechecked immediately before sending; disabling suppresses unsent work and blocks new sends/retries, preserves already acknowledged/unknown history; do not claim cancellation of an in-flight provider request. No sale repost, no ledger or payment effects. Retain downloadable/printable invoice under current permission/location rules for any required external submission by staff.
- Client-confirmed retail and finance calculation facts in initiative.json prd_review.client_configuration_response_20261127: GST-inclusive retail prices, discounts after GST-inclusive value, nearest rupee final retail total; customer DP due = final invoice total minus verified net DO disbursement. No new tax exemption or fee/receipt allocation invented; lawful GST treatment and receipt/finance reconciliation must be verified. Original sample formats and authorization pending for Samsung/HDBFS; actual mailbox/sender and sample-backed verification for each lender. Outgoing recipients and send transport ONLY if enabled; no blanket dependency on optional send.

## 28 November 2026 — Basic Payroll & Salary Management (owner scope amendment)
28 November 2026 owner explicitly requests Basic Payroll & Salary Management inside existing Employee & Attendance Management, new stacked branch from Modules 6–8, implementation and later handoff/merge after base merges. Original agreement Module 7 reopened directly from BEAHA_Software_Development_Deal_Agreement_Final.docx, Schedule A p5: employee/profile/branch/role and selfie attendance, present/absent, geo-fence, working start and basic roster; no payroll/salary/payslip/clock-out text found. Original PRD explicitly excluded payroll. This is an owner-directed scope amendment, not an assertion of omission from signed contract or client written commercial approval. Original br.md unchanged.

Owner requirement, preserved in substance:
- Employee creation/edit: Base Monthly Salary (₹), Salary Deduction Percentage (%), Working Start Time (HH:MM), Allowed Absences per Month (Days); authorized admin configures each employee. All existing fields, roles, permissions and branch assignments remain unchanged.
- Existing selfie attendance adds employee name, assigned branch, attendance date, clock-in, clock-out, selfie, Present/Absent and applicable geo-fence validation. Own history and authorized admin view/manage.
- Automatically calculate monthly employee salaries from attendance and configured deductions. Record employee, branch, month/year, base monthly salary, working/present/absent days, allowed/excess absences, deduction percentage and amount, net payable salary. Formula, weekly holidays, absences, late arrivals must follow client-approved business rules.
- Admin views employee-wise payroll, filters employee/branch/month/year, reviews calculations/deductions, generates monthly payslips, views previous payroll/payslips, uses existing role/permission framework.
- Payslip includes company, employee, assigned branch, payroll month/year, base salary, working/present/absent/allowed/excess days, deductions, net payable and generation date. Employee only views own monthly and previous slips.
- Employee portal sections: Clock In/Out (selfie), History (own attendance), Payslips (own salary slips).
- Reuse existing employee, attendance, branch and RBAC, no duplicate data entry, confidential and accurate. No advanced HRMS, complex salary structures, PF, ESIC, TDS, statutory payroll automation or automated bank salary disbursement. All other existing requirements/workflows unchanged. This scope limitation does not certify legal compliance or waive applicable law.
- No specific formula, calendar/holiday/late policy, retroactive correction authority or client-signed change terms supplied by this message. Preserve as factual approval gates; do not invent defaults or request already supplied unrelated facts.
