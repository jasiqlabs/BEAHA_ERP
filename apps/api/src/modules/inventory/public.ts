/** BE07 candidate owner boundary; consuming BE08 requires actual dependency clearance. No HTTP exposure. */
export {addPurchaseStock} from './inventory-purchase-stock.ts';
export type {PurchaseStockCommand,PurchaseStockLine} from './inventory-purchase-stock.ts';

export {purchaseStockContribution} from './inventory-purchase-contribution.ts';
