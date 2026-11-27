# BE-01 — Approved vertical stories and individual QA
Version 1.0 | FINAL_REVIEWED | 27 November 2026
[Module](module.md) / [DLD](dld.md) / [UIUX](uiux.md) / [PRD](../../prd.md) / [HLD](../../hld.md).
Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d NONPRODUCTION_ENGINEERING. Exact design and task acceptance recorded in approvals.json; all original IDs retained. Provider configuration and actual live verification remain affected gates. Responsive Web only; all QA NOT_RUN. Current original QA-to-reference bindings in module.md and accepted reference set in uiux.md. Synthetic fixtures only.
## Approved task definitions

### US-001 — Initialize the shared foundation and first protected administrator
Outcome: The authorized operator can initialize a clean installation and provision the protected administrator without any future module. Protected sign-in and shell access are later same-module stories.
Requirements: FR-001/003/004/034/035, D01/02, HLD §2/4/5, NFR-08/10/12/13/14/20.
Scope: Once-only root workspace and HLD repository paths, API, PostgreSQL migrations, Knex, identity owner/public contracts, seed 12 templates and delivered actions, private configuration, typed errors/audit/diagnostics, secure one-time operator bootstrap → shared Web shell technical scaffolding only (no authenticated UI claims until US-003) → original QA trace. No future module schema, dashboard data or native app.
Acceptance: US-001-QA01 | authorized operator, fresh isolated PostgreSQL | run approved migration and setup, then inspect role registry | no browser action, successful setup result without exposing credentials | tables/constraints and exactly 12 templates, one protected active administrator, only BE-01 delivered actions | BACKEND_ONLY (operator and DB)
US-001-QA02 | authorized operator, setup completed | rerun initial setup | no browser action, setup already completed message | no second protected account, no overwritten role/user or duplicate seed | BACKEND_ONLY (operator)
US-001-QA03 | authorized developer, isolated bootstrap | attempt forbidden reverse/future module import and boot prefix | no user UI | allowed dependency passes, forbidden import detected, actual BE-01 boots with only own migrations | BACKEND_ONLY (architecture)
Verification: Trace QA01–03 to bootstrap, schema, seed, guards and architecture contracts; execute isolated PG constraints and prefix boot; no future-owner imports, security review. Actual protected shell and account-write fault assertions belong to US-003/004 after authentication and account functionality delivered. NOT_RUN.
Dependencies: None.

### US-002 — Sign in using a registered mobile number and verification code
Outcome: Authorized active staff sign in through the selected server-side provider, with bounded and safe recovery from invalid/expired codes and provider failures.
Requirements: FR-001, D01, NFR-09/10/14/17, ERR-01–04, HLD §5/7.
Scope: OTP provider adapter, challenge and rate windows, trusted origin and typed auth endpoints → I01/I02/I13 login, verification, resend/change mobile and minimal I03 authorized landing/session validation (no future modules or undelivered same-module user/role routes; H1/H2 layout per approved adaptation) → real provider contract tests and original QA. AiSensy default; MSG91 configurable alternative, no browser provider selection. No public signup/password reset.
Acceptance: US-002-QA01 | active authorized test account, AiSensy configured with approved campaign | enter registered number, receive actual code, verify | signed in with permitted home | locally bound HMAC code consumed once, secure session issued, no secrets logged | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | active authorized test account, MSG91 configured and independently verified compatible widget/API | enter mobile, receive actual code, verify | same sign-in journey and allowed home | verified request-specific provider proof matches mobile and local challenge, secure session issued | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | staff on login | enter malformed number | field-specific number guidance, no request accepted | validated rejection, no provider request | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | unknown or inactive number, or inactive role; ordinary public caller | request code and attempt sign in | neutral response and generic invalid verification, no account existence hint | no provider send for shadow, no session or user creation; rate budgets apply | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | staff with valid challenge | enter wrong code five times, then correct old code | invalid/expired guidance and fresh code option only when allowed | attempts atomic, challenge invalidated, no session on old code | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | staff requested code <60s ago | select resend repeatedly | wait timer, no fabricated send | cooldown enforced server-side, no duplicate provider call | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | staff after cooldown | resend then try previous code/reference | old code not accepted, fresh code permitted | replacement invalidates previous challenge; late old send cannot revive | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | staff with challenge older than five minutes | enter code | expiry message, resend/restart path | no session; server expiry enforced | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | same valid code submitted concurrently on two requests | verify from both | one confirmed sign-in at most; second pending or invalid, no duplicate confirmation | one consumed challenge, one session issuance; no duplicate remote verify claim | Desktop Web, Tablet Web, Mobile Web
US-002-QA10 | valid flow then provider configuration switched or mobile changed | verify previous code | invalid/expired, restart sign-in | old config/security version cannot issue session | Desktop Web, Tablet Web, Mobile Web
US-002-QA11 | provider disabled or global outage | request code | sign-in temporarily unavailable, clear next step | no bypass, no invented delivery, existing valid session unaffected | Desktop Web, Tablet Web, Mobile Web
US-002-QA12 | provider send/verification outcome ambiguous | simulate timeout | neutral pending/unconfirmed guidance and safe restart; no fake sign-in | no blind duplicate call, no session without proof; bounded timeout | Desktop Web, Tablet Web, Mobile Web
US-002-QA13 | malicious caller, admission rate exceeded | repeat requests using normalized equivalent numbers and source | wait guidance without account enumeration | atomic source/subject/global budgets, bounded provider calls | Desktop Web, Tablet Web, Mobile Web
US-002-QA14 | unauthorized cross-origin request or forged flow | submit verification directly | no successful sign-in | origin/flow checks, no token, no PII leaked | BACKEND_ONLY (direct API abuse)
Verification: Actual provider docs and authorized accounts, verify both real paths without exposing OTP/keys; real concurrent challenge tests against PG, mock fault only as labeled fault evidence, no mocked provider PASS. Actual I01/I02/13 rendered states and response copy. Provider-specific setup/activation pending; NOT_RUN.
Dependencies: US-001.

