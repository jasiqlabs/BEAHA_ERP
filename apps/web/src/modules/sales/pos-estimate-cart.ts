import type {EstimateConversionContext,PosProduct} from '@beaha/contracts';
export type EstimateCartItem={key:string;product:PosProduct;unitId:string;qty:string;override:string};
export function estimateCart(context:EstimateConversionContext,labels:readonly string[]){
 const products=new Map(context.products.map(p=>[p.skuId,p])),cart:EstimateCartItem[]=[],issues:string[]=[];
 for(const [i,line] of context.sourceLines.entries()){
  const p=products.get(line.skuId),label=labels[i]??'Saved item';
  if(!p||p.sellingPriceMinor===null||!p.units.some(u=>u.unitId===line.unitId)){issues.push(label+': review current product, unit and rate.');continue;}
  if(p.kind==='GOODS'&&(!p.availableQty||/^0(?:\\.0+)?$/.test(p.availableQty))){issues.push(label+': currently unavailable.');continue;}
  if(p.serialized){issues.push(label+': select current physical items by serial or IMEI.');continue;}
  cart.push({key:'estimate-line-'+(i+1),product:p,unitId:line.unitId,qty:line.qty,override:''});
 }
 return {cart,issues};
}
