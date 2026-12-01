import type {ReportKey,ReportCatalog,ReportCatalogItem,ReportColumn,ReportLocation,ReportResult,ReportCell,ReportTotal,ReportDashboard,DashboardTile,ReportSourceFilter,ReportChoices} from '@beaha/contracts';
import {array,bad,boolean,params,read,record,string} from '../identity/admin-api.ts';
import {RequestFault,requestJson} from '../../shared/api.ts';
export const reportKeys=['SALES','CUSTOMER_SALES','PURCHASE','SUPPLIER_PURCHASE','SALES_RETURN','PURCHASE_RETURN','PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK','STOCK_TRANSFER','PAYMENT_MODE','FINANCE_DO','WALLET','GST','NON_GST','ESTIMATE','DELIVERY','LEADS','COMPLAINTS','ATTENDANCE','WORKFORCE','ISSUED_PAYROLL'] as const;
export type Filters=Record<string,string|undefined>;
const dimensions=['customerId','supplierId','skuId','employeeId','deliveryType','status','state','direction','category','mode','lender','brand','product'];
export const idDimensions=new Set(['customerId','supplierId','skuId','employeeId','deliveryType']);
const keys=new Set<string>(reportKeys);
const allowed=(value:unknown,list:readonly string[])=>{const v=string(value);return list.includes(v)?v:bad();};
const text=(v:unknown)=>{const s=string(v);return s.length<=1000&&!/[\u0000-\u001f\u007f-\u009f]/u.test(s)?s:bad();};
const uuid=(v:unknown)=>{const s=string(v);return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)?s.toLowerCase():bad();};
const integer=(v:unknown,signed=false)=>{const s=string(v);return (signed?/^(0|-?[1-9][0-9]{0,38})$/:/^(0|[1-9][0-9]{0,38})$/).test(s)?s:bad();};
const qty=(v:unknown)=>{const s=string(v);return /^(0|[1-9][0-9]{0,38})(?:\.[0-9]{1,6})?$/.test(s)?s:bad();};
const key=(v:unknown):ReportKey=>{const s=string(v);return keys.has(s)?s as ReportKey:bad();};
const date=(v:unknown)=>{const s=string(v);return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s?s:bad();};
const instant=(v:unknown)=>{const s=string(v);return /^\d{4}-\d{2}-\d{2}T/.test(s)&&Number.isFinite(Date.parse(s))?s:bad();};
function bounded<T>(v:unknown,max:number,parse:(x:unknown)=>T):T[]{const a=array(v,parse);return a.length<=max?a:bad();}
function unique<T>(a:T[],f:(x:T)=>string){return new Set(a.map(f)).size===a.length?a:bad();}
function column(v:unknown):ReportColumn{const r=record(v);return {key:text(r.key),label:text(r.label),kind:allowed(r.kind,['TEXT','DATE','MINOR','QTY','COUNT','STATUS','COMPONENTS','QUANTITIES']) as ReportColumn['kind']};}
function location(v:unknown):ReportLocation{const r=record(v);return {id:uuid(r.id),name:text(r.name),type:allowed(r.type,['BRANCH','WAREHOUSE']) as ReportLocation['type'],active:boolean(r.active)};}
function columns(v:unknown){return unique(bounded(v,20,column),x=>x.key);}
export function parseCatalog(v:unknown,actions:readonly string[],policy:string):ReportCatalog{
 const r=record(v),policyVersion=integer(r.policyVersion);if(policyVersion!==policy)throw new RequestFault(409,{code:'REPORT_ACCESS_CHANGED',message:'Your report access changed. Refresh your permissions.'});
 const reports=unique(bounded(r.reports,22,(v):ReportCatalogItem=>{const x=record(v),k=key(x.key);if(!actions.includes('reports.'+k.toLowerCase()+'.view')||k==='ISSUED_PAYROLL'&&!actions.includes('attendance.payroll.view'))return bad();return {key:k,label:text(x.label),locationType:allowed(x.locationType,['ANY','BRANCH','WAREHOUSE']) as ReportCatalogItem['locationType'],dated:boolean(x.dated),dimensions:unique(bounded(x.dimensions,6,d=>allowed(d,dimensions)),d=>d),columns:columns(x.columns),available:boolean(x.available)};}),r=>r.key);
 return {reports,locations:unique(bounded(r.locations,1000,location),l=>l.id),scopeRevision:integer(r.scopeRevision),policyVersion};
}
const detailPrefixes:Partial<Record<ReportKey,{prefix:string;actions:string[]}>>={SALES:{prefix:'/sales/',actions:['sales.invoice.view']},CUSTOMER_SALES:{prefix:'/reports/SALES/',actions:['reports.sales.view']},SUPPLIER_PURCHASE:{prefix:'/reports/PURCHASE/',actions:['reports.purchase.view']},PURCHASE:{prefix:'/purchases/',actions:['purchases.view','locations.context']},SALES_RETURN:{prefix:'/sales-returns/history/',actions:['sales_returns.view','sales_returns.history']},PURCHASE_RETURN:{prefix:'/purchase-returns/history/',actions:['purchase_returns.view','purchase_returns.history']},STOCK_TRANSFER:{prefix:'/stock-transfers/',actions:['stock_transfers.view']},ESTIMATE:{prefix:'/estimates/',actions:['estimates.view','locations.context']},DELIVERY:{prefix:'/delivery/',actions:['delivery.bookings.view']},LEADS:{prefix:'/leads/',actions:['leads.view']},COMPLAINTS:{prefix:'/complaints/',actions:['complaints.view']}};
/** Group drill-down is a fresh authorized owner report, never a broad customer or supplier directory. */
export function groupReportDrilldown(source:ReportKey,path:string,applied:Filters){
 const target=source==='CUSTOMER_SALES'?{key:'SALES' as const,field:'customerId'}:source==='SUPPLIER_PURCHASE'?{key:'PURCHASE' as const,field:'supplierId'}:null;
 if(!target)return null;
 const prefix='/reports/'+target.key+'/';
 if(!path.startsWith(prefix))return bad();
 const selected=uuid(path.slice(prefix.length));
 const original=applied[target.field];
 if(original!==undefined&&original!==selected)return bad();
 return {key:target.key,filter:{locationIds:applied.locationIds,from:applied.from,to:applied.to,skuId:applied.skuId,[target.field]:selected} as Filters};
}
function cell(v:unknown,c:ReportColumn):ReportCell{
 const r=record(v);if(r.key!==c.key)return bad();
 if(c.kind==='COMPONENTS')return {key:c.key,components:r.components===null?null:bounded(r.components,600,x=>{const p=record(x);return {label:text(p.label),amount:integer(p.amount)};})};
 if(c.kind==='QUANTITIES')return {key:c.key,quantities:r.quantities===null?null:bounded(r.quantities,600,x=>{const p=record(x);return {product:text(p.product),sku:text(p.sku),unit:text(p.unit),quantity:qty(p.quantity),transit:qty(p.transit)};})};
 return {key:c.key,value:r.value===null?null:c.kind==='COUNT'?integer(r.value):c.kind==='MINOR'?integer(r.value,true):c.kind==='QTY'?qty(r.value):c.kind==='DATE'?((string(r.value).length===10)?date(r.value):instant(r.value)):text(r.value)};
}
const financeAmounts=['invoicePayable','expectedNet','customerDue','actualCustomer','remainingCustomer'] as const;
const financeColumns:Readonly<Record<string,string>>={reference:'TEXT',date:'DATE',location:'TEXT',customer:'TEXT',lender:'TEXT',doNumber:'TEXT',rawNetDisbursement:'TEXT',invoicePayable:'MINOR',expectedNet:'MINOR',customerDue:'MINOR',actualCustomer:'MINOR',remainingCustomer:'MINOR',emailStatus:'STATUS'};
function financeConservation(values:readonly unknown[]){
 const [payable,expected,due,actual,remaining]=values.map(v=>BigInt(integer(v)));
 if(payable!==expected+due||due!==actual+remaining)return bad();
}
export function parseReport(v:unknown,item:ReportCatalogItem,actions:readonly string[]):ReportResult{
 const r=record(v),k=key(r.key);if(k!==item.key)return bad();
 if(k==='FINANCE_DO'&&(!item.available||r.amountMeaning!=='EXPECTED_FINANCE_NOT_SETTLEMENT'))return bad();
 if(!actions.includes('reports.'+k.toLowerCase()+'.view')||k==='ISSUED_PAYROLL'&&!actions.includes('attendance.payroll.view'))throw new RequestFault(403,{code:'REPORT_ACCESS_CHANGED',message:'Your report access changed. Refresh your permissions.'});
 const cols=columns(r.columns);if(cols.some(c=>!item.columns.some(x=>x.key===c.key&&x.kind===c.kind)))return bad();
 if(k==='FINANCE_DO'&&(cols.length!==Object.keys(financeColumns).length||cols.some(c=>!Object.hasOwn(financeColumns,c.key)||financeColumns[c.key]!==c.kind)))return bad();
 const rows=unique(bounded(r.rows,50,v=>{const x=record(v),rowKey=integer(x.rowKey),cells=bounded(x.cells,20,y=>{const c=cols.find(c=>c.key===record(y).key);return c?cell(y,c):bad();});if(cells.length!==cols.length||new Set(cells.map(c=>c.key)).size!==cols.length)return bad();
  let detailPath:string|undefined;const d=detailPrefixes[k];if(x.detailPath!==undefined){const path=string(x.detailPath);if(['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK'].includes(k)){const parts=path.split('/');if(!actions.includes('products.master.view')||parts.length!==5||parts[0]!==''||parts[1]!=='products'||parts[3]!=='skus')return bad();uuid(parts[2]);uuid(parts[4]);}else{if(!d||!d.actions.every(a=>actions.includes(a))||!path.startsWith(d.prefix))return bad();uuid(path.slice(d.prefix.length));}detailPath=path;}
  return {rowKey,cells,...(detailPath?{detailPath}:{})};}),x=>x.rowKey);
 const totals=unique(bounded(r.totals,30,(v):ReportTotal=>{const x=record(v),kind=allowed(x.kind,['COUNT','MINOR','QTY']) as ReportTotal['kind'];return {key:text(x.key),label:text(x.label),kind,value:kind==='QTY'?qty(x.value):integer(x.value,kind==='MINOR')};}),x=>x.key);
 const empty=boolean(r.empty),total=totals.find(x=>x.key==='total');if(!total||total.kind!=='COUNT'||empty!==(total.value==='0')||empty&&rows.length)return bad();
 if(k==='FINANCE_DO'){
  if(totals.length!==financeAmounts.length+1)return bad();
  financeConservation(financeAmounts.map(k=>totals.find(t=>t.key===k&&t.kind==='MINOR')?.value));
  if(empty&&financeAmounts.some(k=>totals.find(t=>t.key===k)?.value!=='0'))return bad();
  for(const row of rows){
   const value=(k:string)=>{const c=row.cells.find(c=>c.key===k);return c&&'value' in c?c.value:null;};
   if(cols.some(c=>value(c.key)===null)||!/^\d+(?:\.\d{1,6})?$/.test(String(value('rawNetDisbursement')))||value('expectedNet')==='0')return bad();
   financeConservation(financeAmounts.map(value));
  }
 }
 const nextCursor=r.nextCursor===null?null:string(r.nextCursor);if(nextCursor!==null&&(empty||!/^[A-Za-z0-9_-]+$/.test(nextCursor)||nextCursor.length>4096))return bad();
 return {key:k,columns:cols,rows,totals,scopeLabel:text(r.scopeLabel),snapshotAt:instant(r.snapshotAt),empty,nextCursor,amountMeaning:r.amountMeaning===null?null:text(r.amountMeaning)};
}
function sourceFilter(v:unknown,c:ReportCatalog):ReportSourceFilter{const r=record(v);if(Object.keys(r).some(k=>!['locationIds','from','to','status'].includes(k)))return bad();const out:ReportSourceFilter={};if(r.locationIds!==undefined){const s=string(r.locationIds),ids=s.split(',').map(uuid);if(ids.length>100||new Set(ids).size!==ids.length||ids.some(id=>!c.locations.some(l=>l.id===id)))return bad();out.locationIds=s;}if(r.from!==undefined)out.from=date(r.from);if(r.to!==undefined)out.to=date(r.to);if(r.status!==undefined)out.status=text(r.status);return out;}
export function parseDashboard(v:unknown,c:ReportCatalog):ReportDashboard{
 const r=record(v),tiles=unique(bounded(r.tiles,4,(v):DashboardTile=>{const x=record(v),k=key(x.key),status=allowed(x.status,['READY','EMPTY','UNAVAILABLE']) as DashboardTile['status'];if(!c.reports.some(r=>r.key===k))return bad();const count=x.actualCount===undefined?undefined:integer(x.actualCount);if(status==='UNAVAILABLE'?count!==undefined:count===undefined||(status==='EMPTY')!==(count==='0'))return bad();return {key:k,label:text(x.label),status,...(count!==undefined?{actualCount:count}:{}),asOf:instant(x.asOf),sourceFilter:sourceFilter(x.sourceFilter,c)};}),t=>t.key);return {tiles,from:date(r.from),to:date(r.to)};
}
export const reportApi={
 async catalog(actions:readonly string[],policy:string){return parseCatalog(await read('/reports/catalog'),actions,policy);},
 async report(item:ReportCatalogItem,filter:Filters,cursor:string|undefined,actions:readonly string[]){return parseReport(await read('/reports/'+item.key+params({...filter,cursor,limit:25})),item,actions);},
 async dashboard(c:ReportCatalog,filter:Filters){return parseDashboard(await requestJson('/dashboard'+params(filter),{signal:AbortSignal.timeout(20000)}),c);}
};
export type NamedOption={id:string;label:string};
export async function namedOptions(item:ReportCatalogItem,field:string,filter:Filters,search:string):Promise<ReportChoices>{
 if(!item.dimensions.includes(field)||!idDimensions.has(field))return bad();
 const r=record(await read('/reports/'+item.key+'/options'+params({field,search,locationIds:filter.locationIds,...(item.dated?{from:filter.from,to:filter.to}:{})})));
 return {items:unique(bounded(r.items,50,v=>{const x=record(v);return {id:uuid(x.id),label:text(x.label)};}),x=>x.id),hasMore:boolean(r.hasMore)};
}
export function minorText(v:string){const n=BigInt(v),a=n<0n?-n:n;return (n<0n?'−':'')+'₹ '+(a/100n).toLocaleString('en-IN')+'.'+(a%100n).toString().padStart(2,'0');}
export function displayStatus(v:string){return v.toLowerCase().replaceAll('_',' ').replace(/^./,c=>c.toUpperCase());}
export function dateText(v:string){return v.length===10?new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(v+'T00:00:00Z')):new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(v));}
