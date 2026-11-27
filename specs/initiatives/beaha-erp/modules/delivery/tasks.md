# BE-12 — Approved stories and QA
Version 1.0 | DELEGATED PLANNING ACCEPTED | Harness exact 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d, NONPRODUCTION_ENGINEERING. Owner-delegated design review, not independent. All actual tests NOT_RUN; exact references in module.md.

## Approved task definitions
### US-001 — manual booking and types
Outcome: Unique booking and actual pending history.
Requirements: FR-007, FR-008, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Configure delivery type, create/edit valid booking with optional photo. No new scope.
Acceptance: US-001-QA01 | Authorized type administrator creates active Example home delivery; booking operator in A | Create manual contact booking for tomorrow, choose active type, enter instructions, stage optional image; save and reopen, then edit permitted pending schedule | One business booking number, pending status and confirmed changes | One booking, original pending history, exact contact/type snapshots, version/audit and optional bound stage committed; no POS dependency | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Booking operator with A grant; separate invalid date, inactive type, missing address, B-location and unauthorized stage fixtures | Attempt each save independently | Specific correction or safe denial; permitted values retained | No invalid/cross-scope booking, file bind or success audit; no protected disclosure | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Booking admin; inactive delivery type | Create booking with that type | Select active delivery type | No invalid booking | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Booking admin; missing delivery address or required date | Save | Field-specific correction | No incomplete booking | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Branch A operator; branch B private photo ref | Attach photo | Attachment unavailable | No cross-branch file use | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Authorized uploader; invalid or oversized file | Attach | Choose supported image | Invalid file rejected before posting | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Authorized booking creator; expired unbound image cleanup claimed stage | Attempt attach same stage | Upload expired; select image again | No reference to deleted or claimed object; no booking partial write | Desktop Web, Tablet Web, Mobile Web
US-001-QA10 | Delivery type active when form opened; deactivated before save | Confirm new booking | Delivery type unavailable; choose active type | No booking using stale inactive type | Desktop Web, Tablet Web, Mobile Web
US-001-QA11 | Developer; isolated test database and delivered BE-12 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
US-001-QA12 | Operator has A booking create, minimal customer lookup, no customer edit; existing customer in A and independent manual-contact fixture | Select existing customer then alter submitted identity inconsistently; separately create booking with manually entered valid contact | Reject conflicting selected identity; manual contact booking allowed | Existing customer master unchanged; manual contact snapshot does not create master customer; scope and purpose enforced | Desktop Web, Tablet Web, Mobile Web
US-001-QA13 | Pending booking has current bound photo; A editor lacks photo_upload, B actor lacks record/photo_view; authorized A actor has both | Attempt replace/remove without upload grant, direct foreign photo read, then permitted replace | Unavailable on denied paths; actual current authorized image only | No unauthorized bind/read/removal; permitted replacement preserves protected historical reference, current route never serves prior arbitrary file | Desktop Web, Tablet Web, Mobile Web
Verification: trace QA01–13 through actual scoped booking/type, minimal customer purpose, private stage and current photo API; test isolated DB uniqueness, version, cleanup claim/bind race, file bytes and direct denial; prefix QA11 backend-only. All NOT_RUN.
Dependencies: None.

### US-002 — delivery state
Outcome: One transition per state, accurate history and counts.
Requirements: FR-007, FR-008, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Dispatch pending then deliver with proper permission. No new scope.
Acceptance: US-002-QA01 | Authorized dispatch and deliver actors; actual pending booking in A | Dispatch then mark delivered with current versions, inspect history | Pending → Dispatched → Delivered; actual confirmation and actor/time | One history row per legal transition; each version, status and audit atomic; no extra booking | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | A pending booking, separate actors without deliver/dispatch permission and a stale version | Attempt skip, illegal state change and stale write independently | Dispatch first, action unavailable or reload guidance | No illegal transition, duplicate history or foreign disclosure | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Delivery actor; pending booking | Mark delivered without dispatch | Dispatch first | No skipped state | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Two actors with same pending version | Dispatch simultaneously | One confirmed; refresh other | Single transition and audit | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Delivery actor; dispatch response lost | Replay same key | Original dispatch result | No duplicate history | Desktop Web, Tablet Web, Mobile Web
US-002-QA08 | Actual dispatched and delivered bookings; actor otherwise has edit permission | Attempt changing customer, date, type or photo via direct PATCH | Booking already dispatched/delivered; read-only detail | No post-dispatch mutation, history preserved | Desktop Web, Tablet Web, Mobile Web
US-002-QA09 | Valid pending booking; isolated audit/history insertion failure at dispatch | Confirm dispatch and reload after known rollback | Could not save status; pending remains | Status/version/history/operation/audit roll back together; same key safe only after outcome established | Desktop Web, Tablet Web, Mobile Web
Verification: trace QA01–09 through actual state actions, operation status, history and audit; simultaneous requests, late rollback and immutable post-dispatch records. All NOT_RUN.
Dependencies: US-001.

