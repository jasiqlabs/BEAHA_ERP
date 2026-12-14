# BEAHA ERP — People & Payroll UI/UX improvement plan

Date: 11 December 2026
Status: DOCUMENTED_PROPOSAL — design direction recorded; no implementation authorized by this checkpoint.
Owner direction: review Modules 3 and 4, simplify navigation and location workflows, improve forms/tables and responsive UX; reuse the existing User Management components; create a separate feature branch from main and add this plan.
Branch: feature/beaha-people-payroll-uiux-20261211
Base: 96faeab58b37641106b52b8eca014b82024b8bca
Reviewed Harness: e39cba886c663b5bd94deee2b2715ccdfc8bb88e (existing pin unchanged). Planning/design-only task; no formal new visual or task approval inferred.

## 1. Objective and boundaries

Present BE-03 Employee Management (FR-013, FR-PAY-001) and BE-04 Attendance & Roster including Basic Payroll (FR-014, FR-PAY-002–006) as one coherent People & Payroll workspace, without combining their business ownership. Related BE-02 location-master UI refinement and BE-01/shared-shell presentation changes are included in the proposed direction; preserve their approved contracts. Preserve the original PRD/HLD, role/action policy, employee account linkage, assigned workplace, salary confidentiality, payroll calculation and document history. No native application, recruitment, leave engine, performance appraisal, advanced shifts, statutory automation, bank payment, new registration or duplicate employee master.

Source baseline: current main and eight owner-supplied screenshots of attendance filters, workplace settings, roster, employee directory, create profile, monthly payroll, issued payslips and payroll settings. The screenshots show existing issues, not approved final designs. Do not commit private screenshot originals, personal data or sample salaries. The chat mockups are illustrative concepts, not actual rendered application evidence. User Management is the primary existing product pattern, not a new design system.

## 2. Findings and design principles

- Attendance starts with a filter form and further View records step; use a compact toolbar, counts and records together.
- Workplace settings, roster, payroll and payslips spend excessive space on location and period selection; use compact searchable controls and direct authorized access.
- Repeated tabs and nested navigation obscure features; promote meaningful sidebar destinations.
- Employee directory has little overview, inefficient table sizing and wrapping action labels; reuse the existing directory pattern.
- Create/edit profile forms need one parent container and grouped fields, not disconnected cards.
- Distinguish working context, record-specific workplace assignment, administrative master data and reporting filters.
- Clearly identify branch vs warehouse, especially similar names; never infer type from name or collapse distinct records.
- Keep useful information density, consistent page headers, buttons, spacing, typography, themes, responsive layout, and understandable loading/empty/error/retry states.

## 3. Proposed menu structure

    People & Payroll
      Employees
        Employee directory
      Attendance
        Attendance records
        Roster & schedules
      Payroll
        Monthly payroll
        Issued payslips
      HR settings
        Workplace settings
        Payroll settings

Seven destinations in four groups. Existing routes: /employees, /attendance or /attendance/records, /attendance/roster, /attendance/payroll, /attendance/payroll/payslips, /attendance/settings, /attendance/payroll/policy. Resolve exact current route guards and delivered action dependencies; reuse routes, bookmarks, deep links and navigation history, do not expose unavailable routes or weaken access checks. Retain create/edit/detail/status/history and other contextual actions inside pages. Remove duplicate tabs only when equivalent authorized navigation is demonstrably available on all viewports, including tablet rail and mobile drawer. Search should find permitted submenus. Mixed-role users may have both administrative and own-service destinations, strictly separated.

Self-service: Employee portal, Clock in/out, My attendance, My payslips, existing My profile. Show assigned workplace as read-only context, not a new assignment editor. Do not add a new workplace-management capability for employees.

Administration → Locations (related BE-02 scope): Branches, Warehouses, Legal registrations. Keep association, registration linking, lifecycle and history contextual within existing record pages. No new master-data entities or permissions.

## 4. Mandatory reuse of existing components

Primary reference: apps/web/src/modules/identity/UserManagement.tsx, current blob 6b4c33173b79e4ee36c9c9d704ae2a5530c640b6, and existing Role Management/Location Management patterns. Existing shared enterprise guidance: enterprise-uiux-guide.md. Read actual component props and contracts before use.

