# Protected tax configuration workflow

## Administrator
1. Verify the actual legal registration and its link to the receiving branch or warehouse.
2. In Tax settings, create or edit a draft with the legally approved classification, effective period and rates. Retail GST price basis is inclusive. Select lawful non-GST only when its legal basis has been verified.
3. Assign the tax class to each applicable SKU in Selling prices. A saved draft or assignment is not activation.
4. Open the class and select Prepare tax review packet. Choose the proposed retail strategy (for an inactive class) and, if required, the receiving location, supplier state, place of supply, purchase basis, rounding and effective dates. For an active class, prepare a purchase rule only. Download the packet privately. It deliberately lacks database target and evidence/approval references and cannot be applied unchanged.

## Protected operator
Only an independently authorized operator with the existing protected migration role may provision an approved manifest. The ordinary application and its administrator roles cannot do this. Obtain documented accountant/legal review of actual rates, classification, applicability, invoice facts, discount treatment and rounding; record the approved reference and SHA-256 of reviewed evidence. Do not treat example amounts or a UI selection as legal approval. Confirm the exact database target and current revisions. If an active rule exists, identify its exact current ID in expectedRuleId; never guess it. For a new rule, expectedRuleId is null. Use the operator's secure evidence and change-control process; never store credentials or reviewed private documents in Git.

On an authorized isolated database with the existing migrations and privileges applied, use the locked Node 24 environment and run the backend build and focused tests. Supply only the existing BEAHA_MIGRATION_DATABASE_URL securely in the process environment, without application or operator database variables. From repository root:

```sh
npm run build:backend
npm run db:tax:provision --workspace @beaha/api -- --preview < /secure/reviewed.json
```

A new valid preview returns PREVIEW_ROLLED_BACK and the exact manifest SHA-256. Review the result and the exact file with the authorized approver. Only after explicit authorization to mutate that specific database, apply the identical reviewed bytes:

```sh
npm run db:tax:provision --workspace @beaha/api -- --apply=<reviewed_sha256> < /secure/reviewed.json
```

Replace the placeholder with the approved digest. APPLIED confirms the transaction; ALREADY_APPLIED resolves a replay with the same request and exact bytes. On an uncertain result, check the protected audit receipt or retry identical approved bytes, not a new request ID. Stale scope or policy versions require a new review. Never bypass guards or make direct ad hoc updates. The command supports first activation and scoped purchase-rule creation/replacement; replacing or retiring an already active shared retail policy remains the separately reviewed protected procedure. Sales invoice-series and other existing legal gates remain unchanged.

## Resume purchase testing
Refresh the authorized session and tax settings. Return to the existing saved purchase draft, review supplier GSTIN, place of supply and invoice date against the refreshed legal options, then save and review current totals. Confirm completion only after the verified quote reconciles to the invoice. Check stock, serials, movement source, payment allocations, immutable historical amounts and replay behavior exactly once. A blocked draft remains intact and posts no stock/payment.

## Verification boundary
Source-candidate implementation only. No live tax policy, registration, purchase, payment or inventory was changed by this work. Before merge/deployment, run locked build/contract checks, full backend and frontend suites, independent critical database/security review, actual isolated PostgreSQL preview/commit/rollback/replay/concurrent scope tests, and desktop/tablet/mobile visual and interaction tests. Preserve the existing protected roles and statutory acceptance gates.
