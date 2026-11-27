# BE-01 — UI/UX design
Version 0.1 | 26 November 2026 | DRAFT_DESIGN — responsive atlases authored, rendered inspection and final acceptance pending
[Module](module.md), approved [PRD](../../prd.md), [HLD](../../hld.md), [BRD](../../brd.md), [UX research](../../ux-research.md). Exact Harness 50c988d7a04aac84943336257d872c17a4476d15, UIUX and UI quality standard. New product, responsive Web only. Same-agent UI designer; no independent design review, runtime or visual PASS. Client supplied Finance DO workflow reference is later BE-13/14 only, not BE-01; no applicable approved authentication/admin screenshot established. CareGanga role patterns are business reference, not imported healthcare branding or password flow. 
## Visual direction and shared foundation
Modern Enterprise Retail; efficient, calm, legible, no marketing hero after login. HLD tokens light nav #12243A action #1D4ED8 canvas #F5F7FA surface #FFFFFF text #182435 secondary #526278 border #D9E1EA; dark canvas #101827 surface #182436 text #E8EEF7 secondary #9CAEC4 accent #75A7FF dark-on-accent #101827, visible borders #40516A. Final contrast (WCAG 2.2 AA), focus rings, semantic palette and actual fonts to verify. Inter/system sans, 28 title/20 section/16 body/14–15 controls/13–14 table, 4/8 spacing, 8 radius, restrained elevation. Visual tokens shared at apps/web/src/shared, no feature CSS duplication. Text BEAHA ERP until client official logo supplied; concept uses provisional monogram only as design placeholder, not client logo, remove or approved brand asset before approval. Light default, Dark/System preference on same shell; persist only appearance locally, no private data. No theme-specific permissions/behavior.
Desktop ≥1024 sidebar ~238px, topbar 72px, clear page title and contextual actions, compact filters/tables, predictable detail/edit route or drawer when appropriate. Tablet 768/1024 rail/drawer, detail full page if needed. Phone 390/360/320 drawer, single-column forms, readable list cards, full-screen consequential editor, sticky bottom primary actions without obstructing keyboard; labels and 44px touch hit areas even on compact switches. No horizontal scrolling of key action, real focus, keyboard/escape/cancel, zoom and long names; mobile role list/edit same functions. Theme switching non-sensitive, no brand variant per branch. Use accessible single OTP input with autocomplete one-time-code and numeric input mode, paste permitted; visually grouped only if single accessible input. Server-derived cooldown, accessible status region without per-second repetitive announcement, no provider information or unapproved registration/recovery.
## Routes, states and interaction contract
| Ref / route | Primary task, actor, content and actions | Required states and safe behavior |
| --- | --- | --- |
| I01 /login | Authorized staff enter mobile; +91 prefix, format hint, send; contact administrator text (not invented support channel); keyboard Enter only once, no password/signup | empty, invalid number, pending, neutral accepted request, rate limit, global unavailable/network; preserve input |
| I02 /verify | Staff confirm registered mobile masked, six-digit code, Verify, change number, resend timer | wrong/expired/reused, resend cooldown, pending, unknown verify checks /auth/me, no fabricated delivery; same copy for inactive/unknown |
| I03 /home | Authenticated actor sees real permission-filtered nav, welcome/identity and permitted shortcuts only; root users/roles, no operations until delivered and scoped | authorized landing, no assigned access, loading, denied, expired; no fake KPI dashboard |
| I04 shell profile/appearance | Own name/mobile/role, Light/Dark/System choices, Sign out; same controls desktop and mobile drawer | preference selected, safe sign-out pending/network failure and expired; clear private cache, no editable personal data beyond authorized account editor |
| I05 /administration/users | Authorized identity directory: name, masked mobile unless permitted, role, status, search name/mobile, filters status/role, clear, pagination, create if allowed, row view/edit/status | loading, confirmed empty, no results, denied, unavailable; protected indicator, no role/grant by name |
| I06 /administration/users/new or /:id/edit | Name, mobile, role selector with active eligible names, create status; edit only permitted fields; mobile change confirmation after external identity verification; Save/Cancel | field errors/duplicate, inactive role, stale, denied, pending/unknown status check, confirmed result; no location/profile field until receiving owners |
| I07 /administration/users/:id | Read-only details, role/status, assignment and entity audit history, authorized Edit/Activate/Deactivate | protected status, no future location/employee fake fields; history empty/loading/denied |
| I08 user activation/deactivation confirmation | Show user's business name, action consequence (deactivation removes access), cancel/confirm, safe pending | protected block, stale/unknown, success refresh; no generic delete |
| I09 /administration/roles | Role name/description, active/protected badge, delivered grant count, assigned users count; search/status filters, create empty/copy ordinary, view/edit/status where granted | loading/empty/no results, denied, protected read-only, no broad grant by default |
| I10 /administration/roles/:id | Role details/read-only matrix, granted action summary, assigned users accessible list, audit/history; edit and status where authorized | protected cannot edit or copy; restricted assignment projection, no data if denied |
| I11 /administration/roles/new or /:id/edit | Empty or copy ordinary, name/desc, expandable module/features, separate view/create/edit/explicit action toggles, permission count and summary, affected users, review/save/cancel | no delivered future permissions, grant ceiling disabled with reason, duplicate, validation, stale, denied, pending/unknown, success. Separate manage-grants permission; no broad select-all |
| I12 role status/grant review | Confirm exact change and affected count; view authorized assigned names; activate/deactivate separately; protected cannot change | stale membership requires refresh, unknown check operation, saved refresh current effective permissions; no arbitrary cascade |
| I13 common error and feedback | Shared alerts, field errors, status chips with text, loading skeleton, empty and no results, unavailable/denied/expired, unknown change and confirmed success | safe wording from DLD §6, live-region and focus, retain valid fields, no UUID/raw error, no silent retry with new request key |
Every actor/entry from module.md maps to I01–I13; no UI for secure operator bootstrap, private provider calls, DB constraints, internal logging; backend-only QA only where genuinely no UI assertion. No PDF in BE-01. Scope selector and employee portal grants introduced by BE-02/03, no unsupported fake options. Original HLD screen-family mapping remains normative.
## Actual reference and outstanding reference work
Initial actual SVG asset [foundation-concept.svg](uiux-assets/foundation-concept.svg), product-relative `specs/initiatives/beaha-erp/modules/identity/uiux-assets/foundation-concept.svg`, Git blob f0258cd080f08a1dbe019c47a9a723a451457880, content SHA256 dcf8f0f925da65abd5831c1a65849419c226eb1bbcc3dba934871a5ccc264bf1, asset commit 10fafbe284227c14c183dd1814bfe3f00c4e8fd1. Bytes read from authenticated GitHub and hash verified (self-test abc passed). Canvas 1870×1880, panel 01 at (0,32) 1440×900 I01 desktop light; panel 02 at (1460,32) 390×844 I01 phone light; panel 03 at (0,980) 1440×900 I11 desktop light; panel 04 at (1460,980) 390×844 I11 phone dark. All values synthetic example only, never actual users or grants. Design intent NEW preliminary, not accepted reference. SVG source inspected for labels/geometry/palette; actual rendered visual inspection not performed yet, so not final. Logo/monogram provisional only, contrast/focus/hit area and tablet adaptation review required. Mobile role editor must explicitly preserve description edit, all actions and review/assigned users; current concept only shows viewport portion, must produce actual full interaction reference. The initial concept is superseded as a draft direction by the three broader atlases below; do not treat this preliminary concept as an approved target. No additional design pack. Original draft tasks map I codes; after references generated and inspected, module.md requires REFERENCE_QA_V1 qa-reference lines with exact asset SHA and named clients; no invented mapping or approval.
## Review disposition
Same-agent design specification review against BRD §8 authentication/accounts/common states, FR-001/003/004/034/035 and HLD §8/11.1. Proposed layout decisions within approved visual direction, no client logo or exact UI approval. All screen/interaction groups inventoried; actual reference completeness and rendered inspection incomplete. Status BLOCKED_REQUIRED_REFERENCES until missing designs rendered, inspected, fixed and approved. No frontend source or implementation authorized. Actual UIUX approval and original QA mappings required before Planning finalization.

