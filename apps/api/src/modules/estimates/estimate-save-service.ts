import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {absent,assertSamePayload,changeDigest,denied,id,invalid,nextVersion,requireActions,requireAdminKeys,stale} from '../identity/public.ts';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {estimatePricingLocation,resolveScope} from '../locations/public.ts';
import {priceQuote,verifyEstimatePriceSnapshot} from '../sales/public.ts';
import type {EstimatePriceAction} from '../sales/public.ts';
import {EstimateSaveInputError,parseEstimateSaveInput} from './estimate-save-input.ts';
export const ESTIMATE_TEMPLATE='estimate-v1';
type Req={token:unknown;csrf?:unknown};
type Env=Readonly<Record<string,string|undefined>>;
type Operation={branch_id:string;result_ref:string;result_version:string;digest:Buffer;actor_id?:string;action_key?:EstimatePriceAction;request_key?:string};
type Verified=Awaited<ReturnType<typeof verifyEstimatePriceSnapshot>>;
const grants=(action:EstimatePriceAction)=>['estimates.view',action,'customers.lookup','products.pricing.view'];
function actionValue(v:unknown):EstimatePriceAction{if(v!=='estimates.create'&&v!=='estimates.edit')throw invalid('action','Choose a valid estimate action.');return v;}
function command(raw:unknown,editing:boolean){try{return parseEstimateSaveInput(raw,editing);}catch(e){if(e instanceof EstimateSaveInputError)throw invalid(e.field,e.message);throw e;}}
function confirmed(ref:string,version:string){return {state:'CONFIRMED' as const,resultRef:ref,resultVersion:version};}
async function prior(tx:Tx,a:AuthorizedIdentity,action:EstimatePriceAction,key:string){return tx<Operation>('estimates_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
async function recover(tx:Tx,a:AuthorizedIdentity,action:EstimatePriceAction,key:string,op:Operation){
 requireActions(a,...grants(action));
 const scope=await resolveScope(a,action,op.branch_id,'HISTORICAL_READ',tx);if(scope.type!=='BRANCH'||scope.id!==op.branch_id)throw denied();
 const audit=await tx('estimates_audit').where({actor_id:a.user.id,action_key:action,request_key:key}).first('safe_changes');
 if(!audit||typeof audit.safe_changes?.requiresOverride!=='boolean'||typeof audit.safe_changes?.requiresDiscount!=='boolean')throw stale();
 if(audit.safe_changes.requiresOverride)requireActions(a,'sales.pos.price_override');
 if(audit.safe_changes.requiresDiscount)requireActions(a,'discounts.apply');
 return confirmed(op.result_ref,String(op.result_version));
}
function persistence(v:Verified,target:string,version:string,branch:string){
 const {quote:q,snapshot:s}=v,x=s.input;
 if(x.branchId!==branch||s.branch.id!==branch||!s.branch.registration||s.customer.id!==x.customerId||q.lines.length!==x.lines.length||s.lines.length!==x.lines.length||!x.lines.length)throw stale();
 const header={customer_id:x.customerId,customer_snapshot:JSON.stringify(s.customer),branch_snapshot:JSON.stringify(s.branch),estimate_date:x.date,notes:x.notes??null,price_policy_snapshot:JSON.stringify({policy:s.policy,legalFactsDigest:s.legalFactsDigest,businessDate:s.businessDate,quoteInput:x}),classification:q.classification,gross_minor:q.grossMinor,discount_minor:q.discountMinor,tax_minor:q.taxMinor,rounding_minor:q.roundingMinor,total_minor:q.payableMinor,template_revision:ESTIMATE_TEMPLATE};
 const rows=q.lines.map((l,i)=>{const p=s.lines[i]!,input=x.lines[i]!;if(l.lineKey!==input.lineKey||p.lineKey!==input.lineKey||p.skuId!==input.skuId||p.unitId!==input.unitId||l.qty!==input.qty)throw stale();
  return {id:randomUUID(),estimate_id:target,revision:version,ordinal:i+1,sku_id:p.skuId,unit_id:p.unitId,qty:l.qty,base_qty:l.baseQty,conversion_numerator:p.numerator,conversion_denominator:p.denominator,unit_price_minor:l.unitPriceMinor,product_snapshot:JSON.stringify(p.product),rate_snapshot:JSON.stringify(p.rate),tax_snapshot:JSON.stringify(p.tax),discount_snapshot:JSON.stringify(p.discount),price_basis:l.basis,classification:q.classification,gross_minor:l.grossMinor,item_discount_minor:l.itemDiscountMinor,bill_discount_minor:l.billDiscountMinor,post_tax_discount_minor:l.postTaxDiscountMinor,taxable_minor:l.taxableMinor,cgst_minor:l.cgstMinor,sgst_minor:l.sgstMinor,igst_minor:l.igstMinor,tax_minor:l.taxMinor,line_total_minor:l.lineTotalMinor};});
 return {header,rows,requiresOverride:x.lines.some(l=>l.requestedUnitPriceMinor!==undefined),requiresDiscount:x.billRuleRef!==undefined||x.lines.some(l=>l.itemRuleRef!==undefined)};
}
/** BE15 owns only estimates; BE13 owns current price review, not estimate writes.
 * This service is not exposed until the current route/action/readiness composition is reviewed. */
export class EstimateSaveService{
 private readonly auth:IdentityAuthService;private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env=process.env){this.auth=auth;this.env=env;}
 quote(req:Req,raw:unknown,actionRaw:unknown){const action=actionValue(actionRaw);return this.auth.authorize(req.token,{actions:grants(action),mutation:true,csrf:req.csrf},(tx,a)=>priceQuote(a,'ESTIMATE',action,raw,tx,this.env));}
 create(req:Req,raw:unknown){return this.save(req,null,raw);}
 edit(req:Req,target:unknown,raw:unknown){return this.save(req,id(target,'estimateId'),raw);}
 private save(req:Req,target:string|null,raw:unknown){
  const action=target?'estimates.edit':'estimates.create',x=command(raw,target!==null),branch=id(x.quoteInput.branchId,'branchId');
  const hash=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  return this.auth.authorize(req.token,{actions:grants(action),mutation:true,csrf:req.csrf},async(tx,a)=>{
   requireActions(a,...grants(action));
   // Current branch/registration lock precedes the operation and estimate row.
   const seller=await estimatePricingLocation(tx,a,branch,action);if(seller.id!==branch||!seller.active)throw denied();
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['estimates|'+a.user.id+'|'+action+'|'+x.requestKey]);
   const old=await prior(tx,a,action,x.requestKey);
   if(old){if(old.branch_id!==branch||target!==null&&old.result_ref!==target)throw denied();assertSamePayload(old.digest,hash);return recover(tx,a,action,x.requestKey,old);}
   let version='1';
   if(target){const row=await tx('estimates_document').where({id:target,branch_id:branch}).forUpdate().first('state','version');if(!row)throw absent();if(row.state!=='OPEN')throw invalid('estimate','Converted estimates cannot be edited.');if(String(row.version)!==x.expectedVersion)throw stale();version=nextVersion(String(row.version));}
   const reviewed=await verifyEstimatePriceSnapshot(a,action,x.quoteInput,x.reviewedFingerprint,tx,this.env),ref=target??randomUUID(),p=persistence(reviewed,ref,version,branch);
   if(target){
    if(await tx('estimates_document').where({id:target,branch_id:branch,state:'OPEN',version:x.expectedVersion}).update({...p.header,version,updated_at:tx.fn.now()})!==1)throw stale();
    const removed=await tx('estimates_line').where({estimate_id:target,revision:x.expectedVersion}).del();if(removed<1||removed>100)throw stale();
   }else await tx('estimates_document').insert({id:ref,branch_id:branch,state:'OPEN',version,created_by:a.user.id,...p.header});
   await tx('estimates_line').insert(p.rows);
   await tx('estimates_operation').insert({actor_id:a.user.id,action_key:action,request_key:x.requestKey,branch_id:branch,result_ref:ref,result_version:version,digest:hash});
 noteWorkspaceChange(tx,branch,'estimate');
   await tx('estimates_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,request_key:x.requestKey,safe_changes:JSON.stringify({event:target?'edited':'created',version,lines:p.rows.length,policyVersion:a.policyVersion,requiresOverride:p.requiresOverride,requiresDiscount:p.requiresDiscount})});
   return confirmed(ref,version);
  });
 }
 operation(req:Req,rawKey:unknown,actionRaw:unknown){const action=actionValue(actionRaw),key=id(rawKey,'requestKey');return this.auth.authorize(req.token,{actions:grants(action),interactive:true},async(tx,a)=>{const op=await prior(tx,a,action,key);if(!op)throw absent();return recover(tx,a,action,key,op);});}
}
