# BE-12 — Draft stories and QA
Version 0.1 | DRAFT_UNAPPROVED | Harness exact de1b8d55f8c1d6b2a53333290df64a1f8ca1ea52, DESIGN_ONLY; approved PRD/HLD unchanged. Explicit owner delegation for all module design review/approval recorded in initiative.json. Same-agent specialist draft review, not independent source QA. Prerequisite designs are planning assumptions, not delivered source; revalidate public contracts when approved/implemented. No source, actual DB/provider/visual tests or release.
Draft original IDs not approved immutable definitions. Cases require concrete fixture splitting and accepted actual QA-reference binding before final approval; no test execution.

## Draft task definitions
### US-001 — manual booking and types
Outcome: Unique booking and actual pending history.
Requirements: FR-007, FR-008, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Configure delivery type, create/edit valid booking with optional photo. No new scope.
Acceptance: US-001-QA01 | Delivery Executive; Branch Manager; authorized booking admin; authorized test fixture | Configure delivery type, create/edit valid booking with optional photo | Valid operation or review with business-readable confirmed state | Unique booking and actual pending history | Desktop Web, Tablet Web, Mobile Web
US-001-QA02 | Delivery Executive; Branch Manager; authorized booking admin; invalid or conflicting test fixture | Invalid date/type or unauthorized location/file | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; Unique booking and actual pending history | Desktop Web, Tablet Web, Mobile Web
US-001-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-001-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-001-QA05 | Booking admin; inactive delivery type | Create booking with that type | Select active delivery type | No invalid booking | Desktop Web, Tablet Web, Mobile Web
US-001-QA06 | Booking admin; missing delivery address or required date | Save | Field-specific correction | No incomplete booking | Desktop Web, Tablet Web, Mobile Web
US-001-QA07 | Branch A operator; branch B private photo ref | Attach photo | Attachment unavailable | No cross-branch file use | Desktop Web, Tablet Web, Mobile Web
US-001-QA08 | Authorized uploader; invalid or oversized file | Attach | Choose supported image | Invalid file rejected before posting | Desktop Web, Tablet Web, Mobile Web
US-001-QA09 | Authorized booking creator; expired unbound image cleanup claimed stage | Attempt attach same stage | Upload expired; select image again | No reference to deleted or claimed object; no booking partial write | Desktop Web, Tablet Web, Mobile Web
US-001-QA10 | Delivery type active when form opened; deactivated before save | Confirm new booking | Delivery type unavailable; choose active type | No booking using stale inactive type | Desktop Web, Tablet Web, Mobile Web
US-001-QA11 | Developer; isolated test database and delivered BE-12 prefix only | Boot with current/earlier migrations and delivered registrations; exercise this owner's first story and check allowed public import versus forbidden future/private import | No user UI assertion; architectural verification | No future schema/seed/route/import or private foreign persistence; positive public contract works, negative import rejected | BACKEND_ONLY (architecture and startup)
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Invalid date/type or unauthorized location/file specifically tested.
Dependencies: None.

### US-002 — delivery state
Outcome: One transition per state, accurate history and counts.
Requirements: FR-007, FR-008, FR-034/035, applicable BR/NFR.
Scope: backend owner contract and guards → expert review/fix → Web from accepted actual references → actual responsive inspection/fix → original integrated QA trace. Dispatch pending then deliver with proper permission. No new scope.
Acceptance: US-002-QA01 | Delivery Executive; Branch Manager; authorized booking admin; authorized test fixture | Dispatch pending then deliver with proper permission | Valid operation or review with business-readable confirmed state | One transition per state, accurate history and counts | Desktop Web, Tablet Web, Mobile Web
US-002-QA02 | Delivery Executive; Branch Manager; authorized booking admin; invalid or conflicting test fixture | Skip dispatch, replay or unauthorized action | Specific correction/denial, preserve valid input; no false success | No invalid mutation or unauthorized data; original state retained; One transition per state, accurate history and counts | Desktop Web, Tablet Web, Mobile Web
US-002-QA03 | View-only or wrong-location actor; same record/context | Attempt restricted write or direct unauthorized record/action; inspect allowed read | Only authorized view/actions; safe denied or unavailable | Server current role/action/scope guards enforce no forbidden write or leakage | Desktop Web, Tablet Web, Mobile Web
US-002-QA04 | Authorized actor; pending or lost response / concurrent version change | Repeat logical action using same request key or refresh current read after failure | Truthful confirmed/unknown or stale state, safe next step | No duplicate write, no stale overwrite; bounded read/retry and audit consistent | Desktop Web, Tablet Web, Mobile Web
US-002-QA05 | Delivery actor; pending booking | Mark delivered without dispatch | Dispatch first | No skipped state | Desktop Web, Tablet Web, Mobile Web
US-002-QA06 | Two actors with same pending version | Dispatch simultaneously | One confirmed; refresh other | Single transition and audit | Desktop Web, Tablet Web, Mobile Web
US-002-QA07 | Delivery actor; dispatch response lost | Replay same key | Original dispatch result | No duplicate history | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Skip dispatch, replay or unauthorized action specifically tested.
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
Draft disposition for US-003-QA06: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA07 | Cashier; eligible delivery sale retried | Complete same logical sale | Original sale/booking | Exactly one linked booking | Desktop Web, Tablet Web, Mobile Web
Draft disposition for US-003-QA07: DEFERRED_TO_OWNER sales/US-003 — original acceptance retained; not a prerequisite for standalone core or PASS.
US-003-QA08 | Root; branch has unresolved pending or dispatched booking | Attempt branch deactivation | Resolve outstanding delivery first | Delivered obligation checker denies location status change | Desktop Web, Tablet Web, Mobile Web
Verification: trace original QA through UI, API, auth, owner persistence and applicable consumer; actual isolated DB/provider/visual tests and independent source closure later, NOT_RUN. Unrelated branch or retry same sale specifically tested.
Dependencies: US-002.

## Execution progress
| Story | State | Evidence / next |
| --- | --- | --- |
| US-001 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-002 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |
| US-003 | BLOCKED | Draft design/actual visual reference approval, prerequisite contracts, full engineering adoption pending; all QA NOT_RUN. |

### Deferred integration disposition (not executed)
- US-003-QA06 → sales/US-003: BE-13 owns completed non-delivery sale. Status DEFERRED_TO_OWNER; not PASS.
- US-003-QA07 → sales/US-003: BE-13 owns sale-linked exactly-one booking. Status DEFERRED_TO_OWNER; not PASS.
