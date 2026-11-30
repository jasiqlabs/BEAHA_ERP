# BE-16 — sales-returns: accepted static design
Version 1.0 | DELEGATED DESIGN ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d. Same-agent owner-delegated review, not independent.

[Responsive atlas](uiux-assets/sales-returns-v1.svg), SHA-256 `6d9ee83d88956cb6795fa6f8fc2eff353891d89f4a94cc95d15633214aa23170`, Git blob `d56861a8b5ff05066204a4eb3929ef1a6a760eef`. 12 states × desktop 1440×900/tablet 768×1024/mobile 390×844 × Light/Dark = 72 actual locally rendered CairoSVG panels. Reviewed contact sheets; banner/footer wrapping refined and rerendered. Synthetic fixtures only. x=24/1488/2280; y=36+1072×(2×(ordinal−1)+theme index).

R01 directory; R02 original lookup; R03 eligible lines; R04 serial/condition; R05 partial quantity; R06 return value versus refundable amount; R07 settlement; R08 confirm; R09 committed result; R10 rejected eligibility; R11 configuration required; R12 immutable history. Service uses no physical condition. Unknown outcome uses common status check; source drilldown separately authorized. Shared loading/empty/validation/denied/stale/pending/unknown states. Actual browser/accessibility/DB/source tests NOT_RUN.

- Desktop Web 1440x900: specs/initiatives/beaha-erp/modules/identity/uiux-assets/desktop-v1.svg SHA-256 8c86a1711fbe9b6dfa67f77884fc78d1a870238210460fdd76c659b109202974; S1–S12/L9 contextual patterns.
- Tablet Web 768x1024: specs/initiatives/beaha-erp/modules/identity/uiux-assets/tablet-v1.svg SHA-256 6603f55935dfb33e05f241796e4644ab9bb5a28cfbaf84431d2d429077dedff2; S1–S12/L9 contextual patterns.
- Mobile Web 390x844: specs/initiatives/beaha-erp/modules/identity/uiux-assets/mobile-v1.svg SHA-256 175bc8254bd62f5bb3a9eabdc5621c367c3e90efa17b79f426fdee315f086a8b; S1–S12/L9 contextual patterns.
Exact case/client bindings in module.md.

## 30 November 2026 — owner-approved BE-16 sales return policy
Reuse existing approved R02–R05 eligibility, R06 reviewed value vs maximum verified settlement, R07/R08 settlement/confirmation, R10/R11 rejected/configuration required, R09/R12 history/result. Distinct reviewed return and eligible settlement amounts; unpaid shows zero cap; partially paid capped; finance-linked or absent verified rule displays configuration-required and no unsupported confirmation. No UUID/token/internal policy digest, no UI-inferred permissions. Same actor states desktop/tablet/mobile Light/Dark. US-001 review only; US-002 current authorized confirmation. Existing atlas digest, references and QA mappings retained; affected runtime inspection NOT_RUN.

R06 signed original invoice round-off: reuse the approved reviewed-value/maximum-settlement summary ReadField pattern. When the server returns a nonzero verified signed document adjustment, display “Allocated original invoice round-off” as a signed currency amount alongside the reviewed return value; zero/absent adjustment adds no row. Preserve original R06/R11 layout/state and all responsive theme mappings; no client calculation of business entitlement, new action, or internal field/ID display. Applicable visual inspection remains NOT_RUN until actual affected source is rendered.