## Expanded responsive design atlas checkpoint — 26 November 2026
Each static SVG is a real product-owned draft design artifact, not UI implementation. Exact bytes retrieved and hashed. Each contains 20 numbered panels with all 13 screen-group IDs, actual target viewport rectangle, Light/Dark examples, labeled synthetic records only. The preliminary foundation concept is superseded for further visual review, not an approved target.

| Client / viewport | Draft asset | SHA-256 | Git blob |
| --- | --- | --- | --- |
| Desktop Web 1440×900 | [uiux-assets/desktop-draft.svg](uiux-assets/desktop-draft.svg) | 13e322afe544cd442c51d53ee7b8a292d91a263b760efc1055f099115ac41a1b | f68ce99eea7f6cf9ae58f101e105ca5cff0b7054 |
| Tablet Web 768×1024 | [uiux-assets/tablet-draft.svg](uiux-assets/tablet-draft.svg) | b4ef8d6917e522a72e06d8627ab3d06910dc76a07566a66b088387bc6592d382 | bdd9efa784dfc877e04827d52685573921acab30 |
| Mobile Web 390×844 | [uiux-assets/mobile-draft.svg](uiux-assets/mobile-draft.svg) | 5dfde852f6536c8311f3fd367dacd86c58a20d9cbe507ce04b21b723ed92fe4e | 0b3b7104298547d21857d6c1a3ee127c44ca35df |

