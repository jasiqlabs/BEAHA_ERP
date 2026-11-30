import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const inputPath=new URL('../src/modules/leads/lead-input.ts',import.meta.url).href;
// The actual BE18 input module, with synthetic identity and customer owner adapters.
const boundary=String.raw`export class CustomerInputError extends Error{constructor(field,message){super(message);this.field=field;}}
export const invalid=(field,message)=>Object.assign(new Error(message),{field});
export function id(v,field){if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))throw invalid(field,'Invalid reference');return v.toLowerCase();}
export function normalizeCustomerMobile(value){if(typeof value==='string'&&/^[+0-9 -]{1,40}$/.test(value)){const compact=value.replace(/[ -]/g,'');const mobile=/^[6-9][0-9]{9}$/.test(compact)?'+91'+compact:compact;if(/^\+91[6-9][0-9]{9}$/.test(mobile))return mobile;}throw new CustomerInputError('mobile','Enter a valid 10-digit Indian mobile number.');}
`;
const hook=registerHooks({resolve(s,c,n){if(c.parentURL===inputPath&&['../customers/public.ts','../identity/public.ts'].includes(s))return {url:'data:text/javascript,'+encodeURIComponent(boundary),shortCircuit:true};return n(s,c);}});
const {leadContact,leadDate,leadVersion,LEAD_STATES}=await import(inputPath);hook.deregister();
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const base={branchId:ref(1),requestKey:ref(2),name:' Test contact ',mobile:'90000 00000',inquiryDate:'2026-11-30',interestText:' Phone ',expectedTimeline:' Next week '};
const edit=Object.fromEntries(Object.entries(base).filter(([k])=>k!=='branchId'));
test('manual inquiry normalizes contact without a customer or SKU link',()=>{const r=leadContact(base,true);assert.deepEqual([r.name,r.mobile,r.customerId,r.interestSkuId,r.interestText,r.expectedTimeline,r.branchId],['Test contact','+919000000000',null,null,'Phone','Next week',ref(1)]);});
test('invalid primary and alternate mobiles are field-specific',()=>{for(const v of ['123','5000000000','+449000000000','90000000000'])assert.throws(()=>leadContact({...base,mobile:v},true),{field:'mobile'});assert.throws(()=>leadContact({...base,alternateMobile:'123'},true),{field:'alternateMobile'});});
test('strict dates, required text and bounded notes',()=>{for(const v of ['2026-02-29','2026-13-01','0000-01-01','2026-11-31','2026-1-1'])assert.throws(()=>leadDate(v),{field:'inquiryDate'});assert.equal(leadDate('2024-02-29'),'2024-02-29');assert.throws(()=>leadContact({...base,name:' '},true),{field:'name'});assert.throws(()=>leadContact({...base,notes:'x'.repeat(2001)},true),{field:'notes'});});
test('verified product and manual interest are mutually exclusive',()=>{assert.throws(()=>leadContact({...base,interestSkuId:ref(3)},true),{field:'interestText'});assert.throws(()=>leadContact({...base,interestText:null},true),{field:'interestText'});const r=leadContact({...base,interestText:null,interestSkuId:ref(3),customerId:ref(4)},true);assert.equal(r.interestSkuId,ref(3));assert.equal(r.customerId,ref(4));});
test('strict create/edit envelopes prevent lifecycle or branch forgery',()=>{for(const patch of [{status:'CONVERTED'},{assignedEmployeeId:ref(3)},{followupAt:'2026-12-01T10:00:00Z'},{expectedVersion:'1'}])assert.throws(()=>leadContact({...base,...patch},true),{field:'request'});assert.throws(()=>leadContact({...base,expectedVersion:'1'},false),{field:'request'});assert.equal(leadContact({...edit,expectedVersion:'2'},false).expectedVersion,'2');assert.throws(()=>leadVersion('9223372036854775808'),{field:'expectedVersion'});assert.deepEqual([...LEAD_STATES],['NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED','CONVERTED','LOST']);});
