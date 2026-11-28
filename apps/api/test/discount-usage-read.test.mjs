import test from 'node:test';
import assert from 'node:assert/strict';
import {DiscountUsageRead} from '../src/modules/discounts/discount-usage-read.ts';

const branch='00000000-0000-4000-8000-000000000001';
const coupon='00000000-0000-4000-8000-000000000002';
const actorId='00000000-0000-4000-8000-000000000003';
const view='discounts.coupons.usage_view',config='discounts.coupons.view',manage='discounts.coupons.manage';
const row={id:coupon,branch_id:branch,discount_minor:'9007199254740993',rule_revision:'9007199254740994',occurred_at:'2026-11-28T03:00:00.000Z',sort_at:'2026-11-28T03:00:00.000000Z',branch_name:'Branch A'};
const env={IDENTITY_CURSOR_HMAC_KEY:'a'.repeat(64),IDENTITY_OPERATION_HMAC_KEY:'b'.repeat(64)};
// Scripted query boundary: verifies service composition, not PostgreSQL execution.
function fixture(actions,result,permitted=[branch]){
 const terminal=[];
 function build(table,steps=[]){
  const q={table,steps};
  for(const method of ['where','whereIn','whereRaw','clearSelect','select','join','limit','count','orderBy','orderByRaw','as','andWhere','whereExists','whereNotNull']){
   q[method]=(...args)=>{steps.push([method,...args]);return q;};
  }
  q.clone=()=>build(table,[...steps]);
  q.first=async()=>{terminal.push(q);if(table==='discounts_coupon')return {code:'ABC',usage_limit:'5'};if(table==='derived')return result;throw Error('Unexpected terminal query '+table);};
  q.then=(resolve,reject)=>Promise.resolve().then(()=>{terminal.push(q);if(table==='locations_location as l')return permitted.map(id=>({id}));throw Error('Unexpected awaited query '+table);}).then(resolve,reject);
  return q;
 }
 const tx=t=>build(t);
 tx.from=q=>build('derived',[['from',q]]);
 tx.raw=(sql,bindings=[])=>({sql,bindings});
 const auth={authorize:async(_token,options,work)=>{assert.deepEqual(options.actions,[view]);return work(tx,{user:{id:actorId},role:{id:actorId,protected:false},policyVersion:'1',actions});}};
 return {service:new DiscountUsageRead(auth,env),terminal};
}
test('scoped count and page are assembled in one snapshot and preserve exact integers',async()=>{
 const {service,terminal}=fixture([view],{n:'1',records:[row]});
 const p=await service.usage({token:'session'},coupon,{branchIds:branch,from:'2026-11-28',to:'2026-11-28'});
 assert.equal(p.code,null);assert.equal(p.globalSummary,null);assert.equal(p.scopeCount,'1');
 assert.equal(p.items[0].discountMinor,row.discount_minor);assert.equal(p.items[0].ruleRevision,row.rule_revision);
 assert.deepEqual(terminal.map(q=>q.table),['locations_location as l','derived']);
 const snap=terminal[1], count=snap.steps.find(s=>s[0]==='from')[1], scopedCount=count.steps.find(s=>s[0]==='from')[1];
 const aggregate=snap.steps.find(s=>s[0]==='select')[2], scopedRows=aggregate.bindings[0];
 for(const query of [scopedCount,scopedRows]){
  assert.ok(query.steps.some(s=>s[0]==='join'&&s[2]==='b.id'&&s[3]==='u.branch_id'));
  assert.equal(query.steps.filter(s=>s[0]==='whereRaw'&&s[1].includes('Asia/Kolkata')).length,2);
 }
 assert.ok(scopedRows.steps.some(s=>s[0]==='select'&&s.some(v=>v?.sql?.includes('discount_minor::text'))));
 assert.ok(scopedRows.steps.some(s=>s[0]==='select'&&s.some(v=>v?.sql?.includes('rule_revision::text'))));
});
test('global and forged branch filters are denied before usage query',async()=>{
 const a=fixture([view],{n:'0',records:[]});
 await assert.rejects(a.service.usage({token:'session'},coupon,{global:'true'}));
 assert.equal(a.terminal.length,0);
 const b=fixture([view],{n:'0',records:[]},[]);
 await assert.rejects(b.service.usage({token:'session'},coupon,{branchIds:branch}));
 assert.deepEqual(b.terminal.map(q=>q.table),['locations_location as l']);
});
test('global summary is separately authorized and malformed counts fail closed',async()=>{
 const a=fixture([view,config,manage],{n:'0',records:[],global_count:'10001'});
 const p=await a.service.usage({token:'session'},coupon,{global:'true'});
 assert.equal(p.code,'ABC');assert.deepEqual(p.globalSummary,{usageLimit:'5',count:'10000',countCapped:true});
 assert.deepEqual(a.terminal.map(q=>q.table),['discounts_coupon','derived']);
 assert.ok(a.terminal[1].steps.some(s=>s[0]==='select'&&s[1]?.sql?.includes('global_count')));
 for(const n of [null,'',undefined,'NaN','-1','10002']){
  const b=fixture([view],{n,records:[]});
  await assert.rejects(b.service.usage({token:'session'},coupon,{}),/Invalid usage count/);
 }
});