### US-003 — Maintain a secure session, own profile and appearance
Outcome: Signed-in staff use the authorized shell, view their own profile, change appearance and sign out safely.
Requirements: FR-001/034/035, D01/D02, NFR-07–10/14/19/21.
Scope: Session store and server guards, logout/expiry, permission-safe navigation and shared Web cache handling → I03/I04/I13 desktop/tablet/phone shell, Light/Dark/System, own profile and sign out → QA.
Acceptance: US-003-QA01 | valid active staff session | open home and profile | actual name/own mobile/role, only allowed menu; no unrelated record | server resolves current session and grants; private response no-store | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | active session | switch Light, Dark and System; reload | appearance follows choice, same permitted controls | only non-sensitive preference persisted, no session/PII in local storage | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | active user idle for 30 minutes or absolute session reaches 8 hours | attempt protected action | sign-in again prompt, no stale private screen | expired session denied; passive activity cannot revive | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | active session | sign out, then Back/reload and direct protected request | logged-out view, cleared sensitive cached data | cookie cleared and server session revoked; subsequent request denied | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | active user with role access then rights removed | perform next action | menu/action removed or safe denied, stale data cleared | current policy checked, no write after revocation commits | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | active session, logout network timeout | sign out | local private UI cleared, status unconfirmed until safe reconciliation | no false confirmed server revoke; no secret exposed | Desktop Web, Tablet Web, Mobile Web
US-003-QA07 | administrator with valid session; later modules entirely absent | open home | only authorized current home/profile and any actually delivered user/role navigation, no false dashboard counts or unavailable routes | valid session and actual delivered actions, no missing-table/registration or unavailable-route error | Desktop Web, Tablet Web, Mobile Web
US-003-QA08 | ordinary active user with no delivered operational rights | open home and direct unavailable operational route | no assigned operational access; contact administrator, no fake branch | scope-required request denied by server; no future tables/imports | Desktop Web, Tablet Web, Mobile Web
US-003-QA09 | malicious cross-site authenticated mutation | send forged request without CSRF/origin | denied response | no mutation, session tokens not exposed | BACKEND_ONLY (direct security test)
Verification: Actual cookie, expiry, cross-site and authorization tests; same actor responsive theme and keyboard/focus inspection I03/04/13; real UI/API/cache review. NOT_RUN.
Dependencies: US-002.