### US-003 — Manual delivery dashboard and sale-link contract
Outcome: Manual booking dashboard counts reconcile with its own records; sale-link contract is available to BE-13, not required for BE-12 completion.
Requirements: FR-007, FR-008, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Filter actual manual booking counts/list by allowed branch/date; later sale-link integration belongs to BE-13. No new scope.
Acceptance: US-003-QA01 | Delivery Executive; Branch Manager; authorized booking admin; authorized test fixture | Filter manual booking counts/list by permitted branch/date | Counts and filtered records agree, only authorized branch choices | Counts from actual manual booking rows; POS link absent until BE-13 | Desktop Web, Tablet Web, Mobile Web
US-003-QA02 | Delivery Executive; Branch Manager; authorized booking admin; invalid or conflicting test fixture | Request unrelated branch booking dashboard directly | No permitted records or safe denial | Counts/list identical scope predicate; no cross-location leak | Desktop Web, Tablet Web, Mobile Web
US-003-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-003-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-003-QA05 | Manager; A-only grant | Filter B dashboard | No permitted records | Counts and lists same scope | Desktop Web, Tablet Web, Mobile Web
US-003-QA06 | Cashier; sale with no delivery | Complete sale | Sale confirmed; no delivery booking | No unintended booking | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA06: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA07 | Cashier; eligible delivery sale retried | Complete same logical sale | Original sale/booking | Exactly one linked booking | Desktop Web, Tablet Web, Mobile Web
Disposition for US-003-QA07: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA08 | Root; branch has unresolved pending or dispatched booking | Attempt branch deactivation | Resolve outstanding delivery first | Delivered obligation checker denies location status change | Desktop Web, Tablet Web, Mobile Web
US-003-QA09 | A fixtures: 2 pending today, 3 pending future, 2 dispatched, 1 delivered; B has separate records | Filter inclusive A dates and open pending and scheduled drilldowns; apply status/search to list | Total 8, pending 5, scheduled 3 within pending, dispatched 2, delivered 1; list matches selected subset | Scope/date predicate shared; status/search only narrow list; no double counting, no B counts | Desktop Web, Tablet Web, Mobile Web
US-003-QA10 | Isolated BE-12 owner database with active type and synthetic opaque source ref, no BE-13 installed | Invoke typed createForSale in test UoW twice with same ref; exercise rollback on a separate fixture | No UI; typed single result and rollback | One linked booking/history for committed synthetic reference, failed transaction leaves none; real sale integration remains deferred | BACKEND_ONLY (isolated owner facade contract)
US-003-QA11 | Root; branch with unresolved pending delivery, then actual dispatch and delivery completed | Attempt deactivation before resolution, then after delivery under ordinary location rules | Block first; after resolution normal location validation | Current BE-12 checker and sorted branch lock prevent orphan booking; no automatic deactivation or bypass of other obligations | Desktop Web, Tablet Web, Mobile Web
Verification: trace QA01–11 through current dashboard/list scope, date and state projection, location obligation and typed owner facade; QA10 backend-only. Original QA06/07 remain BE-13 receiving integration; no false sale or runtime evidence. All NOT_RUN.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Exact Planning approved; delivered BE-02/06 and transitive identity plus local preceding story required; all QA NOT_RUN. |
| US-002 | BLOCKED | Exact Planning approved; delivered BE-02/06 and transitive identity plus local preceding story required; all QA NOT_RUN. |
| US-003 | BLOCKED | Exact Planning approved; delivered BE-02/06 and transitive identity plus local preceding story required; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-003-QA06 → sales/US-003: BE-13 owns completed non-delivery sale. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA07 → sales/US-003: BE-13 owns sale-linked exactly-one booking. Status DEFERRED_TO_OWNER; not PASS.
