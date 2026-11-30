import test from 'node:test';
import assert from 'node:assert/strict';
import {allocateReturnDocument,ReturnMoneyError} from '../src/modules/sales-returns/return-money-allocation.ts';
function vector(lineValues,originalRounding,originalPayable,expectedAdjustments){
 const originalLinePayable=[String(lineValues.reduce((a,b)=>a+b,0))],previousLinePayable=[];let previousDocumentTotal='0';const allocations=[];
 for(const v of lineValues){const r=allocateReturnDocument({originalLinePayable,originalPayable,originalRounding,previousLinePayable,previousDocumentTotal,newLinePayable:[String(v)],rule:'CUMULATIVE_SIGNED_ROUNDING'});allocations.push(r.documentRoundingMinor);previousLinePayable.push(String(v));previousDocumentTotal=String(BigInt(previousDocumentTotal)+BigInt(r.returnMinor));}
 assert.deepEqual(allocations,expectedAdjustments);assert.equal(previousDocumentTotal,originalPayable);
}
test('approved positive and negative signed round-off fixtures conserve exact original rounded payable',()=>{
 vector([3350,3351,3350],'49','10100',['16','17','16']);
 vector([3350,3349,3350],'-49','10000',['-16','-17','-16']);
});
const x={originalLinePayable:['10051'],originalPayable:'10100',originalRounding:'49',previousLinePayable:['3350'],previousDocumentTotal:'3366',newLinePayable:['3351'],rule:'CUMULATIVE_SIGNED_ROUNDING'};
test('rejects mismatched prior document totals, wrong rule, malformed adjustment, and excess value',()=>{
 for(const patch of [{previousDocumentTotal:'3365'},{rule:'ZERO_ORIGINAL_ROUNDING'},{originalPayable:'10101'},{originalRounding:'-0'},{newLinePayable:['6702']},{originalRounding:'9223372036854775808'}])assert.throws(()=>allocateReturnDocument({...x,...patch}),ReturnMoneyError);
});
test('zero original round-off keeps existing zero semantics and zero-value returns',()=>{
 assert.deepEqual(allocateReturnDocument({originalLinePayable:['100'],originalPayable:'100',originalRounding:'0',previousLinePayable:['33'],previousDocumentTotal:'33',newLinePayable:['34'],rule:'ZERO_ORIGINAL_ROUNDING'}),{returnMinor:'34',documentRoundingMinor:'0'});
 assert.deepEqual(allocateReturnDocument({originalLinePayable:['0'],originalPayable:'0',originalRounding:'0',previousLinePayable:[],previousDocumentTotal:'0',newLinePayable:['0'],rule:'ZERO_ORIGINAL_ROUNDING'}),{returnMinor:'0',documentRoundingMinor:'0'});
});
test('negative original adjustment may not produce a negative incremental or inconsistent full return',()=>{
 assert.throws(()=>allocateReturnDocument({originalLinePayable:['2'],originalPayable:'0',originalRounding:'-3',previousLinePayable:[],previousDocumentTotal:'0',newLinePayable:['1'],rule:'CUMULATIVE_SIGNED_ROUNDING'}),ReturnMoneyError);
 assert.throws(()=>allocateReturnDocument({originalLinePayable:['0'],originalPayable:'1',originalRounding:'1',previousLinePayable:[],previousDocumentTotal:'0',newLinePayable:['0'],rule:'CUMULATIVE_SIGNED_ROUNDING'}),ReturnMoneyError);
});

import {prepareFinancialReturn,signFinancialReturn,matchesFinancialReturn} from '../src/modules/sales-returns/return-financial-review.ts';
import {createReturnFinancialResolver,returnAuthoritySourceDigest} from '../src/modules/sales-returns/return-verified-authority.ts';
test('protected signed authority composes the reviewed line and document values, caps settlement and invalidates changed authority token',async()=>{
 const source={saleRef:'sale',branchId:'branch',invoiceDisplay:'INV-1',classification:'GST',roundingAdjustmentMinor:'49',payableMinor:'10100',paidMinor:'6000',expectedFinanceMinor:'0',lines:[{sourceLineId:'a',baseQty:'3',priceBasis:'INCLUSIVE',preDiscountMinor:'10051',itemDiscountMinor:'0',billDiscountMinor:'0',postTaxDiscountMinor:'0',taxableMinor:'10051',cgstMinor:'0',sgstMinor:'0',igstMinor:'0',linePayableMinor:'10051'}]};
 const history={lines:[{sourceLineId:'a',baseQty:'1',discountMinor:'0',postTaxDiscountMinor:'0',taxableMinor:'3350',cgstMinor:'0',sgstMinor:'0',igstMinor:'0',linePayableMinor:'3350'}],totalMinor:'3366',settledMinor:'3000'};
 const row={original_sale_id:'sale',branch_id:'branch',classification:'GST',policy_revision:'a'.repeat(64),verification_ref:'b'.repeat(64),source_digest:returnAuthoritySourceDigest(source),document_rule:'CUMULATIVE_SIGNED_ROUNDING',eligible_received_minor:'5000',active:true};
 const tx=()=>({where(){return this;},select(){return this;},limit(){return Promise.resolve([row]);}}),key=Buffer.alloc(32,4),now=1800000000000,resolve=createReturnFinancialResolver(()=>key,()=>now),a=await resolve(tx,{},source),actor={actorId:'actor',roleId:'role',policyVersion:'3'},selection=[{sourceLineId:'a',baseQty:'1',unitRefs:[],condition:'RESALABLE'}];
 const prep=prepareFinancialReturn(source,history,selection,'Return',a.policy,actor),quote=signFinancialReturn(prep,a.now,a.key);
 assert.equal(quote.allocations[0].amounts.linePayableMinor,'3351');assert.equal(quote.documentRoundingMinor,'17');assert.equal(quote.returnMinor,'3368');assert.equal(quote.maximumSettlementMinor,'2000');assert.equal(matchesFinancialReturn(quote.fingerprint,prep,now,key),true);
 assert.equal(matchesFinancialReturn(quote.fingerprint,prepareFinancialReturn(source,history,selection,'Return',a.policy,{...actor,policyVersion:'4'}),now,key),false);
 assert.throws(()=>prepareFinancialReturn(source,{...history,totalMinor:'3365'},selection,'Return',a.policy,actor),ReturnMoneyError);
});
