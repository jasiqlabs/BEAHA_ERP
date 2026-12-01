import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {absent,denied,id,invalid,stale,nextVersion,requireActions,requireAdminKeys,changeDigest,assertSamePayload,pageInput,searchText,prefixPattern,cursorBinding,decodeCursor,encodeCursor} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {P} from './product-master-service.ts';
import {verifiedTaxSnapshot} from './product-verified-tax.ts';
import {ProductInputError} from './product-identity.ts';
import {RATE_ACTION as A,RATE_FIELDS,EMPTY_RATE,rateFields,rateWriteActions,parseRatePatch,mergeRate,projectRate,parseTaxCreate,parseTaxPatch} from './product-pricing-policy.ts';
import type {RateField,RateValues,TaxDraft} from './product-pricing-policy.ts';
type Req={token:unknown;csrf?:unknown};
type RateRow={sku_id:string;purchase_minor:string|null;sale_minor:string|null;minimum_minor:string|null;mrp_minor:string|null;discount_applicable:boolean|null;tax_class_id:string|null;version:string};
type TaxClass={id:string;name:string;name_key:string;classification:TaxDraft['classification'];active:boolean;version:string;current_policy_id:string|null};
type TaxRow={id:string;class_id:string;revision:string;classification:TaxDraft['classification'];effective_from:string|null;effective_to:string|null;rate_bps:number|null;cgst_bps:number|null;sgst_bps:number|null;igst_bps:number|null;basis:TaxDraft['basis']};
type Receipt={actor_id:string;action_key:string;request_key:string;context_id:string|null;digest:Buffer;target_kind:string;target_ref:string;target_version:string};
type Work={ref:string;version:string;fields:readonly string[]};
const writeActions=[A.edit,A.minimum,A.costEdit,A.taxManage];
function parse<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof ProductInputError)throw invalid(e.field,e.message);throw e;}}
function mutationAction(fields:readonly RateField[]){return fields.some(f=>!['minimumMinor','purchaseMinor'].includes(f))?A.edit:fields.includes('minimumMinor')?A.minimum:A.costEdit;}
export function rateValues(row:RateRow|undefined):RateValues{
 if(!row)return {...EMPTY_RATE};
 const str=(v:string|null)=>v===null?null:String(v);
 return {purchaseMinor:str(row.purchase_minor),saleMinor:str(row.sale_minor),minimumMinor:str(row.minimum_minor),mrpMinor:str(row.mrp_minor),discountApplicable:row.discount_applicable,taxClassId:row.tax_class_id};
}
const columns={purchaseMinor:'purchase_minor',saleMinor:'sale_minor',minimumMinor:'minimum_minor',mrpMinor:'mrp_minor',discountApplicable:'discount_applicable',taxClassId:'tax_class_id'} as const;
function rateColumns(v:RateValues,fields:readonly RateField[]){return Object.fromEntries(fields.map(k=>[columns[k],v[k]]));}
async function lockSku(tx:Tx,skuId:string,write:boolean){
 const hint=await tx('products_sku').where({id:skuId}).first('family_id');if(!hint)throw absent();
 const f=tx('products_family').where({id:hint.family_id});
 const family=await (write?f.forUpdate():f.forShare()).first('id','name');if(!family)throw absent();
 const s=tx('products_sku').where({id:skuId,family_id:family.id});
 const sku=await (write?s.forUpdate():s.forShare()).first('id','item_code');if(!sku)throw absent();return {family,sku};
}
async function draft(tx:Tx,row:TaxClass){
 if(!row.current_policy_id)return null;
 const p=await tx<TaxRow>('products_tax_policy').where({id:row.current_policy_id,class_id:row.id}).select('revision','classification','rate_bps','cgst_bps','sgst_bps','igst_bps','basis',tx.raw("to_char(effective_from,'YYYY-MM-DD') AS effective_from"),tx.raw("to_char(effective_to,'YYYY-MM-DD') AS effective_to")).first() as TaxRow|undefined;
 if(!p)throw absent();
 return {classification:p.classification,effectiveFrom:p.effective_from,effectiveTo:p.effective_to,rateBps:p.rate_bps,cgstBps:p.cgst_bps,sgstBps:p.sgst_bps,igstBps:p.igst_bps,basis:p.basis,revision:String(p.revision)};
}
async function appendDraft(tx:Tx,classId:string,revision:string,x:TaxDraft){
 const id=randomUUID();await tx('products_tax_policy').insert({id,class_id:classId,revision,classification:x.classification,effective_from:x.effectiveFrom,effective_to:x.effectiveTo,rate_bps:x.rateBps,cgst_bps:x.cgstBps,sgst_bps:x.sgstBps,igst_bps:x.igstBps,basis:x.basis});return id;
}
function result(row:Receipt){if(row.context_id!==null)throw denied();return {state:'CONFIRMED' as const,resultRef:row.target_ref,resultVersion:String(row.target_version)};}
async function receipt(tx:Tx,a:AuthorizedIdentity,action:string,key:string){return tx<Receipt>('products_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
async function checkReceipt(tx:Tx,a:AuthorizedIdentity,action:string,key:string,op:Receipt){
 if(op.context_id!==null)throw denied();
 if(action===A.taxManage){requireActions(a,A.taxView,A.taxManage);if(op.target_kind!=='tax_class')throw denied();return;}
 if(op.target_kind!=='rate')throw denied();requireActions(a,P.view);
 const audits=await tx('products_audit').where({actor_id:a.user.id,action_key:action,request_key:key,target_kind:'rate',target_ref:op.target_ref}).limit(2).select('safe_changes');
 const fields:unknown=audits[0]?.safe_changes?.fields;
 if(audits.length!==1||!Array.isArray(fields)||fields.length===0||fields.some(f=>!RATE_FIELDS.includes(f)))throw denied();
 requireActions(a,...rateWriteActions(fields as RateField[]));
}
export class ProductPricingService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){this.auth=auth;this.env=env;}
 private async write(req:Req,action:string,actions:string[],targetKind:'rate'|'tax_class',target:string|null,key:string,body:unknown,work:(tx:Tx,a:AuthorizedIdentity)=>Promise<Work>){
  const digest=changeDigest(requireAdminKeys(this.env).operation,action,target,{targetKind,body});
  try{return await this.auth.authorize(req.token,{actions,mutation:true,csrf:req.csrf},async(tx,a)=>{
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['products|'+a.user.id+'|'+action+'|'+key]);
   const old=await receipt(tx,a,action,key);
   if(old){await checkReceipt(tx,a,action,key,old);assertSamePayload(old.digest,digest);return result(old);}
   const x=await work(tx,a);
   await tx('products_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,target_kind:targetKind,target_ref:x.ref,context_id:null,request_key:key,safe_changes:JSON.stringify({fields:x.fields,version:x.version,policyVersion:a.policyVersion})});
   await tx('products_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,context_id:null,digest,target_kind:targetKind,target_ref:x.ref,target_version:x.version});
 if(targetKind==='tax_class')noteWorkspaceChange(tx,null,'tax');else{if(x.fields.includes('purchaseMinor'))noteWorkspaceChange(tx,null,'cost');if(x.fields.some(k=>k!=='purchaseMinor'))noteWorkspaceChange(tx,null,'pricing');}
   return {state:'CONFIRMED' as const,resultRef:x.ref,resultVersion:x.version};
  });}catch(e){if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&e.constraint==='products_tax_class_name_key_key')throw new ApiFault(409,{code:'DUPLICATE_PRODUCT_VALUE',field:'name',message:'This tax classification name is already in use.'});throw e;}
 }
 async operation(req:Req,keyValue:unknown,actionValue:unknown){
  const key=id(keyValue,'requestKey');if(typeof actionValue!=='string'||!writeActions.some(a=>a===actionValue))throw invalid('action','Choose a valid pricing action.');
  return this.auth.authorize(req.token,{actions:[actionValue],interactive:true},async(tx,a)=>{const old=await receipt(tx,a,actionValue,key);if(!old)throw absent();await checkReceipt(tx,a,actionValue,key,old);return result(old);});
 }
 async rate(req:Req,skuValue:unknown){
  const skuId=id(skuValue);
  return this.auth.authorize(req.token,{actions:[P.view],interactive:true},async(tx,a)=>{
   if(!a.actions.includes(A.view)&&!a.actions.includes(A.costView))throw denied();
   const {family,sku}=await lockSku(tx,skuId,false);
   const row=await tx<RateRow>('products_rate').where({sku_id:skuId}).forShare().first(),v=rateValues(row);
   const tax=a.actions.includes(A.view)&&v.taxClassId?await tx<TaxClass>('products_tax_class').where({id:v.taxClassId}).forShare().first():undefined;
   let taxConfigured=false;
   if(tax?.active&&tax.current_policy_id){const policy=await tx('products_tax_policy').where({id:tax.current_policy_id,class_id:tax.id}).select('id','class_id','revision','classification','active','rate_bps','cgst_bps','sgst_bps','igst_bps','basis','rounding_strategy_key','legal_basis_ref','verification_ref',tx.raw("to_char(effective_from,'YYYY-MM-DD') AS effective_from"),tx.raw("to_char(effective_to,'YYYY-MM-DD') AS effective_to")).first();const clock=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date");taxConfigured=verifiedTaxSnapshot(tax,policy,String(clock.rows[0].business_date))!==null;}
   return {skuId,itemCode:String(sku.item_code),productName:String(family.name),version:row?String(row.version):'0',...projectRate(v,a.actions),...(a.actions.includes(A.view)?{taxConfigured}:{}),...(a.actions.includes(A.view)&&a.actions.includes(A.taxView)?{taxClassName:tax?.name??null}:{}),allowedActions:[A.view,A.edit,A.minimum,A.costView,A.costEdit,A.taxView].filter(k=>a.actions.includes(k))};
  });
 }
 async patchRate(req:Req,skuValue:unknown,body:unknown){
  const skuId=id(skuValue),{x:raw,changed}=parse(()=>rateFields(body)),action=mutationAction(changed),key=id(raw.requestKey,'requestKey');
  return this.write(req,action,[P.view,...rateWriteActions(changed)],'rate',skuId,key,body,async(tx)=>{
   const x=parse(()=>parseRatePatch(body));await lockSku(tx,skuId,true);
   const row=await tx<RateRow>('products_rate').where({sku_id:skuId}).forUpdate().first(),oldVersion=row?String(row.version):'0';
   if(oldVersion!==x.expectedVersion)throw stale();
   const next=parse(()=>mergeRate(rateValues(row),x.patch));
   if(x.patch.taxClassId){const tc=await tx('products_tax_class').where({id:x.patch.taxClassId}).forShare().first('id');if(!tc)throw invalid('taxClassId','Select an available tax classification.');}
   const version=nextVersion(oldVersion);
   if(row)await tx('products_rate').where({sku_id:skuId}).update({...rateColumns(next,changed),version,updated_at:tx.fn.now()});
   else await tx('products_rate').insert({sku_id:skuId,...rateColumns(next,changed)});
   return {ref:skuId,version,fields:changed};
  });
 }
 async taxes(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[A.taxView],interactive:true},async(tx,a)=>{
   const binding=cursorBinding(keys.cursor,a,'products-tax-classes',{search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=tx<TaxClass>('products_tax_class').select('id','name','name_key','classification','active','version');
   if(search)query.whereRaw("name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(anchor)query.whereRaw('(name_key,id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('name_key').orderBy('id').limit(limit+1),last=rows[limit-1];
   return {items:rows.slice(0,limit).map(row=>({id:row.id,name:row.name,classification:row.classification,active:row.active,version:String(row.version)})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async tax(req:Req,value:unknown){
  const target=id(value);return this.auth.authorize(req.token,{actions:[A.taxView],interactive:true},async(tx,a)=>{
   const row=await tx<TaxClass>('products_tax_class').where({id:target}).forShare().first();if(!row)throw absent();
   return {id:row.id,name:row.name,classification:row.classification,active:row.active,version:String(row.version),draft:await draft(tx,row),activationAvailable:false,allowedActions:[A.taxView,...(!row.active&&a.actions.includes(A.taxManage)?[A.taxManage]:[])]};
  });
 }
 async createTax(req:Req,body:unknown){
  const x=parse(()=>parseTaxCreate(body));
  return this.write(req,A.taxManage,[A.taxView,A.taxManage],'tax_class',null,x.requestKey,body,async(tx)=>{
   const target=randomUUID();await tx('products_tax_class').insert({id:target,name:x.name});
   let version='1';if(x.draft){version='2';const policy=await appendDraft(tx,target,version,x.draft);await tx('products_tax_class').where({id:target}).update({current_policy_id:policy,version,updated_at:tx.fn.now()});}
   return {ref:target,version,fields:['name',...(x.draft?['draft']:[])]};
  });
 }
 async patchTax(req:Req,value:unknown,body:unknown){
  const target=id(value),key=id(body&&typeof body==='object'&&'requestKey'in body?body.requestKey:undefined,'requestKey');
  return this.write(req,A.taxManage,[A.taxView,A.taxManage],'tax_class',target,key,body,async(tx)=>{
   const x=parse(()=>parseTaxPatch(body));
   const row=await tx<TaxClass>('products_tax_class').where({id:target}).forUpdate().first();if(!row)throw absent();if(String(row.version)!==x.expectedVersion)throw stale();
   if(row.active)throw new ApiFault(409,{code:'VERIFIED_POLICY_PROTECTED',message:'This verified tax policy is protected. Ask an authorized administrator to review a replacement revision.'});
   const version=nextVersion(String(row.version)),policy=x.draft?await appendDraft(tx,target,version,x.draft):undefined;
   await tx('products_tax_class').where({id:target}).update({...(x.name!==undefined?{name:x.name}:{}),...(policy?{current_policy_id:policy}:{}),version,updated_at:tx.fn.now()});
   return {ref:target,version,fields:[...(x.name!==undefined?['name']:[]),...(policy?['draft']:[]),...(x.active===false?['active']:[])]};
  });
 }
}
