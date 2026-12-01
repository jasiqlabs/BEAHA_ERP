import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const readerUrl=new URL('../src/modules/reporting/complaint-report-reader.ts',import.meta.url).href;
const sharedUrl=new URL('../src/modules/reporting/scoped-report-reader.ts',import.meta.url).href;
const fixture={};
const identity=`export function requireActions(a,...keys){if(keys.some(k=>!a.actions.includes(k)))throw denied();} export const denied=()=>Object.assign(new Error('Denied'),{status:403}); export const requireAdminKeys=()=>({cursor:Buffer.alloc(32)}); export const cursorBinding=(_k,a,route,f)=>JSON.stringify([a.user.id,a.policyVersion,route,f]); export const decodeCursor=(_k,b,c)=>{if(!c)return;const x=JSON.parse(Buffer.from(c,'base64url').toString());if(x.b!==b)throw denied();return x.a;};export const encodeCursor=(_k,b,a)=>Buffer.from(JSON.stringify({b,a})).toString('base64url');`;
const policy=`import {denied} from './identity.ts'; export const reportAction=k=>k==='ISSUED_PAYROLL'?'reports.issued_payroll.view':'reports.complaints.view'; export const reportRequiredActions=k=>[reportAction(k),...(k==='ISSUED_PAYROLL'?['attendance.payroll.view']:[])]; export const reportInput=(_k,raw,today)=>({locationIds:raw.locationIds?.split(','),from:raw.from??today,to:raw.to??today,dimensions:{status:raw.status},limit:25,cursor:raw.cursor}); export function scopedLocations(_k,ls,ids){const branches=ls.filter(l=>l.type==='BRANCH');if(ids?.some(id=>!branches.some(l=>l.id===id)))throw denied();return ids?branches.filter(l=>ids.includes(l.id)):branches;}export class ReportAdmission{n=0;tryAcquire(){if(this.n>=2)return null;this.n++;return()=>this.n--;}}`;
// Boundary doubles test orchestration only. Existing report-policy tests cover actual parser/admission.
const virtual={identity,policy,location:'export const authorizedReportLocations=(...args)=>globalThis.__complaintReportFixture.scope(...args);',complaint:'export const complaintReport=(...args)=>globalThis.__complaintReportFixture.owner(...args);',fault:'export class ApiFault extends Error{constructor(status,safe){super(safe.message);this.status=status;this.safe=safe;}}'};
const urls=Object.fromEntries(Object.entries(virtual).map(([k,v])=>[k,'data:text/javascript,'+encodeURIComponent(v)]));
const imports={'../identity/public.ts':'identity','../../platform/http-fault.ts':'fault','../locations/public.ts':'location','../complaints/public.ts':'complaint','./report-policy.ts':'policy'};
const hook=registerHooks({resolve(s,c,n){if([readerUrl,sharedUrl].includes(c.parentURL)&&imports[s])return {url:urls[imports[s]],shortCircuit:true};if(c.parentURL===urls.policy&&s==='./identity.ts')return {url:urls.identity,shortCircuit:true};return n(s,c);}});
globalThis.__complaintReportFixture=fixture;
const {ComplaintReportReader}=await import(readerUrl);const {ScopedReportReader}=await import(sharedUrl);hook.deregister();
const action='reports.complaints.view',day='2026-11-30';
const A={id:'A',name:'Branch A',type:'BRANCH',active:true},W={id:'W',name:'Warehouse W',type:'WAREHOUSE',active:true};
function setup(){
 const actor={user:{id:'operator'},role:{id:'role'},policyVersion:'1',actions:[action]};
 const state={actor,locations:[A,W],revision:'1',authCalls:0,ownerCalls:0,transactions:0,ownerResult:{rows:[{reference:'CMP-1'}],totals:{total:'1',pending:'1',resolved:'0'},nextAnchor:['date','id']},ownerError:null,onOwner:null};
 fixture.scope=async()=>({locations:state.locations,scopeRevision:state.revision});
 fixture.owner=async(_tx,_actor,locations,input,limit,anchor)=>{state.ownerCalls++;assert.deepEqual(locations,['A']);assert.equal(input.from,day);assert.equal(limit,25);state.anchor=anchor;state.onOwner?.();if(state.ownerError)throw state.ownerError;return state.ownerResult;};
 const auth={async authorize(_token,options,work){state.authCalls++;if(options.actions.some(k=>!actor.actions.includes(k)))throw Object.assign(new Error('Denied'),{status:403});return work({},actor);}};
 const db={async transaction(work,options){state.transactions++;assert.deepEqual(options,{isolationLevel:'repeatable read',readOnly:true});return work({raw:async(sql)=>{if(sql==='SELECT transaction_timestamp() AS at')return {rows:[{at:new Date(day+'T00:00:00Z')}]};assert.equal(sql,"SET LOCAL statement_timeout = '8s'");}});}};
 return {state,reader:new ComplaintReportReader(auth,db,{}),shared:new ScopedReportReader(auth,db,{})};
}
test('authorized query uses scoped snapshot and fresh authorization; cursor is bound to filter',async()=>{const {state,reader}=setup();const out=await reader.read('token',{},day);assert.equal(state.authCalls,2);assert.equal(state.transactions,1);assert.equal(out.empty,false);assert.ok(out.nextCursor);await reader.read('token',{cursor:out.nextCursor},day);assert.deepEqual(state.anchor,['date','id']);await assert.rejects(reader.read('token',{cursor:out.nextCursor,status:'RESOLVED'},day),{status:403});});
test('foreign or warehouse scope denied before owner query',async()=>{const {state,reader}=setup();for(const locationIds of ['B','W'])await assert.rejects(reader.read('token',{locationIds},day),{status:403});assert.equal(state.ownerCalls,0);assert.equal(state.transactions,0);});
test('revoked permission or changed location revision discards owner data',async()=>{let {state,reader}=setup();state.onOwner=()=>{state.actor.actions=[];};await assert.rejects(reader.read('token',{},day),{status:403});({state,reader}=setup());state.onOwner=()=>{state.revision='2';};await assert.rejects(reader.read('token',{},day),{status:409});});
test('owner failure is not empty and admission is released for subsequent requests',async()=>{const {state,reader}=setup();state.ownerError=new Error('owner unavailable');for(let i=0;i<3;i++)await assert.rejects(reader.read('token',{},day),/owner unavailable/);state.ownerError=null;state.ownerResult={rows:[],totals:{total:'0',pending:'0',resolved:'0'},nextAnchor:undefined};const out=await reader.read('token',{},day);assert.equal(out.empty,true);assert.equal(out.nextCursor,null);});

test('issued payroll dual grant is checked before read and again before returning rows',async()=>{
 const {state,shared}=setup();
 state.actor.actions=['reports.issued_payroll.view'];
 let reads=0;
 const owner=async()=>{reads++;return {rows:[{count:'1'}],totals:{total:'1'}};};
 await assert.rejects(shared.read('token','ISSUED_PAYROLL',{},day,owner),{status:403});assert.equal(reads,0);assert.equal(state.transactions,0);
 state.actor.actions.push('attendance.payroll.view');
 const out=await shared.read('token','ISSUED_PAYROLL',{},day,owner);assert.equal(out.totals.total,'1');
 await assert.rejects(shared.read('token','ISSUED_PAYROLL',{},day,async()=>{state.actor.actions=['reports.issued_payroll.view'];return {rows:[{count:'1'}],totals:{total:'1'}};}),{status:403});
});
