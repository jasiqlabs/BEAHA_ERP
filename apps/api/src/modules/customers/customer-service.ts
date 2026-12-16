import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {operationDiagnostic} from '../../platform/request-observability.ts';
import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,cursorBinding,decodeCursor,encodeCursor,prefixPattern} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {CustomerInputError,parseCustomerCreate,parseCustomerDirectory,parseCustomerLookup,parseCustomerDetail,parseCustomerEdit,parseCustomerCorrection} from './customer-input.ts';
import {CUSTOMER_ACTION as A,customerCreateConfirmation,minimalCustomer,directoryCustomer,operationConfirmation,customerDetail} from './customer-policy.ts';
import type {CustomerRow} from './customer-policy.ts';
import {customerSourceBucket,sourceLimit,lookupWait} from './customer-lookup-policy.ts';
import {admitCustomerLookup} from './customer-lookup-rate.ts';
import {customerDirectoryPage} from './customer-directory-store.ts';
import type {CustomerDirectorySources} from './customer-directory-store.ts';

type Request={token:unknown;csrf?:unknown};
type Receipt={actor_id:string;action_key:string;request_key:string;payload_digest:Buffer;result_ref:string;result_version:string;location_id:string};
type Row=Pick<CustomerRow,'id'|'name'|'mobile_e164'|'address'>&{name_key:string;created_at:Date|string};
function parse<T>(work:()=>T):T{try{return work();}catch(e){if(e instanceof CustomerInputError)throw invalid(e.field,e.message);throw e;}}
/** Only actual branch scope from BE02 is accepted, even for protected administrators.
 * The identity shared policy guard serializes location/grant changes (BE02 writes acquire exclusive guard).
 */
