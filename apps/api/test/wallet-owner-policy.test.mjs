import test from 'node:test';
import assert from 'node:assert/strict';
import {WALLET_SOURCE_POLICY,permitsWalletSource,walletSourceLocks} from '../src/modules/wallet/wallet-owner-policy.ts';
import {calculateWallet} from '../src/modules/wallet/wallet-policy.ts';
import {up as movementMigration} from '../../../database/migrations/053_wallet_owner_movements.mjs';
test('source-specific permissions are explicit and fail closed when any is absent',()=>{
 for(const [source,policy] of Object.entries(WALLET_SOURCE_POLICY)){
  assert.equal(permitsWalletSource(source,policy.required),true);
  for(const permission of policy.required)assert.equal(permitsWalletSource(source,policy.required.filter(x=>x!==permission)),false);
 }
 assert.equal(permitsWalletSource('UNKNOWN',[]),false);
 assert.equal(permitsWalletSource('SALE_DEBIT',['wallet.credit','customers.lookup']),false);
 assert.equal(permitsWalletSource('RETURN_CREDIT',['sales_returns.complete','sales_returns.credit_record','customers.lookup']),false);
});
test('source and actor-operation locks are distinct and deterministic across retries',()=>{
 const a=walletSourceLocks('SALE_DEBIT','sale-a','actor-a','key-a');
 assert.deepEqual(a,[...a].sort());
 assert.deepEqual(walletSourceLocks('SALE_DEBIT','sale-a','actor-a','key-a'),a);
 const sameSource=walletSourceLocks('SALE_DEBIT','sale-a','actor-b','key-b');
 const sameKey=walletSourceLocks('SALE_DEBIT','sale-b','actor-a','key-a');
 assert.equal(a.filter(x=>sameSource.includes(x)).length,1);
 assert.equal(a.filter(x=>sameKey.includes(x)).length,1);
 assert.equal(walletSourceLocks('RETURN_CREDIT','sale-a','actor-a','key-a').some(x=>a.includes(x)),false);
});
test('sequential conflicting debits cannot overdraw; return and overflow stay exact',()=>{
 const first=calculateWallet('10000','7000',WALLET_SOURCE_POLICY.SALE_DEBIT.kind);
 assert.deepEqual(first,{status:'OK',amountMinor:'7000',balanceMinor:'3000'});
 assert.equal(calculateWallet(first.balanceMinor,'7000',WALLET_SOURCE_POLICY.SALE_DEBIT.kind).status,'INSUFFICIENT_BALANCE');
 assert.equal(calculateWallet('0','1',WALLET_SOURCE_POLICY.SALE_DEBIT.kind).status,'INSUFFICIENT_BALANCE');
 assert.equal(calculateWallet('3000','7000',WALLET_SOURCE_POLICY.RETURN_CREDIT.kind).balanceMinor,'10000');
 assert.equal(calculateWallet('9223372036854775807','1',WALLET_SOURCE_POLICY.RETURN_CREDIT.kind).status,'OVERFLOW');
});
test('migration source maps each source kind to its exact action and preserves manual identity',async()=>{
 let sql='';await movementMigration({raw:async s=>{sql=s;}});
 for(const [source,policy] of Object.entries(WALLET_SOURCE_POLICY))assert.ok(sql.includes("WHEN '"+source+"' THEN '"+policy.action+"'"));
 assert.ok(sql.includes("source_kind='SALE_DEBIT' AND kind='DEBIT'"));
 assert.ok(sql.includes("source_kind IN ('MANUAL_CREDIT','RETURN_CREDIT') AND kind='CREDIT'"));
 assert.ok(sql.includes("o.request_key<>NEW.source_ref"));
 assert.ok(sql.includes("a.event_key<>expected_action OR o.action_key<>expected_action"));
 assert.ok(!/INSERT INTO identity_actions|CREATE TABLE|DROP TABLE/i.test(sql));
});
