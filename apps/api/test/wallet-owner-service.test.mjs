import test from 'node:test';
import assert from 'node:assert/strict';
import {debitForSale,creditForReturn,getBalance} from '../src/modules/wallet/public.ts';
import {postManualCredit} from '../src/modules/wallet/wallet-ledger.ts';
import {WALLET_SOURCE_POLICY} from '../src/modules/wallet/wallet-owner-policy.ts';
import {ApiFault} from '../src/platform/http-fault.ts';
// Actual wallet command, scripted query boundary only; not real PostgreSQL or concurrency evidence.
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const user=ref(1),role=ref(2),branch=ref(3),customer=ref(4),sale=ref(5),key=ref(6),returned=ref(7),other=ref(8);
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
const actor=(actions)=>({user:{id:user,role_id:role,active:true},role:{id:role,active:true,protected:true},actions,policyVersion:'1'});
const debit={actor:actor(WALLET_SOURCE_POLICY.SALE_DEBIT.required),branchId:branch,customerId:customer,saleRef:sale,requestKey:key,amountMinor:'7000'};
const credit={actor:actor(WALLET_SOURCE_POLICY.RETURN_CREDIT.required),branchId:branch,customerId:customer,returnRef:returned,requestKey:other,amountMinor:'7000'};
const location={id:branch,name:'Synthetic branch',type:'BRANCH',active:true,registration_id:null};
const person={id:customer,name:'Synthetic buyer',mobile_e164:'+916000000001'};
function fixture(initial='10000'){
 const state={account:initial===null?null:{customer_id:customer,balance_minor:initial,version:'2'},entries:[],operations:[],audits:[]},calls=[];
 let failAudit=false,allowBranch=true;
 function tx(table){
  const predicates=[];let insert;
  const q={};
  q.where=(...args)=>{calls.push({table,method:'where',args});if(typeof args[0]==='object')for(const [k,v] of Object.entries(args[0]))predicates.push(r=>r[k]===v);else if(args.length===2)predicates.push(r=>r[args[0].split('.').at(-1)]===args[1]);else if(args[1]==='>=')predicates.push(r=>BigInt(r[args[0]])>=BigInt(args[2]));return q;};
  for(const method of ['select','forShare','forUpdate','onConflict'])q[method]=(...args)=>{calls.push({table,method,args});return q;};
  const rows=()=>table==='locations_location as l'?(allowBranch?[location]:[]):table==='customers_customer'?[person]:table==='wallet_account'?(state.account?[state.account]:[]):table==='wallet_entry'?state.entries:table==='wallet_operation'?state.operations:table==='wallet_audit'?state.audits:[];
  const matched=()=>rows().filter(r=>predicates.every(p=>p(r)));
  q.first=async()=>matched()[0];
  q.insert=(value)=>{calls.push({table,method:'insert',value});insert=value;return q;};
  q.ignore=async()=>{if(!state.account)state.account={...insert};return [];};
  q.update=async(value)=>{calls.push({table,method:'update',value});const matches=matched();for(const r of matches)Object.assign(r,value);return matches.length;};
  q.then=(yes,no)=>Promise.resolve().then(()=>{if(!insert)return matched();if(table==='wallet_entry')state.entries.push(insert);else if(table==='wallet_operation')state.operations.push(insert);else if(table==='wallet_audit'){if(failAudit)throw Error('synthetic audit failure');state.audits.push(insert);}else throw Error('unexpected insert '+table);return [];}).then(yes,no);
  return q;
 }
 tx.raw=(sql,args=[])=>{calls.push({table:'raw',method:'raw',sql,args});return sql.startsWith('SELECT pg_advisory')?Promise.resolve({}):{sql,args};};
 return {state,calls,tx,denyBranch(){allowBranch=false;},failAudit(){failAudit=true;},async uow(work){const before={account:state.account?{...state.account}:null,entries:[...state.entries],operations:[...state.operations],audits:[...state.audits]};try{return await work(tx);}catch(e){Object.assign(state,before);throw e;}}};
}
const fault=(status,code)=>e=>e instanceof ApiFault&&e.status===status&&(!code||e.safe.code===code);
test('debit locks account, posts exact linked evidence, and replays without a second write',async()=>{
 const f=fixture(),r=await f.uow(tx=>debitForSale(debit,tx,env));assert.equal(r.status,'CONFIRMED');assert.equal(r.amountMinor,'7000');assert.equal(r.currentBalance.balanceMinor,'3000');
 assert.equal(f.state.entries.length,1);assert.equal(f.state.operations[0].entry_id,r.entryRef);assert.equal(f.state.audits[0].entry_id,r.entryRef);assert.equal(f.state.entries[0].kind,'DEBIT');assert.equal(f.state.entries[0].source_ref,sale);assert.equal(f.state.operations[0].action_key,'sales.pos.complete');
 assert.ok(f.calls.some(c=>c.table==='wallet_account'&&c.method==='forUpdate'));assert.ok(f.calls.some(c=>c.table==='wallet_account'&&c.method==='where'&&c.args[1]==='>='));
 assert.deepEqual(await f.uow(tx=>debitForSale(debit,tx,env)),r);assert.equal(f.state.entries.length,1);
 await assert.rejects(f.uow(tx=>debitForSale({...debit,amountMinor:'1'},tx,env)),fault(409));await assert.rejects(f.uow(tx=>debitForSale({...debit,requestKey:other},tx,env)),fault(409));
 await assert.rejects(f.uow(tx=>debitForSale({...debit,saleRef:ref(20),requestKey:ref(21)},tx,env)),fault(422,'WALLET_INSUFFICIENT_BALANCE'));assert.equal(f.state.account.balance_minor,'3000');assert.equal(f.state.entries.length,1);
});
test('return credit does not disclose balance without balance grant; replay and exact manual credit remain safe',async()=>{
 const f=fixture('3000');const r=await f.uow(tx=>creditForReturn(credit,tx,env));assert.equal(r.status,'CONFIRMED');assert.ok(!Object.hasOwn(r,'currentBalance'));assert.equal(f.state.account.balance_minor,'10000');assert.equal(f.state.entries[0].source_kind,'RETURN_CREDIT');assert.equal(f.state.operations[0].action_key,'sales_returns.credit_record');
 assert.deepEqual(await f.uow(tx=>creditForReturn(credit,tx,env)),r);assert.equal(f.state.entries.length,1);
 const manual=actor(['wallet.credit','wallet.balance_view','customers.lookup']);const m=await f.uow(tx=>postManualCredit(tx,manual,customer,{locationId:branch,amountMinor:'1',requestKey:ref(30)},Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex')));assert.equal(m.currentBalance.balanceMinor,'10001');
});
test('denied actor, revoked branch, absent balance, and audit failure never confirm a movement',async()=>{
 const f=fixture();await assert.rejects(f.uow(tx=>debitForSale({...debit,actor:actor(['wallet.balance_view','customers.lookup'])},tx,env)),fault(403));assert.equal(f.calls.length,0);
 await f.uow(tx=>debitForSale(debit,tx,env));f.denyBranch();await assert.rejects(f.uow(tx=>debitForSale(debit,tx,env)),e=>e instanceof ApiFault&&[403,404].includes(e.status));assert.equal(f.state.entries.length,1);
 const g=fixture(null);await assert.rejects(g.uow(tx=>debitForSale(debit,tx,env)),fault(422,'WALLET_INSUFFICIENT_BALANCE'));assert.equal(g.state.account,null);assert.equal(g.state.entries.length,0);
 const h=fixture(null);h.failAudit();await assert.rejects(h.uow(tx=>creditForReturn(credit,tx,env)),/synthetic audit failure/);assert.equal(h.state.account,null);assert.equal(h.state.entries.length,0);assert.equal(h.state.operations.length,0);
 const empty=fixture(null);assert.deepEqual(await getBalance(debit.actor,branch,customer,empty.tx),{balanceMinor:'0',version:'0'});assert.equal(empty.state.account,null);
});
test('caller failure after debit rolls back all simulated changes; a new request can then debit once',async()=>{
 const f=fixture();await assert.rejects(f.uow(async tx=>{await debitForSale(debit,tx,env);throw Error('synthetic later sale failure');}),/synthetic later sale failure/);
 assert.equal(f.state.account.balance_minor,'10000');assert.equal(f.state.entries.length,0);assert.equal(f.state.operations.length,0);assert.equal(f.state.audits.length,0);
 assert.equal((await f.uow(tx=>debitForSale(debit,tx,env))).currentBalance.balanceMinor,'3000');assert.equal(f.state.entries.length,1);
});
test('first manual credit audit failure, distinct credits, source conflict and overflow preserve exact ledger sum',async()=>{
 const manual=actor(['wallet.credit','wallet.balance_view','customers.lookup']),secret=Buffer.from(env.IDENTITY_OPERATION_HMAC_KEY,'hex');
 const input={locationId:branch,amountMinor:'10000',requestKey:ref(31)},bad=fixture(null);bad.failAudit();
 await assert.rejects(bad.uow(tx=>postManualCredit(tx,manual,customer,input,secret)),/synthetic audit failure/);assert.equal(bad.state.account,null);assert.equal(bad.state.entries.length,0);assert.equal(bad.state.audits.length,0);
 const f=fixture(null);await f.uow(tx=>postManualCredit(tx,manual,customer,input,secret));await f.uow(tx=>postManualCredit(tx,manual,customer,{...input,amountMinor:'1',requestKey:ref(32)},secret));
 assert.equal(f.state.account.version,'3');assert.equal(f.state.account.balance_minor,'10001');assert.equal(f.state.entries.reduce((n,e)=>n+(e.kind==='CREDIT'?BigInt(e.amount_minor):-BigInt(e.amount_minor)),0n).toString(),f.state.account.balance_minor);
 assert.equal(f.state.operations.length,2);assert.equal(f.state.audits.length,2);
 const secondActor={...manual,user:{...manual.user,id:ref(33)}};
 await assert.rejects(f.uow(tx=>postManualCredit(tx,secondActor,customer,input,secret)),fault(409));assert.equal(f.state.entries.length,2);
 const max=fixture('9223372036854775807');await assert.rejects(max.uow(tx=>postManualCredit(tx,manual,customer,{...input,amountMinor:'1'},secret)),fault(422,'WALLET_OVERFLOW'));assert.equal(max.state.account.balance_minor,'9223372036854775807');assert.equal(max.state.entries.length,0);
});
