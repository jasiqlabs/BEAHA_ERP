import {ProductInputError} from './product-identity.ts';

export const RATE_FIELDS=['saleMinor','minimumMinor','purchaseMinor','mrpMinor','discountApplicable','taxClassId'] as const;
export type RateField=typeof RATE_FIELDS[number];
export type RateValues={saleMinor:string|null;minimumMinor:string|null;purchaseMinor:string|null;mrpMinor:string|null;discountApplicable:boolean|null;taxClassId:string|null};
export const RATE_ACTION={view:'products.pricing.view',edit:'products.pricing.edit',minimum:'products.pricing.minimum_edit',costView:'products.cost.view',costEdit:'products.cost.edit',taxView:'products.tax.view',taxManage:'products.tax.manage'} as const;
export const EMPTY_RATE:Readonly<RateValues>=Object.freeze({saleMinor:null,minimumMinor:null,purchaseMinor:null,mrpMinor:null,discountApplicable:null,taxClassId:null});
const max=9223372036854775807n;
function fail(field:string,message:string):never{throw new ProductInputError(field,message);}
function fields(value:unknown,required:readonly string[],optional:readonly string[]=[]){
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))return fail('request','Review the supplied details.');
 const x=value as Record<string,unknown>;if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return fail('request','Review the supplied details.');return x;
}
function ref(value:unknown,field:string){if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))return fail(field,'Select a valid record.');return value.toLowerCase();}
function uint(value:unknown,field:string,allowZero:boolean){if(typeof value!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(value)||BigInt(value)>max||(!allowZero&&value==='0'))return fail(field,'Enter a valid whole-number amount or refresh the record.');return value;}
function money(value:unknown,field:string){return value===null?null:uint(value,field,true);}
function name(value:unknown){if(typeof value!=='string'||!value.trim()||[...value.trim()].length>120||/[\u0000-\u001f\u007f]/.test(value))return fail('name','Enter a valid tax class name.');return value.trim();}
function bool(value:unknown,field:string){if(typeof value!=='boolean')return fail(field,'Choose a valid option.');return value;}
export function rateFields(body:unknown){const x=fields(body,['expectedVersion','requestKey'],RATE_FIELDS);const changed=RATE_FIELDS.filter(k=>Object.hasOwn(x,k));if(!changed.length)return fail('request','Enter a rate change before saving.');return {x,changed};}
export function rateWriteActions(changed:readonly RateField[]):string[]{
 const actions=new Set<string>();
 for(const field of changed){if(field==='purchaseMinor'){actions.add(RATE_ACTION.costView);actions.add(RATE_ACTION.costEdit);}else if(field==='minimumMinor'){actions.add(RATE_ACTION.view);actions.add(RATE_ACTION.minimum);}else{actions.add(RATE_ACTION.view);actions.add(RATE_ACTION.edit);if(field==='taxClassId')actions.add(RATE_ACTION.taxView);}}
 return [...actions].sort();
}
export function parseRatePatch(body:unknown){
 const {x,changed}=rateFields(body);const patch:Partial<RateValues>={};
 for(const k of changed){if(k==='discountApplicable')patch[k]=x[k]===null?null:bool(x[k],k);else if(k==='taxClassId')patch[k]=x[k]===null?null:ref(x[k],k);else patch[k]=money(x[k],k);}
 return {patch,changed,expectedVersion:uint(x.expectedVersion,'expectedVersion',true),requestKey:ref(x.requestKey,'requestKey')};
}
export function mergeRate(current:Readonly<RateValues>,patch:Partial<RateValues>):RateValues{
 const next={...current,...patch};
 if((next.saleMinor===null)!==(next.minimumMinor===null))return fail('minimumMinor','Configure selling and minimum prices together, or clear both.');
 if(next.saleMinor!==null&&next.minimumMinor!==null){
  if(BigInt(next.minimumMinor)>BigInt(next.saleMinor))return fail('minimumMinor','Minimum price cannot exceed selling price.');
  if(next.saleMinor==='0')return fail('saleMinor','A zero selling price requires an approved business rule.');
 }
 return next;
}
/** Never expose a protected value merely because another rate field is editable. */
export function projectRate(row:Readonly<RateValues>,actions:readonly string[]){
 const view=actions.includes(RATE_ACTION.view),min=view&&actions.includes(RATE_ACTION.minimum),cost=actions.includes(RATE_ACTION.costView);
 return {...(view?{saleMinor:row.saleMinor,mrpMinor:row.mrpMinor,discountApplicable:row.discountApplicable,priceConfigured:row.saleMinor!==null}:{}),...(min?{minimumMinor:row.minimumMinor}:{}),...(cost?{purchaseMinor:row.purchaseMinor}:{}),...(view&&actions.includes(RATE_ACTION.taxView)?{taxClassId:row.taxClassId}:{})};
}
/** D04 is not verified: no deployed strategy permits activation. Drafts are never statutory claims. */
export const TAX_KINDS=['UNCONFIGURED','GST','LAWFUL_NON_GST'] as const;
export type TaxKind=typeof TAX_KINDS[number];
export type TaxDraft={classification:TaxKind;effectiveFrom:string|null;effectiveTo:string|null;rateBps:number|null;cgstBps:number|null;sgstBps:number|null;igstBps:number|null;basis:'INCLUSIVE'|'EXCLUSIVE'|null};
const taxKeys=['classification','effectiveFrom','effectiveTo','rateBps','cgstBps','sgstBps','igstBps','basis'] as const;
function date(value:unknown,field:string){if(value===null)return null;if(typeof value!=='string'||!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(value))return fail(field,'Enter a valid date.');const d=new Date(value+'T00:00:00.000Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==value)return fail(field,'Enter a valid date.');return value;}
function bps(value:unknown,field:string){if(value===null)return null;if(typeof value!=='number'||!Number.isInteger(value)||value<0||value>10000)return fail(field,'Enter a rate between 0 and 100 percent, to two decimal places.');return value;}
export function parseTaxDraft(value:unknown):TaxDraft{
 const x=fields(value,taxKeys);if(!TAX_KINDS.some(k=>k===x.classification))return fail('classification','Choose a tax classification.');
 const classification=x.classification as TaxKind,effectiveFrom=date(x.effectiveFrom,'effectiveFrom'),effectiveTo=date(x.effectiveTo,'effectiveTo');
 if(effectiveTo&&(!effectiveFrom||effectiveTo<=effectiveFrom))return fail('effectiveTo','End date must be after the start date.');
 const rateBps=bps(x.rateBps,'rateBps'),cgstBps=bps(x.cgstBps,'cgstBps'),sgstBps=bps(x.sgstBps,'sgstBps'),igstBps=bps(x.igstBps,'igstBps');
 const basis=x.basis;if(basis!==null&&basis!=='INCLUSIVE'&&basis!=='EXCLUSIVE')return fail('basis','Choose the applicable tax basis.');
 if(classification!=='GST'&&[rateBps,cgstBps,sgstBps,igstBps,basis].some(v=>v!==null))return fail('classification','Only GST drafts may contain GST rates or basis.');
 if(classification==='GST'){
  if(cgstBps!==null&&sgstBps!==null&&rateBps!==null&&cgstBps+sgstBps!==rateBps)return fail('rateBps','Review the combined GST component rates.');
  if(igstBps!==null&&rateBps!==null&&igstBps!==rateBps)return fail('igstBps','Review the integrated GST rate.');
 }
 return {classification,effectiveFrom,effectiveTo,rateBps,cgstBps,sgstBps,igstBps,basis};
}
export function parseTaxCreate(body:unknown){const x=fields(body,['name','requestKey'],['draft']);return {name:name(x.name),requestKey:ref(x.requestKey,'requestKey'),draft:Object.hasOwn(x,'draft')?parseTaxDraft(x.draft):undefined};}
export function parseTaxPatch(body:unknown){
 const x=fields(body,['expectedVersion','requestKey'],['name','draft','active']);if(Object.keys(x).length===2)return fail('request','Enter a change before saving.');
 if(Object.hasOwn(x,'active')&&bool(x.active,'active'))return fail('active','Tax setup is incomplete. Verified legal policy and an approved calculation strategy are required.');
 return {expectedVersion:uint(x.expectedVersion,'expectedVersion',false),requestKey:ref(x.requestKey,'requestKey'),name:Object.hasOwn(x,'name')?name(x.name):undefined,draft:Object.hasOwn(x,'draft')?parseTaxDraft(x.draft):undefined,active:Object.hasOwn(x,'active')?false as const:undefined};
}
