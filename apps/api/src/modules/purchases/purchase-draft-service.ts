import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,requireActions} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope,purchaseDraftLegalLocation} from '../locations/public.ts';
import {preparePurchaseDraftLines,purchaseDraftLegalOptions} from '../products/public.ts';
import {PurchaseInputError,parseSupplierBasics,parseSupplierStatus,parsePurchaseDraft,reviewDraftPhysicalCount,type PurchaseDraftCreate,type PurchaseDraftEdit} from './purchase-draft-input.ts';

type Request={token:unknown;csrf?:unknown};
type SupplierAction='suppliers.create'|'suppliers.edit'|'suppliers.status';
type DraftAction='purchases.create'|'purchases.edit';
type MutationAction=SupplierAction|DraftAction|'purchases.complete';
type Receipt={actor_id:string;action_key:MutationAction;request_key:string;location_id:string|null;payload_digest:Buffer;result_ref:string;result_version:string};
type Draft=PurchaseDraftCreate|PurchaseDraftEdit;
type SupplierInput=ReturnType<typeof parseSupplierBasics>|ReturnType<typeof parseSupplierStatus>;
type Document={id:string;location_id:string;state:string;version:string;supplier_registration_display?:string|null;place_of_supply_code?:string|null};
const mutationActions:readonly string[]=['suppliers.create','suppliers.edit','suppliers.status','purchases.create','purchases.edit','purchases.complete'];
function parse<T>(work:()=>T):T{try{return work();}catch(e){if(e instanceof PurchaseInputError)throw invalid(e.field,e.message);throw e;}}
function confirmed(ref:string,version:string){return {state:'CONFIRMED' as const,resultRef:ref,resultVersion:version};}
async function supplierScope(tx:Tx,a:AuthorizedIdentity,action:SupplierAction,location:string|null,mode:'ACTIVE_WRITE'|'HISTORICAL_READ'='ACTIVE_WRITE'){
 requireActions(a,action);
 // Protected Master Admin is the existing explicit organization-wide authority.
 // All other supplier mutations must bind a real currently authorized location.
 if(location===null){if(!a.role.protected)throw denied();return null;}
 const scope=await resolveScope(a,action,location,mode,tx);
 return scope.id;
}
async function draftScope(tx:Tx,a:AuthorizedIdentity,action:DraftAction,location:string,mode:'ACTIVE_WRITE'|'HISTORICAL_READ'='ACTIVE_WRITE'){
 requireActions(a,action,'purchases.cost_enter');
 return (await resolveScope(a,action,location,mode,tx)).id;
}
async function guardKey(tx:Tx,a:AuthorizedIdentity,action:MutationAction,key:string){
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['purchases|'+a.user.id+'|'+action+'|'+key]);
}
async function receipt(tx:Tx,a:AuthorizedIdentity,action:MutationAction,key:string){
 return tx<Receipt>('purchases_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();
}
async function record(tx:Tx,a:AuthorizedIdentity,action:MutationAction,key:string,location:string|null,target:string,version:string,hash:Buffer,fields:readonly string[],paymentPermissionRequired=false){
 await tx('purchases_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,location_id:location,payload_digest:hash,result_ref:target,result_version:version});
 if(action.startsWith('suppliers.'))noteWorkspaceChange(tx,null,'supplier');else noteWorkspaceChange(tx,location,'purchase');
 await tx('purchases_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,target_ref:target,location_id:location,request_key:key,safe_changes:JSON.stringify({fields,version,policyVersion:a.policyVersion,paymentPermissionRequired})});
 return confirmed(target,version);
}
async function prepareLines(tx:Tx,a:AuthorizedIdentity,action:DraftAction,x:Draft){
 const facts=await preparePurchaseDraftLines(a,x.lines,tx,action);
 const serials=new Set<string>();
 return x.lines.map((line,i)=>{
  const p=facts[i];
  const count=parse(()=>reviewDraftPhysicalCount(p.kind,p.serialized,p.baseQty,line.serials.length));
  for(const unit of line.serials){const key=JSON.stringify([p.familyId,unit.serialKey]);if(serials.has(key))throw invalid('serial','This serial number is already included.');serials.add(key);}
  return {line,p,count};
 });
}
async function insertLines(tx:Tx,target:string,prepared:Awaited<ReturnType<typeof prepareLines>>){
 const rows=prepared.map(({line,p},i)=>({id:randomUUID(),document_id:target,ordinal:i+1,sku_id:line.skuId,unit_id:line.unitId,entered_qty:line.qty,base_qty:p.baseQty,numerator:p.numerator,denominator:p.denominator,unit_cost_minor:line.unitCostMinor,discount_minor:line.discountMinor}));
 await tx('purchases_line').insert(rows);
 const units=prepared.flatMap(({line},i)=>line.serials.map(u=>({id:randomUUID(),line_id:rows[i].id,serial_display:u.serial,imeis:JSON.stringify(u.imeis)})));
 if(units.length)await tx('purchases_line_serial').insert(units);
}
async function insertProposals(tx:Tx,target:string,payments:Draft['proposedPayments']){
 for(let i=0;i<payments.length;i+=500)await tx('purchases_payment_draft').insert(payments.slice(i,i+500).map((p,j)=>({document_id:target,ordinal:i+j+1,amount_minor:p.amountMinor,mode_label:p.modeLabel,reference:p.reference})));
}
function sameProposals(previous:readonly {amount_minor:string;mode_label:string;reference:string|null}[],next:Draft['proposedPayments']){
 return previous.length===next.length&&previous.every((p,i)=>String(p.amount_minor)===next[i].amountMinor&&p.mode_label===next[i].modeLabel&&p.reference===next[i].reference);
}
async function draftLegalPatch(tx:Tx,a:AuthorizedIdentity,action:DraftAction,location:string,x:Draft,previous?:Document){
 const patch:{supplier_registration_display?:string|null;place_of_supply_code?:string|null}={};
 if(x.supplierRegistrationDisplay!==undefined&&x.supplierRegistrationDisplay!==(previous?.supplier_registration_display??null))patch.supplier_registration_display=x.supplierRegistrationDisplay;
 if(x.placeOfSupplyCode!==undefined&&x.placeOfSupplyCode!==(previous?.place_of_supply_code??null))patch.place_of_supply_code=x.placeOfSupplyCode;
 if(patch.supplier_registration_display||patch.place_of_supply_code){
  const scope=await purchaseDraftLegalLocation(tx,a,action,location),options=await purchaseDraftLegalOptions(a,scope,x.invoiceDate,tx,action);
  if(patch.supplier_registration_display&&!options.supplierStates.includes(patch.supplier_registration_display.slice(0,2)))throw invalid('supplierRegistrationDisplay','Choose a supplier registration state covered by verified purchase setup.');
  if(patch.place_of_supply_code&&!options.places.some(p=>p.code===patch.place_of_supply_code))throw invalid('placeOfSupplyCode','Choose a place of supply covered by verified purchase setup.');
 }
 return patch;
}
async function lockSupplier(tx:Tx,supplierId:string){
 const row=await tx('purchases_supplier').where({id:supplierId,active:true}).forShare().first('id');
 if(!row)throw invalid('supplierId','Choose an active supplier.');
}
/** Candidate service, not exposed until routes, action registry and readiness are delivered. */
export class PurchaseDraftService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){this.auth=auth;this.env=env;}
 createSupplier(req:Request,body:unknown){return this.supplierMutation(req,'suppliers.create',null,parse(()=>parseSupplierBasics(body)));}
 editSupplier(req:Request,target:unknown,body:unknown){return this.supplierMutation(req,'suppliers.edit',id(target,'supplierId'),parse(()=>parseSupplierBasics(body,'edit')));}
 supplierStatus(req:Request,target:unknown,body:unknown){return this.supplierMutation(req,'suppliers.status',id(target,'supplierId'),parse(()=>parseSupplierStatus(body)));}
 private async supplierMutation(req:Request,action:SupplierAction,target:string|null,x:SupplierInput){
  const hash=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  return this.auth.authorize(req.token,{actions:[action],mutation:true,csrf:req.csrf},async(tx,a)=>{
   const requested=x.contextLocationId??null;
   if(requested===null&&!a.role.protected)throw denied();
   const recover=async(prior:Receipt)=>{
    if(prior.location_id!==requested||target!==null&&prior.result_ref!==target)throw denied();
    await supplierScope(tx,a,action,prior.location_id,'HISTORICAL_READ');
    assertSamePayload(prior.payload_digest,hash);return confirmed(prior.result_ref,String(prior.result_version));
   };
   // Committed receipts are historical reads, never authority for a new write.
   const committed=await receipt(tx,a,action,x.requestKey);if(committed)return recover(committed);
   const location=await supplierScope(tx,a,action,requested);
   await guardKey(tx,a,action,x.requestKey);
   const prior=await receipt(tx,a,action,x.requestKey);
   if(prior)return recover(prior);
   if(action==='suppliers.create'){
    if(!('name' in x))throw invalid('request','Review supplier details.');
    const ref=randomUUID();await tx('purchases_supplier').insert({id:ref,name:x.name,mobile:x.mobile,address:x.address});
    return record(tx,a,action,x.requestKey,location,ref,'1',hash,['name','mobile','address']);
   }
   if(!target)throw absent();
   const row=await tx('purchases_supplier').where({id:target}).forUpdate().first('id','version');
   if(!row)throw absent();
   if(String(row.version)!==x.expectedVersion)throw stale();
   const version=nextVersion(String(row.version));
   const patch=action==='suppliers.status'&&'active' in x?{active:x.active}:action==='suppliers.edit'&&'name' in x?{name:x.name,mobile:x.mobile,address:x.address}:null;
   if(!patch)throw invalid('request','Review supplier details.');
   const n=await tx('purchases_supplier').where({id:target,version:x.expectedVersion}).update({...patch,version,updated_at:tx.fn.now()});
   if(n!==1)throw stale();
   return record(tx,a,action,x.requestKey,location,target,version,hash,Object.keys(patch));
  });
 }
 async createDraft(req:Request,body:unknown){
  const x=parse(()=>parsePurchaseDraft(body)),action='purchases.create';
  const hash=changeDigest(requireAdminKeys(this.env).operation,action,null,x);
  return this.auth.authorize(req.token,{actions:[action,'purchases.cost_enter'],mutation:true,csrf:req.csrf},async(tx,a)=>{
   const requested=id(x.locationId,'locationId');
   if(x.proposedPayments.length)requireActions(a,'purchases.payment_record');
   const recover=async(prior:Receipt)=>{
    if(!prior.location_id||prior.location_id!==requested)throw denied();
    await draftScope(tx,a,action,prior.location_id,'HISTORICAL_READ');
    assertSamePayload(prior.payload_digest,hash);return confirmed(prior.result_ref,String(prior.result_version));
   };
   const committed=await receipt(tx,a,action,x.requestKey);if(committed)return recover(committed);
   const location=await draftScope(tx,a,action,requested);
   await guardKey(tx,a,action,x.requestKey);
   const prior=await receipt(tx,a,action,x.requestKey);
   if(prior)return recover(prior);
   const legal=await draftLegalPatch(tx,a,action,location,x);
   await lockSupplier(tx,x.supplierId);
   const prepared=await prepareLines(tx,a,action,x),target=randomUUID();
   await tx('purchases_document').insert({id:target,location_id:location,supplier_id:x.supplierId,supplier_invoice_display:x.invoiceNumber,invoice_date:x.invoiceDate,created_by:a.user.id,...legal});
   await insertLines(tx,target,prepared);await insertProposals(tx,target,x.proposedPayments);
   return record(tx,a,action,x.requestKey,location,target,'1',hash,['supplier','invoice','lines',...(Object.keys(legal).length?['legalFacts']:[]),...(x.proposedPayments.length?['proposedPayments']:[])],x.proposedPayments.length>0);
  });
 }
 async editDraft(req:Request,targetValue:unknown,body:unknown){
  const target=id(targetValue,'purchaseId'),x=parse(()=>parsePurchaseDraft(body,'edit')),action='purchases.edit';
  const hash=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  return this.auth.authorize(req.token,{actions:[action,'purchases.cost_enter'],mutation:true,csrf:req.csrf},async(tx,a)=>{
   const recover=async(prior:Receipt)=>{
    if(!prior.location_id||prior.result_ref!==target)throw denied();
    await draftScope(tx,a,action,prior.location_id,'HISTORICAL_READ');
    // Recheck the original mutation permission, not just the current body.
    // Removal/edit of previous proposed amounts is also a protected mutation.
    const audit=await tx('purchases_audit').where({actor_id:a.user.id,action_key:action,request_key:x.requestKey,target_ref:target,location_id:prior.location_id}).first('safe_changes');
    if(!audit)throw absent();
    if(audit.safe_changes?.paymentPermissionRequired===true||(Array.isArray(audit.safe_changes?.fields)&&audit.safe_changes.fields.includes('proposedPayments')))requireActions(a,'purchases.payment_record');
    assertSamePayload(prior.payload_digest,hash);
    return confirmed(prior.result_ref,String(prior.result_version));
   };
   const committed=await receipt(tx,a,action,x.requestKey);if(committed)return recover(committed);
   const hint=await tx<Document>('purchases_document').where({id:target}).first('location_id');if(!hint)throw absent();
   const location=await draftScope(tx,a,action,hint.location_id);
   await guardKey(tx,a,action,x.requestKey);
   const prior=await receipt(tx,a,action,x.requestKey);
   if(prior){if(prior.location_id!==location)throw denied();return recover(prior);}
   const row=await tx<Document>('purchases_document').where({id:target,location_id:location}).forUpdate().first();if(!row)throw absent();
   if(row.state!=='DRAFT')throw invalid('purchase','Completed purchases cannot be edited. Use the authorized correction workflow.');
   if(String(row.version)!==x.expectedVersion)throw stale();
   const previous=await tx('purchases_payment_draft').where({document_id:target}).orderBy('ordinal').select('amount_minor','mode_label','reference');
   // A blind write-only cost editor must not probe a protected existing payment amount by equality.
   const changed=!sameProposals(previous,x.proposedPayments);
   const paymentPermissionRequired=changed||((previous.length>0||x.proposedPayments.length>0)&&!a.actions.includes('purchases.cost_view'));
   if(paymentPermissionRequired)requireActions(a,'purchases.payment_record');
   const legal=await draftLegalPatch(tx,a,action,location,x,row);
   await lockSupplier(tx,x.supplierId);const prepared=await prepareLines(tx,a,action,x);
   const version=nextVersion(String(row.version));
   const n=await tx('purchases_document').where({id:target,location_id:location,state:'DRAFT',version:x.expectedVersion}).update({supplier_id:x.supplierId,supplier_invoice_display:x.invoiceNumber,invoice_date:x.invoiceDate,version,updated_at:tx.fn.now(),...legal});
   if(n!==1)throw stale();
   await tx('purchases_line_serial').whereIn('line_id',tx('purchases_line').where({document_id:target}).select('id')).del();
   await tx('purchases_line').where({document_id:target}).del();
   await insertLines(tx,target,prepared);
   if(changed){await tx('purchases_payment_draft').where({document_id:target}).del();await insertProposals(tx,target,x.proposedPayments);}
   return record(tx,a,action,x.requestKey,location,target,version,hash,['supplier','invoice','lines',...(Object.keys(legal).length?['legalFacts']:[]),...(changed?['proposedPayments']:[])],paymentPermissionRequired);
  });
 }
 async operationStatus(req:Request,keyValue:unknown,query:unknown){
  const key=id(keyValue,'requestKey');
  if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).length!==1||!Object.hasOwn(query,'action')||!mutationActions.includes((query as {action:string}).action))throw invalid('action','Choose a valid purchase action.');
  const action=(query as {action:MutationAction}).action;
  return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{
   const row=await receipt(tx,a,action,key);if(!row)throw absent();
   if(action==='purchases.create'||action==='purchases.edit'||action==='purchases.complete'){
    if(!row.location_id)throw denied();
    if(action==='purchases.complete')requireActions(a,'purchases.view','purchases.cost_view','purchases.cost_enter');else requireActions(a,'purchases.cost_enter');
    // Status is an immutable operation receipt, not a new purchase mutation.
    await resolveScope(a,action,row.location_id,'HISTORICAL_READ',tx);
    const audit=await tx('purchases_audit').where({actor_id:a.user.id,action_key:action,request_key:key,target_ref:row.result_ref,location_id:row.location_id}).first('safe_changes');
    if(!audit)throw absent();if(audit.safe_changes?.paymentPermissionRequired===true||(Array.isArray(audit.safe_changes?.fields)&&audit.safe_changes.fields.includes('proposedPayments')))requireActions(a,'purchases.payment_record');
   }else if(row.location_id===null){if(!a.role.protected)throw denied();}
   else await resolveScope(a,action,row.location_id,'HISTORICAL_READ',tx);
   return confirmed(row.result_ref,String(row.result_version));
  });
 }
}
