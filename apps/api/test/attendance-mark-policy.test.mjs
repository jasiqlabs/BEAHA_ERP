import test from 'node:test';
import assert from 'node:assert/strict';
import {parseMark,evaluateGeofence,distanceMetres,stageUsable,localBusinessDate,attendanceEventState,eventStageMatches,resolvedWorkStart} from '../src/modules/attendance/attendance-mark-policy.ts';
const key='a0000000-0000-4000-8000-000000000001',stageId='a0000000-0000-4000-8000-000000000002';
const body={stageId,expectedBusinessDate:'2026-11-27',settingsVersion:'0',requestKey:key};
const workplace={latitude:18.5,longitude:73.8,radiusM:100};
const point={latitude:18.5,longitude:73.8,accuracyM:5};
test('strict mark request has no client actor, timestamp or branch authority',()=>{assert.deepEqual(parseMark(body),body);for(const field of ['employeeId','actorId','branchId','capturedAt','status'])assert.throws(()=>parseMark({...body,[field]:key}));});
test('mark request rejects invalid version, date, stage and key',()=>{for(const [field,value] of [['settingsVersion','-1'],['settingsVersion','9223372036854775808'],['expectedBusinessDate','2026-02-30'],['stageId','other'],['requestKey',null]])assert.throws(()=>parseMark({...body,[field]:value}));});
test('position must be finite, numeric, bounded and carry nonnegative accuracy',()=>{assert.deepEqual(parseMark({...body,geo:point}).geo,point);for(const g of [null,{...point,latitude:91},{...point,longitude:Infinity},{...point,accuracyM:-1},{...point,accuracyM:'1'},{...point,other:true}])assert.throws(()=>parseMark({...body,geo:g}));});
test('disabled geofence neither requires nor uses position',()=>assert.equal(evaluateGeofence(false,null),'NOT_REQUIRED'));
test('enabled but broken workplace cannot authorize attendance',()=>assert.equal(evaluateGeofence(true,{...workplace,radiusM:0},point),'INVALID_CONFIGURATION'));
test('missing or invalid location fails closed',()=>{assert.equal(evaluateGeofence(true,workplace),'LOCATION_REQUIRED');assert.equal(evaluateGeofence(true,workplace,{...point,accuracyM:NaN}),'LOCATION_REQUIRED');});
test('inside radius and conservative accuracy boundary',()=>{assert.equal(evaluateGeofence(true,workplace,point),'WITHIN_RADIUS');assert.equal(evaluateGeofence(true,workplace,{...point,accuracyM:100}),'WITHIN_RADIUS');assert.equal(evaluateGeofence(true,workplace,{...point,accuracyM:100.001}),'OUTSIDE_OR_INACCURATE');});
test('near edge with accuracy exceeding radius and clearly outside both deny',()=>{const close={...point,latitude:18.5008,accuracyM:15};assert.ok(distanceMetres(workplace,close)<100);assert.equal(evaluateGeofence(true,workplace,close),'OUTSIDE_OR_INACCURATE');assert.equal(evaluateGeofence(true,workplace,{...point,latitude:18.51}),'OUTSIDE_OR_INACCURATE');});
test('stage must be current, unbound and owned by same actor employee and branch',()=>{const now=new Date('2026-11-27T10:00:00Z'),actor={actorId:'a',employeeId:'e',branchId:'b'},stage={...actor,expiresAt:new Date(now.getTime()+1),boundAt:null,deleteClaimedAt:null};assert.equal(stageUsable(stage,actor,now),true);for(const change of [{actorId:'x'},{employeeId:'x'},{branchId:'x'},{expiresAt:now},{boundAt:now},{deleteClaimedAt:now}])assert.equal(stageUsable({...stage,...change},actor,now),false);});
test('server local date changes exactly at Kolkata midnight',()=>{assert.equal(localBusinessDate(new Date('2026-11-27T18:29:59.999Z')),'2026-11-27');assert.equal(localBusinessDate(new Date('2026-11-27T18:30:00.000Z')),'2026-11-28');});

test('clock-out requires original same-actor same-branch clock-in; repeat and transfer fail closed',()=>{
 const a={actorId:'actor',branchId:'branch'},mark={id:'mark',actor_id:'actor',branch_id:'branch'};
 assert.equal(attendanceEventState('CLOCK_IN',undefined,a,false),'READY');assert.equal(attendanceEventState('CLOCK_IN',mark,a,false),'ALREADY_MARKED');
 assert.equal(attendanceEventState('CLOCK_OUT',undefined,a,false),'CLOCK_IN_REQUIRED');assert.equal(attendanceEventState('CLOCK_OUT',mark,a,false),'READY');assert.equal(attendanceEventState('CLOCK_OUT',mark,a,true),'ALREADY_CLOCKED_OUT');
 assert.equal(attendanceEventState('CLOCK_OUT',{...mark,branch_id:'other'},a,false),'CLOCK_OUT_SCOPE_CHANGED');assert.equal(attendanceEventState('CLOCK_OUT',{...mark,actor_id:'other'},a,false),'CLOCK_OUT_SCOPE_CHANGED');
});
test('distinct staged event and original mark reference are required',()=>{
 assert.equal(eventStageMatches({intent:'CLOCK_IN',clock_out_mark_id:null},'CLOCK_IN',null),true);
 assert.equal(eventStageMatches({intent:'CLOCK_OUT',clock_out_mark_id:'mark'},'CLOCK_OUT','mark'),true);
 assert.equal(eventStageMatches({intent:'CLOCK_IN',clock_out_mark_id:null},'CLOCK_OUT','mark'),false);
 assert.equal(eventStageMatches({intent:'CLOCK_OUT',clock_out_mark_id:'other'},'CLOCK_OUT','mark'),false);
 assert.equal(eventStageMatches({intent:'CLOCK_OUT',clock_out_mark_id:'mark'},'CLOCK_IN',null),false);
 assert.equal(eventStageMatches({intent:'CLOCK_OUT',clock_out_mark_id:null},'CLOCK_OUT',null),false);
 assert.equal(eventStageMatches({intent:'CLOCK_IN',clock_out_mark_id:'mark'},'CLOCK_IN','mark'),false);
});
test('explicit roster wins including null, then individual working start, then existing branch',()=>{
 assert.equal(resolvedWorkStart({start_time:'09:15'},'09:30','10:00'),'09:15');assert.equal(resolvedWorkStart({start_time:null},'09:30','10:00'),null);
 assert.equal(resolvedWorkStart(undefined,'09:30','10:00'),'09:30');assert.equal(resolvedWorkStart(undefined,null,'10:00'),'10:00');assert.equal(resolvedWorkStart(undefined,null,null),null);
});