async function branch(tx:Tx,actor:AuthorizedIdentity,action:string,locationId:string,write=false){
  // A revoked or unknown branch must not be confused with an absent operation receipt.
  let scope:Awaited<ReturnType<typeof resolveScope>>;
  try{scope=await resolveScope(actor,action,locationId,write?'ACTIVE_WRITE':'CURRENT_READ',tx);}
  catch(e){if(e instanceof ApiFault&&e.status===404)throw denied();throw e;}
  if(scope.type!=='BRANCH')throw denied();
  return scope;
}
async function receipt(tx:Tx,a:AuthorizedIdentity,key:string,action:string=A.create){
  return tx<Receipt>('customers_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();
}
async function readRecord(tx:Tx,target:string):Promise<CustomerRow>{
  const row=await tx<CustomerRow>('customers_customer').where({id:target}).select('id','name','mobile_e164','address','version').first();
  if(!row)throw absent();return row;
}
function duplicate(error:unknown):never{
  if(error&&typeof error==='object'&&'code'in error&&error.code==='23505'&&'constraint'in error&&error.constraint==='customers_mobile_unique')
    throw new ApiFault(409,{code:'DUPLICATE_CUSTOMER_MOBILE',field:'mobile',message:'Mobile number is already registered; search using the authorized lookup.'});
  throw error;
}

/** Current owner candidate. HTTP routes/actions require verified readiness and contract wiring. */
export class CustomerService{
  private readonly auth:IdentityAuthService;
  private readonly env:Readonly<Record<string,string|undefined>>;
  private readonly directorySources?:CustomerDirectorySources;
  private lastLookupLimitDiagnosticAt=0;
  constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,directorySources?:CustomerDirectorySources){this.auth=auth;this.env=env;this.directorySources=directorySources;}
  async list(req:Request,input:unknown){
    const x=parse(()=>parseCustomerDirectory(input)),keys=requireAdminKeys(this.env);
    return this.auth.authorize(req.token,{actions:[A.view],interactive:true},async(tx,a)=>{
      const context=await branch(tx,a,A.view,x.locationId);
      if(x.directory)return customerDirectoryPage(tx,a,context.id,x,keys.cursor,this.directorySources);
      const binding=cursorBinding(keys.cursor,a,'customers-directory',{locationId:context.id,match:x.match,limit:x.limit});
      const anchor=decodeCursor(keys.cursor,binding,x.cursor);
      const q=tx('customers_customer').select('id','name','mobile_e164','address','created_at',tx.raw('lower(name) AS name_key'));
      if(x.match.kind==='exactMobile')q.where('mobile_e164',x.match.value);
      else if(x.match.kind==='namePrefix')q.whereRaw("lower(name) LIKE lower(?) ESCAPE '!'",[prefixPattern(x.match.value)]);
      if(anchor)q.whereRaw('(lower(name),id) > (?,?::uuid)',anchor);
      const rows=await q.orderByRaw('lower(name) ASC').orderBy('id').limit(x.limit+1) as Row[];
      const last=rows[x.limit-1];
      return {items:rows.slice(0,x.limit).map(directoryCustomer),nextCursor:rows.length>x.limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
    });
  }
  async lookup(req:Request,input:unknown,source:unknown){return this.lookupScoped(req,input,source,false);}
  async lookupForSale(req:Request,input:unknown,source:unknown){return this.lookupScoped(req,input,source,true);}
  async lookupForEstimate(req:Request,input:unknown,source:unknown,action:'estimates.create'|'estimates.edit'){
    if(action!=='estimates.create'&&action!=='estimates.edit')throw denied();
    return this.lookupScoped(req,input,source,false,action);
  }
  private async lookupScoped(req:Request,input:unknown,source:unknown,sale:boolean,estimateAction?:'estimates.create'|'estimates.edit'){
    const x=parse(()=>parseCustomerLookup(input)),keys=requireAdminKeys(this.env);
    const bucket=customerSourceBucket(keys.operation,source),cap=sourceLimit(this.env.CUSTOMER_LOOKUP_SOURCE_PER_MINUTE);
    const result=await this.auth.authorize(req.token,{actions:[A.lookup,...(sale?['sales.pos.view','sales.pos.quote']:[]),...(estimateAction?['estimates.view',estimateAction,'products.pricing.view']:[])],interactive:true},async(tx,a)=>{
      await branch(tx,a,A.lookup,x.locationId);
      if(sale)await branch(tx,a,'sales.pos.quote',x.locationId);
      if(estimateAction)await branch(tx,a,estimateAction,x.locationId);
      if(!await admitCustomerLookup(tx,a.user.id,bucket,cap))return {allowed:false as const};
      const row=await tx<Pick<CustomerRow,'id'|'name'|'mobile_e164'>>('customers_customer').where({mobile_e164:x.mobile}).select('id','name','mobile_e164').first();
      return {allowed:true as const,item:row?minimalCustomer(row):null};
    });
    // Commit the admission result before throwing, so rejected source attempts do not undo actor usage.
    if(!result.allowed){
      const now=Date.now();
      if(now-this.lastLookupLimitDiagnosticAt>=60000){
        this.lastLookupLimitDiagnosticAt=now;
        operationDiagnostic('warn','CUSTOMER_LOOKUP_RATE_LIMITED');
      }
      throw lookupWait();
    }
    return result.item;
  }
  async create(req:Request,body:unknown){
    const x=parse(()=>parseCustomerCreate(body)),keys=requireAdminKeys(this.env);
    const hash=changeDigest(keys.operation,A.create,null,x);
    try{return await this.auth.authorize(req.token,{actions:[A.create],mutation:true,csrf:req.csrf},async(tx,a)=>{
      const scope=await branch(tx,a,A.create,x.locationId,true);
      // Serialize the actor/action/key before receipt lookup; another session cannot create twice.
      await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['customers|'+a.user.id+'|'+A.create+'|'+x.requestKey]);
      const previous=await receipt(tx,a,x.requestKey);
      if(previous){
        // Reauthorize original location before digest comparison or returning a result.
        await branch(tx,a,A.create,previous.location_id);
        if(previous.location_id!==scope.id)throw denied();
        assertSamePayload(previous.payload_digest,hash);
        return customerCreateConfirmation(previous,await readRecord(tx,previous.result_ref),a.actions);
      }
      const target=randomUUID();
      await tx('customers_customer').insert({id:target,name:x.name,mobile_e164:x.mobile,address:x.address,created_by:a.user.id,created_location_id:scope.id});
      // Audit contains field names, revision and policy version, not raw customer PII.
      await tx('customers_audit').insert({id:randomUUID(),actor_id:a.user.id,customer_id:target,context_location_id:scope.id,event_key:A.create,changed_fields:JSON.stringify({fields:x.address===null?['name','mobile']:['name','mobile','address'],version:'1',policyVersion:a.policyVersion}),request_key:x.requestKey});
      await tx('customers_operation').insert({actor_id:a.user.id,action_key:A.create,request_key:x.requestKey,payload_digest:hash,result_ref:target,result_version:'1',location_id:scope.id});
 noteWorkspaceChange(tx,null,'customer');
      return customerCreateConfirmation({result_ref:target,result_version:'1'},await readRecord(tx,target),a.actions);
    });}catch(e){return duplicate(e);}
  }
  async detail(req:Request,targetValue:unknown,query:unknown){
    const target=id(targetValue,'customerId'),x=parse(()=>parseCustomerDetail(query));
    return this.auth.authorize(req.token,{actions:[],interactive:true},async(tx,a)=>{
      const action=[A.view,A.edit,A.correct].find(k=>a.actions.includes(k));
      if(!action)throw denied();
      await branch(tx,a,action,x.locationId);
      const projection=customerDetail(await readRecord(tx,target),a.actions);
      if(!projection)throw denied();
      return projection;
    });
  }
  async edit(req:Request,targetValue:unknown,body:unknown){
    const target=id(targetValue,'customerId'),x=parse(()=>parseCustomerEdit(body));
    return this.mutate(req,target,A.edit,x,{...(x.name!==undefined?{name:x.name}:{}),...(x.address!==undefined?{address:x.address}:{})});
  }
  async correctMobile(req:Request,targetValue:unknown,body:unknown){
    const target=id(targetValue,'customerId'),x=parse(()=>parseCustomerCorrection(body));
    return this.mutate(req,target,A.correct,x,{mobile_e164:x.mobile});
  }
  private async mutate(req:Request,target:string,action:string,x:{locationId:string;expectedVersion:string;requestKey:string},patch:Partial<Pick<CustomerRow,'name'|'address'|'mobile_e164'>>){
    const keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,action,target,x);
    try{return await this.auth.authorize(req.token,{actions:[action],mutation:true,csrf:req.csrf},async(tx,a)=>{
      const scope=await branch(tx,a,action,x.locationId,true);
      await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['customers|'+a.user.id+'|'+action+'|'+x.requestKey]);
      const previous=await receipt(tx,a,x.requestKey,action);
      if(previous){
        await branch(tx,a,action,previous.location_id);
        if(previous.location_id!==scope.id)throw denied();
        assertSamePayload(previous.payload_digest,hash);
        return operationConfirmation(previous);
      }
      const row=await tx<CustomerRow>('customers_customer').where({id:target}).forUpdate().first();
      if(!row)throw absent();
      if(String(row.version)!==x.expectedVersion)throw stale();
      const version=nextVersion(String(row.version));
      const count=await tx('customers_customer').where({id:target,version:x.expectedVersion}).update({...patch,version,updated_at:tx.fn.now()});
      if(count!==1)throw stale();
      const changed={fields:Object.keys(patch).map(k=>k==='mobile_e164'?'mobile':k),version,policyVersion:a.policyVersion,...(patch.mobile_e164!==undefined?{previousMobile:minimalCustomer(row).mobileDisplay,newMobile:minimalCustomer({...row,mobile_e164:patch.mobile_e164}).mobileDisplay}:{})};
      await tx('customers_audit').insert({id:randomUUID(),actor_id:a.user.id,customer_id:target,context_location_id:scope.id,event_key:action,changed_fields:JSON.stringify(changed),request_key:x.requestKey});
      await tx('customers_operation').insert({actor_id:a.user.id,action_key:action,request_key:x.requestKey,payload_digest:hash,result_ref:target,result_version:version,location_id:scope.id});
 noteWorkspaceChange(tx,null,'customer');
      return operationConfirmation({result_ref:target,result_version:version});
    });}catch(e){return duplicate(e);}
  }
  async operationStatus(req:Request,keyValue:unknown,query:unknown){
    const key=id(keyValue,'requestKey');
    if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).length!==1||!Object.hasOwn(query,'action')||![A.create,A.edit,A.correct].some(a=>a===(query as {action:unknown}).action))throw invalid('action','Choose a valid customer action.');
    const action=(query as {action:string}).action;
    return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{
      const row=await receipt(tx,a,key,action);if(!row)throw absent();
      await branch(tx,a,action,row.location_id);
      return operationConfirmation(row);
    });
  }
}