| Existing component / pattern | Proposed reuse |
| --- | --- |
| shared/DirectoryTable.tsx (DirectoryTable, StatusBadge) | Employee directory, attendance records, roster, payroll review, issued payslips, location directory; support existing pagination and responsive row/card patterns |
| shared/DirectorySummary.tsx (DirectorySummaryCards) | Employee summary where authoritative totals exist; reuse/extend generic KPI presentation for attendance and payroll with actual owner-approved counts |
| shared/DirectoryControls.tsx | Supported sorting and page size; preserve cursor contracts |
| shared/SearchableSelect.tsx | Integrated searchable employee/account/workplace selection; no separate search field or Find button |
| shared/use-debounced-search.ts | Character-based real-time search for supported list/lookup endpoints, debounce remote requests and reject stale results |
| identity/LocationDirectoryFilter.tsx | Reuse where compatible with independent branch/warehouse scopes and historical filter semantics |
| identity/RecordActions.tsx (RecordActions, DetailActions) | Authorized contextual View/Edit/Status/History and supported business actions |
| identity/AdminShared.tsx (Title, Field, ReadField, Footer, Pager, Alert, Busy, DetailLoading, DeferredSection, History, UnknownActions) | Standard page headers, parent forms, details, error/loading, pagination and history; preserve useLogicalMutation, useUnsavedDraft and unknown-outcome safeguards |
| Existing Workspace, theme tokens, global working-location context | Navigation, responsive shell, location context, consistent theme and accessible layouts |

Reuse rather than duplicate. Extend shared components only backward-compatibly and with regression coverage for Users, Roles, Locations and all other consumers. Do not create new table libraries, CSS systems, dependencies or redundant API clients. Keep reserved action width and no broken action label wrapping, right-align money, accessible labels/focus, touch targets and overflow behavior. All action menus must be actual permitted actions. No fake totals, disabled-looking decorative controls or hardcoded business values.

## 5. BE-03 employee pages

| Screen / workflow | Proposed UI |
| --- | --- |
| Directory | User Management-style page header, Add employee action if granted, useful actual authorized KPI cards (total, active, inactive, portal eligible where supported), real-time name/mobile search, status/workplace filters, table with name, masked mobile, role, workplace/type, portal eligibility, profile status and actions. Keep cursor pagination and no salary exposure in general listing. |
| Create profile | One structured parent card; employment/account section with assigned workplace and eligible account dropdown. Suggest current working location only after eligibility validation; retain explicit assignment and ability to select permitted workplace. Account name/mobile/role inherited; do not create a new identity or grant. Optional permission-gated salary & attendance section within same card, with existing base salary, deduction %, start time and allowed absence days. Existing validation, duplicate prevention, save/cancel and recovery. No salary/policy defaults invented. |
| Edit profile | Same visual family; existing current/new workplace and salary permissions, both workplace authorities on transfer, explicit change and existing optimistic revision checks. |
| Employee details | Profile header, name/role/workplace/status, permitted contextual actions. Overview, salary settings and activity history; related attendance/payslips as permission-safe links or tabs using actual BE-04 contracts only. If no suitable authorized employee-specific read contract exists, retain existing scoped navigation or defer new tab until reviewed; never create an unguarded join or expose salary/selfie data. |
| Status / history / portal linkage | Preserve active/inactive workflows, role/account/portal status, history, atomic eligible portal assignment and one-profile invariant. |

Existing source: employees/EmployeeManagement.tsx, EmployeePortal.tsx, SalarySettings.tsx, employee-api.ts and salary-settings.ts. BE-03 original US-001 through US-005 and QA IDs remain canonical; preserve existing identity integration and no duplicate records.

## 6. BE-04 attendance and roster

