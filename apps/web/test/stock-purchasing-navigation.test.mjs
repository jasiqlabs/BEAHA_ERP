import test from 'node:test';
import assert from 'node:assert/strict';
import {groupWorkspaceNavigation,workspaceMenuNavigation,workspaceMenuSubgroup,workspaceMenuActivePath,locationReturnPath,workspaceMenuGroupExpanded} from '../src/modules/identity/workspace-navigation.ts';
const root=(path,...allowedActions)=>({path,label:path,allowedActions});
const context='locations.context',product='products.master.view',create='products.master.create',catalog='products.catalog.view',stock='inventory.stock.view',inward='inventory.inward',outward='inventory.outward',movement='inventory.movement.view',serial='inventory.serial.view',supplier='suppliers.view',addSupplier='suppliers.create',purchase='purchases.view',returns='purchase_returns.view',lookup='purchase_returns.lookup',history='purchase_returns.history',transfer='stock_transfers.view';
const full=[context,product,create,catalog,stock,inward,outward,movement,serial,supplier,addSupplier,purchase,returns,lookup,history,transfer];
const roots=[root('/products',product),root('/catalog',catalog),root('/inventory',context,stock),root('/purchases',context,purchase),root('/purchase-returns',returns,lookup,context),root('/purchase-returns/history',returns,history),root('/stock-transfers',transfer)];
const menus=(nav,actions)=>groupWorkspaceNavigation(workspaceMenuNavigation(nav,actions),actions).flatMap(g=>g.items);
test('all authorized stock and purchasing menus are ordered in three groups without duplicates',()=>{
 const rows=menus(roots,full);
 assert.deepEqual(rows.map(x=>x.path),['/products','/catalog','/products/masters/brand','/products/masters/category','/products/masters/group','/products/masters/unit','/products/masters/tag','/inventory','/inventory/inward','/inventory/outward','/inventory/movements','/inventory/serials','/stock-transfers','/purchases/suppliers','/purchases','/purchase-returns']);
 assert.deepEqual([...new Set(rows.map(x=>workspaceMenuSubgroup(x.path)))],['Product Management','Inventory Management','Purchase Management']);
 assert.equal(rows[0].label,'Items');assert.equal(rows[7].label,'Stock overview');
});
test('catalog-only and create-only product roles retain exactly their existing entry scope',()=>{
 assert.deepEqual(menus(roots,[catalog]).map(x=>x.path),['/catalog']);
 const rows=menus([root('/products',create)],[create]);assert.equal(rows.length,6);assert.ok(rows.every(r=>r.allowedActions.every(a=>a===create)));
 assert.deepEqual(menus([],full),[]);
});
test('stock-only and individual inventory roles do not inherit other actions',()=>{
 assert.deepEqual(menus(roots,[context,stock]).map(x=>x.path),['/inventory']);
 for(const [action,path] of [[inward,'/inventory/inward'],[outward,'/inventory/outward'],[movement,'/inventory/movements'],[serial,'/inventory/serials']]){
  const nav=[root('/inventory',context,action)];assert.deepEqual(menus(nav,[context,action]).map(x=>x.path),[path]);
  assert.equal(workspaceMenuActivePath('/inventory',[context,action]),path);assert.deepEqual(menus(nav,[action]),[]);
 }
});
test('supplier-only roles retain directory or create entry without a purchase menu',()=>{
 assert.deepEqual(menus([root('/purchases',context,supplier)],[context,supplier]).map(x=>x.path),['/purchases/suppliers']);
 assert.deepEqual(menus([root('/purchases',context,addSupplier)],[context,addSupplier]).map(x=>x.path),['/purchases/suppliers/new']);
 assert.deepEqual(menus(roots,[context,purchase]).map(x=>x.path),['/purchases']);
});
test('return history remains visible for history-only role and old URL remains authorized for combined roles',()=>{
 assert.deepEqual(menus(roots,[returns,history]).map(x=>x.path),['/purchase-returns/history']);
 assert.deepEqual(menus(roots,[returns,lookup,context]).map(x=>x.path),['/purchase-returns']);
 assert.equal(locationReturnPath('/purchase-returns/history/record',roots,full),'/purchase-returns/history');
});
test('scope change returns to directory, not old record or old transaction draft',()=>{
 assert.equal(locationReturnPath('/inventory/stock/old',roots,full),'/inventory');
 assert.equal(locationReturnPath('/inventory/movements/old',roots,full),'/inventory/movements');
 assert.equal(locationReturnPath('/inventory/serials/old',roots,full),'/inventory/serials');
 assert.equal(locationReturnPath('/purchases/suppliers/old',roots,full),'/purchases/suppliers');
 assert.equal(locationReturnPath('/purchases/old',roots,full),'/purchases');
 assert.equal(locationReturnPath('/inventory/inward',roots,full),'/inventory/inward');
 assert.equal(locationReturnPath('/inventory/inward',roots,[stock]),'/home');
});
test('other navigation, explicit collapse and search/rail remain available',()=>{
 const action='attendance.records.view',nav=[root('/attendance',action)];
 assert.deepEqual(menus(nav,[action]).map(r=>r.path),['/attendance/records']);
 assert.equal(workspaceMenuGroupExpanded(false,'',false),false);
 assert.equal(workspaceMenuGroupExpanded(false,'stock',false),true);
 assert.equal(workspaceMenuGroupExpanded(true,'',false),true);
});
