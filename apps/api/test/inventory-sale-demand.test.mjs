import test from 'node:test';
import assert from 'node:assert/strict';
import {saleStockDemand,SaleStockSelectionError} from '../src/modules/inventory/inventory-sale-demand.ts';
const goods=(overrides={})=>({skuId:'a',kind:'GOODS',serialized:false,baseScaled:1000000n,unitRefs:[],...overrides});
const serial=(overrides={})=>goods({serialized:true,unitRefs:['physical-a'],...overrides});
const service=(overrides={})=>goods({kind:'SERVICE',...overrides});
test('aggregate same SKU and exact 24 converted units, skipping services',()=>{
 const d=saleStockDemand([goods({baseScaled:24000000n}),goods({baseScaled:500000n}),service({skuId:'s'})]);
 assert.deepEqual([...d.quantities],[['a',24500000n]]);assert.equal(d.units.size,0);
});
test('serialized demand tracks the canonical unit and SKU',()=>{
 const d=saleStockDemand([serial(),serial({skuId:'b',unitRefs:['physical-b']})]);
 assert.deepEqual([...d.units],[['physical-a','a'],['physical-b','b']]);assert.equal(d.quantities.get('b'),1000000n);
});
test('reject duplicate canonical unit across distinct cart lines',()=>assert.throws(()=>saleStockDemand([serial(),serial({skuId:'b'})]),SaleStockSelectionError));
test('reject mismatched serialized count, fractional physical quantity and aggregate physical references',()=>{
 for(const l of [serial({baseScaled:2000000n}),serial({baseScaled:500000n}),goods({unitRefs:['physical-a']})])assert.throws(()=>saleStockDemand([l]),SaleStockSelectionError);
});
test('service never produces stock demand and cannot contain physical references',()=>{
 assert.equal(saleStockDemand([service()]).quantities.size,0);assert.throws(()=>saleStockDemand([service({unitRefs:['physical-a']})]),SaleStockSelectionError);
});
test('reject empty, excessive lines, nonpositive quantities and over 500 units',()=>{
 for(const lines of [[],Array.from({length:101},()=>goods()),[goods({baseScaled:0n})],[serial({baseScaled:501000000n,unitRefs:Array.from({length:501},(_,i)=>String(i))})]])assert.throws(()=>saleStockDemand(lines),SaleStockSelectionError);
});
