import test from 'node:test';
import assert from 'node:assert/strict';
import {buildReturnEligibility,validateReturnSelection,ReturnEligibilityError} from '../src/modules/sales-returns/return-eligibility.ts';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const a=id(1),b=id(2),c=id(3),u=id(4),v=id(5),other=id(6);
const original=[{sourceLineId:a,kind:'GOODS',serialized:false,baseQty:'3.500000',unitRefs:[]},{sourceLineId:b,kind:'GOODS',serialized:true,baseQty:'2',unitRefs:[u,v]},{sourceLineId:c,kind:'SERVICE',serialized:false,baseQty:'1',unitRefs:[]}];
const prior=[{sourceLineId:a,baseQty:'1.25',unitRef:null},{sourceLineId:b,baseQty:'1',unitRef:u}];
const eligible=()=>buildReturnEligibility(original,prior,[v]);
const select=(sourceLineId,baseQty,condition='RESALABLE',unitRefs=[])=>({sourceLineId,baseQty,condition,unitRefs});
test('prior partial quantities and returned physical identities are excluded exactly',()=>{
 const r=eligible();assert.equal(r[0].remainingBaseQty,'2.25');assert.equal(r[1].remainingBaseQty,'1');assert.deepEqual(r[1].eligibleUnitRefs,[v]);
});
test('resalable, damaged and service selection is canonical without money or mutation',()=>{
 const r=validateReturnSelection(eligible(),[select(a,'1.250000'),select(a,'1','NON_RESALABLE'),select(b,'1','NON_RESALABLE',[v]),select(c,'1','NOT_APPLICABLE')]);assert.deepEqual(r.map(x=>x.baseQty),['1.25','1','1','1']);
});
test('cumulative selection cannot exceed remaining quantity across conditions',()=>{
 assert.throws(()=>validateReturnSelection(eligible(),[select(a,'2'),select(a,'0.250001','NON_RESALABLE')]),ReturnEligibilityError);
});
test('foreign or previously returned serial and duplicate physical selection are denied',()=>{
 for(const unit of [u,other])assert.throws(()=>validateReturnSelection(eligible(),[select(b,'1','RESALABLE',[unit])]),ReturnEligibilityError);
 assert.throws(()=>validateReturnSelection(eligible(),[select(b,'1','RESALABLE',[v]),select(b,'1','NON_RESALABLE',[v])]),ReturnEligibilityError);
});
test('foreign source line and serialized quantity mismatch fail closed',()=>{
 assert.throws(()=>validateReturnSelection(eligible(),[select(other,'1')]),ReturnEligibilityError);
 assert.throws(()=>validateReturnSelection(eligible(),[select(b,'0.5','RESALABLE',[v])]),ReturnEligibilityError);
});
test('service has no physical condition or serial and goods cannot be service',()=>{
 for(const line of [select(c,'1'),select(a,'1','NOT_APPLICABLE'),select(a,'1','RESALABLE',[v])])assert.throws(()=>validateReturnSelection(eligible(),[line]),ReturnEligibilityError);
});
test('inconsistent previous or original facts are denied',()=>{
 assert.throws(()=>buildReturnEligibility(original,[...prior,{sourceLineId:a,baseQty:'3',unitRef:null}],[v]),ReturnEligibilityError);
 assert.throws(()=>buildReturnEligibility(original,[...prior,prior[1]],[v]),ReturnEligibilityError);
 assert.throws(()=>buildReturnEligibility(original,prior,[other]),ReturnEligibilityError);
});
test('physical item no longer sold against original invoice cannot be selected',()=>{
 const r=buildReturnEligibility(original,prior,[]);assert.deepEqual(r[1].eligibleUnitRefs,[]);assert.throws(()=>validateReturnSelection(r,[select(b,'1','RESALABLE',[v])]),ReturnEligibilityError);
});
test('unknown properties, invalid quantity and empty selection are rejected',()=>{
 for(const raw of [[],[select(a,'0')],[select(a,'1e0')],[{...select(a,'1'),refundMinor:'99999'}]])assert.throws(()=>validateReturnSelection(eligible(),raw),ReturnEligibilityError);
});
