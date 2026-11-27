# BE-01 local developer handoff — reviewed module candidate

Date: 27 November 2026. Product: BEAHA ERP. Branch: `feature/beaha-erp-development-20261127`.
Source revision: `a8ce7ce33bdc8a8943814b3a3b7f77b16e5b391b`. Reviewed Harness pin: `4d1aeb2de33d28abbd47e15573176c7b88dc3773`.
Disposition: MODULE_CANDIDATE_ASSEMBLY, seven stories authored; owner-delegated expert self-review, not independent acceptance. The handoff does not authorize a merge, deploy, next module, live provider activation or production data.

## Delivered scope

| Story | Candidate scope |
| --- | --- |
| US-001 | Shared workspace, PostgreSQL foundation, protected administrator, platform/error/config, ownership boundaries |
| US-002 | Configurable AiSensy/MSG91 OTP, rate limits, neutral flow, one-use challenge, session issuance and responsive verification |
| US-003 | Server sessions, current rights, profile, appearance, idle and logout reconciliation |
| US-004 | User directory, explicit account create/edit, role selector, audit and operation receipts |
| US-005 | Account status and verified mobile change, session invalidation, assignment revision |
| US-006 | Ordinary roles, delivered permissions, explicit create/copy/edit, grant ceiling and history |
| US-007 | Reviewed affected users, grant/status changes, epoch revocation, scoped projection and unknown-outcome recovery |

## Executed evidence and limitations

- Actual PostgreSQL 17.12 Neon connector: isolated synthetic-only databases; six ordered migration and privilege stages executed, with actual foundation, constraints, rollback, administrator concurrency, OTP schema, duplicate mobile/receipt, stale revision, role catalog and grant constraints checked. No Knex receipts or Node service execution claimed. OTP-consume and role-epoch fixture operations were rejected by connector safety checks; do not bypass. Verify actual application-level transactions locally using approved isolated test tooling.
- Node22 type stripping: 57/57 non-architecture unit tests and 3/3 synthetic AST fixture tests passed. Full-source AST case failed in partial local mirror (auth-service.ts missing there, present in GitHub); rerun complete checkout. Exact approved Node24 build and npm lock/install NOT_RUN. No fabricated lockfile.
- Actual offline React 19.3.0/esbuild/Chromium component checks: 50/50 story checkpoint scenarios, plus 8/8 final same-key recovery regression at desktop 1440, tablet 768, mobile 390 and narrow 320 in light/dark. Synthetic API fetch and in-memory navigation only, no actual HTTP/DB/provider. Images inspected at story checkpoints; integrated UI verification pending. Final review correction retains unresolved request identity only in authenticated browser memory across policy remount; clears on signout/session loss/changed actor or relevant rights loss. Full browser reload clears memory; verify safe reconciliation behavior and do not blindly resubmit.
- 19 API paths, source-derived OpenAPI and generated TS types matched exact contents via deterministic generator logic. Run actual generator check locally.
- Approved task definitions unchanged from approved planning revision, 61 original QA IDs preserved. All 61 original integrated acceptance cases NOT_RUN. No measured load numbers. Resolver/hash recomputation NOT_RUN/HASH_NOT_VERIFIED; full DB guard integration NOT_CHECKED. Independent final review pending.

## Local developer execution (one module, same authorized branch)

1. Read root AGENTS.md, pinned Harness root and applicable development/database/frontend/QA skills; verify branch and reviewed source head, exact approved artifacts and resolver/hash checks. Verify manifests against supported Node24, Nest, Knex, pg, React and TypeScript releases. Resolve any package/version issue transparently, generate real workspace package-lock.json and verify clean npm ci. Do not substitute pilot dependency versions without review. No CI or GitHub Actions.
2. Run `npm run contracts:check`, `npm run build`, `npm run test:backend:unit`. Fix and re-run actual failures; full checkout architecture test must pass. Capture real commands, runtime and outputs. No fake green tests or skip-to-pass.
3. Use fresh isolated local PostgreSQL 17, distinct migration owner, bootstrap operator and least-privilege API role, following SQL and configuration under database/ and apps/api/src/platform/. Run all migrations 001–006 in order, apply corresponding privilege SQL, bootstrap exactly one protected administrator. Keep credentials out of git/logs. Use `npm run db:migrate`, `npm run db:bootstrap` with only their own required credentials, and API with only BEAHA_DATABASE_URL. Verify migration receipts and schema readiness, run `npm run test:backend:pg` and `npm run test:backend:pg:auth` in fresh disposable DBs (test-specific env and safety guards in test source). Review exact test prerequisites before running; never run destructive QA on shared/production DBs. Add missing service integration/race tests with synthetic fixture and restricted roles.
4. Start API and web per package scripts (`npm run start:backend`, `npm run dev:web`) using approved same-origin HTTPS test setup for secure cookies and CSRF. Test provider transport through an isolated test double in test process only; real production adapter remains fail-closed. Do not create public registration, OTP bypass, production mock or unapproved auth path.
5. Execute all 61 original QA IDs in tasks.md: auth challenge/rate/reuse and session expiry/revoke; direct API RBAC, protected root and grant ceiling; rollback on audit failures; duplicate prevention; concurrent lifecycle/grant/status/assignment races; same-key uncertain outcomes; responsive Web UI with real API at approved reference viewports and both themes; load D07 100 sessions and measure real p95/lock/connection/idle behavior. Validate no future-module imports or access, no unauthorized data, no stale navigation, no raw secrets or technical errors. Record exact cases with evidence, fix and regress affected and dependent paths. Complete independent review and release checks according to Harness, not a self-review substituted for independent review.
6. Live AiSensy/MSG91 delivery is deferred to authorized deployment verification per owner direction; test configuration/adapter contracts now, verify actual provider delivery, template/request, verification behavior and security with authorized credentials at deployment. No cross-provider fallback or OTP bypass.
7. Update existing tracker with actual pass/fail/not-run and source gaps, fix on same feature branch. Return complete module evidence and request separate approval to merge. No BE-02 until predecessor acceptance; no unauthorized deployment or CI.

Canonical requirements: [tasks.md](tasks.md), [dld.md](dld.md), [uiux.md](uiux.md), [initiative.json](../../initiative.json). Keep all original QA IDs and approved artifact bytes unchanged. Do not mark SOURCE_COMPLETE, TESTED, NONPROD_PREDECESSOR_ACCEPTED or release readiness until respective evidence gates are satisfied.
