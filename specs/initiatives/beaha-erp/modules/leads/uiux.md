# BE-18 — leads: accepted static design
Version 1.0 | DELEGATED DESIGN ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d. Same-agent owner-delegated review, not independent.

[Responsive atlas](uiux-assets/leads-v1.svg), SHA-256 `510c12b0d2307efb33ab399a1a3b10bf8a0bc3b65a24e56dbfb01f232a8fdd7a`, Git blob `77d95e697984f93e1f33c3e9d0a32b642ec23503`. 11 states × desktop 1440×900/tablet 768×1024/mobile 390×844 × Light/Dark = 66 actual locally rendered CairoSVG panels. Reviewed contact sheets; banner/footer wrapping refined and rerendered. Synthetic fixtures only. x=24/1488/2280; y=36+1072×(2×(ordinal−1)+theme index).

L01 directory/search; L02 manual or linked contact; L03 product or manual interest; L04 detail/edit; L05 eligible employee assignment; L06 explicit appointment; L07 status; L08 five statuses; L09 history; L10 assignment unavailable; L11 date/time required. Status scheduled opens L06, no silent historic date. Current grants determine controls; converted is status only. Shared loading/empty/validation/denied/stale/pending/unknown states. Actual browser/accessibility/DB/source tests NOT_RUN.

- Desktop Web 1440x900: specs/initiatives/beaha-erp/modules/identity/uiux-assets/desktop-v1.svg SHA-256 8c86a1711fbe9b6dfa67f77884fc78d1a870238210460fdd76c659b109202974; S1–S12/L9 contextual patterns.
- Tablet Web 768x1024: specs/initiatives/beaha-erp/modules/identity/uiux-assets/tablet-v1.svg SHA-256 6603f55935dfb33e05f241796e4644ab9bb5a28cfbaf84431d2d429077dedff2; S1–S12/L9 contextual patterns.
- Mobile Web 390x844: specs/initiatives/beaha-erp/modules/identity/uiux-assets/mobile-v1.svg SHA-256 175bc8254bd62f5bb3a9eabdc5621c367c3e90efa17b79f426fdee315f086a8b; S1–S12/L9 contextual patterns.
Exact case/client bindings in module.md.
