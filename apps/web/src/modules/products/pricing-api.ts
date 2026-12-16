import {FormInputFault} from '../../shared/api.ts';
import type {ProductRatePatch,ProductRateView,ProductTaxCreate,ProductTaxPatch,ProductTaxSummary,ProductTaxDraftView,ProductTaxView,ProductTaxPage} from '@beaha/contracts';
import {record,string,boolean,array,page,params,segment,read,write,bad,number} from '../identity/admin-api.ts';
import {ref,productApi} from './product-api.ts';
export const R={view:'products.pricing.view',edit:'products.pricing.edit',minimum:'products.pricing.minimum_edit',costView:'products.cost.view',costEdit:'products.cost.edit',taxView:'products.tax.view',taxManage:'products.tax.manage'} as const;
const max=9223372036854775807n;
function minor(v:unknown):string|null{if(v===null)return null;const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>max)return bad();return s;}
function rev(v:unknown,zero=false){const s=minor(v);if(s===null||(!zero&&s==='0'))return bad();return s;}
const nullable=(v:unknown)=>v===null?null:string(v);
const nullableRef=(v:unknown)=>v===null?null:ref(v);
function optional<T>(x:Record<string,unknown>,key:string,parse:(v:unknown)=>T){return Object.hasOwn(x,key)?parse(x[key]):undefined;}
function rate(v:unknown,grants:readonly string[]):ProductRateView{
 const x=record(v),permitted=(a:string)=>grants.includes(a);
 const sale=optional(x,'saleMinor',minor),minimum=optional(x,'minimumMinor',minor),cost=optional(x,'purchaseMinor',minor),mrp=optional(x,'mrpMinor',minor);
 const discount=optional(x,'discountApplicable',v=>v===null?null:boolean(v)),taxClassId=optional(x,'taxClassId',nullableRef),taxClassName=optional(x,'taxClassName',nullable),priceConfigured=optional(x,'priceConfigured',boolean),taxConfigured=optional(x,'taxConfigured',boolean);
 // Reject over-broad server projections before rendering or retaining protected data.
 if(!permitted(R.view)&&[sale,minimum,mrp,discount,taxClassId,taxClassName,priceConfigured,taxConfigured].some(v=>v!==undefined))return bad();
 if(!permitted(R.minimum)&&minimum!==undefined||!permitted(R.costView)&&cost!==undefined||!permitted(R.taxView)&&(taxClassId!==undefined||taxClassName!==undefined))return bad();
 if(permitted(R.view)&&(sale===undefined||mrp===undefined||discount===undefined||priceConfigured===undefined||taxConfigured===undefined||priceConfigured!==(sale!==null)||sale==='0'))return bad();
 if(permitted(R.view)&&permitted(R.minimum)&&(minimum===undefined||(sale===null)!==(minimum===null)||sale!=null&&minimum!=null&&BigInt(minimum)>BigInt(sale)))return bad();
 if(permitted(R.costView)&&cost===undefined)return bad();
 if(permitted(R.view)&&permitted(R.taxView)&&(taxClassId===undefined||taxClassName===undefined||(taxClassId===null)!==(taxClassName===null)||taxConfigured===true&&taxClassId===null))return bad();
 return {skuId:ref(x.skuId),itemCode:string(x.itemCode),productName:string(x.productName),version:rev(x.version,true),saleMinor:sale,minimumMinor:minimum,purchaseMinor:cost,mrpMinor:mrp,discountApplicable:discount,taxClassId,taxClassName,priceConfigured,taxConfigured,allowedActions:array(x.allowedActions,string).filter(a=>grants.includes(a))};
}
function summary(v:unknown):ProductTaxSummary{
 const x=record(v);if(typeof x.active!=='boolean'||(x.active?x.classification!=='GST'&&x.classification!=='LAWFUL_NON_GST':x.classification!=='UNCONFIGURED'))return bad();
 return {id:ref(x.id),name:string(x.name),classification:x.classification as ProductTaxSummary['classification'],active:x.active,version:rev(x.version)};
}
function date(v:unknown){if(v===null)return null;const s=string(v),n=Date.parse(s+'T00:00:00Z');if(!/^[1-9][0-9]{3}-[0-9]{2}-[0-9]{2}$/.test(s)||!Number.isFinite(n)||new Date(n).toISOString().slice(0,10)!==s)return bad();return s;}
function bps(v:unknown){if(v===null)return null;const n=number(v);if(n>10000)return bad();return n;}
function draft(v:unknown):ProductTaxDraftView{
 const x=record(v);if(x.classification!=='UNCONFIGURED'&&x.classification!=='GST'&&x.classification!=='LAWFUL_NON_GST')return bad();
 if(x.basis!==null&&x.basis!=='INCLUSIVE'&&x.basis!=='EXCLUSIVE')return bad();
 const d={classification:x.classification,effectiveFrom:date(x.effectiveFrom),effectiveTo:date(x.effectiveTo),rateBps:bps(x.rateBps),cgstBps:bps(x.cgstBps),sgstBps:bps(x.sgstBps),igstBps:bps(x.igstBps),basis:x.basis,revision:rev(x.revision)} as ProductTaxDraftView;
 if(d.effectiveTo&&(!d.effectiveFrom||d.effectiveTo<=d.effectiveFrom)||d.classification!=='GST'&&[d.rateBps,d.cgstBps,d.sgstBps,d.igstBps,d.basis].some(x=>x!==null))return bad();
 if(d.rateBps!==null&&((d.cgstBps!==null&&d.sgstBps!==null&&d.cgstBps+d.sgstBps!==d.rateBps)||(d.igstBps!==null&&d.igstBps!==d.rateBps)))return bad();
 return d;
}
function tax(v:unknown):ProductTaxView{const x=record(v);if(x.activationAvailable!==false)return bad();return {...summary(x),draft:x.draft===null?null:draft(x.draft),activationAvailable:false,allowedActions:array(x.allowedActions,string)};}
const ratePath=(id:string)=>'/products/skus/'+segment(ref(id))+'/rates';
const taxPath=(id:string)=>'/tax-policies/'+segment(ref(id));
function receipt(v:unknown,target?:string){const x=record(v);if(x.state!=='CONFIRMED')return bad();const resultRef=ref(x.resultRef);if(target&&resultRef!==target)return bad();return {state:'CONFIRMED' as const,resultRef,resultVersion:rev(x.resultVersion)};}
export const pricingApi={
 async rate(id:string,grants:readonly string[]){const v=rate(await read(ratePath(id)),grants);if(v.skuId!==id)return bad();return v;},
 async saveRate(id:string,p:ProductRatePatch,csrf:string){return receipt(await write(ratePath(id),'PUT',p,csrf),id);},
 async taxes(q:Record<string,string|number|null|undefined>):Promise<ProductTaxPage>{const p=page(await read('/tax-policies'+params(q)),summary);if(p.items.length>50||new Set(p.items.map(x=>x.id)).size!==p.items.length)return bad();return p;},
 async tax(id:string){const v=tax(await read(taxPath(id)));if(v.id!==id)return bad();return v;},
 async createTax(p:ProductTaxCreate,csrf:string){return receipt(await write('/tax-policies','POST',p,csrf));},
 async patchTax(id:string,p:ProductTaxPatch,csrf:string){return receipt(await write(taxPath(id),'PATCH',p,csrf),id);},
 operation:productApi.operation
};
export function minorToInput(minor:string|null|undefined){if(minor==null)return '';const n=BigInt(minor);return (n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');}
export function rupeeMinor(value:string,field:string){const v=value.trim();if(!v)return null;if(!/^(0|[1-9][0-9]{0,16})(?:\.[0-9]{1,2})?$/.test(v))throw new FormInputFault('Enter '+field+' in INR with up to two decimal places.');const [w,f='']=v.split('.'),n=BigInt(w)*100n+BigInt(f.padEnd(2,'0'));if(n>max)throw new FormInputFault('The '+field+' is too large.');return n.toString();}
export function percentBps(v:string){const s=rupeeMinor(v,'tax rate');if(s===null)return null;if(BigInt(s)>10000n)throw new FormInputFault('Enter a tax rate from 0 to 100 percent.');return Number(s);}
export const displayMoney=(v:string|null|undefined)=>v==null?'Not configured':'INR '+minorToInput(v);
