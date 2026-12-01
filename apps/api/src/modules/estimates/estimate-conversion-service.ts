import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {absent,assertSamePayload,changeDigest,denied,id,invalid,nextVersion,requireActions,requireAdminKeys,stale} from '../identity/public.ts';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {resolveScope,saleCompletionLocation} from '../locations/public.ts';
import {completeEstimateSale,estimateSaleOperationStatus,parseEstimateSaleCompletion} from '../sales/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
type Req={token:unknown;csrf?:unknown};
type Env=Readonly<Record<string,string|undefined>>;
const action='estimates.convert';
const grants=['estimates.view',action,'sales.pos.view','sales.pos.quote','sales.pos.complete','products.pricing.view','customers.lookup'];
const extra=['sales.pos.payment_record','sales.pos.price_override','sales.pos.discount_apply','discounts.apply','wallet.balance_view','delivery.bookings.photo_upload'];
type Operation={branch_id:string;result_ref:string;result_version:string;digest:Buffer;actor_id?:string;action_key?:string;request_key?:string};
type Header={id:string;branch_id:string;customer_id:string;state:'OPEN'|'CONVERTED';version:string;completed_sale_ref:string|null};
function command(raw:unknown){
 const fields=['expectedVersion','currentSaleQuoteInput','reviewedSaleFingerprint','requestKey'];
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).length!==fields.length||fields.some(k=>!Object.hasOwn(raw,k)))throw invalid('estimate','Review the estimate conversion details.');
 const x=raw as Record<string,unknown>,version=x.expectedVersion;
 if(typeof version!=='string'||!/^[1-9][0-9]{0,18}$/.test(version)||BigInt(version)>9223372036854775807n)throw invalid('expectedVersion','Refresh the original estimate before converting.');
 return {version,sale:parseEstimateSaleCompletion({quoteInput:x.currentSaleQuoteInput,reviewedFingerprint:x.reviewedSaleFingerprint,requestKey:x.requestKey})};
}
function needed(x:ReturnType<typeof command>['sale']['quoteInput']){
 const out:string[]=[];
 if(x.payments.length)out.push('sales.pos.payment_record');
 if(x.lines.some(l=>l.requestedUnitPriceMinor!==undefined))out.push('sales.pos.price_override');
 if(x.billRuleRef!==undefined||x.couponCode!==undefined||x.lines.some(l=>l.itemRuleRef!==undefined))out.push('sales.pos.discount_apply','discounts.apply');
 if(x.payments.some(p=>p.mode==='WALLET'))out.push('wallet.balance_view');
 if(x.deliveryDetails?.photoStageId)out.push('delivery.bookings.photo_upload');
 return out;
}
async function prior(tx:Tx,a:AuthorizedIdentity,key:string){return tx<Operation>('estimates_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
async function scoped(tx:Tx,a:AuthorizedIdentity,branch:string,mode:'HISTORICAL_READ'|'ACTIVE_WRITE'){
 const b=await resolveScope(a,action,branch,mode,tx);if(b.type!=='BRANCH'||b.id!==branch)throw denied();
}
async function recover(tx:Tx,a:AuthorizedIdentity,key:string,old:Operation){
 requireActions(a,...grants);await scoped(tx,a,old.branch_id,'HISTORICAL_READ');
 const h=await tx<Header>('estimates_document').where({id:old.result_ref,branch_id:old.branch_id}).forShare().first();
 const audit=await tx('estimates_audit').where({actor_id:a.user.id,action_key:action,request_key:key}).first('safe_changes');
 const required=audit?.safe_changes?.requiredGrants;
 if(!h||h.state!=='CONVERTED'||String(h.version)!==String(old.result_version)||!h.completed_sale_ref||!Array.isArray(required)||required.some(v=>typeof v!=='string'||!extra.includes(v)))throw stale();
 requireActions(a,...required);
 const r=await estimateSaleOperationStatus(tx,a,key);
 if(r.state!=='CONFIRMED'||r.saleRef!==h.completed_sale_ref||r.expectedFinanceMinor!==undefined)throw stale();
 return r;
}
/** BE15 owns the source lock and link; BE13 alone reviews and posts the current sale. */
export class EstimateConversionService{
 private readonly auth:IdentityAuthService;private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env=process.env){this.auth=auth;this.env=env;}
 convert(req:Req,refValue:unknown,raw:unknown){
  const target=id(refValue,'estimateId'),{version,sale}=command(raw),x=sale.quoteInput,key=sale.requestKey;
  const hash=changeDigest(requireAdminKeys(this.env).operation,action,target,{version,sale});
  return this.auth.authorize(req.token,{actions:grants,mutation:true,csrf:req.csrf},async(tx,a)=>{
   requireActions(a,...grants);await scoped(tx,a,x.branchId,'HISTORICAL_READ');
   const branch=await saleCompletionLocation(tx,a,x.branchId,true);if(branch.id!==x.branchId)throw denied();
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['estimates|'+a.user.id+'|'+action+'|'+key]);
   const old=await prior(tx,a,key);if(old){if(old.result_ref!==target||old.branch_id!==x.branchId)throw denied();assertSamePayload(old.digest,hash);return recover(tx,a,key,old);}
   await scoped(tx,a,x.branchId,'ACTIVE_WRITE');if(!branch.active)throw denied();
   const h=await tx<Header>('estimates_document').where({id:target,branch_id:x.branchId}).forUpdate().first();if(!h)throw absent();
   if(h.customer_id!==x.customerId)throw invalid('customer','Use the original estimate customer when converting.');
   if(h.state!=='OPEN'||h.completed_sale_ref!==null)throw new ApiFault(409,{code:'ESTIMATE_ALREADY_CONVERTED',message:'This estimate has already been converted. Open the saved estimate to view its invoice.'});
   if(String(h.version)!==version)throw new ApiFault(409,{code:'ESTIMATE_VERSION_CHANGED',message:'The original estimate has changed. Open the saved estimate and review the current conversion again.'});const resultVersion=nextVersion(version),requiredGrants=needed(x);requireActions(a,...requiredGrants);
   const result=await completeEstimateSale(a,sale,{kind:'ESTIMATE',estimateId:target,expectedVersion:version},tx,this.env);
   if(result.state!=='CONFIRMED'||result.expectedFinanceMinor!==undefined)throw stale();
   if(await tx('estimates_document').where({id:target,branch_id:x.branchId,customer_id:x.customerId,state:'OPEN',version}).update({state:'CONVERTED',version:resultVersion,completed_sale_ref:result.saleRef,converted_at:tx.fn.now(),updated_at:tx.fn.now()})!==1)throw stale();
   await tx('estimates_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,branch_id:x.branchId,result_ref:target,result_version:resultVersion,digest:hash});
 noteWorkspaceChange(tx,x.branchId,'estimate');
   await tx('estimates_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,request_key:key,safe_changes:JSON.stringify({event:'converted',version:resultVersion,requiredGrants,policyVersion:a.policyVersion})});
   return result;
  });
 }
 status(req:Req,keyValue:unknown){const key=id(keyValue,'requestKey');return this.auth.authorize(req.token,{actions:grants,interactive:true},async(tx,a)=>{const old=await prior(tx,a,key);if(!old)throw absent();return recover(tx,a,key,old);});}
}