### Attendance records
Open the actual authorized records with compact date/status/workplace filters and existing summary counts on the same page. Prefer today's business date as initial read filter only where permitted, respecting existing business timezone and maximum 31-calendar-day query validation. Do not default mutations. Use present, absent, not yet marked and unknown with precise existing definitions, never infer absence or display unavailable totals as zero. Preserve multi-workplace/historical inactive record filters where authorized; global working location is an eligible default, not an authorization grant or permanent historical restriction. Use table with employee, actual recorded workplace, date, schedule, clock-in/out, status and permitted detail action. Details include existing location verification and protected selfie evidence; no public image or new biometric recognition.

### Roster & schedules
Use compact workplace and business-date controls, then a shared employee roster table with employee, scheduled status, start time and permission-gated edit. Preserve current daily schedule semantics, history, version checks, valid dates and no inference from missing roster. Do not add shift engine or bulk scheduling. Only select active eligible workplace for configuration; same scope checks for any direct route.

### Workplace settings
Open authorized eligible header workplace directly where possible; otherwise a compact searchable selector using existing server options. Use one parent settings card grouping working start time and existing optional geofence configuration (latitude, longitude, radius); preserve current values, validation, unset/disabled state and permissions. Do not change GPS or clock rules. Keep existing drafts and pending transactions protected during location change; settings access is not inferred from generic context permission.

### Employee self-service
Mobile-first portal with employee/workplace identity, actual server-confirmed attendance state and primary clock-in/out action. Own history, payslips and profile links only where delivered and permitted. Preserve camera/upload, location permission, geofence, file protection, server time, one daily record, clock-out/retry and unknown-write behavior. No automatically recorded attendance or fabricated status. Reuse real mark context rather than creating a duplicate authority.

Existing source: attendance/AttendanceHistory.tsx, AttendanceSetup.tsx, AttendanceMark.tsx, existing APIs and EmployeePortal. BE-04 original US-001–US-004 and warehouse US-007 scenarios remain authoritative.

## 7. BE-04 payroll and payslips

| Screen | Proposed UI and workflow |
| --- | --- |
| Monthly payroll | Compact eligible workplace and month/year toolbar, employee payroll review table and actual authorized summary totals where available. Suggest latest completed period for read review only if compatible with existing policy; never issue or save automatically. Distinguish ready, blocked and issued using actual backend states. Show actionable reasons for missing roster, salary, policy, unconfirmed records or mixed scope. |
| Employee payroll review/detail | Show actual day counts, earned gross, allowed/excess absences, deduction, late days, net payable, employee/period/workplace, configured policy and calculation breakdown. Preserve exact calculation and blocked cases. Authorized review and issue action only; no automatic issue or payment execution. |
| Issued payslips | Independent submenu and compact workplace/period/employee filtering; shared listing, view/print existing authorized immutable slip. Preserve historical attribution, issued figures and confidential access. |
| Payroll settings | Compact workplace and period selection; one parent container grouping salary calculation (deduction basis, partial month, salary revision), working calendar (weekly offs, holidays), attendance rules (late arrival/grace, missing clock-out). Existing version/audit, permitted edit/save, rule choices and validation unchanged. No default financial policy. |
| Own payslips | Existing self-only authorized history/detail/print, readable mobile browser layout, no cross-employee access. |

Workflow: select authorized workplace/period → review actual attendance and configured rules → inspect employee calculation → resolve blockers → explicitly issue permitted employee payslip → view issued record. Existing future/current-month issuance denial, revision invalidation, exact decimal arithmetic, deductions/proration/rounding, no negative net, concurrency/idempotency and immutable issued records remain unchanged. Do not suggest bulk issuance or payment not in approved scope.

Existing source: attendance/PayrollManagement.tsx, Payslips.tsx, payroll-api.ts, payslip-api.ts. BE-04 US-005–US-007 and all original cases retained.

## 8. Location context and related BE-02 UI

Three different concepts: global working location (operational UI preference), attendance workplace settings (HR configuration), and branch/warehouse/legal registration master administration. Keep separate.

