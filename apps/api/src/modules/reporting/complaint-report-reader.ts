import type {Knex} from 'knex';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {requireActions,denied,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {authorizedReportLocations} from '../locations/public.ts';
import {complaintReport} from '../complaints/public.ts';
import {reportInput,reportAction,scopedLocations,ReportAdmission} from './report-policy.ts';

/** Private BE21 receiving slice; not a registered endpoint or permission. */
const action=reportAction('COMPLAINTS');
function changed(){return new ApiFault(409,{code:'REPORT_ACCESS_CHANGED',message:'Your report access changed. Refresh and choose your permitted locations again.'});}
function signature(a:AuthorizedIdentity,scope:Awaited<ReturnType<typeof authorizedReportLocations>>){
 return JSON.stringify([a.user.id,a.role.id,a.policyVersion,[...a.actions].sort(),scope.scopeRevision,[...scope.locations].sort((x,y)=>x.id.localeCompare(y.id))]);
}
export class ComplaintReportReader{
 private readonly admission=new ReportAdmission();
 private readonly auth:IdentityAuthService;
 private readonly reportDb:Knex;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,reportDb:Knex,env:Readonly<Record<string,string|undefined>>=process.env){this.auth=auth;this.reportDb=reportDb;this.env=env;}
 async read(token:unknown,raw:unknown,today:string){
  const input=reportInput('COMPLAINTS',raw,today);
  const pre=await this.auth.authorize(token,{actions:[action],interactive:true},async(tx,a)=>{
   const scope=await authorizedReportLocations(tx,a,action);
   const selected=scopedLocations('COMPLAINTS',scope.locations,input.locationIds);
   return {actor:a,signature:signature(a,scope),selected:selected.map(l=>l.id)};
  });
  const release=this.admission.tryAcquire(pre.actor.user.id);
  if(!release)throw new ApiFault(429,{code:'REPORT_BUSY',message:'Reports are busy. Wait briefly and try again.'});
  try{
   const key=requireAdminKeys(this.env).cursor;
   const binding=cursorBinding(key,pre.actor,'report-complaints',{locationIds:pre.selected,scopeSignature:pre.signature,from:input.from,to:input.to,dimensions:input.dimensions,limit:input.limit});
   const anchor=decodeCursor(key,binding,input.cursor);
   const result=await this.reportDb.transaction(async(tx:Tx)=>{
    await tx.raw("SET LOCAL statement_timeout = '8s'");
    requireActions(pre.actor,action);
    const scope=await authorizedReportLocations(tx,pre.actor,action);
    if(signature(pre.actor,scope)!==pre.signature)throw changed();
    // reportInput always provides dates for COMPLAINTS; fail closed if the registry changes.
    if(!input.from||!input.to)throw denied();
    return complaintReport(tx,pre.actor,pre.selected,{from:input.from,to:input.to,status:input.dimensions.status,skuId:input.dimensions.skuId,product:input.dimensions.product,brand:input.dimensions.brand},input.limit,anchor);
   },{isolationLevel:'repeatable read',readOnly:true});
   // Fresh authorization outside the read snapshot; never return stale rows on revocation.
   await this.auth.authorize(token,{actions:[action]},async(tx,a)=>{
    if(signature(a,await authorizedReportLocations(tx,a,action))!==pre.signature)throw changed();
   });
   return {rows:result.rows,totals:result.totals,empty:result.totals.total==='0',nextCursor:result.nextAnchor?encodeCursor(key,binding,result.nextAnchor):null};
  }finally{release();}
 }
}
