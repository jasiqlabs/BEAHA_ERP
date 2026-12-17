import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLaterSalePayment,reconcileSaleIssue,reviewOrdinarySalePayment,SaleSettlementInputError} from '../src/modules/sales/sales-settlement-policy.ts';
import {SettlementMoneyError} from '../src/platform/settlement-money.ts';
import {hasCommittedSaleReturn} from '../src/modules/sales-returns/settlement-return-guard.ts';
const requestKey='10000000-0000-4000-8000-000000000001';
const payment=Object.freeze({requestKey,amountMinor:'600000',mode:'UPI',reference:'  TX-1  '});
const rows=Object.freeze([Object.freeze({ordinal:1,mode:'CASH',amountMinor:'1500000',receiptDisplay:'R-1'}),Object.freeze({ordinal:2,mode:'WALLET',amountMinor:'500000',receiptDisplay:'R-2'})]);
const issue=Object.freeze({payableMinor:'3000000',paidMinor:'2000000',expectedFinanceMinor:'0',allocations:rows});
const history={hasCommittedReturn:false,laterNetMinor:'0'};
const error=code=>e=>e instanceof SettlementMoneyError&&e.code===code;
test('strict canonical command accepts only user input and logical attempt key',()=>{
 assert.deepEqual(parseLaterSalePayment(payment),{...payment,reference:'TX-1'});
 for(const key of ['branchId','customerId','actorId','recordedAt','receiptDisplay','expectedBalance','ordinal'])assert.throws(()=>parseLaterSalePayment({...payment,[key]:'x'}),SaleSettlementInputError);
 for(const value of ['WALLET','FINANCE','TRANSFER','cash',null])assert.throws(()=>parseLaterSalePayment({...payment,mode:value}),SaleSettlementInputError);
 for(const value of ['0','-1','1.0','01','1\n','9223372036854775808',1,null])assert.throws(()=>parseLaterSalePayment({...payment,amountMinor:value}),SaleSettlementInputError);
 for(const value of ['','  ','a\n','\u0000','x'.repeat(121)])assert.throws(()=>parseLaterSalePayment({...payment,reference:value}),SaleSettlementInputError);
 assert.throws(()=>parseLaterSalePayment({...payment,requestKey:requestKey+'\n'}),SaleSettlementInputError);
});
test('issue amounts reconcile and wallet allocation is not external collection',()=>{
 const actual=reconcileSaleIssue(issue);assert.equal(actual.issueExternalMinor,'1500000');assert.equal(actual.issueWalletMinor,'500000');assert.equal(actual.balance.partyOutstandingMinor,'1000000');
 const next=reviewOrdinarySalePayment(issue,history,payment);assert.equal(next.after.partyOutstandingMinor,'400000');assert.equal(next.after.issuePaidMinor,'2000000');assert.equal(issue.paidMinor,'2000000');
 assert.equal(reviewOrdinarySalePayment(issue,{...history,laterNetMinor:'600000'},{...payment,amountMinor:'400000'}).after.status,'SETTLED');
});
test('inconsistent source records are rejected, not repaired by guessing',()=>{
 for(const allocations of [[],[{...rows[0],amountMinor:'2000001'}],[{...rows[0],ordinal:2},rows[1]],[rows[0],{...rows[1],receiptDisplay:'R-1'}],[{...rows[0],mode:'WALLET'},rows[1]],[{...rows[0],mode:'FINANCE'},rows[1]],[{...rows[0],amountMinor:'1500000\n'},rows[1]]])assert.throws(()=>reconcileSaleIssue({...issue,allocations}),error('INCONSISTENT_BALANCE'));
});
test('finance, unknown history, and historical returns block the ordinary write review',()=>{
 assert.throws(()=>reviewOrdinarySalePayment(issue,undefined,payment),error('INCONSISTENT_BALANCE'));
 for(const flag of [true,undefined,null,0])assert.throws(()=>reviewOrdinarySalePayment(issue,{...history,hasCommittedReturn:flag},payment),error('INCONSISTENT_BALANCE'));
 assert.throws(()=>reviewOrdinarySalePayment({...issue,expectedFinanceMinor:'100000'},history,payment),error('INCONSISTENT_BALANCE'));
 assert.throws(()=>reviewOrdinarySalePayment(issue,{...history,laterNetMinor:undefined},payment),error('INCONSISTENT_BALANCE'));
});
test('overpayment uses current later net and never silently reduces amount',()=>{
 assert.throws(()=>reviewOrdinarySalePayment(issue,{...history,laterNetMinor:'600000'},{...payment,amountMinor:'400001'}),error('OVERPAYMENT'));
});
test('return owner guard only checks its own exact source reference; any existing row blocks',async()=>{
 const call=[];const tx=row=>table=>{call.push(table);return {where:x=>{call.push(x);return {first:async field=>{call.push(field);return row;}};}};};
 for(const [row,expected] of [[undefined,false],[{assembly_state:'COMPLETED'},true],[{assembly_state:'ASSEMBLING'},true],[{assembly_state:'unknown'},true]])assert.equal(await hasCommittedSaleReturn(tx(row),requestKey),expected);
 assert.deepEqual(call.slice(0,3),['sales_returns_document',{original_sale_id:requestKey},'assembly_state']);
 await assert.rejects(()=>hasCommittedSaleReturn(()=>{throw Error('connection unavailable');},requestKey),/connection unavailable/);
});