- Reuse merged global working-location architecture; branch/warehouse optional and independently granted. Sole authorized active location auto-selected; multi-location header context verified by server. Avoid a second mandatory location screen when same eligible context is available.
- Where explicit location is essential (employee assignment/change, settings target, historical filters, payroll period workplace), retain compact eligible choice and authorization. Inactive history available only as existing contracts permit. Use location ID internally, type and human-readable name visibly. No silent reassignment or stale record reuse.
- Related Administration → Locations: separate directories for branches, warehouses, legal registrations; reuse User Management table, filters, summaries, structured forms and record details. Preserve type immutability, association endpoints, statutory registration linking, status and audit. Do not merge or delete similarly named records, require warehouse creation or change legal/stock relationships.

## 9. Responsive quality, performance and security

Responsive desktop 1440×900, tablet 768×1024 and phone 390×844 (also narrow 320/360, 1024 and zoom). Light, dark, system themes; shared shell, nested menu focus/keyboard, mobile drawer, form stacking and accessible controls. Avoid oversized whitespace, horizontal clipping, hidden actions, multiple redundant inputs, wrapping action text and inaccessible modal states.

Preserve server RBAC, employee self vs admin access, independent location scope, salary and selfie confidentiality, existing account grants, action-specific visibility, direct API/nested route denial, audit and safe pending transaction/draft handling. Revalidate on actor/policy/location changes; abort or ignore stale scope responses. Use bounded server queries/cursor pagination, actual summary contracts and minimal API calls. If KPI totals or profile cross-module links require additional APIs, verify current approved semantics and review any material change before development; omit unsupported metrics rather than calculate from a paginated subset. Measure request counts, navigation and search latency, do not claim unmeasured performance.

## 10. Execution sequence (only after authorization and applicable design approvals)

1. Verify latest authorized branch, exact Harness pin, original approved requirements, references and QA; trace current menu/route/action mapping, component inventory, location and read/mutation contracts.
2. Finalize applicable BE-03/04 and related BE-02/shared-shell UIUX references in existing canonical module artifacts; capture actual User Management pattern and reviewed revised reference assets, digest and permitted adaptation; reconcile original QA cases. Existing DLD reuse unless actual material contract changes require DLD review. No new parallel task backlog.
3. Review unchanged backend first, fix only necessary approved contract gaps, expert review/fix/re-review before affected frontend work.
4. Reorganize navigation and reuse shared components.
5. Improve employee directory/create/edit/detail/status/history and portal linkage.
6. Improve attendance dashboard/records/detail, roster and workplace settings.
7. Improve monthly payroll/review, payslips, policy settings and self-service.
8. Related location master UI; shared component regression.
9. Actual responsive desktop/tablet/mobile and theme visual/interaction review against accepted references, fix/retest; trace original QA forward/reverse, run locked build/unit and applicable real integrated role/location/DB/payroll/security regressions. Record actual evidence, independent review and release gates.

## 11. Acceptance checkpoints (supplement original QA; not replacement IDs)

- Every permitted submenu discoverable through sidebar/search/drawer; ungranted/undelivered routes absent and direct requests denied.
- Employees: search, pagination, profile create/edit, eligible account, duplicate/forged scope denial, status/history, portal grant, confidential salary access; no mandatory duplicate account or location creation.
- Attendance: direct useful records page, exact summary counts and date/status filters, distinct absent/not marked/unknown, own capture and clock-out, protected selfie, location denial, invalid upload, duplicate/unknown recovery.
- Roster and settings: active authorized workplace selection, daily scheduling and working start/geofence validity, stale version, change protection.
- Payroll: current contract review, completed period issuance, actual calculation and blocker explanations, immutable slip, retries/concurrency, missing or mixed scope, employee self-only payslip; no new financial mutation.
- Locations: single branch without warehouse, warehouse-only, multiple authorized locations, type disambiguation, association/legal link integrity, no stale records when switching; historical filters retained.
- Shared UI: Users, Roles, Locations and other affected table/search/forms still work; desktop/tablet/mobile browser and themes; no duplicate/unnecessary API calls or broken labels, actionable error/loading/empty states.
- No unauthorized changes to business rules, approved scope, database or deployment. Independent QA/release remains required.

## 12. Checkpoint and references

Documentation-only; no application source changes, test execution, independent review, formal visual acceptance, merge, CI or deployment. Current user direction approves recording the proposal and creating this branch, not development or new business rights. Illustrations and research-inspired design patterns are proposals, not external vendor feature requirements. Exact visual and applicable revised planning approval remain pending.