Panel order on all three: 01 I01 login; 02–03 I02 verify/cooldown and invalid/expired; 04–05 I03 allowed workspace/no access; 06 I04 profile/appearance; 07 I05 users; 08–09 I06 create/edit validation; 10 I07 details/history; 11 I08 user deactivation; 12 I09 roles; 13 I10 role detail/assignment; 14 I11 role editor; 15–16 I12 grant review/role deactivation; 17–20 I13 no result/denied/unknown/loading. Draft panel locations: desktop/tablet three columns, mobile four; per sheet outer gutter 24px, label 30px, each panel true viewport size. Theme variants and remaining distinct states must be expanded or documented as reviewed pattern adaptations after actual render, not assumed satisfied by panel count. Need separate confirmed empty vs no results, explicit pending/network/unavailable/session expired, action-specific activation/copy/empty-role creation and role matrix full scroll/assigned users/detail, plus dark/light counterpart verification. Source inspection identified and corrected future-owner terminology, no-access navigation, denial guidance and mobile role-group visibility; further actual render review required. Local container and Python rendering tools returned ClientError; SVG image forwarding unsupported. No rendered image opened or visually inspected. Do not claim visual-quality PASS, exact reference approval, or full mapping completeness. 


## Actual partial rendered-reference review — 26 November 2026
Current authorized exact Harness de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52 DESIGN_ONLY. Same-agent UIUX review of actual authenticated mobile atlas panels 01 (I01, 390×844 Light) and 14 (I11, 390×844 Light), extracted without changing their panel contents and wrapped at original viewBox. Local CairoSVG 2.8.2 rendered both PNGs; images opened and visually inspected. Exact extracted wrapper SHA256 (newline-inclusive): I01 a0c299c122198e99ff360c33c9ed7b23fe331392ce512f5af56325c6c7864aa6; original I11 dce23f013a57de76906be03dd456049244885a092b089e72bafe1b3f3afd07a6; corrected I11 ba64623294ce991f55e879688d92983b09003bb35d4bf92b8ce8a763e2654736. Actual review found unsupported hamburger font glyph and fixture label crowded against sticky action footer. Fixed exact repeated source on 17 mobile panels using vector menu icon and moved fixture marker outside screen viewports; I11 corrected panel rendered/opened again and both observed issues resolved. Full mobile atlas new digest 5dfde852f6536c8311f3fd367dacd86c58a20d9cbe507ce04b21b723ed92fe4e, Git blob 0b3b7104298547d21857d6c1a3ee127c44ca35df; old atlas digest 58b29748f39332a268ea677d9ef024adc9a8bf7e6b3e3e75d6c7c96354dcd914 is historical draft only. Desktop/tablet untouched. Login sample readable; no final approval of either sample or full atlas. Role accordion, full-row touch targets (44px design intent, verify real implementation), description edit state, assigned users and grant review, all error/empty/theme/viewport variants still require complete reference review and QA binding. No runtime interaction, browser, WCAG/zoom, or independent proof; full visual approval remains BLOCKED_REQUIRED_REFERENCES. The prior rendering-unavailable checkpoint is superseded only for these two extracted panels. No extra reference pack or new product functionality.


