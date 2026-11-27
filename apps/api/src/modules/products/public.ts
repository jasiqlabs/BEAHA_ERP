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
