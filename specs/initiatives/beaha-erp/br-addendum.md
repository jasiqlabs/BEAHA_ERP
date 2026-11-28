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

## 28 November 2026 — provenance of recovered original payroll requirement
Owner clarification, 28 November 2026: “This was the actually this was original client requirement but somehow we had missed giving it to into the BR. So let's update the existing and make it like real requirement from day one”. Basic Payroll & Salary Management is recovered original client scope from day one, not a new feature/change request. The owner confirms the omission; the reopened written agreement does not itself contain payroll/salary/payslip/clock-out wording. Preserve original agreement transcription and original file; no revised signature or commercial terms inferred.

The full recovered requirement is now normative in [br.md](br.md#schedule-a-module-7--employee--attendance-management-recovered-original-requirement). This is a baseline correction, not a new commercial change request. Exact client calculation/calendar rules remain pending.
