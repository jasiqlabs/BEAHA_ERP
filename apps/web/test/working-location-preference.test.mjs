import test from 'node:test';
import assert from 'node:assert/strict';
import {locationReturnPath,groupWorkspaceNavigation,workspaceMenuGroupExpanded,workspaceMenuNavigation,workspaceMenuSubgroup,workspaceMenuActivePath} from '../src/modules/identity/workspace-navigation.ts';
import {clearWorkingLocationPreference,readWorkingLocationPreference,rememberWorkingLocation,confirmedWorkingLocation,locationChangeBlocked} from '../src/shared/working-location-preference.ts';
const actor='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
const a={id:'20000000-0000-4000-8000-000000000001',name:'Branch A',type:'BRANCH',active:true};
const w={id:'20000000-0000-4000-8000-000000000002',name:'Warehouse W',type:'WAREHOUSE',active:true};
const context=(branches,warehouses,activeSelection,fixed,policyVersion='1')=>({branches,warehouses,activeSelection,fixed,policyVersion,scopeRevision:'1'});
function storage(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),map};}
test('one authorized branch is fixed without requiring a warehouse',()=>assert.deepEqual(confirmedWorkingLocation(context([a],[],a.id,true),'1'),a));
test('one authorized warehouse is fixed without acquiring a branch',()=>assert.deepEqual(confirmedWorkingLocation(context([],[w],w.id,true),'1'),w));
test('multiple locations never silently choose the first one',()=>assert.equal(confirmedWorkingLocation(context([a],[w],null,false),'1'),undefined));
test('explicit selection requires the exact active server-confirmed option and policy',()=>{
 assert.deepEqual(confirmedWorkingLocation(context([a],[w],w.id,false),'1',w.id),w);
 assert.equal(confirmedWorkingLocation(context([a],[w],a.id,false),'1',w.id),undefined);
 assert.equal(confirmedWorkingLocation(context([a],[w],w.id,false,'2'),'1',w.id),undefined);
 assert.equal(confirmedWorkingLocation(context([a],[],w.id,false),'1',w.id),undefined);
 assert.equal(confirmedWorkingLocation(context([a],[{...w,active:false}],w.id,false),'1',w.id),undefined);
});
test('revoked remembered location does not automatically fall back to another fixed location',()=>assert.equal(confirmedWorkingLocation(context([a],[],a.id,true),'1',w.id),undefined));
test('empty authorized scope cannot be selected',()=>assert.equal(confirmedWorkingLocation(context([],[],null,false),'1'),undefined));
test('tab preference is actor-bound and cleared on account mismatch or logout',()=>{
 const s=storage();rememberWorkingLocation(actor,a.id,s);assert.equal(readWorkingLocationPreference(actor,s),a.id);
 assert.equal(readWorkingLocationPreference(other,s),undefined);assert.equal(s.map.size,0);
 rememberWorkingLocation(actor,w.id,s);clearWorkingLocationPreference(s);assert.equal(readWorkingLocationPreference(actor,s),undefined);
});
test('bad or unavailable storage is safe',()=>{
 const s=storage();rememberWorkingLocation(actor,'bad',s);assert.equal(s.map.size,0);
 s.map.set('beaha-working-location-preference-v1','{invalid');assert.equal(readWorkingLocationPreference(actor,s),undefined);
 const fail={getItem(){throw Error('denied');},setItem(){throw Error('denied');},removeItem(){throw Error('denied');}};
 assert.equal(readWorkingLocationPreference(actor,fail),undefined);assert.doesNotThrow(()=>rememberWorkingLocation(actor,a.id,fail));
});
test('pending or unknown logical operation blocks every location change',()=>{
 assert.equal(locationChangeBlocked(true,false,a.id,w.id),true);
 assert.equal(locationChangeBlocked(true,false,undefined,a.id),true);
 assert.equal(locationChangeBlocked(true,true,a.id,a.id),true);
});
test('inherited uncertainty blocks switching but permits initial read context for recovery',()=>{
 assert.equal(locationChangeBlocked(false,true,a.id,w.id),true);
 assert.equal(locationChangeBlocked(false,true,undefined,a.id),false);
 assert.equal(locationChangeBlocked(false,true,a.id,a.id),false);
 assert.equal(locationChangeBlocked(false,false,a.id,w.id),false);
});
test('location switch preserves home, profile and permitted blank entries but never reopens a prior record',()=>{
 const navigation=[{path:'/sales',allowedActions:['sales.history.view']},{path:'/delivery',allowedActions:['delivery.bookings.view']},{path:'/journals',allowedActions:['journals.view']}];
 const actions=['sales.history.view','delivery.bookings.view','delivery.bookings.create','journals.view','journals.create','journals.accounts.lookup'];
 assert.equal(locationReturnPath('/home',navigation,actions),'/home');
 assert.equal(locationReturnPath('/profile',navigation,actions),'/profile');
 assert.equal(locationReturnPath('/sales/old-record',navigation,actions),'/sales');
 assert.equal(locationReturnPath('/delivery/new',navigation,actions),'/delivery/new');
 assert.equal(locationReturnPath('/delivery/old-record/edit',navigation,actions),'/delivery');
 assert.equal(locationReturnPath('/journals/new',navigation,actions),'/journals/new');
 assert.equal(locationReturnPath('/journals/new',navigation,actions.filter(a=>a!=='journals.accounts.lookup')),'/journals');
 assert.equal(locationReturnPath('/sales/old-record',navigation,[]),'/home');
});

