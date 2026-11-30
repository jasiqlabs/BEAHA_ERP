import type {Knex} from 'knex';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {requireActions,denied,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {authorizedReportLocations} from '../locations/public.ts';
import {reportInput,reportAction,reportRequiredActions,scopedLocations,ReportAdmission} from './report-policy.ts';
import type {ReportKey} from './report-policy.ts';

/** Private BE21 receiving slice; not a registered endpoint or permission. */
type OwnerResult={rows:readonly object[];totals:Readonly<Record<string,string>>;nextAnchor?:[string,string];amountMeaning?:string|null};
export type ReportRead=(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:ReturnType<typeof reportInput>,anchor?:readonly [string,string])=>Promise<OwnerResult>;
function changed(){return new ApiFault(409,{code:'REPORT_ACCESS_CHANGED',message:'Your report access changed. Refresh and choose your permitted locations again.'});}
function signature(a:AuthorizedIdentity,scope:Awaited<ReturnType<typeof authorizedReportLocations>>){
 return JSON.stringify([a.user.id,a.role.id,a.policyVersion,[...a.actions].sort(),scope.scopeRevision,[...scope.locations].sort((x,y)=>x.id.localeCompare(y.id))]);
}
export class ScopedReportReader{
 private readonly admission=new ReportAdmission();
 private readonly auth:IdentityAuthService;
 private readonly reportDb:Knex;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,reportDb:Knex,env:Readonly<Record<string,string|undefined>>=process.env){this.auth=auth;this.reportDb=reportDb;this.env=env;}
 async read(token:unknown,kind:ReportKey,raw:unknown,today:string,ownerRead:ReportRead){
  const action=reportAction(kind),input=reportInput(kind,raw,today);
  const pre=await this.auth.authorize(token,{actions:reportRequiredActions(kind),interactive:true},async(tx,a)=>{
   const scope=await authorizedReportLocations(tx,a,action);
   const selected=scopedLocations(kind,scope.locations,input.locationIds);
   return {actor:a,signature:signature(a,scope),selected:selected.map(l=>l.id),scopeLabel:selected.length===1?selected[0]!.name:selected.length===0?'No authorized locations':String(selected.length)+' authorized locations'};
  });
  const release=this.admission.tryAcquire(pre.actor.user.id);
  if(!release)throw new ApiFault(429,{code:'REPORT_BUSY',message:'Reports are busy. Wait briefly and try again.'});
  try{
   const key=requireAdminKeys(this.env).cursor;
   const binding=cursorBinding(key,pre.actor,'report-'+kind.toLowerCase(),{locationIds:pre.selected,scopeSignature:pre.signature,from:input.from,to:input.to,dimensions:input.dimensions,limit:input.limit});
   const anchor=decodeCursor(key,binding,input.cursor);
   const result=await this.reportDb.transaction(async(tx:Tx)=>{
    await tx.raw("SET LOCAL statement_timeout = '8s'");
    requireActions(pre.actor,...reportRequiredActions(kind));
    const scope=await authorizedReportLocations(tx,pre.actor,action);
    if(signature(pre.actor,scope)!==pre.signature)throw changed();
    const stamp=await tx.raw('SELECT transaction_timestamp() AS at');
    const snapshotAt=new Date(stamp.rows[0].at).toISOString();
    return {data:await ownerRead(tx,pre.actor,pre.selected,input,anchor),snapshotAt};
   },{isolationLevel:'repeatable read',readOnly:true});
   // Fresh authorization outside the read snapshot; never return stale rows on revocation.
   await this.auth.authorize(token,{actions:reportRequiredActions(kind)},async(tx,a)=>{
    if(signature(a,await authorizedReportLocations(tx,a,action))!==pre.signature)throw changed();
   });
   const data=result.data;
   return {rows:data.rows,totals:data.totals,...(data.amountMeaning!==undefined?{amountMeaning:data.amountMeaning}:{}),empty:data.totals.total==='0',nextCursor:data.nextAnchor?encodeCursor(key,binding,data.nextAnchor):null,scopeLabel:pre.scopeLabel,snapshotAt:result.snapshotAt,actions:pre.actor.actions};
  }finally{release();}
 }
}
