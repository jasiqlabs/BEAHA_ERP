# BE-01 — Free local OTP login for manual QA

Owner instruction, 27 November 2026: test the application repeatedly without paying for OTP messages; switch to real configured OTP delivery for deployment. Implementation is a separate local-only test launcher, **not a universal fixed OTP or authentication bypass**. The real service generates a fresh six-digit code; the local transport intercepts the actual AiSensy adapter request and delivers the synthetic test code to the interactive developer terminal instead of a paid provider. Actual browser OTP request/verify, account eligibility, expiry, resend, rate limits, protected administrator, session, RBAC and CSRF code remain unchanged. No OTP returned through an additional HTTP endpoint. No provider credentials required. Synthetic accounts only.

## Later integration QA only — one-time developer preparation

For BE-02 initial handoff, use the unit-first commands in the current locations tracker. The following live local OTP walkthrough is reserved for later integration QA. The linked BE-01 handoff is historical; do not use its old branch, pin or initial test sequence for BE-02.

1. Complete Node24 exact dependency installation/build, fresh isolated PostgreSQL17 migration stages for the checked-out candidate (BE-01 only: 001–006; BE-02: 001–010 with privilege scripts 001–007, 009–010; 008 registers actions only), and protected administrator setup per [BE-01 developer handoff](../specs/initiatives/beaha-erp/modules/identity/developer-handoff.md). Use a disposable **local** database with name beginning `beaha_test_manual_`, login role `beaha_app`, no production or client records. Bootstrap one synthetic registered administrator and create other synthetic accounts through the existing authorized UI.
2. Create ignored `apps/api/.env.qa` with these settings. Values below are placeholders, not usable secrets. Keep test keys distinct and stable for the lifetime of the test DB; generate eight independent 32-byte random hex values locally, never reuse production values. Include every synthetic account allowed to receive a local test code in the comma-separated allowlist; restart QA API after changing the allowlist.

```dotenv
NODE_ENV=test
BEAHA_LOCAL_QA=1
BEAHA_DATABASE_URL=postgresql://beaha_app:<local-test-password>@127.0.0.1:5432/beaha_test_manual_demo
BEAHA_PUBLIC_ORIGIN=https://localhost:5173
BEAHA_QA_ALLOWED_MOBILES=+919876543210
OTP_CONFIG_HMAC_KEY=<64-hex-test-value>
OTP_SUBJECT_HMAC_KEY=<64-hex-test-value>
OTP_VERIFIER_HMAC_KEY=<64-hex-test-value>
OTP_REFERENCE_ENCRYPTION_KEY=<64-hex-test-value>
OTP_RATE_HMAC_KEY=<64-hex-test-value>
AUTH_CSRF_HMAC_KEY=<64-hex-test-value>
IDENTITY_CURSOR_HMAC_KEY=<64-hex-test-value>
IDENTITY_OPERATION_HMAC_KEY=<64-hex-test-value>
```

Do not set any AISENSY_*, MSG91_*, OTP_PROVIDER, OTP_PROVIDER_ACTIVATED, OTP_CONFIG_REVISION, privileged DB URLs or trusted proxies in the local QA process; the test launcher supplies only synthetic adapter config internally. The test transport rejects every unrecognized HTTP fetch and non-allowlisted number without forwarding to a live service. The recipient-independent availability check is also intercepted: only the exact AiSensy HEAD endpoint and public status GET return synthetic reachable/operational fixtures; no external network or paid message.

3. Generate/configure a locally trusted development TLS certificate for localhost using your approved local certificate tool. Use absolute paths to the certificate and private key outside git. Create ignored `apps/web/.env.qa`:

```dotenv
NODE_ENV=test
BEAHA_LOCAL_QA=1
BEAHA_QA_TLS_CERT=<absolute-local-certificate-path>
BEAHA_QA_TLS_KEY=<absolute-local-private-key-path>
```

Use trusted local HTTPS rather than weakening the production Secure cookie, origin or CSRF rules. Do not expose either QA server publicly, use a remote DB or forward the port.

## Every manual test session

From repository root, after the verified workspace install:

```sh
npm run build:backend
npm run dev:qa:api
```

In a separate interactive terminal:

```sh
npm run dev:qa:web
```

Open https://localhost:5173. Enter a registered allowlisted synthetic mobile number. Request a code. The API terminal displays the generated six-digit code with the account suffix. Enter that code on the normal verification screen. New requests generate new codes; actual expiry, resend cooldown, attempt limits and role/account restrictions apply. No paid OTP send. The neutral UI may say to check messages; for this local test the terminal is the delivery channel. The terminal is deliberately interactive; do not redirect code output to persistent logs, screenshots, shared chat or CI. Stop the local processes when testing is done.

## Production switching

Use the normal build and `npm run start:backend`, **not** either QA launcher. Do not ship test files or QA environment/certificates. Configure approved real provider credentials and `OTP_PROVIDER=aisensy` (default) or `OTP_PROVIDER=msg91`, exact reviewed provider configuration revision and explicit activation only after authorized provider verification. Production source never imports the test transport; neither provider accepts a master code. The QA test process is restricted to loopback, explicit test mode, disposable DB name, least-privilege app role, HTTPS localhost origin and synthetic allowlist. This is not an internet-accessible staging facility. A shared hosted test environment requires separate approved isolation and security review.

## Actual re-review evidence

- Three local-transport tests passed, including the actual AiSensy adapter using a fresh generated code, exact local delivery and negative production/remote DB/credential/allowlist guards. Actual Node22 test execution with type stripping. No external provider calls or paid messages.
- All 60 available non-architecture unit/policy tests passed on re-run, including strengthened readiness checks for all six migration receipts and tables. The test source and actual runner are not a full application installation or Node24 runtime acceptance.
- 50 fresh responsive component scenarios passed at desktop 1440, tablet 768, mobile 390 and narrow 320 in both themes: login 8, profile/session 8, users 9, lifecycle 8, roles 9, final role status + policy-refresh recovery 8. Older separate role-status fixture timed out on re-run; the newer scenario passed, do not count the timed-out run as PASS. Actual React/esbuild/Chromium source rendered with synthetic API responses. Representative desktop/tablet/mobile renders reopened and reviewed. Full integrated server/browser and all 61 approved QA acceptance cases remain NOT_RUN.
- Full API startup with the QA launcher, HTTPS web dev server, real local PG17 and exact Node24/lockfile build must be run by the developer. No real provider, independent final review, deployment or release acceptance claimed.

### Provider outage handling (QA11)
The existing server-side `OTP_PROVIDER_ACTIVATED=false` control disables new OTP requests independent of account eligibility, without ending existing sessions. For activated providers, the app additionally checks fixed recipient-independent send endpoint reachability (HEAD without credentials or payload) and AiSensy's official API Campaign status JSON (https://status.aisensy.com/index.json; documented public API: https://betterstack.com/docs/uptime/status-pages/subscribing-to-status-updates/subscribing-to-api/). A confirmed campaign downtime/maintenance or independent gateway/connectivity failure produces the existing safe 503 before account/subject lookup, with bounded 2-second deadline and 30-second process-local single-flight cache, no polling worker. A missing/malformed/inconclusive signal does not assert an outage or delivery. MSG91 has no verified public OTP-specific status feed; operator-confirmed outage uses the existing activation control, while independent connection/gateway failures are handled automatically. Individual message responses never change global availability; they remain neutral. Actual provider account/channel validation, probe compatibility in the deployment network and live fault tests remain required before activation; do not treat HEAD response as proof of provider health or delivery. No new provider credentials or routes.