### US-004 — Find, create and edit ordinary user accounts
Outcome: Authorized admin can maintain ordinary accounts with unique mobile and eligible role, while other staff cannot access them without permission.
Requirements: FR-003/004, BR-R01–04, D01/02, NFR-08/10/12/14.
Scope: User directory/detail, safe role options, exact create/edit DTO, normalized uniqueness, role grant ceiling, idempotent save and audit → I05/I06/I07/I13 list/search/filter/create/detail/edit; register Users navigation only once its actual route and current permission are available → QA.
Acceptance: US-004-QA01 | protected admin, synthetic users and roles | search by name/mobile and filter role/status | matching permitted records, meaningful names/status, accurate empty/no results | scoped bounded query and no unrelated fields | Desktop Web, Tablet Web, Mobile Web
US-004-QA02 | admin, eligible ordinary active role | create user with name and valid unused mobile | user shown in directory with selected role/status | unique account and assignment audit, no future profile/location row | Desktop Web, Tablet Web, Mobile Web
US-004-QA03 | admin, existing account | enter same mobile in alternate approved formatting | specific duplicate guidance and retained valid fields | unique DB constraint, no duplicate user | Desktop Web, Tablet Web, Mobile Web
US-004-QA04 | admin, inactive role or unauthorized protected role | choose/forge disallowed role | unavailable option or safe rejection | no unauthorized assignment, no extra rights | Desktop Web, Tablet Web, Mobile Web
US-004-QA05 | view-only or ordinary actor without create/edit | open directory or direct edit | permitted read only or denied, no unauthorized action | create/edit direct API denied | Desktop Web, Tablet Web, Mobile Web
US-004-QA06 | two authorized edits of same user version | save first then stale second | refresh/review guidance, second not silently applied | version check, first change preserved, no duplicate audit | Desktop Web, Tablet Web, Mobile Web
US-004-QA07 | admin, user create or edit response lost | check status and retry same logical submit | saved result if confirmed, otherwise accurate uncertainty | same idempotency key returns original outcome; no duplicate user/change | Desktop Web, Tablet Web, Mobile Web
US-004-QA08 | delegated user admin with limited grant ceiling | attempt to assign higher rights or self-escalate | safe denied guidance | no overgrant, no protected role mutation | Desktop Web, Tablet Web, Mobile Web
US-004-QA09 | authorized admin, existing account | open detail/history after edit | readable actor/time/change and current status, no technical IDs | entity-scoped audit projection, masked sensitive values | Desktop Web, Tablet Web, Mobile Web
US-004-QA10 | authorized admin performing a valid account mutation with injected audit failure | save account | clear failure with safe next action, no success claim | transaction rolls back; no partial mutation, protected redacted diagnostic | Desktop Web, Tablet Web, Mobile Web
Verification: Actual DB uniqueness/versions/idempotency and scoped API tests; actual list/detail/form/validation/unknown states I05–07/13 all viewports; no fake location/employee. NOT_RUN.
Dependencies: US-001, US-003.

### US-005 — Activate, deactivate and safely change user mobile or role
Outcome: Authorized account lifecycle changes take effect securely and cannot remove protected administrator safety.
Requirements: FR-001/003/004, D01/02, NFR-05/06/08/09/12/14.
Scope: Distinct account status and role assignment commands, protected invariant, identity-verified mobile update, session revoke/epoch and audit → I06–08/13 confirmation and safe error/recovery → QA.
Acceptance: US-005-QA01 | admin, active ordinary user with session | deactivate with confirmation | affected user shown inactive, their next request denied | status + revocation + audit commit atomically | Desktop Web, Tablet Web, Mobile Web
US-005-QA02 | admin, inactive ordinary account with eligible role | activate | active account, fresh OTP sign-in required | no prior session revival; audit | Desktop Web, Tablet Web, Mobile Web
US-005-QA03 | admin, verified identity outside app | change ordinary mobile with confirmation | new mobile saved, user advised fresh sign-in | old challenge/session invalidated, unique new mobile, audit masked | Desktop Web, Tablet Web, Mobile Web
US-005-QA04 | admin without identity-check confirmation | try mobile change | explicit verification required, no false success | rejects update, unchanged security version | Desktop Web, Tablet Web, Mobile Web
US-005-QA05 | protected Master Admin; last valid root | attempt deactivate/change protected role via UI or forged API | protected administrator message | invariant retained, no account/role removal | Desktop Web, Tablet Web, Mobile Web
US-005-QA06 | user signed in, concurrent role/mobile revocation and protected mutation | perform action while admin changes access | confirmed earlier action only if committed before revocation; later request denied | lock order/version and scope guard linearize commit, no post-revocation mutation | Desktop Web, Tablet Web, Mobile Web
US-005-QA07 | admin, status change response lost | check current operation result | truthful status and safe same-key retry | no duplicate audit or activation/deactivation effects | Desktop Web, Tablet Web, Mobile Web
Verification: Actual PG concurrency and root constraint, session/OTP revoke, stale and unknown outcome; UI confirm/cancel and profile states. Critical delegated expert DB source review and actual isolated DB execution required under scoped nonproduction policy; formal independent release review later. NOT_RUN.
Dependencies: US-004.

