/** BE07 candidate owner boundary; consuming BE08 requires actual dependency clearance. No HTTP exposure. */
export {addPurchaseStock} from './inventory-purchase-stock.ts';
export type {PurchaseStockCommand,PurchaseStockLine} from './inventory-purchase-stock.ts';

export {purchaseStockContribution} from './inventory-purchase-contribution.ts';

/** BE09 same-transaction stock owner boundary. No direct inventory persistence in STN. */
export {reviewTransferStock,dispatchTransferStock} from './inventory-transfer-stock.ts';
export type {TransferSelection,TransferStockLine,TransferPrepared} from './inventory-transfer-policy.ts';

export {transferDocumentUnits} from './inventory-transfer-stock.ts';

export {transferStockOptions,transferUnitOptions} from './inventory-transfer-stock.ts';

export {canonicalTransferReceipt,receiveTransferStock} from './inventory-transfer-receipt.ts';

/** BE13 cart eligibility and internal same-transaction completion participant. */
export {reviewSaleStock,lockSaleStockForCompletion} from './inventory-sale-stock.ts';
export type {SaleStockSelection} from './inventory-sale-stock.ts';

export {saleAvailability,salePhysicalMatches,historicalSaleIdentifiers} from './inventory-sale-search.ts';

/** BE16 original sold unit read seam; no stock posting authority. */
export {eligibleSoldReturnUnits} from './inventory-return-source.ts';
export type {OriginalSoldUnit} from './inventory-return-source.ts';

/** BE16 nonproduction return stock participant; caller holds the exclusive original sale guard. */
export {returnUnits} from './inventory-sales-return.ts';
export type {SalesReturnStockCommand,SalesReturnStockLine} from './inventory-sales-return.ts';

/** BE17 original acquisition and current stock read seam; no posting. */
export {eligiblePurchaseReturnStock} from './inventory-purchase-return-source.ts';
export type {PurchaseReturnSourceLine} from './inventory-purchase-return-source.ts';

/** BE17 same-transaction supplier return stock deduction; caller holds original purchase lock. */
export {removePurchaseReturnStock} from './inventory-purchase-return-stock.ts';
export type {PurchaseReturnStockLine,PurchaseReturnStockCommand} from './inventory-purchase-return-stock.ts';

export {complaintPhysicalMatches,complaintPhysicalIdentity} from './inventory-complaint-source.ts';

export {inventoryReport} from './inventory-report.ts';
export {inventoryReportChoices} from './report-choices.ts';
