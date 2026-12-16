import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,requireActions} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {purchaseCompletionLocation,resolveScope} from '../locations/public.ts';
import {preparePurchaseDraftLines,purchaseTaxPolicies} from '../products/public.ts';
import {addPurchaseStock} from '../inventory/public.ts';
import {PurchaseInputError,reviewDraftPhysicalCount} from './purchase-draft-input.ts';
import {PurchaseQuoteError,reconcileVerifiedQuote,calculatePurchaseLine} from './purchase-quote-policy.ts';
import type {PurchasePolicyResult} from './purchase-quote-policy.ts';
type Req={token:unknown;csrf?:unknown};
type Header={id:string;location_id:string;supplier_id:string;supplier_invoice_display:string;supplier_invoice_key:string;invoice_date:string;state:string;version:string;supplier_registration_display:string|null;place_of_supply_code:string|null};
type Line={id:string;document_id:string;sku_id:string;unit_id:string;entered_qty:string;base_qty:string;numerator:string;denominator:string;unit_cost_minor:string;discount_minor:string};
type Payment={document_id:string;ordinal:number;amount_minor:string;mode_label:string;reference:string|null};
type Supplier={id:string;name:string;mobile:string|null;address:string|null;version:string;active:boolean};
type Serial={line_id:string;serial_display:string;imeis:string[]};
const action='purchases.complete',grants=['purchases.view',action,'purchases.cost_view','purchases.cost_enter'];
const quantity=(v:string)=>String(v).includes('.')?String(v).replace(/0+$/,'').replace(/\.$/,''):String(v);
const required=()=>new ApiFault(409,{code:'CONFIG_REQUIRED',message:'Verified purchase tax and registration setup is required before completion.'});
const reReview=()=>new ApiFault(409,{code:'PURCHASE_REVIEW_REQUIRED',message:'Purchase details or tax setup changed. Review the current totals before completing.'});
const receipt=(target:string,version:string)=>({state:'CONFIRMED' as const,resultRef:target,resultVersion:version});
function bodyObject(body:unknown,fields:readonly string[]){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==fields.length||fields.some(k=>!Object.hasOwn(body,k)))throw invalid('request','Review the current purchase before continuing.');
 return body as Record<string,unknown>;
}
function version(value:unknown){if(typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>9223372036854775807n)throw invalid('expectedVersion','Reload the current purchase.');return value;}
function completionInput(body:unknown){
 const b=bodyObject(body,['expectedVersion','reviewedPolicyFingerprint','requestKey']),fingerprint=b.reviewedPolicyFingerprint;
 if(typeof fingerprint!=='string'||!/^[0-9a-f]{64}$/.test(fingerprint))throw invalid('review','Review the current purchase totals.');
 return {expectedVersion:version(b.expectedVersion),reviewedPolicyFingerprint:fingerprint,requestKey:id(b.requestKey,'requestKey')};
}
async function lockHeader(tx:Tx,a:AuthorizedIdentity,target:string){
 const hint=await tx<Header>('purchases_document').where({id:target}).first('location_id');if(!hint)throw absent();
 const location=await purchaseCompletionLocation(tx,a,hint.location_id);
 const doc=await tx<Header>('purchases_document').where({id:target,location_id:location.id}).select('*',tx.raw('invoice_date::text AS invoice_date')).forUpdate().first();if(!doc)throw absent();
 return {doc,location};
}
async function loadFacts(tx:Tx,a:AuthorizedIdentity,doc:Header,location:Awaited<ReturnType<typeof purchaseCompletionLocation>>){
 if(doc.state!=='DRAFT')throw invalid('purchase','This purchase has already been completed.');
 const supplier=await tx<Supplier>('purchases_supplier').where({id:doc.supplier_id,active:true}).forShare().first();if(!supplier)throw invalid('supplierId','Choose an active supplier.');
 const lines=await tx<Line>('purchases_line').where({document_id:doc.id}).orderBy('ordinal').select('*');
 const products=await preparePurchaseDraftLines(a,lines.map(l=>({skuId:l.sku_id,unitId:l.unit_id,qty:quantity(l.entered_qty)})),tx,action);
 const serials=await tx<Serial>('purchases_line_serial').whereIn('line_id',lines.map(l=>l.id)).orderBy('serial_display').select('line_id','serial_display','imeis');
 const payments=await tx<Payment>('purchases_payment_draft').where({document_id:doc.id}).orderBy('ordinal').select('*');
 if(payments.length)requireActions(a,'purchases.payment_record');
 const seenSerials=new Set<string>(),seenImeis=new Set<string>();
 const facts=lines.map((line,i)=>{
  const p=products[i],units=serials.filter(s=>s.line_id===line.id).map(s=>({serial:s.serial_display,imeis:s.imeis}));
  if(quantity(line.base_qty)!==p.baseQty||String(line.numerator)!==p.numerator||String(line.denominator)!==p.denominator)throw reReview();
  try{const c=reviewDraftPhysicalCount(p.kind,p.serialized,p.baseQty,units.length);if(c.missing!=='0')throw invalid('serials','Enter the remaining physical units before completing the purchase.');}catch(e){if(e instanceof PurchaseInputError)throw invalid(e.field,e.message);throw e;}
  for(const u of units){const k=JSON.stringify([p.familyId,u.serial.toLowerCase()]);if(seenSerials.has(k))throw invalid('serial','This serial number is already included.');seenSerials.add(k);for(const v of u.imeis){if(seenImeis.has(v))throw invalid('imeis','This IMEI is already included.');seenImeis.add(v);}}
  return {line,p,units};
 });
 return {doc,location,supplier,facts,payments};
}
type Facts=Awaited<ReturnType<typeof loadFacts>>;
type PolicyProvider=(tx:Tx,a:AuthorizedIdentity,f:Facts)=>Promise<PurchasePolicyResult>;
/** Production provider is the actual BE05 owner; no request/env/mock override. The typed strategy
 * seam permits isolated synthetic verification, not fiscal activation. */
