/** Transaction-local hints, never a durable event store or authorization. */
const permissions={
 stock:['inventory.stock.view','inventory.movement.view','inventory.serial.view','products.catalog.view','reports.product_inventory.view','reports.branch_stock.view','reports.warehouse_stock.view'],
 purchase:['purchases.view','reports.purchase.view','reports.supplier_purchase.view','reports.gst.view','reports.non_gst.view'],
 sale:['sales.history.view','sales.invoice.view','sales.receipt.view','reports.sales.view','reports.customer_sales.view','reports.payment_mode.view','reports.finance_do.view','reports.gst.view','reports.non_gst.view'],
 wallet:['wallet.balance_view','wallet.history_view','reports.wallet.view'],
 transfer:['stock_transfers.view','reports.stock_transfer.view'],
 delivery:['delivery.dashboard.view','delivery.bookings.view','reports.delivery.view'],
 estimate:['estimates.view','reports.estimate.view'],
 lead:['leads.view','reports.leads.view'],
 complaint:['complaints.view','reports.complaints.view'],
 journal:['journals.view'],
 accounts:['journals.accounts.view'],
 salesReturn:['sales_returns.view','reports.sales_return.view'],
 purchaseReturn:['purchase_returns.view','reports.purchase_return.view'],
 attendance:['attendance.records.view','reports.attendance.view'],
} as const;
export type WorkspaceTopic=keyof typeof permissions;
export type WorkspaceChange=Readonly<{topic:WorkspaceTopic;location:string|null}>;
export type WorkspaceStreamScope=Readonly<{all:boolean;locations:ReadonlySet<string>}>;
export type WorkspaceStreamAudience=Readonly<{actions:readonly string[];scope:WorkspaceStreamScope}>;
const pending=new WeakMap<object,Map<string,WorkspaceChange>>();
export function beginWorkspaceChanges(tx:object){const map=new Map<string,WorkspaceChange>();pending.set(tx,map);return map;}
export function finishWorkspaceChanges(tx:object){pending.delete(tx);}
export function noteWorkspaceChange(tx:object,location:string|null,...topics:WorkspaceTopic[]){
 const map=pending.get(tx);if(!map)return;
 for(const topic of topics){if(location===null&&topic!=='accounts')continue;if(map.size>=64)break;map.set(topic+'|'+(location??''),{topic,location});}
}
export function canReceiveWorkspaceChange(a:WorkspaceStreamAudience,c:WorkspaceChange){
 if(!permissions[c.topic].some(p=>a.actions.includes(p)))return false;
 return c.location===null?c.topic==='accounts':a.scope.all||a.scope.locations.has(c.location);
}
