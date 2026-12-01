/** Transaction-local hints, never a durable event store or authorization.
 * Each owner marks only its committed changes; no location or topic is sent
 * to the browser. Global topics are limited to actual shared directories. */
const permissions={
 stock:['inventory.stock.view','inventory.movement.view','inventory.serial.view','reports.product_inventory.view','reports.branch_stock.view','reports.warehouse_stock.view'],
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
 attendance:['attendance.records.view','reports.attendance.view','attendance.payroll.view'],
 attendanceSetup:['attendance.settings.view','attendance.roster.view'],
 payroll:['attendance.payroll.view'],
 payrollPolicy:['attendance.payroll_policy.view','attendance.payroll.view'],
 ownAttendance:['attendance.own.history'],
 ownPayslip:['attendance.own.payslips'],
 master:['products.master.view'],
 catalog:['products.catalog.view'],
 pricing:['products.pricing.view'],
 cost:['products.cost.view'],
 tax:['products.tax.view'],
 customer:['customers.view'],
 supplier:['suppliers.view'],
 discountRules:['discounts.rules.view'],
 coupons:['discounts.coupons.view'],
 financeProvider:['finance.providers.view'],
} as const;
export type WorkspaceTopic=keyof typeof permissions;
export type WorkspaceChange=Readonly<{topic:WorkspaceTopic;location:string|null;employeeId?:string}>;
export type WorkspaceStreamScope=Readonly<{all:boolean;locations:ReadonlySet<string>;activeLocations?:ReadonlySet<string>;activeBranches?:ReadonlySet<string>;employeeId?:string}>;
export type WorkspaceStreamAudience=Readonly<{actions:readonly string[];scope:WorkspaceStreamScope}>;
const globalTopics=new Set<WorkspaceTopic>(['accounts','master','catalog','pricing','cost','tax','customer','supplier','discountRules','coupons','financeProvider']);
const pending=new WeakMap<object,Map<string,WorkspaceChange>>();
export function beginWorkspaceChanges(tx:object){const map=new Map<string,WorkspaceChange>();pending.set(tx,map);return map;}
export function finishWorkspaceChanges(tx:object){pending.delete(tx);}
export function noteWorkspaceChange(tx:object,location:string|null,...topics:WorkspaceTopic[]){
 const map=pending.get(tx);if(!map)return;
 for(const topic of topics){if(location===null&&!globalTopics.has(topic))continue;if(map.size>=64)break;map.set(topic+'|'+(location??''),{topic,location});}
}
export function noteWorkspaceEmployeeChange(tx:object,employeeId:string,topic:'ownAttendance'|'ownPayslip'){
 const map=pending.get(tx);if(!map||map.size>=64)return;map.set(topic+'|'+employeeId,{topic,location:null,employeeId});
}
export function canReceiveWorkspaceChange(a:WorkspaceStreamAudience,c:WorkspaceChange){
 const has=(key:string)=>a.actions.includes(key),scope=a.scope;
 if(c.topic==='ownAttendance'||c.topic==='ownPayslip')return !!c.employeeId&&scope.employeeId===c.employeeId&&has('employees.portal.access')&&permissions[c.topic].some(has);
 const branchAccess=scope.all||!!scope.activeBranches?.size;
 const locationAccess=scope.all||!!scope.activeLocations?.size;
 const catalog=has('products.catalog.view')&&has('locations.context')&&branchAccess;
 if(c.location===null){
  if(!globalTopics.has(c.topic)||!permissions[c.topic].some(has))return false;
  if(c.topic==='customer'||c.topic==='catalog')return has('locations.context')&&branchAccess;
  if(c.topic==='supplier')return scope.all||has('locations.context')&&locationAccess;
  if(c.topic==='pricing')return has('products.master.view')||catalog;
  if(c.topic==='cost')return has('products.master.view');
  return true;
 }
 if(!scope.all&&!scope.locations.has(c.location))return false;
 if(c.topic==='stock'&&catalog&&(scope.all||scope.activeBranches?.has(c.location)))return true;
 if(c.topic==='wallet')return has('reports.wallet.view')||has('customers.lookup')&&has('locations.context')&&(has('wallet.balance_view')||has('wallet.history_view'));
 return permissions[c.topic].some(has);
}
