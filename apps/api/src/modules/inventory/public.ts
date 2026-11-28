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

/** BE13 read-only cart eligibility; no posting authority. */
export {reviewSaleStock} from './inventory-sale-stock.ts';
export type {SaleStockSelection} from './inventory-sale-stock.ts';

export {saleAvailability,salePhysicalMatches} from './inventory-sale-search.ts';