test('all authorized sidebar groups are expanded by default; manual collapse and search remain supported',()=>{
 assert.equal(workspaceMenuGroupExpanded(false,'',undefined),true);
 assert.equal(workspaceMenuGroupExpanded(false,'',false),false);
 assert.equal(workspaceMenuGroupExpanded(false,'sales',false),true);
 assert.equal(workspaceMenuGroupExpanded(true,'',false),true);
});
test('sidebar retains every delivered permitted menu, never adds ungranted routes',()=>{
 const items=[{path:'/inventory',allowedActions:['locations.context','inventory.stock.view']},{path:'/sales',allowedActions:['locations.context','sales.history.view']},{path:'/purchases',allowedActions:['locations.context','purchases.view']},{path:'/administration/roles',allowedActions:['identity.roles.view']},{path:'/other-permitted',allowedActions:['other.view']}];
 const actions=['locations.context','inventory.stock.view','purchases.view','other.view'];
 assert.deepEqual(groupWorkspaceNavigation(items,actions).flatMap(g=>g.items.map(n=>n.path)),['/inventory','/purchases','/other-permitted']);
 assert.deepEqual(groupWorkspaceNavigation(items,[...actions,'sales.history.view']).flatMap(g=>g.items.map(n=>n.path)),['/sales','/inventory','/purchases','/other-permitted']);
});

test('people and payroll submenus expose existing delivered routes only for their action',()=>{
 const nav=[{path:'/attendance',label:'Attendance',allowedActions:['attendance.records.view']},{path:'/attendance/payroll',label:'Monthly payroll',allowedActions:['attendance.payroll.view']},{path:'/employees',label:'Employees',allowedActions:['employees.view']}];
 const actions=['attendance.records.view','attendance.roster.view','attendance.payroll.view','employees.view'];
 const paths=workspaceMenuNavigation(nav,actions).map(n=>n.path);
 assert.ok(paths.includes('/attendance/records'));assert.ok(paths.includes('/attendance/roster'));assert.ok(paths.includes('/attendance/payroll/payslips'));
 assert.ok(!paths.includes('/attendance/settings'));assert.ok(!paths.includes('/attendance/mark'));assert.ok(!paths.includes('/attendance/history'));
 assert.equal(workspaceMenuSubgroup('/attendance/roster'),'Attendance');
 assert.equal(workspaceMenuSubgroup('/attendance/payroll/payslips'),'Payroll');
 assert.equal(locationReturnPath('/attendance/roster/old-record',nav,actions),'/attendance/roster');
 assert.equal(workspaceMenuActivePath('/attendance',actions),'/attendance/records');
 assert.equal(workspaceMenuNavigation([],actions).length,0);
});
test('self-service and location administration submenus remain separately permission gated',()=>{
 const nav=[{path:'/attendance',label:'Attendance',allowedActions:['attendance.own.history']},{path:'/administration/locations',label:'Locations',allowedActions:['locations.registration.view']}];
 const actions=['attendance.own.history','employees.portal.access','locations.registration.view'];
 const paths=workspaceMenuNavigation(nav,actions).map(n=>n.path);
 assert.ok(paths.includes('/attendance/history'));assert.ok(paths.includes('/administration/locations/registrations'));
 assert.ok(!paths.includes('/attendance/records'));assert.ok(!paths.includes('/administration/locations/branches'));
 assert.ok(!paths.includes('/administration/locations/warehouses'));
 assert.equal(workspaceMenuActivePath('/administration/locations',actions),'/administration/locations/registrations');
});
