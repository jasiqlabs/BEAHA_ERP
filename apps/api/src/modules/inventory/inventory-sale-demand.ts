/** Inputs are canonical owner-converted quantities, never browser stock facts. */
export type SaleStockFact={skuId:string;kind:'GOODS'|'SERVICE';serialized:boolean;baseScaled:bigint;unitRefs:readonly string[]};
export class SaleStockSelectionError extends Error {
 readonly field:string;
 constructor(field:string,message:string){super(message);this.name='SaleStockSelectionError';this.field=field;}
}
/** Read-only demand for the complete cart, grouped by physical SKU and canonical unit. */
export function saleStockDemand(lines:readonly SaleStockFact[]){
 const quantities=new Map<string,bigint>(),units=new Map<string,string>();
 if(!lines.length||lines.length>100)throw new SaleStockSelectionError('lines','Add between 1 and 100 bill items.');
 for(const l of lines){
  if(l.baseScaled<=0n)throw new SaleStockSelectionError('quantity','Review the selected quantity.');
  if(l.kind==='SERVICE'){
   if(l.unitRefs.length)throw new SaleStockSelectionError('serialUnitRefs','Services do not use physical stock.');
   continue;
  }
  if(l.kind!=='GOODS')throw new SaleStockSelectionError('product','Choose an available product.');
  if(l.serialized?l.baseScaled!==BigInt(l.unitRefs.length)*1000000n:l.unitRefs.length>0)throw new SaleStockSelectionError('serialUnitRefs',l.serialized?'Select exactly one physical item for each base unit.':'This product uses quantity tracking, not serial tracking.');
  quantities.set(l.skuId,(quantities.get(l.skuId)??0n)+l.baseScaled);
  for(const ref of l.unitRefs){if(units.has(ref))throw new SaleStockSelectionError('serialUnitRefs','This physical item is already added.');units.set(ref,l.skuId);if(units.size>500)throw new SaleStockSelectionError('serialUnitRefs','Select up to 500 physical items per bill.');}
 }
 return {quantities,units};
}
