import test from 'node:test';
import assert from 'node:assert/strict';
import {userActions,roleActions,locationActions,registrationActions} from '../src/modules/identity/record-actions.ts';
import {permissions as P,directoryPage,userPage} from '../src/modules/identity/admin-api.ts';
import {L} from '../src/modules/locations/location-api.ts';

const me=(...deliveredActions)=>({user:{id:'actor'},deliveredActions,policyVersion:'1'});
const user={id:'target',active:true,protected:false,roleActive:true,allowedActions:[P.userEdit,P.userStatus,L.assign]};
const role={id:'role',active:true,protected:false,allowedActions:[P.roleEdit,P.roleUsers,P.roleStatus],actionKeys:['delivered']};
const row={id:'location',type:'BRANCH',active:true,registrationId:'registration',allowedActions:[L.view,L.edit,L.associationManage,L.registrationManage,L.status,L.history]};
const names=actions=>actions.map(a=>a.label);
test('user menus require effective permission and target authority, preserve protected and own-account restrictions',()=>{
 const actor=me(P.userView,P.userEdit,P.userStatus,L.assign);
 assert.deepEqual(names(userActions(actor,user)),['Edit user','Manage location access','Change mobile number','Deactivate user']);
 assert.deepEqual(userActions(me(P.userView),user),[]);
 assert.deepEqual(userActions(actor,{...user,allowedActions:[]}),[]);
 assert.ok(!names(userActions(actor,{...user,protected:true})).includes('Deactivate user'));
 assert.deepEqual(names(userActions(actor,{...user,id:'actor'})),['Edit user','Deactivate user']);
 assert.ok(names(userActions(actor,{...user,id:'actor',protected:true})).includes('Change mobile number'));
 assert.ok(!names(userActions(actor,{...user,active:false,roleActive:false})).includes('Activate user'));
 assert.ok(names(userActions(actor,{...user,active:false})).includes('Activate user'));
 assert.deepEqual(userActions(me(P.userEdit),user),[]);
});
test('role menus deny protected role changes, enforce both status grants, and fail closed on copy catalogue',()=>{
 const actor=me(P.roleView,P.roleEdit,P.roleUsers,P.roleStatus,P.roleGrants,P.roleCreate);
 const registry={groups:[{features:[{actions:[{key:'delivered',assignable:true}]}]}]};
 assert.deepEqual(names(roleActions(actor,role,registry)),['Edit role','Copy role','View assigned users','Deactivate role']);
 assert.deepEqual(names(roleActions(actor,{...role,protected:true},registry)),['View assigned users']);
 assert.ok(!names(roleActions(actor,{...role,actionKeys:['unknown']},registry)).includes('Copy role'));
 assert.ok(!names(roleActions(actor,role,{groups:[]})).includes('Copy role'));
 assert.ok(!names(roleActions(me(P.roleView,P.roleStatus),role,registry)).includes('Deactivate role'));
 assert.deepEqual(roleActions(me(P.roleView),role),[]);
});
test('branch and warehouse actions use explicit record scope and independent registration permission',()=>{
 const actor=me(L.view,L.edit,L.associationManage,L.registrationManage,L.registrationView,L.status,L.history);
 assert.deepEqual(names(locationActions(actor,row)),['Edit details','Manage associations','Manage registration link','View legal registration','View history','Deactivate location']);
 assert.ok(locationActions(actor,{...row,type:'WAREHOUSE'}).every(a=>a.path.includes('/warehouses/')||a.path.includes('/registrations/')));
 assert.deepEqual(locationActions(me(L.view),{...row,registrationId:undefined}),[]);
 assert.ok(!names(locationActions(me(L.view,L.edit),row)).includes('Manage associations'));
 assert.deepEqual(locationActions(me(L.edit),row),[]);
 assert.ok(!names(locationActions(actor,{...row,registrationId:null})).includes('View legal registration'));
});
test('legal registration editing requires both delivered and owner permission; no generic deletion',()=>{
 assert.deepEqual(registrationActions(me(L.registrationView),{id:'registration',allowedActions:[L.registrationManage]}),[]);
 assert.deepEqual(registrationActions(me(L.registrationManage),{id:'registration'}),[]);
 assert.deepEqual(names(registrationActions(me(L.registrationManage),{id:'registration',allowedActions:[L.registrationManage]})),['Edit registration']);
});
test('directory parser preserves legacy payload and rejects inconsistent or unsafe totals',()=>{
 const response={items:[],nextCursor:null};
 assert.deepEqual(directoryPage(response,x=>x),response);
 assert.deepEqual(directoryPage({...response,summary:{total:0,active:0,inactive:0}},x=>x).summary,{total:0,active:0,inactive:0});
 for(const summary of [{total:3,active:2,inactive:0},{total:'0',active:0,inactive:0},{total:-1,active:0,inactive:0},{total:1.5,active:1,inactive:0.5},null])assert.throws(()=>directoryPage({...response,summary},x=>x));
 assert.throws(()=>userPage({...response,locationFiltersAvailable:'true'}));
 assert.equal(userPage({...response,locationFiltersAvailable:false}).locationFiltersAvailable,false);
});