## Tablet role editor actual rendered correction — 27 November 2026
BE-01 I11 panel 14, 768×1024 Light at atlas x816 y4366; local CairoSVG 2.8.2 rendered and opened exact original and corrected wrappers. SHA256 original 5c4903ea101d5a75763942e390d9b07661c57371ebed0788ba7348bd94506aa2, corrected 4bfa6a0cf2c064e78379e0ee5d82f60665649b1bb302602d8bdc3bff25cbcbf9; authenticated source and local wrapper hashes matched. Original rail displayed broken duplicate Home glyphs, unclear U/R initials, and footer fixture label crowded against action. Corrected all 17 repeated tablet rail/fixture instances to vector icons with short visible Home/Users/Roles labels and outer fixture marking. I11 tablet now shows actual description input and assigned-user link (separately permission-gated), vector group chevrons, preserved count and sticky actions. Corrected rendered sample visually opened; observed broken glyphs and footer crowding resolved. Atlas previous draft 211ddcb8bc8eb61a9083b61b4d3aacd85df0ca37179b173fef76f7c03aa9f9ab, corrected b4ef8d6917e522a72e06d8627ab3d06910dc76a07566a66b088387bc6592d382. Static sample only; full action matrix/expanded groups, protected/empty/copy states, desktop/phone parity, theme/state and exact QA binding still require completion; no final visual or Planning approval. Same-agent review, no independent/runtime proof.


## Desktop atlas exact rendered review — 27 November 2026
Current exact scoped nonproduction Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d. Original 20-panel desktop atlas extracted from authenticated source bytes; verified full original SHA256 56401ecdd81404e227b3e1cb81f08b5a3d51fef5cd0207bf52ae64cab7d7b1da, rendered each 1440×900 panel with CairoSVG and opened all five four-panel contact sheets. Observed broken dropdown glyph, overly vague role description/assigned-user action, fixture caption crowding sticky action, absent protected account indicator, and denied screen incorrectly showing admin navigation. Corrected source, verified exact corrected full atlas SHA256 13e322afe544cd442c51d53ee7b8a292d91a263b760efc1055f099115ac41a1b against locally rendered source. Reopened corrected desktop panels 07, 08, 14, 18 at 1440×900; corrected selector, protected indicator, description and assigned-user affordance, denied navigation and fixture label observed. Panel 09 rerendered (not separately opened after correction). Remaining: accordion expand affordance, full action inventory/scroll continuation and distinct missing state designs, all tablet/mobile panels and both palette parity; no complete visual approval. This is static design evidence, not runtime or accessibility PASS. Prior partial phone/tablet review retained. All atlas labels identify synthetic fixture outside screen. Delegated actual expert review, no fictitious independent reviewer.