- [PRD](prd.md), [HLD](hld.md), [enterprise UI/UX guide](enterprise-uiux-guide.md), [global location plan](global-location-switcher.md), [initiative tracker](initiative.json).
- [BE-03 UIUX](modules/employees/uiux.md), [BE-03 tasks](modules/employees/tasks.md), [BE-04 UIUX](modules/attendance/uiux.md), [BE-04 tasks](modules/attendance/tasks.md), original BE-02 and BE-01 approvals/tasks.
- Baseline BE-03 UIUX blob 7163f4c1205ddc3fb85be463aea407062650c0fd; BE-04 UIUX blob 7c6e2a3b1508602aedd2a48aa274e5c5b91ff312; BE-03 tasks blob 3cb70dfed41632b82e7c8596d789f93d1ca86bc1; BE-04 tasks blob 9a92422fa9c78869d15f613502e35069e1734621. Existing approved bytes unchanged.

## 13. Owner-authorized additive read-contract refinement (11 December 2026)

Owner explicitly permits adding or extending backend APIs to supply UI information safely. Existing BE-03/04 ownership and action/location guards are unchanged. Extend existing employee list with optional includeSummary (authorized filtered total, active, inactive, portal eligible); existing payroll review and issued payslips with optional issuedSummary (immutable issued count/gross/deduction/net, whole authorized period, payslip filters applied; monthly payroll totals explicitly independent of name search); add optional employeeId to existing attendance records and issued payslip list, with cursor binding and existing original-workplace scope. No new grant, write, migration, payroll calculation or historical ownership change. Old requests and cursor bindings preserved. Unissued aggregate forecast deliberately not inferred from issued snapshots or paginated calculations. Frontend uses only permission-gated related views; existing private image and payslip detail guards remain authoritative. Pending actual build, integrated permission/financial/visual verification and independent review; no formal approval or release implied.

## 14. Shared enterprise design implementation — 14 December 2026

Owner approved replacing People & Payroll-specific presentation with the existing Users/Roles design pattern and reusable components. Branch `feature/beaha-people-payroll-uiux-20261211`, entry `f1d2ea53946b68e6c0565da0abe42ed516313392`, exact Harness `e39cba886c663b5bd94deee2b2715ccdfc8bb88e`, source `29d9ffb26308924e4b05a00d780d06b0d2673cbb`. Nonproduction existing-scope repair; original requirements and approved task definitions unchanged.

