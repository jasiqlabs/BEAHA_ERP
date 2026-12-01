import test from 'node:test';
import assert from 'node:assert/strict';
import {createReturnFinancialResolver,matchVerifiedReturnAuthority,returnAuthoritySourceDigest} from '../src/modules/sales-returns/return-verified-authority.ts';
const source={saleRef:'sale',branchId:'branch',classification:'GST',invoiceDisplay:'INV-1',roundingAdjustmentMinor:'0',payableMinor:'10000',paidMinor:'6000',expectedFinanceMinor:'0',lines:[{sourceLineId:'line',baseQty:'3',priceBasis:'INCLUSIVE',preDiscountMinor:'10000',itemDiscountMinor:'0',billDiscountMinor:'0',postTaxDiscountMinor:'0',taxableMinor:'10000',cgstMinor:'0',sgstMinor:'0',igstMinor:'0',linePayableMinor:'10000'}]};
const row={original_sale_id:'sale',branch_id:'branch',classification:'GST',policy_revision:'a'.repeat(64),verification_ref:'b'.repeat(64),source_digest:returnAuthoritySourceDigest(source),document_rule:'ZERO_ORIGINAL_ROUNDING',eligible_received_minor:'5000',active:true};
function txFor(rows,trace=[]){return table=>{trace.push(table);return {where(v){trace.push(v);return this;},select(...v){trace.push(v);return this;},limit(v){trace.push(v);return Promise.resolve(rows);}};};}
test('matches only explicitly verified entitlement, including partial and unpaid cases',()=>{
 assert.equal(matchVerifiedReturnAuthority(source,row).eligibleReceivedMinor,'5000');
 const unpaid={...source,paidMinor:'0'};assert.equal(matchVerifiedReturnAuthority(unpaid,{...row,source_digest:returnAuthoritySourceDigest(unpaid),eligible_received_minor:'0'}).eligibleReceivedMinor,'0');
 const paid={...source,paidMinor:'10000'};assert.equal(matchVerifiedReturnAuthority(paid,{...row,source_digest:returnAuthoritySourceDigest(paid),eligible_received_minor:'10000'}).eligibleReceivedMinor,'10000');
});
test('missing, stale, foreign, inactive, malformed or overpaid evidence fails closed',()=>{
 for(const patch of [{active:false},{original_sale_id:'foreign'},{branch_id:'foreign'},{classification:'LAWFUL_NON_GST'},{policy_revision:'invalid'},{verification_ref:'invalid'},{document_rule:'CUMULATIVE_SIGNED_ROUNDING'},{source_digest:'c'.repeat(64)},{eligible_received_minor:'6001'},{eligible_received_minor:'-1'},{eligible_received_minor:'05000'}])assert.equal(matchVerifiedReturnAuthority(source,{...row,...patch}),null);
 assert.equal(matchVerifiedReturnAuthority(source,undefined),null);
 for(const patch of [{paidMinor:'6001'},{expectedFinanceMinor:'1'},{roundingAdjustmentMinor:'1'},{payableMinor:'9999'},{lines:[{...source.lines[0],taxableMinor:'9999'}]}])assert.equal(matchVerifiedReturnAuthority({...source,...patch},row),null);
});
test('fingerprint excludes unrelated and private customer fields',()=>{
 assert.equal(returnAuthoritySourceDigest({...source,customerId:'private',customerName:'Private name'}),row.source_digest);
 assert.notEqual(returnAuthoritySourceDigest({...source,lines:[{...source.lines[0],baseQty:'2'}]}),row.source_digest);
});
test('resolver performs one scoped bounded read and obtains key only after exact verification',async()=>{
 let keys=0;const key=Buffer.alloc(32,4),resolve=createReturnFinancialResolver(()=>{keys++;return key;},()=>1800000000000),trace=[];
 const result=await resolve(txFor([row],trace),{},source);assert.equal(result.policy.eligibleReceivedMinor,'5000');assert.equal(result.key,key);assert.equal(result.now,1800000000000);assert.equal(keys,1);
 assert.deepEqual(trace[0],'sales_returns_verified_authority');assert.deepEqual(trace[1],{original_sale_id:'sale',branch_id:'branch',classification:'GST',active:true});assert.equal(trace[3],2);
 for(const rows of [[],[row,row],[{...row,active:false}]])assert.equal(await resolve(txFor(rows),{},source),null);
 for(const patch of [{expectedFinanceMinor:'1'}])assert.equal(await resolve(()=>{throw Error('must not query');},{},{...source,...patch}),null);
 assert.equal(keys,1);
});
test('signed rule requires explicit matching evidence and original adjustment',()=>{
 const signed={...source,roundingAdjustmentMinor:'49',payableMinor:'10049'};
 const evidence={...row,source_digest:returnAuthoritySourceDigest(signed),document_rule:'CUMULATIVE_SIGNED_ROUNDING'};
 assert.equal(matchVerifiedReturnAuthority(signed,evidence).documentRule,'CUMULATIVE_SIGNED_ROUNDING');
 assert.equal(matchVerifiedReturnAuthority(signed,{...evidence,document_rule:'ZERO_ORIGINAL_ROUNDING'}),null);
 assert.equal(matchVerifiedReturnAuthority(source,evidence),null);
});
