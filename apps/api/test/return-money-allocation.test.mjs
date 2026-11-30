import test from 'node:test';
import assert from 'node:assert/strict';
import {allocateReturnLine,unroundedReturnDocument,validateReturnSettlement,ReturnMoneyError} from '../src/modules/sales-returns/return-money-allocation.ts';
const zero={baseQty:'0',taxableMinor:'0',preTaxDiscountMinor:'0',postTaxDiscountMinor:'0',cgstMinor:'0',sgstMinor:'0',igstMinor:'0',grossMinor:'0',discountMinor:'0',linePayableMinor:'0'};
const source={...zero,baseQty:'3',classification:'GST',basis:'INCLUSIVE',taxableMinor:'100',grossMinor:'100',linePayableMinor:'100'};
const rule='CUMULATIVE_HALF_UP';
const add=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,String(BigInt(a[k])+BigInt(b[k]))]));
test('approved synthetic 100-paise three-unit vector is 33,34,33 and conserves exactly',()=>{
 let p=zero;const amounts=[];for(let i=0;i<3;i++){const r=allocateReturnLine(source,p,'1',rule);amounts.push(r.linePayableMinor);p=add(p,r);}assert.deepEqual(amounts,['33','34','33']);assert.equal(p.linePayableMinor,'100');assert.equal(p.baseQty,'3');
});
test('full source GST inclusive original discounts and tax components reconcile without a new rate',()=>{
 const s={...source,baseQty:'2',taxableMinor:'1000',cgstMinor:'90',sgstMinor:'90',preTaxDiscountMinor:'20',postTaxDiscountMinor:'30',grossMinor:'1200',discountMinor:'50',linePayableMinor:'1150'};
 const r=allocateReturnLine(s,zero,'2',rule);for(const k of Object.keys(zero))assert.equal(r[k],s[k]);
 const first=allocateReturnLine(s,zero,'1',rule),last=allocateReturnLine(s,first,'1',rule);assert.deepEqual(add(first,last),r);
});
test('exclusive original source derives gross and payable from retained components',()=>{
 const s={...source,basis:'EXCLUSIVE',baseQty:'2',taxableMinor:'1000',igstMinor:'180',preTaxDiscountMinor:'100',postTaxDiscountMinor:'20',grossMinor:'1100',discountMinor:'120',linePayableMinor:'1160'};
 const r=allocateReturnLine(s,zero,'1',rule);assert.equal(r.grossMinor,'550');assert.equal(r.linePayableMinor,'580');assert.equal(r.discountMinor,'60');
});
test('fractional quantities use exact six-place arithmetic',()=>{
 const s={...source,baseQty:'0.000003'};const first=allocateReturnLine(s,zero,'0.000001',rule);assert.equal(first.linePayableMinor,'33');const last=allocateReturnLine(s,first,'0.000002',rule);assert.equal(last.linePayableMinor,'67');assert.equal(last.baseQty,'0.000002');
});
test('rejects incompatible prior allocation, overreturn and unverified rule',()=>{
 const first=allocateReturnLine(source,zero,'1',rule);for(const p of [{...first,taxableMinor:'34',grossMinor:'34',linePayableMinor:'34'},{...first,baseQty:'2'}])assert.throws(()=>allocateReturnLine(source,p,'1',rule),ReturnMoneyError);
 assert.throws(()=>allocateReturnLine(source,first,'3',rule),ReturnMoneyError);assert.throws(()=>allocateReturnLine(source,zero,'1',undefined),ReturnMoneyError);
});
test('rejects inconsistent original facts and tax classification',()=>{
 for(const s of [{...source,linePayableMinor:'99'},{...source,classification:'LAWFUL_NON_GST',cgstMinor:'1'},{...source,cgstMinor:'1',igstMinor:'1'},{...source,postTaxDiscountMinor:'101'}])assert.throws(()=>allocateReturnLine(s,zero,'1',rule),ReturnMoneyError);
});
test('incompatible rounding with a negative derived increment fails closed',()=>{
 const s={...source,baseQty:'3',taxableMinor:'2',postTaxDiscountMinor:'1',discountMinor:'1',grossMinor:'2',linePayableMinor:'1'};
 const first=allocateReturnLine(s,zero,'1',rule);assert.equal(first.linePayableMinor,'1');assert.throws(()=>allocateReturnLine(s,first,'1',rule),ReturnMoneyError);
});
test('document guard reconciles zero round-off only and refuses guessed rounding or overreturn',()=>{
 assert.equal(unroundedReturnDocument(['600','400'],'1000','0',['400'],['300','300']),'600');
 for(const args of [[['999'],'1000','1',[],['999']],[['1000'],'1000','0',['401'],['600']],[['999'],'1000','0',[],['999']]])assert.throws(()=>unroundedReturnDocument(...args),ReturnMoneyError);
});
test('settlement cap combines refund and credit across all previous returns, not unpaid invoice value',()=>{
 const x={returnMinor:'80000',eligibleReceivedMinor:'80000',previousSettledMinor:'0',refundMinor:'30000',creditMinor:'50000'};
 assert.deepEqual(validateReturnSettlement(x),{refundMinor:'30000',creditMinor:'50000',settledMinor:'80000'});
 for(const p of [{eligibleReceivedMinor:'79999'},{previousSettledMinor:'1'},{returnMinor:'79999'},{eligibleReceivedMinor:'0'}])assert.throws(()=>validateReturnSettlement({...x,...p}),ReturnMoneyError);
});
test('large exact amounts and zero-price returns remain bounded',()=>{
 const s={...source,taxableMinor:'9223372036854775807',grossMinor:'9223372036854775807',linePayableMinor:'9223372036854775807'};assert.equal(allocateReturnLine(s,zero,'3',rule).linePayableMinor,s.linePayableMinor);
 assert.equal(allocateReturnLine({...source,taxableMinor:'0',grossMinor:'0',linePayableMinor:'0'},zero,'3',rule).linePayableMinor,'0');
});