## Original QA reference inventory — draft, not accepted REFERENCE_QA_V1 binding
All 56 UI QA cases and their three named clients mapped to actual draft atlas panels; five actual backend-only cases remain no UI. For each panel number use these exact current product-relative draft assets:
- Desktop Web, 1440×900: `specs/initiatives/beaha-erp/modules/identity/uiux-assets/desktop-draft.svg` — SHA256 13e322afe544cd442c51d53ee7b8a292d91a263b760efc1055f099115ac41a1b.
- Tablet Web, 768×1024: `specs/initiatives/beaha-erp/modules/identity/uiux-assets/tablet-draft.svg` — SHA256 b4ef8d6917e522a72e06d8627ab3d06910dc76a07566a66b088387bc6592d382.
- Mobile Web, 390×844: `specs/initiatives/beaha-erp/modules/identity/uiux-assets/mobile-draft.svg` — SHA256 5dfde852f6536c8311f3fd367dacd86c58a20d9cbe507ce04b21b723ed92fe4e.
All entries below are draft candidate/pattern references, not approved or final qa-reference lines. Complete any missing variant and actual inspection before accepting; original task definitions unchanged. No fake hash/approval.

| Original QA ID | Existing draft panel IDs on each client | Additional reference/state needed before final approval |
| --- | --- | --- |
| US-002-QA01 | 01, 02, 04 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA02 | 01, 02, 04 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA03 | 01 | mobile format inline error |
| US-002-QA04 | 01, 02, 03 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA05 | 02, 03 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA06 | 02 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA07 | 02, 03 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA08 | 03 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA09 | 02, 03, 04 | pending verify / reconcile |
| US-002-QA10 | 03 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-002-QA11 | 01, 03 | provider unavailable |
| US-002-QA12 | 01, 02, 03 | ambiguous send/verify status |
| US-002-QA13 | 01, 02 | rate-limit wait |
| US-003-QA01 | 04, 06 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-003-QA02 | 06 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-003-QA03 | 01, 18 | expired session notice |
| US-003-QA04 | 06, 01 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-003-QA05 | 05, 18 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-003-QA06 | 06, 01, 19 | logout unknown (private state cleared) |
| US-003-QA07 | 04 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-003-QA08 | 05, 18 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-004-QA01 | 07, 17, 20 | confirmed empty and pagination |
| US-004-QA02 | 08, 07 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-004-QA03 | 09 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-004-QA04 | 08, 18 | role picker disabled/ineligible |
| US-004-QA05 | 07, 18 | view-only action state |
| US-004-QA06 | 09, 19 | stale conflict |
| US-004-QA07 | 08, 09, 19 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-004-QA08 | 08, 09, 18 | grant ceiling error |
| US-004-QA09 | 10 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-004-QA10 | 08, 09, 19 | confirmed mutation failure |
| US-005-QA01 | 10, 11, 18 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-005-QA02 | 10, 11, 01 | activation confirm |
| US-005-QA03 | 09, 10, 01 | mobile-change identity confirmation |
| US-005-QA04 | 09, 11 | identity confirmation required |
| US-005-QA05 | 07, 10, 18 | protected user detail |
| US-005-QA06 | 05, 18, 19 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-005-QA07 | 10, 11, 19 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-006-QA01 | 12, 13 | full actual template catalogue |
| US-006-QA02 | 14, 15, 12 | create empty role/full matrix |
| US-006-QA03 | 13, 14, 15 | copy ordinary role |
| US-006-QA04 | 14, 15, 12 | full expanded matrix |
| US-006-QA05 | 14, 19 | role-name inline error |
| US-006-QA06 | 13, 18 | protected role detail |
| US-006-QA07 | 14, 18 | disabled permission/grant ceiling |
| US-006-QA08 | 12, 18 | view-only role actions |
| US-006-QA09 | 14, 19 | stale role edit |
| US-007-QA01 | 14, 15, 13 | actual changed grants and assigned list |
| US-007-QA02 | 15, 16, 19 | stale membership |
| US-007-QA03 | 16, 13, 18 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-007-QA04 | 16, 13, 01 | activation confirm |
| US-007-QA05 | 13, 18 | view-only grant/status controls |
| US-007-QA06 | 15, 19 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-007-QA07 | 05, 18, 19 | Review actual theme, viewport, authorization and applicable interaction variants |
| US-007-QA08 | 13, 15 | assigned users history/filter/page |
| US-007-QA09 | 01, 07, 12, 18, 20 | Review actual theme, viewport, authorization and applicable interaction variants |
