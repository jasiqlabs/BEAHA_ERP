import test from 'node:test';
import assert from 'node:assert/strict';
import {presentReport,reportColumns} from '../src/modules/reporting/report-presentation.ts';
const id='c974c7c1-715b-45c9-9800-b4bc65ea0a4e';
const common={scopeLabel:'Branch A',snapshotAt:'2026-11-30T00:00:00.000Z',empty:false,nextCursor:null,actions:[]};
test('purchase costs omitted from row and total without current independent grant',()=>{
 const p=presentReport('PURCHASE',{...common,rows:[{id,reference:'P-1',date:'2026-11-30',location:'Branch A',supplier:'Supplier',payable:'999'}],totals:{total:'1',amount:'999'}},false);
 assert.ok(!p.columns.some(c=>c.kind==='MINOR'));assert.ok(!p.totals.some(c=>c.kind==='MINOR'));assert.ok(!JSON.stringify(p).includes('999'));assert.equal(p.rows[0].detailPath,undefined);
});
test('mixed payment report redacts purchase amount even if adapter accidentally includes it',()=>{
 const p=presentReport('PAYMENT_MODE',{...common,rows:[{id,direction:'PURCHASE',mode:'CASH',count:'2',amount:'777'},{id,direction:'SALE',mode:'CASH',count:'1',amount:'100'}],totals:{total:'3',saleCount:'1',purchaseCount:'2',saleAmount:'100',purchaseAmount:'777'}},false);
 assert.ok(!JSON.stringify(p).includes('777'));assert.ok(JSON.stringify(p).includes('100'));
});
test('SKU filter does not present entire invoice payment or outstanding',()=>{
 const p=presentReport('SALES',{...common,rows:[{id,reference:'S-1',date:'2026-11-30',location:'A',customer:'Customer',payable:'100',paid:'999'}],totals:{total:'1',amount:'100',paid:'999'}},true);
 assert.ok(!p.columns.some(c=>c.key==='paid'));assert.ok(!JSON.stringify(p).includes('999'));assert.ok(p.columns.some(c=>c.label==='Matching line subtotal'));
});
test('source detail path requires separate owner action; raw UUID is never a cell',()=>{
 const row={id,reference:'S-1',date:'2026-11-30',location:'A',customer:'Customer',payable:'100',paid:'50',outstanding:'50'};
 const p=presentReport('SALES',{...common,actions:['sales.invoice.view'],rows:[row],totals:{total:'1',amount:'100'}},false);
 assert.equal(p.rows[0].detailPath,'/sales/'+id);assert.ok(!JSON.stringify(p.rows[0].cells).includes(id));
});
test('finance unavailable is not a fabricated ready result; empty source has no invented rows',()=>{
 assert.deepEqual(reportColumns('FINANCE_DO',[],false),[]);
 const p=presentReport('COMPLAINTS',{...common,rows:[],totals:{total:'0',pending:'0',resolved:'0'},empty:true},false);assert.equal(p.empty,true);assert.deepEqual(p.rows,[]);
 assert.throws(()=>presentReport('COMPLAINTS',{...common,rows:[],totals:{total:'0'},empty:false},false));
});
