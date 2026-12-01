import {id,invalid,denied,pageInput} from '../identity/public.ts';

/** Approved FR-031 catalog, not an installed adapter or delivered permission list. */
export const REPORTS={
 SALES:{label:'Sales',location:'BRANCH',dated:true,dimensions:['customerId','skuId']},
 CUSTOMER_SALES:{label:'Customer-wise sales',location:'BRANCH',dated:true,dimensions:['customerId','skuId']},
 PURCHASE:{label:'Purchases',location:'ANY',dated:true,dimensions:['supplierId','skuId']},
 SUPPLIER_PURCHASE:{label:'Supplier-wise purchases',location:'ANY',dated:true,dimensions:['supplierId','skuId']},
 SALES_RETURN:{label:'Sales returns',location:'BRANCH',dated:true,dimensions:['customerId','skuId']},
 PURCHASE_RETURN:{label:'Purchase returns',location:'ANY',dated:true,dimensions:['supplierId','skuId']},
 PRODUCT_INVENTORY:{label:'Product inventory',location:'ANY',dated:false,dimensions:['skuId','product']},
 BRANCH_STOCK:{label:'Branch stock',location:'BRANCH',dated:false,dimensions:['skuId','product']},
 WAREHOUSE_STOCK:{label:'Warehouse stock',location:'WAREHOUSE',dated:false,dimensions:['skuId','product']},
 STOCK_TRANSFER:{label:'Stock transfers',location:'ANY',dated:true,dimensions:['skuId','state']},
 PAYMENT_MODE:{label:'Payment mode',location:'ANY',dated:true,dimensions:['mode','direction','customerId','supplierId']},
 FINANCE_DO:{label:'Finance DO',location:'BRANCH',dated:true,dimensions:['lender','customerId']},
 WALLET:{label:'Customer wallet',location:'BRANCH',dated:true,dimensions:['customerId']},
 GST:{label:'GST summary',location:'ANY',dated:true,dimensions:['customerId','supplierId','skuId','direction','category']},
 NON_GST:{label:'Non-GST summary',location:'ANY',dated:true,dimensions:['customerId','supplierId','skuId','direction','category']},
 ESTIMATE:{label:'Estimates',location:'BRANCH',dated:true,dimensions:['customerId','skuId','status']},
 DELIVERY:{label:'Delivery bookings',location:'BRANCH',dated:true,dimensions:['customerId','deliveryType','status']},
 LEADS:{label:'Leads',location:'BRANCH',dated:true,dimensions:['employeeId','product','status']},
 COMPLAINTS:{label:'Complaints',location:'BRANCH',dated:true,dimensions:['skuId','product','brand','status']},
 ATTENDANCE:{label:'Attendance',location:'ANY',dated:true,dimensions:['employeeId','status']},
 WORKFORCE:{label:'Current workforce',location:'ANY',dated:false,dimensions:[]},
 ISSUED_PAYROLL:{label:'Issued payroll',location:'ANY',dated:true,dimensions:[]}
} as const;
export type ReportKey=keyof typeof REPORTS;
export type ReportLocation={id:string;name:string;type:'BRANCH'|'WAREHOUSE';active:boolean};
export function reportKey(v:unknown):ReportKey{
 if(typeof v!=='string'||!Object.hasOwn(REPORTS,v))throw denied();return v as ReportKey;
}
export function reportAction(key:ReportKey){return 'reports.'+key.toLowerCase()+'.view';}
export function reportRequiredActions(key:ReportKey){return [reportAction(key),...(key==='ISSUED_PAYROLL'?['attendance.payroll.view']:[])];}
function date(v:unknown,field:string){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid(field,'Choose a valid report date.');
 const n=new Date(v+'T00:00:00Z');if(!Number.isFinite(+n)||n.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid report date.');
 return v;
}
export function dateRange(from:unknown,to:unknown,today:string){
 const current=date(today,'to'),first=current.slice(0,7)+'-01';
 if((from===undefined)!==(to===undefined))throw invalid('to','Choose both report dates.');
 const start=from===undefined?first:date(from,'from'),end=to===undefined?current:date(to,'to');
 if(start>end||(Date.parse(end)-Date.parse(start))/86400000>=366)throw invalid('to','Choose a date range of up to 366 calendar days.');
 return {from:start,to:end};
}
function selectedLocations(v:unknown){
 if(v===undefined)return undefined;
 if(typeof v!=='string'||!v||v.length>3700)throw invalid('locationIds','Choose up to 100 distinct authorized locations.');
 const refs=v.split(',').map(x=>id(x,'locationIds')).sort();
 if(refs.length>100||new Set(refs).size!==refs.length)throw invalid('locationIds','Choose up to 100 distinct authorized locations.');
 return refs;
}
const idFields=new Set(['customerId','supplierId','skuId','employeeId']);
function dimension(v:unknown,k:string){
 if(idFields.has(k))return id(v,k);
 if(typeof v!=='string'||!v.trim()||[...v.trim()].length>120||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v))throw invalid(k,'Choose a valid report filter.');
 return v.trim();
}
/** Shape validation only. The source owner must validate its exact business enum/reference and permissions. */
export function reportInput(key:ReportKey,raw:unknown,today:string){
 const d=REPORTS[key],allowed= ['locationIds',...(d.dated?['from','to']:[]),...d.dimensions];
 const {q,limit,cursor}=pageInput(raw,allowed);
 const dimensions:Record<string,string>={};
 for(const k of d.dimensions)if(q[k]!==undefined)dimensions[k]=dimension(q[k],k);
 return {locationIds:selectedLocations(q.locationIds),...(d.dated?dateRange(q.from,q.to,today):{}),dimensions,limit,cursor};
}
/** Called only with the actual location owner's current authorized projection, never client scope. */
export function scopedLocations(key:ReportKey,authorized:readonly ReportLocation[],selected?:readonly string[]){
 const type=REPORTS[key].location,eligible=authorized.filter(l=>type==='ANY'||l.type===type),byId=new Map(eligible.map(l=>[l.id,l]));
 if(selected){if(new Set(selected).size!==selected.length||selected.some(v=>!byId.has(v)))throw denied();return selected.map(v=>byId.get(v)!);}
 return [...byId.values()].sort((a,b)=>a.id.localeCompare(b.id));
}
export const REPORT_LIMITS=Object.freeze({page:50,perActor:2,instance:4,statementMs:10000});
/** Per-instance bounded admission; do not queue requests or retry under contention. */
export class ReportAdmission{
 private readonly counts=new Map<string,number>();
 private active=0;
 tryAcquire(actor:string):(()=>void)|null{
  const n=this.counts.get(actor)??0;if(n>=REPORT_LIMITS.perActor||this.active>=REPORT_LIMITS.instance)return null;
  this.active++;this.counts.set(actor,n+1);let released=false;
  return ()=>{if(released)return;released=true;this.active--;const remaining=(this.counts.get(actor)??1)-1;if(remaining===0)this.counts.delete(actor);else this.counts.set(actor,remaining);};
 }
}
