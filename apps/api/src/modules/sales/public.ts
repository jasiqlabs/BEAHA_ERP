/** Purpose-bound receiving contract; no sales posting authority. */
export {priceQuote,verifyEstimatePriceQuote,verifyEstimatePriceSnapshot} from './sales-estimate-price.ts';
export type {EstimatePriceAction} from './sales-estimate-price.ts';
export {completeSale,completeEstimateSale,estimateSaleOperationStatus,parseEstimateSaleCompletion} from './sales-completion-service.ts';

export {verifyFinanceSaleQuote} from './sales-quote-service.ts';

export type {FinanceSaleParticipant} from './sales-checkout-core.ts';
export {financeSaleAccess,financeInvoiceSnapshot,renderFinanceInvoice} from './sales-finance-document.ts';
export {estimateConversionOptions} from './sales-estimate-conversion-options.ts';
export {estimateInvoiceLink} from './sales-estimate-invoice-link.ts';

/** BE16 original invoice read/lock seam; no return posting authority. */
export {originalSaleCandidates,originalSaleEligibility,returnCustomerSales} from './sales-return-source.ts';

export {complaintSaleIdentity,complaintInvoiceLink} from './sales-complaint-source.ts';

export {salesReport,financeReportSaleFacts} from './sales-report.ts';

export {salePaymentReport} from './sales-payment-report.ts';

export {saleTaxReport} from './sale-tax-report.ts';
export {saleTaxSourceLabels} from './sale-tax-report.ts';
export {saleReportChoices} from './report-choices.ts';

export {purchasingCustomerIds} from './sales-customer-directory.ts';

/** Return-owner receiving read only; original header lock required. */
export {hasLaterSaleSettlement} from './sales-settlement-service.ts';

/** Candidate read projection for existing profile/report owners; scope checked within. */
export {salesOutstandingSummary} from './sales-settlement-read.ts';
export type {SaleReturnRefs} from './sales-settlement-read.ts';

export {salesSettlementStatement} from './sales-settlement-read.ts';
