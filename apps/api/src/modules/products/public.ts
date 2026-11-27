/** Product-owned identity and exact conversion; callers supply their authorized transaction.
 * No inventory, sale, future persistence or raw rows exposed. */
import type {Tx} from '../identity/public.ts';
import {absent,invalid} from '../identity/public.ts';
import {baseQuantity,ProductInputError} from './product-identity.ts';
export async function getSkuIdentity(skuId:string,tx:Tx){
 const hint=await tx('products_sku').where({id:skuId}).first('family_id');if(!hint)throw absent();
 const family=await tx('products_family').where({id:hint.family_id}).forShare().first('id','kind','serialized','base_unit_id','active','version');if(!family)throw absent();
 const sku=await tx('products_sku').where({id:skuId,family_id:family.id}).forShare().first('id','active','version');if(!sku)throw absent();
 return {skuId:String(sku.id),familyId:String(family.id),kind:family.kind as 'GOODS'|'SERVICE',serialized:Boolean(family.serialized),baseUnitId:String(family.base_unit_id),active:Boolean(family.active&&sku.active),skuVersion:String(sku.version),familyVersion:String(family.version)};
}
export async function resolveUnitConversion(skuId:string,unitId:string,qty:string,tx:Tx){
 const identity=await getSkuIdentity(skuId,tx);if(!identity.active)throw invalid('product','Choose an active product.');
 const mapping=await tx('products_family_unit').where({family_id:identity.familyId,unit_id:unitId}).first('numerator','denominator');if(!mapping)throw invalid('unitId','Choose an available unit for this product.');
 const ratio={numerator:String(mapping.numerator),denominator:String(mapping.denominator)};
 try{return {baseQty:baseQuantity(qty,ratio.numerator,ratio.denominator,identity.serialized),ratio,version:identity.familyVersion};}
 catch(e){if(e instanceof ProductInputError)throw invalid(e.field,e.message);throw e;}
}


import {requireActions,denied,id} from '../identity/public.ts';
import type {AuthorizedIdentity} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {RATE_ACTION} from './product-pricing-policy.ts';
import {rateValues} from './product-pricing-service.ts';
/** Caller must supply current actor, transaction and authorized operational location.
 * Later receiving owners must validate their own purpose/action before using this internal snapshot. */
export async function getPricingSnapshot(actor:AuthorizedIdentity,purpose:'SELL'|'PURCHASE',skuValue:string,tx:Tx,locationValue:string){
 if(purpose!=='SELL'&&purpose!=='PURCHASE')throw denied();
 const action=purpose==='SELL'?RATE_ACTION.view:RATE_ACTION.costView;
 requireActions(actor,action);
 const scope=await resolveScope(actor,action,id(locationValue,'locationId'),'CURRENT_READ',tx);
 if(purpose==='SELL'&&scope.type!=='BRANCH')throw denied();
 const skuId=id(skuValue),identity=await getSkuIdentity(skuId,tx);
 if(!identity.active)return {state:'CONFIG_REQUIRED' as const,message:'Choose an active product.'};
 const row=await tx('products_rate').where({sku_id:skuId}).forShare().first(),v=rateValues(row);
 if(!row||(purpose==='SELL'?(v.saleMinor===null||v.minimumMinor===null):v.purchaseMinor===null))return {state:'CONFIG_REQUIRED' as const,message:purpose==='SELL'?'Selling price is not configured.':'Purchase cost is not configured.'};
 const common={state:'CONFIGURED' as const,rateVersion:String(row.version),taxClassId:v.taxClassId,costVisible:actor.actions.includes(RATE_ACTION.costView)};
 return purpose==='SELL'?{...common,purpose,saleMinor:v.saleMinor!,minimumMinor:v.minimumMinor!,discountApplicable:v.discountApplicable}:{...common,purpose,purchaseMinor:v.purchaseMinor!};
}
/** No verified calculation strategy has been delivered. Persisted drafts cannot activate.
 * Returning CONFIG_REQUIRED here is intentional, not a zero-tax calculation. */
export async function getTaxPolicy(classId:string|null,businessDate:string,tx:Tx){
 if(classId){await tx('products_tax_class').where({id:id(classId)}).forShare().first('id','classification','active','current_policy_id');}
 return {state:'CONFIG_REQUIRED' as const,message:'Applicable tax policy is not verified.',businessDate};
}
