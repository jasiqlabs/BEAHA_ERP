import {parseOutwardEntry,quantityScaled,quantityText,validateOutwardLine} from './inventory-input.ts';
export type TransferSelection={skuId:string;unitId:string;qty:string;unitRefs?:readonly string[]};
export type TransferPrepared={skuId:string;unitId:string;qty:string;baseQty:string;numerator:string;denominator:string;unitRefs:string[];serialized:boolean;skuVersion:string;familyVersion:string;skuName:string;unitLabel:string};
export type TransferStockLine=TransferSelection&{lineRef:string;baseQty:string;numerator:string;denominator:string};
export type TransferProduct={skuId:string;kind:'GOODS'|'SERVICE';active:boolean;serialized:boolean;baseQty:string;numerator:string;denominator:string;skuVersion:string;familyVersion:string;skuName:string;unitLabel:string};
/** Reuse the inventory owner's bounded exact quantity and unique physical selection parser. */
export function normalizeTransferSelections(sourceId:string,requestKey:string,lines:readonly TransferSelection[]){
 return parseOutwardEntry({locationId:sourceId,requestKey,reason:'Stock transfer',lines:lines.map(l=>({skuId:l.skuId,unitId:l.unitId,qty:l.qty,selectedUnitIds:l.unitRefs??[]}))}).lines;
}
export function prepareTransferSelection(line:ReturnType<typeof normalizeTransferSelections>[number],product:TransferProduct):TransferPrepared{
 const baseQty=validateOutwardLine(line,product,product.baseQty);
 return {skuId:line.skuId,unitId:line.unitId,qty:line.qty,baseQty,numerator:product.numerator,denominator:product.denominator,unitRefs:line.selectedUnitIds,serialized:product.serialized,skuVersion:product.skuVersion,familyVersion:product.familyVersion,skuName:product.skuName,unitLabel:product.unitLabel};
}
export function sameTransferConversion(line:TransferStockLine,current:TransferPrepared){
 return line.skuId===current.skuId&&line.unitId===current.unitId&&quantityScaled(line.qty)===quantityScaled(current.qty)&&quantityScaled(line.baseQty)===quantityScaled(current.baseQty)&&line.numerator===current.numerator&&line.denominator===current.denominator;
}
export function transferDemand(lines:readonly TransferPrepared[]){
 const quantities=new Map<string,bigint>(),units=new Map<string,{skuId:string;lineIndex:number}>();
 for(const [lineIndex,l] of lines.entries()){quantities.set(l.skuId,(quantities.get(l.skuId)??0n)+quantityScaled(l.baseQty));for(const unit of l.unitRefs){if(units.has(unit))throw new Error('Physical unit selected more than once');units.set(unit,{skuId:l.skuId,lineIndex});}}
 // Validate aggregate range before querying or mutating stock.
 for(const n of quantities.values())quantityText(n);
 return {quantities,units};
}
