import type {ProductCatalogView,ProductCatalogMatch,ProductCatalogPage,ProductCatalogDetail} from '@beaha/contracts';
import {record,string,boolean,array,params,read,bad,segment} from '../identity/admin-api.ts';
import {ref} from './product-api.ts';
export const C={view:'products.catalog.view',lookup:'products.catalog.lookup',price:'products.pricing.view',master:'products.master.view'} as const;
export type CatalogScope={locationId:string;policyVersion:string;actions:readonly string[]};
export type CatalogQuery={search?:string;kind?:'GOODS'|'SERVICE';brandId?:string;categoryId?:string;groupId?:string;familyId?:string;active?:boolean;cursor?:string|null;limit?:number};
const fields=['skuId','familyId','name','variantLabel','itemCode','barcode','kind','unitLabel','serialized','brandName','groupName','categoryName','active','priceConfigured','sellingPriceMinor','availability','availableQty','allowedActions','imageRefs'];
const nullable=(v:unknown)=>v===null?null:string(v);
function exact(x:Record<string,unknown>,keys:readonly string[]){if(Object.keys(x).some(k=>!keys.includes(k)))bad();}
function amount(v:unknown){if(v===null)return null;const s=string(v);if(!/^[1-9][0-9]{0,18}$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function row(v:unknown,s:CatalogScope,match=false):ProductCatalogView{
 const x=record(v);exact(x,match?[...fields,'matchReason']:fields);
 const active=boolean(x.active),priceConfigured=boolean(x.priceConfigured),serialized=boolean(x.serialized);
 if(x.kind!=='GOODS'&&x.kind!=='SERVICE'||x.kind==='SERVICE'&&serialized||x.availability!=='UNAVAILABLE_UNTIL_OWNER'&&x.availability!=='CURRENT')return bad();
 const current=x.availability==='CURRENT';if(current!==Object.hasOwn(x,'availableQty')||current&&(!s.actions.includes('inventory.stock.view')||!active||x.kind!=='GOODS'))return bad();
 const availableQty=current?string(x.availableQty):undefined;if(availableQty!==undefined&&!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,6})?$/.test(availableQty))return bad();
 const allowedActions=array(x.allowedActions,v=>{if(v!==C.view&&v!==C.lookup)return bad();if(!s.actions.includes(v)||v===C.lookup&&!active)return bad();return v;});
 const expected=[C.view,C.lookup].filter(a=>s.actions.includes(a)&&(a!==C.lookup||active));
 if(allowedActions.length!==expected.length||expected.some(a=>!allowedActions.includes(a)))return bad();
 if(!active&&!(s.actions.includes(C.view)&&s.actions.includes(C.master)))return bad();
 const visible=s.actions.includes(C.price);if(visible!==Object.hasOwn(x,'sellingPriceMinor'))return bad();
 const sellingPriceMinor=visible?amount(x.sellingPriceMinor):undefined;
 const imageRefs=Object.hasOwn(x,'imageRefs')?array(x.imageRefs,ref):undefined;
 if(imageRefs!==undefined&&(![C.view,C.master,'products.image.view'].every(a=>s.actions.includes(a))||imageRefs.length>6||new Set(imageRefs).size!==imageRefs.length))return bad();
 if(visible&&priceConfigured!==(sellingPriceMinor!==null))return bad();
 return {...(imageRefs!==undefined?{imageRefs}:{}),skuId:ref(x.skuId),familyId:ref(x.familyId),name:string(x.name),variantLabel:string(x.variantLabel),itemCode:string(x.itemCode),barcode:nullable(x.barcode),kind:x.kind,unitLabel:string(x.unitLabel),serialized,brandName:nullable(x.brandName),groupName:nullable(x.groupName),categoryName:nullable(x.categoryName),active,priceConfigured,...(visible?{sellingPriceMinor}:{}),availability:x.availability,...(availableQty!==undefined?{availableQty}:{}),allowedActions};
}
function context(x:Record<string,unknown>,s:CatalogScope){
 const locationId=ref(x.locationId),policyVersion=string(x.policyVersion),locationName=string(x.locationName);
 if(locationId!==s.locationId||policyVersion!==s.policyVersion)return bad();
 return {locationId,policyVersion,locationName};
}
function matches(v:unknown,s:CatalogScope):ProductCatalogMatch{const x=record(v);if(x.matchReason!=='ITEM_CODE'&&x.matchReason!=='BARCODE'&&x.matchReason!=='BOTH')return bad();return {...row(v,s,true),matchReason:x.matchReason};}
export function catalogPage(v:unknown,s:CatalogScope,q:CatalogQuery):ProductCatalogPage{
 const x=record(v);exact(x,['locationId','locationName','policyVersion','items','nextCursor','identifierMatches']);
 const ctx=context(x,s),items=array(x.items,v=>row(v,s)),identifierMatches=array(x.identifierMatches,v=>matches(v,s)),nextCursor=nullable(x.nextCursor);
 if(items.length>(q.limit??50)||identifierMatches.length>2||new Set(items.map(r=>r.skuId)).size!==items.length||new Set(identifierMatches.map(r=>r.skuId)).size!==identifierMatches.length||(!q.search&&identifierMatches.length)||[...items,...identifierMatches].some(r=>r.active!==(q.active??true)||(q.familyId!==undefined&&r.familyId!==q.familyId)||(r.imageRefs?.length??0)>1)||nextCursor!==null&&(!nextCursor||nextCursor.length>4096||!/^[A-Za-z0-9_-]+$/.test(nextCursor)))return bad();
 return {...ctx,items,nextCursor,identifierMatches};
}
export function catalogDetail(v:unknown,s:CatalogScope,skuId:string):ProductCatalogDetail{
 const x=record(v);exact(x,['locationId','locationName','policyVersion','item']);const ctx=context(x,s),item=row(x.item,s);if(item.skuId!==skuId)return bad();return {...ctx,item};
}
export const catalogApi={
 async list(s:CatalogScope,q:CatalogQuery){return catalogPage(await read('/catalog'+params({...q,locationId:ref(s.locationId)})),s,q);},
 async detail(s:CatalogScope,skuId:string){return catalogDetail(await read('/catalog/'+segment(ref(skuId))+params({locationId:ref(s.locationId)})),s,skuId);}
};
