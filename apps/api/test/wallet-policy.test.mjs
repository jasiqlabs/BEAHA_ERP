import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateWallet,positiveMinor} from '../src/modules/wallet/wallet-policy.ts';
test('canonical positive integer paise only',()=>{for(const v of ['0','01','-1','+1','1.0','1e3',' 1','1 ','9223372036854775808',null,1])assert.equal(positiveMinor(v),false);for(const v of ['1','10000','9223372036854775807'])assert.equal(positiveMinor(v),true);});
test('exact credit from zero and existing balance',()=>{assert.deepEqual(calculateWallet('0','10000','CREDIT'),{status:'OK',amountMinor:'10000',balanceMinor:'10000'});assert.equal(calculateWallet('10000','1','CREDIT').balanceMinor,'10001');});
test('overflow and invalid input fail without a balance outcome',()=>{assert.equal(calculateWallet('9223372036854775807','1','CREDIT').status,'OVERFLOW');assert.equal(calculateWallet('0','0','CREDIT').status,'INVALID_AMOUNT');assert.equal(calculateWallet('01','1','CREDIT').status,'INVALID_AMOUNT');});
test('exact debit math and nonnegative balance invariant',()=>{assert.equal(calculateWallet('10000','7000','DEBIT').balanceMinor,'3000');assert.equal(calculateWallet('3000','7000','DEBIT').status,'INSUFFICIENT_BALANCE');assert.equal(calculateWallet('3000','3000','DEBIT').balanceMinor,'0');});
