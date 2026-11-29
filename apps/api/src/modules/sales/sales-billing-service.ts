import {randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {absent,assertSamePayload,changeDigest,denied,id,invalid,nextVersion,pageInput,requireAdminKeys,stale,cursorBinding,decodeCursor,encodeCursor} from '../identity/public.ts';
import {salesBillingScope} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {SalesInputError,saleMinor} from './sales-quote-input.ts';
import {billingClass,parseSeriesFields,requireVerifiedSeries,requireCompatibleBinding} from './sales-series-policy.ts';
import type {BillingClass,SeriesConfiguration} from './sales-series-policy.ts';
import {verifiedBillingSeriesPolicy} from './sales-billing-policy.ts';
const A='sales.billing.manage';
type Req={token:unknown;csrf?:unknown};
type Row={id:string;legal_scope_key:string;financial_year_key:string;classification:BillingClass;series_key:string;prefix:string;next_number:string;active:boolean;version:string;approved_document_policy_ref:string};
type Binding={location_id:string;legal_scope_key:string;financial_year_key:string;classification:BillingClass;series_id:string;version:string};
type Receipt={actor_id:string;action_key?:string;request_key:string;branch_id:string;legal_scope_key:string;target_kind:'SERIES'|'BINDING';series_id:string;result_version:string;payload_digest:Buffer};
function fields(v:unknown,required:readonly string[],optional:readonly string[]=[]){if(!v||typeof v!=='object'||Array.isArray(v))throw invalid('billing','Review the billing setup details.');const x=v as Record<string,unknown>;if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('billing','Review the billing setup details.');return x;}
function checked<T>(fn:()=>T){try{return fn();}catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);throw e;}}
function version(v:unknown){return checked(()=>saleMinor(v,'expectedVersion',true));}
function year(v:unknown){if(typeof v!=='string'||!v.trim()||v.trim()!==v||v.length>16||/[\u0000-\u001f\u007f]/.test(v))throw invalid('financialYearKey','Choose the approved financial year.');return v;}
function unconfigured(){return new ApiFault(409,{code:'CONFIG_REQUIRED',message:'Verified legal registration, document and numbering setup is required.'});}
function model(r:Row):SeriesConfiguration{return {legalScopeKey:r.legal_scope_key,financialYearKey:r.financial_year_key,classification:r.classification,seriesKey:r.series_key,prefix:r.prefix,nextNumber:String(r.next_number),active:r.active,documentPolicyRef:r.approved_document_policy_ref,version:String(r.version)};}
function view(r:Row){return {id:r.id,financialYearKey:r.financial_year_key,classification:r.classification,seriesKey:r.series_key,prefix:r.prefix,nextNumber:String(r.next_number),active:r.active,version:String(r.version)};}
function confirmation(r:Receipt){return {state:'CONFIRMED' as const,resultRef:r.series_id,resultVersion:String(r.result_version)};}
async function prior(tx:Tx,a:AuthorizedIdentity,key:string){return tx<Receipt>('sales_billing_operation').where({actor_id:a.user.id,action_key:A,request_key:key}).first();}
async function replay(tx:Tx,a:AuthorizedIdentity,r:Receipt,digest?:Buffer){const scope=await salesBillingScope(tx,a,r.branch_id,r.target_kind==='SERIES');if(!scope.registration||scope.registration.key!==r.legal_scope_key)throw denied();if(digest)assertSamePayload(r.payload_digest,digest);return confirmation(r);}
async function evidence(tx:Tx,a:AuthorizedIdentity,branch:string,scope:string,key:string,digest:Buffer,kind:Receipt['target_kind'],ref:string,version:string,changes:object){
 const r:Receipt={actor_id:a.user.id,request_key:key,branch_id:branch,legal_scope_key:scope,target_kind:kind,series_id:ref,result_version:version,payload_digest:digest};
 await tx('sales_billing_operation').insert({...r,action_key:A});
 await tx('sales_billing_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:A,request_key:key,redacted_changes:JSON.stringify(changes)});
 return confirmation(r);
}
function duplicate(e:unknown):never{if(e&&typeof e==='object'&&'code'in e&&e.code==='23505')throw new ApiFault(409,{code:'SERIES_CONFLICT',message:'This billing series or binding already exists. Refresh and review the setup.'});throw e;}
/** Owner-owned, versioned setup. Actual policy must be resolved server-side. */
export class SalesBillingService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 list(req:Req,input:unknown,bindings=false){
  const {q,limit,cursor}=pageInput(input,['branchId','financialYearKey','classification']);
  const branch=id(q.branchId,'branchId'),fy=q.financialYearKey===undefined?undefined:year(q.financialYearKey),cls=q.classification===undefined?undefined:checked(()=>billingClass(q.classification)),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[A],interactive:true},async(tx,a)=>{
   const scope=await salesBillingScope(tx,a,branch);
   if(!scope.registration)return {branchName:scope.name,registrationName:null,status:'CONFIG_REQUIRED' as const,items:[],nextCursor:null};
   const token=cursorBinding(key,a,bindings?'billing-bindings':'billing-series',{branch,scope:scope.registration.key,fy,cls,limit}),anchor=decodeCursor(key,token,cursor);
   const query=tx('sales_series as s').where('s.legal_scope_key',scope.registration.key).select('s.*');
   if(bindings)query.join('sales_series_binding as b','b.series_id','s.id').where('b.location_id',branch).select('b.version as binding_version');
   if(fy)query.where('s.financial_year_key',fy);if(cls)query.where('s.classification',cls);
   if(anchor)query.whereRaw('(s.financial_year_key,s.id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('s.financial_year_key').orderBy('s.id').limit(limit+1) as (Row&{binding_version?:string})[],page=rows.slice(0,limit),last=page.at(-1);
   // Status describes only current verified branch numbering, never product tax readiness.
   const configured=await tx.raw(`SELECT EXISTS(SELECT 1 FROM sales_series_binding b JOIN sales_series s ON s.id=b.series_id AND s.active
    JOIN sales_verified_series_policy p ON p.policy_ref=s.approved_document_policy_ref AND p.active
    WHERE b.location_id=?::uuid AND b.legal_scope_key=? AND p.registration_version=?::bigint AND p.checkout_rule IS NOT NULL
    AND p.valid_from<=(clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date AND p.valid_to>(clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date
    AND (?::text IS NULL OR b.financial_year_key=?::text) AND (?::text IS NULL OR b.classification=?::text)) AS configured`,[branch,scope.registration.key,scope.registration.version,fy??null,fy??null,cls??null,cls??null]);
   return {branchName:scope.name,registrationName:scope.registration.name,status:configured.rows[0]?.configured===true?'CONFIGURED' as const:'CONFIG_REQUIRED' as const,items:page.map(r=>({...view(r),...(bindings?{bindingVersion:String(r.binding_version)}:{})})),nextCursor:rows.length>limit&&last?encodeCursor(key,token,[last.financial_year_key,last.id]):null};
  });
 }
 async create(req:Req,body:unknown){
  const raw=fields(body,['branchId','financialYearKey','classification','seriesKey','prefix','initialNumber','requestKey']),branch=id(raw.branchId,'branchId'),requestKey=id(raw.requestKey,'requestKey');
  const x=checked(()=>parseSeriesFields({financialYearKey:raw.financialYearKey,classification:raw.classification,seriesKey:raw.seriesKey,prefix:raw.prefix,initialNumber:raw.initialNumber})),digest=changeDigest(requireAdminKeys(this.env).operation,A,null,{kind:'SERIES_CREATE',branch,...x});
  try{return await this.auth.authorize(req.token,{actions:[A],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const scope=await salesBillingScope(tx,a,branch,true),old=await prior(tx,a,requestKey);if(old)return replay(tx,a,old,digest);
   if(!scope.registration)throw unconfigured();
   const policy=await verifiedBillingSeriesPolicy(tx,scope.registration.key,scope.registration.version,x.financialYearKey,x.classification,x.seriesKey);
   if(!policy)throw unconfigured();checked(()=>requireVerifiedSeries(scope.registration!.key,x,policy));
   const ref=randomUUID();
   await tx('sales_series').insert({id:ref,legal_scope_key:scope.registration.key,financial_year_key:x.financialYearKey,classification:x.classification,series_key:x.seriesKey,prefix:x.prefix,next_number:x.initialNumber,active:true,version:'1',approved_document_policy_ref:policy.documentPolicyRef});
   return evidence(tx,a,branch,scope.registration.key,requestKey,digest,'SERIES',ref,'1',{event:'created'});
  });}catch(e){return duplicate(e);}
 }
 async edit(req:Req,target:unknown,body:unknown){
  const ref=id(target,'seriesId'),raw=fields(body,['branchId','active','expectedVersion','requestKey']),branch=id(raw.branchId,'branchId'),requestKey=id(raw.requestKey,'requestKey'),v=version(raw.expectedVersion);
  if(typeof raw.active!=='boolean')throw invalid('active','Choose a valid status.');const active=raw.active,digest=changeDigest(requireAdminKeys(this.env).operation,A,ref,{kind:'SERIES_STATUS',branch,active,expectedVersion:v});
  return this.auth.authorize(req.token,{actions:[A],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const scope=await salesBillingScope(tx,a,branch,true),old=await prior(tx,a,requestKey);if(old)return replay(tx,a,old,digest);
   if(!scope.registration)throw unconfigured();
   const row=await tx<Row>('sales_series').where({id:ref,legal_scope_key:scope.registration.key}).forUpdate().first();if(!row)throw absent();if(String(row.version)!==v)throw stale();if(row.active===active)throw invalid('active','This series already has that status.');
   if(active){const policy=await verifiedBillingSeriesPolicy(tx,scope.registration.key,scope.registration.version,row.financial_year_key,row.classification,row.series_key);if(!policy)throw unconfigured();checked(()=>requireCompatibleBinding(scope.registration!.key,row.financial_year_key,row.classification,{...model(row),active:true},policy));}
   const n=nextVersion(v);if(await tx('sales_series').where({id:ref,version:v}).update({active,version:n})!==1)throw stale();
   return evidence(tx,a,branch,scope.registration.key,requestKey,digest,'SERIES',ref,n,{event:'status',active});
  });
 }
 async bind(req:Req,body:unknown,editing:boolean){
  const x=fields(body,['branchId','financialYearKey','classification','seriesId','requestKey',...(editing?['expectedVersion']:[])]),branch=id(x.branchId,'branchId'),fy=year(x.financialYearKey),cls=checked(()=>billingClass(x.classification)),ref=id(x.seriesId,'seriesId'),requestKey=id(x.requestKey,'requestKey'),v=editing?version(x.expectedVersion):null,digest=changeDigest(requireAdminKeys(this.env).operation,A,ref,{kind:'BINDING',branch,fy,cls,expectedVersion:v});
  try{return await this.auth.authorize(req.token,{actions:[A],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const scope=await salesBillingScope(tx,a,branch),old=await prior(tx,a,requestKey);if(old)return replay(tx,a,old,digest);
   if(!scope.registration)throw unconfigured();
   const row=await tx<Row>('sales_series').where({id:ref,legal_scope_key:scope.registration.key,financial_year_key:fy,classification:cls}).forShare().first();if(!row)throw absent();
   const policy=await verifiedBillingSeriesPolicy(tx,scope.registration.key,scope.registration.version,fy,cls,row.series_key);if(!policy)throw unconfigured();checked(()=>requireCompatibleBinding(scope.registration!.key,fy,cls,model(row),policy));
   const criteria={location_id:branch,financial_year_key:fy,classification:cls},previous=await tx<Binding>('sales_series_binding').where(criteria).forUpdate().first();
   if(editing&&(!previous||String(previous.version)!==v))throw stale();if(!editing&&previous)throw new ApiFault(409,{code:'SERIES_CONFLICT',message:'A binding already exists for this branch, year and billing class.'});
   const n=v===null?'1':nextVersion(v),data={legal_scope_key:scope.registration.key,series_id:ref,version:n};
   if(previous){if(previous.series_id===ref&&previous.legal_scope_key===scope.registration.key)throw invalid('seriesId','Choose a different verified series.');if(await tx('sales_series_binding').where({...criteria,version:v}).update(data)!==1)throw stale();}
   else await tx('sales_series_binding').insert({...criteria,...data});
   return evidence(tx,a,branch,scope.registration.key,requestKey,digest,'BINDING',ref,n,{event:editing?'rebound':'bound',classification:cls});
  });}catch(e){return duplicate(e);}
 }
 operation(req:Req,value:unknown){const key=id(value,'requestKey');return this.auth.authorize(req.token,{actions:[A],interactive:true},async(tx,a)=>{const row=await prior(tx,a,key);if(!row)throw absent();return replay(tx,a,row);});}
}
