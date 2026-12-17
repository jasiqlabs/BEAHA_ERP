# BE-17 — purchase-returns: accepted static design
Version 1.0 | DELEGATED DESIGN ACCEPTED | Harness 59257a5f4a19f49090f6a7cc1a4a51dcf9ea839d. Same-agent owner-delegated review, not independent.

[Responsive atlas](uiux-assets/purchase-returns-v1.svg), SHA-256 `796a6d53cd32fc35e61a50e821ffa980586c908bc75ebd9f229366528c678be5`, Git blob `ac1d6aa707df1a218a8b1a8b1aca2a006fdebbb7`. 12 states × desktop 1440×900/tablet 768×1024/mobile 390×844 × Light/Dark = 72 actual locally rendered CairoSVG panels. Reviewed contact sheets; banner/footer wrapping refined and rerendered. Synthetic fixtures only. x=24/1488/2280; y=36+1072×(2×(ordinal−1)+theme index).

P01 directory; P02 completed source lookup; P03 original/current eligible quantities; P04 serial; P05 quantity; P06 original amount and eligible settlement; P07 refund/credit; P08 confirm; P09 committed; P10 rejected; P11 setup; P12 history. Service omits availability field; unknown uses common status check; separately authorized source drilldown. Shared loading/empty/validation/denied/stale/pending/unknown states. Actual browser/accessibility/DB/source tests NOT_RUN.

- Desktop Web 1440x900: specs/initiatives/beaha-erp/modules/identity/uiux-assets/desktop-v1.svg SHA-256 8c86a1711fbe9b6dfa67f77884fc78d1a870238210460fdd76c659b109202974; S1–S12/L9 contextual patterns.
- Tablet Web 768x1024: specs/initiatives/beaha-erp/modules/identity/uiux-assets/tablet-v1.svg SHA-256 6603f55935dfb33e05f241796e4644ab9bb5a28cfbaf84431d2d429077dedff2; S1–S12/L9 contextual patterns.
- Mobile Web 390x844: specs/initiatives/beaha-erp/modules/identity/uiux-assets/mobile-v1.svg SHA-256 175bc8254bd62f5bb3a9eabdc5621c367c3e90efa17b79f426fdee315f086a8b; S1–S12/L9 contextual patterns.
Exact case/client bindings in module.md.


## Outstanding payment receiving UI pattern — 17 December 2026
Reuse exact specs/initiatives/beaha-erp/modules/purchase-returns/uiux-assets/purchase-returns-v1.svg, SHA-256 796a6d53cd32fc35e61a50e821ffa980586c908bc75ebd9f229366528c678be5, Git blob ac1d6aa707df1a218a8b1a8b1aca2a006fdebbb7; actual bytes checked and existing rendered pattern evidence retained. P02–P08, P09–P12 already shows original source, eligible return and maximum settlement separately, configuration-required, result/history and shared unknown states. Allowed copy adapts to later receipts and clear “Payment history needs verification before this return can be completed.” Keep original return screens, quantities/condition/serial, refund/credit inputs and permission gates; no new fields without approved debt treatment. If future verified debt-first activated, present distinct debt adjustment and residual eligible supplier refund/credit read-only before confirm, no UI formula, no action until exact updated design approved. No raw IDs or finance assumptions. Desktop/tablet/mobile Light/Dark/System, old runtime states unchanged, actual visual tests NOT_RUN. US004 QA01–07 map in module.md.