const currentPolicy:PolicyProvider=async(tx,a,f)=>{
 const verified=await purchaseTaxPolicies(a,f.facts.map(l=>l.line.sku_id),f.doc.invoice_date,tx,{location:f.location,supplierRegistrationDisplay:f.doc.supplier_registration_display??null,placeOfSupplyCode:f.doc.place_of_supply_code??null});
 if(verified.state==='CONFIG_REQUIRED')return verified;
 const bySku=new Map(verified.lines.map(l=>[l.skuId,l]));
 try{
  const lines=f.facts.map(({line})=>{
   const rule=bySku.get(line.sku_id);if(!rule)throw required();
   return {...calculatePurchaseLine({lineRef:line.id,qty:quantity(line.entered_qty),unitCostMinor:String(line.unit_cost_minor),discountMinor:String(line.discount_minor),policyRef:rule.policyRef,policyVersion:rule.policyVersion,tax:rule.tax},rule.strategy),purchaseRuleRef:rule.ruleRef};
  });
  return {state:'VERIFIED',scope:verified.scope,policySnapshot:verified.policySnapshot,lines};
 }catch(e){if(e instanceof PurchaseQuoteError)throw invalid('lines',e.message);throw e;}
};
async function reviewed(tx:Tx,a:AuthorizedIdentity,f:Facts,provider:PolicyProvider,key:Buffer){
 const policy=await provider(tx,a,f);
 if(policy.state==='CONFIG_REQUIRED')return {state:'CONFIG_REQUIRED' as const,message:policy.message};
 if(policy.scope==='REGISTRATION'&&!f.location.registration)throw required();
 const legalScope=policy.scope==='REGISTRATION'?'registration:'+f.location.registration!.id:'location:'+f.location.id;
 let totals:ReturnType<typeof reconcileVerifiedQuote>;
 try{totals=reconcileVerifiedQuote(f.facts.map(x=>x.line.id),policy,f.payments.map(p=>String(p.amount_minor)));}catch(e){if(e instanceof PurchaseQuoteError)throw invalid('payments',e.message);throw e;}
 const fingerprint=changeDigest(key,'purchase.quote',f.doc.id,{actor:a.user.id,policyVersion:a.policyVersion,docVersion:String(f.doc.version),location:f.location,supplierVersion:String(f.supplier.version),invoice:f.doc.supplier_invoice_display,date:f.doc.invoice_date,supplierFacts:[f.doc.supplier_registration_display,f.doc.place_of_supply_code],lines:f.facts.map(({line,p,units})=>({line,p,units})),payments:f.payments,policy,totals}).toString('hex');
 return {state:'REVIEWED' as const,policy,legalScope,fingerprint,totals};
}
export class PurchaseCompletionService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 private readonly policy:PolicyProvider;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,policy:PolicyProvider=currentPolicy){this.auth=auth;this.env=env;this.policy=policy;}
 async quote(req:Req,targetValue:unknown,body:unknown){
  const target=id(targetValue,'purchaseId'),expected=version(bodyObject(body,['expectedVersion']).expectedVersion),key=requireAdminKeys(this.env).operation;
  return this.auth.authorize(req.token,{actions:grants,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const {doc,location}=await lockHeader(tx,a,target);if(String(doc.version)!==expected)throw stale();
   const f=await loadFacts(tx,a,doc,location),q=await reviewed(tx,a,f,this.policy,key);
   if(q.state==='CONFIG_REQUIRED')return q;
   return {state:'REVIEWED' as const,expectedVersion:expected,reviewedPolicyFingerprint:q.fingerprint,...q.totals,lines:f.facts.map(({line,p},i)=>({productName:p.skuName,qty:quantity(line.entered_qty),unitLabel:p.unitLabel,unitCostMinor:String(line.unit_cost_minor),discountMinor:String(line.discount_minor),taxableMinor:q.policy.lines[i].taxableMinor,taxMinor:q.policy.lines[i].taxMinor,payableMinor:q.policy.lines[i].payableMinor,components:q.policy.lines[i].components}))};
  });
 }
 async complete(req:Req,targetValue:unknown,body:unknown){
  const target=id(targetValue,'purchaseId'),x=completionInput(body),key=requireAdminKeys(this.env).operation,hash=changeDigest(key,action,target,x);
  try{return await this.auth.authorize(req.token,{actions:grants,mutation:true,csrf:req.csrf},async(tx,a)=>{
   // An immutable, committed receipt is a historical read, not a new stock write.
   // Check before acquiring ACTIVE_WRITE location/registration locks; preserve the
   // original lock order and check again after the operation lock for new attempts.
   const findPrior=()=>tx('purchases_operation').where({actor_id:a.user.id,action_key:action,request_key:x.requestKey}).first();
   const recover=async(prior:NonNullable<Awaited<ReturnType<typeof findPrior>>>)=>{
    if(!prior.location_id||prior.result_ref!==target)throw denied();
    await resolveScope(a,action,prior.location_id,'HISTORICAL_READ',tx);
    const audit=await tx('purchases_audit').where({actor_id:a.user.id,action_key:action,request_key:x.requestKey,target_ref:target,location_id:prior.location_id}).first('safe_changes');
    if(!audit)throw absent();
    if(audit.safe_changes?.paymentPermissionRequired===true||(Array.isArray(audit.safe_changes?.fields)&&audit.safe_changes.fields.includes('proposedPayments')))requireActions(a,'purchases.payment_record');
    assertSamePayload(prior.payload_digest,hash);
    return receipt(target,String(prior.result_version));
   };
   const committed=await findPrior();if(committed)return recover(committed);
   const {doc,location}=await lockHeader(tx,a,target);
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['purchases|'+a.user.id+'|'+action+'|'+x.requestKey]);
   const prior=await findPrior();
   if(prior){if(prior.location_id!==location.id)throw denied();return recover(prior);}
   if(String(doc.version)!==x.expectedVersion)throw stale();
   const f=await loadFacts(tx,a,doc,location),q=await reviewed(tx,a,f,this.policy,key);if(q.state!=='REVIEWED')throw new ApiFault(409,{code:'CONFIG_REQUIRED',message:q.message});
   if(q.fingerprint!==x.reviewedPolicyFingerprint)throw reReview();
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['purchase-invoice|'+JSON.stringify([doc.supplier_id,q.legalScope,doc.supplier_invoice_key])]);
   const duplicate=await tx('purchases_document').where({supplier_id:doc.supplier_id,legal_scope_key:q.legalScope,state:'COMPLETED'}).where('supplier_invoice_key',doc.supplier_invoice_key).first('id');if(duplicate)throw new ApiFault(409,{code:'DUPLICATE_PURCHASE_INVOICE',field:'invoiceNumber',message:'A purchase with this supplier invoice has already been completed.'});
   // Same transaction. Only the inventory owner writes balances, physical units and movements.
   const goods=f.facts.filter(l=>l.p.kind==='GOODS');
   if(goods.length){
    const stock=await addPurchaseStock(tx,a,{sourceRef:target,locationId:location.id,requestKey:x.requestKey,lines:goods.map(({line,p,units})=>({lineRef:line.id,skuId:line.sku_id,unitId:line.unit_id,qty:quantity(line.entered_qty),baseQty:p.baseQty,skuVersion:p.skuVersion,familyVersion:p.familyVersion,newUnits:units}))},key);
    if(stock.replayed)throw reReview();
    const acquisitions=stock.lines.flatMap(l=>l.unitRefs.map(unit=>({line_id:l.lineRef,unit_id:unit})));
    if(acquisitions.length)await tx('purchases_acquisition').insert(acquisitions);
   }
   for(const [i,{line,p}] of f.facts.entries()){
    const v=q.policy.lines[i];
    const n=await tx('purchases_line').where({id:line.id,document_id:target}).update({classification:v.classification,policy_ref:v.policyRef,policy_version:v.policyVersion,tax_minor:v.taxMinor,payable_minor:v.payableMinor,price_tax_snapshot:JSON.stringify({productName:p.skuName,unitLabel:p.unitLabel,kind:p.kind,serialized:p.serialized,taxableMinor:v.taxableMinor,components:v.components,...(v.purchaseRuleRef?{purchaseRuleRef:v.purchaseRuleRef}:{}),skuVersion:p.skuVersion,familyVersion:p.familyVersion})});
    if(n!==1)throw stale();
   }
   for(let i=0;i<f.payments.length;i+=500)await tx('purchases_payment').insert(f.payments.slice(i,i+500).map(p=>({id:randomUUID(),document_id:target,ordinal:p.ordinal,amount_minor:p.amount_minor,mode_label:p.mode_label,recorded_reference:p.reference})));
   await tx('purchases_payment_draft').where({document_id:target}).del();
   const v=nextVersion(String(doc.version));
   const n=await tx('purchases_document').where({id:target,state:'DRAFT',version:doc.version}).update({state:'COMPLETED',version:v,legal_scope_key:q.legalScope,registration_snapshot:JSON.stringify({locationName:location.name,registration:location.registration,supplierRegistration:doc.supplier_registration_display,placeOfSupply:doc.place_of_supply_code}),supplier_snapshot:JSON.stringify({name:f.supplier.name,mobile:f.supplier.mobile,address:f.supplier.address}),approved_policy_snapshot:JSON.stringify(q.policy.policySnapshot),payable_minor:q.totals.payableMinor,paid_minor:q.totals.paidMinor,completed_at:tx.fn.now(),completed_by:a.user.id,updated_at:tx.fn.now()});
   if(n!==1)throw stale();
   await tx('purchases_operation').insert({actor_id:a.user.id,action_key:action,request_key:x.requestKey,location_id:location.id,payload_digest:hash,result_ref:target,result_version:v});
 noteWorkspaceChange(tx,location.id,'purchase','stock');
   await tx('purchases_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,target_ref:target,location_id:location.id,request_key:x.requestKey,safe_changes:JSON.stringify({fields:['state','lines','recordedPayments','stock'],version:v,policyVersion:a.policyVersion,paymentPermissionRequired:f.payments.length>0})});
   return receipt(target,v);
  });}catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&e.constraint==='purchases_completed_invoice_unique')throw new ApiFault(409,{code:'DUPLICATE_PURCHASE_INVOICE',field:'invoiceNumber',message:'A purchase with this supplier invoice has already been completed.'});throw e;}
 }
}
