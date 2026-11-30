import test from 'node:test';
import assert from 'node:assert/strict';
import {grantPlan} from '../src/modules/locations/grant-plan.ts';
const a={id:'A',active:true},b={id:'B',active:true},c={id:'C',active:false},d={id:'D',active:false};
test('scoped replacement preserves grants outside the reviewed set',()=>{assert.deepEqual(grantPlan(['A','B'],[a],[]),{add:[],remove:['A']});});
test('forged outside grant and duplicate selection are denied',()=>{assert.equal(grantPlan(['A'],[a],['B']),null);assert.equal(grantPlan(['A'],[a,b],['A','A']),null);});
test('existing inactive grant can be retained or revoked but not newly assigned',()=>{assert.deepEqual(grantPlan(['C'],[a,c,d],['C','A']),{add:['A'],remove:[]});assert.deepEqual(grantPlan(['C'],[a,c,d],[]),{add:[],remove:['C']});assert.equal(grantPlan(['C'],[a,c,d],['D']),null);});
test('root replacement only adds and removes intended locations',()=>{assert.deepEqual(grantPlan(['B','C'],[a,b,c],['A','B']),{add:['A'],remove:['C']});});

// BW03/BW08: a service relationship never changes the actor's manageable set.
test('dedicated branch manager cannot grant an associated warehouse without its explicit manageable scope',()=>{const branch={id:'A',active:true},warehouse={id:'W1',active:true};assert.equal(grantPlan(['A'],[branch],['A','W1']),null);assert.deepEqual(grantPlan(['A','W1'],[branch],[]),{add:[],remove:['A']});assert.deepEqual(grantPlan(['A'],[branch,warehouse],['A','W1']),{add:['W1'],remove:[]});});
test('central and multi-location managers preserve outside grants and cannot add a location by role title',()=>{const permitted=[{id:'A',active:true},{id:'W1',active:true}];assert.deepEqual(grantPlan(['A','W2'],permitted,['A','W1']),{add:['W1'],remove:[]});assert.equal(grantPlan([],permitted,['W2']),null);assert.equal(grantPlan([],[],['A']),null);});
