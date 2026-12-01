import type {Knex} from 'knex';
import type {IdentityAuthService} from '../identity/public.ts';
import {denied,invalid,id} from '../identity/public.ts';
import {authorizedReportLocations} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {operationDiagnostic} from '../../platform/request-observability.ts';
import {REPORTS,reportKey,reportAction,reportRequiredActions,reportInput,scopedLocations,dateRange} from './report-policy.ts';
import type {ReportKey} from './report-policy.ts';
import {availableReportAdapter} from './report-adapters.ts';
import {ScopedReportReader} from './scoped-report-reader.ts';
import {reportChoiceInput,choiceReader} from './report-choices.ts';
import {presentReport,reportColumns} from './report-presentation.ts';
import {financeReportAvailable,financeReportReceivingApproved} from '../finance-do/public.ts';
const keys=Object.keys(REPORTS) as ReportKey[];
function localToday(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function unavailable(e:unknown):never{if(e instanceof ApiFault)throw e;const code=e&&typeof e==='object'&&'code'in e?e.code:null;
 if(code==='57014'||code==='ETIMEDOUT')throw new ApiFault(503,{code:'REPORT_TIMEOUT',message:'The report took too long. Choose a smaller period or try again.'});
 operationDiagnostic('error','REPORT_QUERY_FAILED',e);throw new ApiFault(503,{code:'REPORT_UNAVAILABLE',message:'The report could not be loaded. Try again or contact your administrator.'});
}
export class ReportService{
 private readonly reader:ScopedReportReader;
 private readonly financeReceivingApproved:boolean;
 constructor(private readonly auth:IdentityAuthService,db:Knex,env:Readonly<Record<string,string|undefined>>=process.env){this.reader=new ScopedReportReader(auth,db,env);this.financeReceivingApproved=financeReportReceivingApproved(env);}
 async catalog(token:unknown){
  return this.auth.authorize(token,{interactive:true},async(tx,a)=>{
   const allowed=keys.filter(k=>reportRequiredActions(k).every(action=>a.actions.includes(action)));
   if(!allowed.length)throw denied();
   // All report actions share the same current explicit location grant set.
   const scope=await authorizedReportLocations(tx,a,reportAction(allowed[0]!));
   const financeReady=allowed.includes('FINANCE_DO')&&await financeReportAvailable(tx,a,this.financeReceivingApproved);
   return {reports:allowed.map(key=>({key,label:REPORTS[key].label,locationType:REPORTS[key].location,dated:REPORTS[key].dated,dimensions:[...REPORTS[key].dimensions],columns:reportColumns(key,a.actions,false,financeReady),available:key!=='FINANCE_DO'||financeReady})),locations:scope.locations,scopeRevision:scope.scopeRevision,policyVersion:a.policyVersion};
  });
 }
 async read(token:unknown,value:unknown,raw:unknown){
  const key=reportKey(value),today=localToday(),input=reportInput(key,raw,today),owner=availableReportAdapter(key,this.financeReceivingApproved);if(!owner)throw denied();
  try{const r=await this.reader.read(token,key,raw,today,owner);return presentReport(key,r,!!input.dimensions.skuId);}
  catch(e){return unavailable(e);}
 }
 async choices(token:unknown,value:unknown,raw:unknown){
  const key=reportKey(value),input=reportChoiceInput(key,raw);
  try{const result=await this.reader.read(token,key,input.filter,localToday(),choiceReader(key,input.field,input.search,this.financeReceivingApproved));return {items:result.rows,hasMore:result.amountMeaning==='MORE_OPTIONS'};}catch(e){return unavailable(e);}
 }
 async dashboard(token:unknown,raw:unknown){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw invalid('request','Choose valid dashboard filters.');
  const q=raw as Record<string,unknown>;if(Object.keys(q).some(k=>!['locationIds','from','to'].includes(k)))throw invalid('request','Choose valid dashboard filters.');
  const catalog=await this.catalog(token),range=dateRange(q.from,q.to,localToday());
  let ids:string[]|undefined;
  if(q.locationIds!==undefined){if(typeof q.locationIds!=='string'||!q.locationIds||q.locationIds.length>3700)throw invalid('locationIds','Choose up to 100 authorized locations.');ids=q.locationIds.split(',').map(x=>id(x,'locationIds'));if(ids.length>100||new Set(ids).size!==ids.length)throw invalid('locationIds','Choose distinct authorized locations.');if(ids.some(x=>!catalog.locations.some(l=>l.id===x)))throw denied();}
  // Bounded first four relevant tiles, in approved reference priority order. Each tile has its own exact read snapshot.
  const priority:ReportKey[]=['SALES','DELIVERY','COMPLAINTS','ATTENDANCE','WORKFORCE','ISSUED_PAYROLL','PRODUCT_INVENTORY','STOCK_TRANSFER','PURCHASE','SALES_RETURN','PURCHASE_RETURN','LEADS','ESTIMATE','WALLET','PAYMENT_MODE','GST','NON_GST','FINANCE_DO','CUSTOMER_SALES','SUPPLIER_PURCHASE','BRANCH_STOCK','WAREHOUSE_STOCK'];
  const selected=priority.filter(k=>catalog.reports.some(r=>r.key===k)).filter(k=>scopedLocations(k,catalog.locations).some(l=>!ids||ids.includes(l.id))).slice(0,4);
  const tiles=[];const deadline=Date.now()+8000;for(const key of selected){
   const eligible=scopedLocations(key,catalog.locations).filter(l=>!ids||ids.includes(l.id));
   const filter={...(ids?{locationIds:eligible.map(l=>l.id).join(',')}:{}),...(REPORTS[key].dated?range:{}),limit:'1'};
   try{if(Date.now()>=deadline)throw new ApiFault(503,{code:'REPORT_TIMEOUT',message:'The dashboard took too long. Open the report directly.'});const result=await this.read(token,key,filter);const metric=key==='DELIVERY'?'pending':key==='COMPLAINTS'?'pending':key==='ATTENDANCE'?'present':'total';
    const count=result.totals.find(t=>t.key===metric)?.value;if(count===undefined)throw new Error('Dashboard count unavailable');
    tiles.push({key,label:key==='DELIVERY'?'Pending deliveries':key==='COMPLAINTS'?'Pending complaints':key==='ATTENDANCE'?'Attendance marked':key==='SALES'?'Sales invoices':REPORTS[key].label,status:count==='0'?'EMPTY' as const:'READY' as const,actualCount:count,asOf:result.snapshotAt,sourceFilter:{...(ids?{locationIds:eligible.map(l=>l.id).join(',')}:{}),...(REPORTS[key].dated?range:{}),...(key==='DELIVERY'||key==='COMPLAINTS'?{status:'PENDING'}:key==='ATTENDANCE'?{status:'PRESENT'}:{})}});
   }catch(e){if(e instanceof ApiFault&&[401,403,409].includes(e.status))throw e;tiles.push({key,label:REPORTS[key].label,status:'UNAVAILABLE' as const,asOf:new Date().toISOString(),sourceFilter:{...(ids?{locationIds:eligible.map(l=>l.id).join(',')}:{}),...(REPORTS[key].dated?range:{})}});}
  }
  const fresh=await this.catalog(token);
  if(JSON.stringify(catalog)!==JSON.stringify(fresh))throw new ApiFault(409,{code:'REPORT_ACCESS_CHANGED',message:'Your report access changed. Refresh and choose your permitted locations again.'});
  return {tiles,from:range.from,to:range.to};
 }
}
