import test from 'node:test';
import assert from 'node:assert/strict';
import {bookingCreate,bookingPatch,deliveryTypeInput,deliveryVersion,requirePending,requireActiveType,assertSelectedIdentity,usableDeliveryStage} from '../src/modules/delivery/delivery-command.ts';
const ref=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const mobile=v=>{assert.equal(v,'+916000000001');return v;};
const input={branchId:ref(1),customerName:' Example ',mobile:'+916000000001',address:' Flat 1 ',deliveryDate:'2026-11-29',typeId:ref(2),requestKey:ref(3)};
const patch={expectedVersion:'1',requestKey:ref(3)};
const fails=(fn,field)=>assert.throws(fn,e=>e.field===field);
test('create accepts manual contact without inventing a master customer or attachment',()=>{
 const p=bookingCreate(input,mobile);assert.equal(p.customerId,null);assert.equal(p.photoStageId,null);assert.equal(p.instructions,null);assert.equal(p.customerName,'Example');assert.equal(p.address,'Flat 1');
 assert.equal(bookingCreate({...input,customerId:ref(4),photoStageId:ref(5)},mobile).photoStageId,ref(5));
});
test('create rejects forged owner fields, invalid dates, missing mandatory address and invalid stage',()=>{
 for(const key of ['state','sourceSaleRef','number','version','actorId'])fails(()=>bookingCreate({...input,[key]:ref(9)},mobile),'request');
 fails(()=>bookingCreate({...input,address:''},mobile),'address');fails(()=>bookingCreate({...input,deliveryDate:'2026-02-30'},mobile),'deliveryDate');fails(()=>bookingCreate({...input,photoStageId:'foreign'},mobile),'photoStageId');
});
test('patch distinguishes omission, intentional removal and replacement; branch/source/status immutable',()=>{
 const p=bookingPatch({...patch,deliveryDate:'2026-11-30'},mobile);assert.equal(Object.hasOwn(p,'photoStageId'),false);assert.equal(Object.hasOwn(p,'customerId'),false);
 assert.equal(bookingPatch({...patch,photoStageId:null},mobile).photoStageId,null);assert.equal(bookingPatch({...patch,photoStageId:ref(5)},mobile).photoStageId,ref(5));
 for(const key of ['branchId','state','sourceSaleRef'])fails(()=>bookingPatch({...patch,[key]:ref(1)},mobile),'request');fails(()=>bookingPatch(patch,mobile),'request');
});
test('strict version and type configuration input',()=>{
 for(const v of ['0','01','-1','1e2',1,'9223372036854775808'])fails(()=>deliveryVersion(v),'expectedVersion');assert.equal(deliveryVersion('9223372036854775807'),'9223372036854775807');
 assert.equal(deliveryTypeInput({name:' Home ',requestKey:ref(3),active:false},false).active,false);
 fails(()=>deliveryTypeInput({name:'Home',requestKey:ref(3),active:'false'},false),'active');fails(()=>deliveryTypeInput({name:'Home',requestKey:ref(3)},true),'request');
});
test('pending edit, selected identity and active type are separately revalidated',()=>{
 requirePending('PENDING');for(const s of ['DISPATCHED','DELIVERED'])fails(()=>requirePending(s),'state');
 requireActiveType({active:true});for(const t of [undefined,{active:false}])fails(()=>requireActiveType(t),'typeId');
 assertSelectedIdentity('Example','+916000000001',{name:'Example',mobile:'+916000000001'});fails(()=>assertSelectedIdentity('Altered','+916000000001',{name:'Example',mobile:'+916000000001'}),'customerId');
});
test('attachment cannot bind across actor or branch, before storage, after expiry, claim or binding',()=>{
 const now=new Date('2026-11-28T10:00:00Z');const row={actor_id:ref(1),branch_id:ref(2),stored_at:now,bound_at:null,bound_booking_id:null,deletion_claimed_at:null,deleted_at:null,expires_at:new Date(+now+1000)};
 assert.equal(usableDeliveryStage(row,ref(1),ref(2),now),true);
 for(const x of [{actor_id:ref(9)},{branch_id:ref(9)},{stored_at:null},{bound_at:now},{bound_booking_id:ref(3)},{deletion_claimed_at:now},{deleted_at:now},{expires_at:now}])assert.equal(usableDeliveryStage({...row,...x},ref(1),ref(2),now),false);
 assert.equal(usableDeliveryStage(undefined,ref(1),ref(2),now),false);
});