### US-006 — Create and maintain editable ordinary roles
Outcome: Authorized administrator can manage role templates and custom roles using explicit delivered permissions rather than role-name shortcuts.
Requirements: FR-004, BR-R01–04, D02, NFR-08/10/12/14, FR-034 (shared).
Scope: Role directory/detail, current delivered action registry, empty and copy create, description/name, per-action permissions, counts and history, protected role invariant, audit → I09–11/I13; register Roles navigation only once its actual route and current permission are available → QA.
Acceptance: US-006-QA01 | protected admin, clean role catalog | open roles | 12 templates including protected Master Admin, ordinary templates editable, real delivered counts | correct seeded roles; no future action called or falsely registered | Desktop Web, Tablet Web, Mobile Web
US-006-QA02 | admin | create role from empty and select only view users | meaningful permission count and new ordinary role | explicit one delivered grant, no implicit edit/create, audited | Desktop Web, Tablet Web, Mobile Web
US-006-QA03 | admin, ordinary role with current grant set | copy and adjust name/permissions | copied selection shown for review, original unchanged | distinct role snapshot; no protected or future rights copied | Desktop Web, Tablet Web, Mobile Web
US-006-QA04 | admin, existing ordinary default | rename and change description/permissions | revised role shown with assignment summary | stable role identity; actual updates audited; no name-based permission change | Desktop Web, Tablet Web, Mobile Web
US-006-QA05 | admin | create duplicate normalized role name | specific role-name error | unique constraint, no duplicate role | Desktop Web, Tablet Web, Mobile Web
US-006-QA06 | authorized viewer, protected role | open protected detail and try edit/copy | read-only protected indicator, no edit/copy action | server rejects protected mutation/copy | Desktop Web, Tablet Web, Mobile Web
US-006-QA07 | delegated actor | submit permission outside ceiling or future action key | denied or invalid selection message | no unauthorized/future action grant; audit only successful change | Desktop Web, Tablet Web, Mobile Web
US-006-QA08 | user assigned view-only identity role (organization-level, no future scope required) | try edit/create via direct API | allowed view only, edit denied | distinct action guard prevents mutation | Desktop Web, Tablet Web, Mobile Web
US-006-QA09 | authorized role editor with stale version | save after another edit | refresh/review conflict; valid fields preserved | stale update rejected, no overwrite or extra audit | Desktop Web, Tablet Web, Mobile Web
Verification: Actual seeded registry and role constraints, grant ceiling, negative API and version tests; visual role list/detail/copy/editor on I09–11/13. Initial BE-01 view-only test uses identity feature only; later location-specific tests transferred by original requirement to BE-02 receiving owner. NOT_RUN.
Dependencies: US-004.

