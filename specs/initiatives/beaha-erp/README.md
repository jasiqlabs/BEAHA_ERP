# BEAHA ERP — Greenfield initiative

Status: BR_BASELINE_CAPTURED; PRD not started. Authorized branch: `feature/beaha-greenfield-planning-20261126`. Original agreement: BEAHA_Software_Development_Deal_Agreement_Final.docx (25 November 2026), SHA-256 `70fd0b73de072a07db8ca9e9d1f6dd8ae40af90f912849f391b82a75e91039fa`, preserved in Project. Client signature/commencement not independently verified.

## Canonical sources
- [BR](br.md) — verbatim requirements, including full Schedule A, platform and delivery/scope clauses; no commercial pricing/identifiers/signatures copied.
- [BR addendum](br-addendum.md) — separate original owner OTP requirement.
- [UX research](ux-research.md) — pre-PRD market and design evidence, proposals only, not approved design or new scope.
- [Product engineering contract](../../../AGENTS.md).
- [Project setup](../../../docs/PROJECT_SETUP.md).

## BR verification — 2026-11-26
Source DOCX inspected directly with python-docx; normalized text in original order checked against the GitHub file read-back. Nine source blocks (platform/overview; §§5–8; seven Schedule A page groups), all matched by per-block normalized text fingerprints and total 257 entries (244 nonempty paragraphs, 13 table rows). Formatting normalization removes bullet/heading/table Markdown syntax and collapses whitespace only. 148 Schedule A bullets; 17 delivery/scope bullets; 10 numbered Finance DO steps; both tables complete (4 institutions, 7 report categories). BR commit `3ac9d64290a988077b7af38159d99ddf058c210b`, blob `0399af1e154850d826019983054a78f97ab48f45`. Review: source completeness self-review + deterministic content check; independent reviewer not invoked. No runtime or implementation checks applicable. No scope rewritten or approved by this check.

## Workflow state
| Stage | State |
| --- | --- |
| BR capture | Verified transcription |
| PRD | Not started; next stage |
| HLD | Not started; requires approved PRD |
| Module planning / applicable DLD / UIUX | Not started; requires approved HLD |
| User stories / QA | Not started; requires planning and applicable design approval |
| Development / independent QA / release | Not authorized |

Use latest central Harness main checked on every entry, record exact commit and review compatibility before adoption. Owner explicitly requested latest main on 26 Nov 2026. Current observed release `4f88a4c3b723788f4892d5b71981c8066ffa8e9f` (#62); pending independent review/regression evidence and root candidate warning remain disclosed. No fake approval records; create actual stage approvals per current skill at their respective gates. No empty placeholder PRD/HLD or task definitions. Next: requirements-led PRD only when authorized and Harness adoption gate resolved.