- Single SummaryCards renderer with legacy DirectorySummaryCards adapter and explicit semantic metric tones; issued payroll/attendance use same renderer, original authorized counts and exact formatted money. Enterprise page styling reused without cloning the design. Shared name/initials/status/row-action controls; existing RecordActions menus retained. Shared controlled real-time search toolbar; 10/25/50 existing server page sizes with cursor resets, pager page numbers and authoritative totals only where available. Payroll duplicate tabs hidden only if existing menu covers all formerly visible destinations; fallback otherwise. Forms preserve their existing fields, guards, drafts and print flow.
- BE03/BE04 shared enterprise list/KPI/filter/paging/status/name presentation, matching form/page wrapper and self-service; BE01 Users/Roles backwards-compatible shared component consumers. No API, contract, schema, mutation, permission, payroll, route or provider change. Wider 21-module adoption after validation, not done here.
- Review: OWNER_DELEGATED_EXPERT_SELF_REVIEW_NOT_INDEPENDENT; source review of UI reuse, permission-gated row actions, own/admin separation, server-scoped employee and period predicates, page-size cursor binding, unknown/loading states and unchanged mutation paths. Corrected read-only record hover affordance, status wrapping, semantic warning theme, empty-page recovery. No server or visual acceptance claimed.
- BE01 US-004-QA01/05/09; US-006-QA08; US-007-QA05/08: existing user/role list requests, menu action guard, status and detail routing unchanged; shared renderer/record name/controls consumers reviewed; actual interaction NOT_RUN.
- BE03 US-001-QA01/03/04; US-003-QA01/02/03/06; US-004-QA05; US-005-QA02: directory search/status/limit changes retain existing filtered employeeApi.list, current workplace, permissions and cursor reset; detail route and denied/stale behavior retained. Salary and profile mutation paths unchanged. Integrated tests NOT_RUN.
- BE04 US-001-QA01/03; US-003-QA01/02/03/05; US-004-QA01/04/06; US-005-QA03/04/05; US-006-QA01/06; US-007-QA02/04/06/07: attendance records use server counts and statuses, unconfigured schedule remains unknown, history/filter/employee and original-workplace scopes retained, own payslip list remains own-only, payroll review button retains both existing action checks and issued-detail path, no calculation or issue mutation change. Page sizes passed to existing list API and cursor stack reset. Partial affected source review, not complete original-case dual trace or integrated PASS.
- Actual evidence: Node22.16.0 exact isolated copy, Git blob hashes matched. node --experimental-strip-types --test test/summary-value.test.mjs: 2/2 PASS, 0 fail; missing/busy distinct from zero, Indian grouping, exact large monetary string. tsc --strict --noEmit --target ES2022 src/shared/summary-value.ts: exit 0. Registered test in existing web unit suite.
- Git compare from entry: 23 files, all under apps/web; no backend/DB/contract/lockfile change.
- Full build: NOT_RUN: git ls-remote failed DNS resolution; Node24 and locked full checkout/dependencies unavailable; no full TypeScript build or web/backend unit suite.
- Visual: NOT_RUN: prior offline runtime not locally available; Project/Library search found checksum/smoke script, not usable full bundle. No new screenshots or visual parity claim. Owner screenshots are before-change evidence.
- Remaining: Full original per-case source/actual role and workplace regression, independent review, Node24 locked npm ci/build/full suites, actual responsive visual and interaction tests (320/360/390/768/1024/1440, light/dark/system), performance measurement. Verify own history/photo/payslip, issued review/print, denied actions and preserved Users/Roles/Locations.
- No CI, merge, deploy, main write or production data. Authenticated Render services both target main and preview generation off. Branch-only source candidate.

## 15. Roster UI-only refinement — 14 December 2026

14 December 2026: owner explicitly retains date-wise Roster & Schedules and requests UI improvement only; recurring scheduling/bulk assignment/working-time or payroll behavior changes excluded.

- Branch `feature/beaha-people-payroll-uiux-20261211`; entry `c5f0eba6abd9d18cceb3090c0236100c065558d2`; source `4d43a47c5986b975fbc2c771537a87b22fc9c1d6`; Harness `e39cba886c663b5bd94deee2b2715ccdfc8bb88e`.
- BE04 roster workplace/date selection, list and individual editor/read-only presentation only. Existing Users/Roles enterprise pattern, DirectoryTable, SearchableSelect, status badge, toolbar and pager reused. Compact selector and date panels, accessible non-interactive step context, readable date labels, balanced schedule table and grouped editor. No new fields, API, permission, schema, recurrence, financial calculation or action capability. No unsupported aggregate KPIs.
- Same-agent source review, not independent. Nine exact source comparison assertions passed: pre-render roster editor rules, query/debounce/pagination/edit dispatch, date selection, route guard, workplace eligibility, settings editor unchanged, existing date formatter export, two web-only files, no workflows directory. Existing submit/cancel, draft guards, scheduled/start time values and version/unknown-write handling preserved. BE04 US-001-QA01–07 and warehouse US-007-QA01/02/07 preserved, no integrated PASS.
- NOT_RUN full build/browser/independent tests; actual local Node22.16.0 and TypeScript5.8.3, git ls-remote fails DNS exit 128, required Node24/full checkout unavailable. Source assertions executed via GitHub comparison; not compilation or rendered inspection. No independent review. Previous focused test results not rerun or claimed for this change.
- No CI, merge, deploy, main write or production data. Both Render services main-only, preview generation off.
- Remaining: Run Node24 build and actual desktop/tablet/mobile workflow/visual QA including read-only, invalid/stale dates and schedule updates, scope/permission checks and original attendance/payroll regression. Verify existing additional developer changes independently.