### US-007 — Review permission changes and revoke role access safely
Outcome: An authorized administrator can review affected users, change permissions and role status with immediate current-access enforcement.
Requirements: FR-004, D02, BR-R04, NFR-05/06/07/08/12/14.
Scope: Role assignment projection, current role policy version and assignment revision, status confirmation and role epochs, audit and safe operation status → I10–13 matrix review/affected users/deactivation → QA.
Acceptance: US-007-QA01 | admin, ordinary role with two synthetic assigned users | review grant change and save | actual affected count, selected permissions, confirmed result | role permissions/version updated atomically, current grants on subsequent requests | Desktop Web, Tablet Web, Mobile Web
US-007-QA02 | admin reviewing role deactivation, assignment changes concurrently | confirm old summary | stale affected users guidance, refresh required | membership revision check rejects stale confirmation | Desktop Web, Tablet Web, Mobile Web
US-007-QA03 | admin, ordinary active role with users signed in | deactivate role | inactive status and affected users warned, subsequent access denied | role auth epoch invalidates sessions, audit atomic | Desktop Web, Tablet Web, Mobile Web
US-007-QA04 | admin, role inactive | reactivate | role active, affected users need fresh sign-in | old sessions do not revive; audit preserved | Desktop Web, Tablet Web, Mobile Web
US-007-QA05 | unauthorized role viewer | attempt manage-grants or status mutation | no unauthorized actions, safe denied | server guard distinct from view/edit | Desktop Web, Tablet Web, Mobile Web
US-007-QA06 | admin, permission save response lost | check status before resubmission | confirmed change or accurate unknown; no duplicate effect | same actor/key/payload checked, one change and audit | Desktop Web, Tablet Web, Mobile Web
US-007-QA07 | permission removed while affected user performs mutation | race requests | action either commits before revocation or is safely denied; stale navigation cleared | serialized policy lock/version, no unauthorized commit after revoke | Desktop Web, Tablet Web, Mobile Web
US-007-QA08 | authorized admin on assigned-user list/history | open projection and filter the authorized current page, then page | readable allowed names and history without excessive sensitive data | least-privilege scoped projection, no unrelated mobile or future location data | Desktop Web, Tablet Web, Mobile Web
US-007-QA09 | authorized team, 100 sessions and D07 mixed load fixture | exercise login, lookups, role change and denial; measure | responsive target and safe action outcomes; no fabricated metrics | actual p95/lock/connection/idle costs and no leak/escalation; results recorded | Desktop Web, Tablet Web, Mobile Web
Verification: Actual PG transaction, role epoch, assignment-revision race, direct API authorization, audit and performance tests. Inspect I10–13 on matching viewports and theme. Current nonproduction engineering requires actual applicable isolated tests and delegated critical review; formal independent release review remains separate. NOT_RUN.
Dependencies: US-006, US-005.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | IN_PROGRESS | Actual Neon PG17.12 SQL on two fresh synthetic-only DBs: exact 27 migration statements and 9 grant statements each, 12 templates, one protected admin, rollback on audit constraint fault, concurrent owner and restricted operator setup one insert/one no-op/one audit, six negative constraint tests, least-privilege checks and exact readiness catalog query PASS. Fixed migration delimiters at 468cbf74d2e66bcd66eb6e225f9942945b461144. SQL-equivalent transactions via connector, not Node/Knex CLI or real login; metadata fixture intentionally no migration receipt. QA01–03 actual DB component evidence, integrated acceptance NOT_RUN. Local Node24/install/build/API/visual still pending; no formal predecessor acceptance. Continue same-module candidate assembly after remaining feasible source checks. |
| US-002 | IN_PROGRESS | Reviewed candidate (not accepted); actual React/Chromium fixture 8/8 at four widths and two themes, visual spacing/contrast fixed and retested, original QA trace recorded in initiative.json. Backend reviewed/fixed; 16/16 exact OTP policy/intercepted transport tests passed, deterministic generated auth contracts match. Real app PG integration test authored (NOT_RUN); connector concurrency call blocked, no fake result. Implemented actual responsive login/verify, neutral/unknown/reconciliation, server timers and initial landing via real API. UI reference blobs verified/read; component inspection and interaction passed, full app and all original integrated acceptance still pending, live providers and integrated acceptance NOT_RUN. |
| US-003 | IN_PROGRESS | Reviewed candidate; 5/5 session policy + 16/16 OTP regression tests PASS. Actual responsive profile/appearance and unknown logout fixture 8/8 after spacing/refresh race fixes; current-session shared guard and private cache invalidation source traced QA01–09. Actual runtime/HTTP/DB acceptance pending, no formal closure. |
| US-004 | IN_PROGRESS | Reviewed candidate: 6/6 admin-policy unit tests, actual PG17 SQL component checks and 9/9 responsive user-management fixture scenarios after review fixes; directory/form visual inspected. Integrated API/DB runtime pending; no formal acceptance. |
| US-005 | IN_PROGRESS | Reviewed candidate: 3 lifecycle + 6 account regression tests PASS; actual Neon status registration/grant, monotonic user/security/assignment revisions and root constraint, rollback cleanup; 8/8 responsive confirmation fixture scenarios; actual application/session race acceptance pending. |
| US-006 | IN_PROGRESS | Reviewed candidate: 4/4 policy unit tests, actual PG17 role schema/constraints, 9/9 component fixture scenarios after UI corrections. Full API/runtime acceptance pending. |
| US-007 | IN_PROGRESS | Same-module candidate assembly against reviewed US-005/006; role status/revision, revocation, affected-user projection, final QA and module candidate review. |
All 61 original QA acceptance cases remain NOT_RUN for required runtime acceptance; source and adapter-double evidence recorded above. NONPROD_PREDECESSOR_ACCEPTED only after exact approved source and actual required isolated tests. No future-module or false independent evidence.
