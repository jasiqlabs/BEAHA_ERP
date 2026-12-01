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

test('grouped summaries identify invoice totals rather than group row counts',()=>{
 const sale=presentReport('CUSTOMER_SALES',{...common,rows:[{id,label:'Customer A',count:'3',amount:'900'}],totals:{total:'3',amount:'900'}},false);
 assert.equal(sale.totals[0].label,'Total sales invoices');assert.equal(sale.totals[0].value,'3');assert.equal(sale.rows.length,1);
 const purchase=presentReport('SUPPLIER_PURCHASE',{...common,rows:[{id,label:'Supplier A',count:'2',amount:'700'}],totals:{total:'2',amount:'700'}},false);
 assert.equal(purchase.totals[0].label,'Total purchase invoices');assert.equal(purchase.totals[0].value,'2');assert.ok(!JSON.stringify(purchase).includes('700'));
});
test('reject a zero-total response containing records or a continuation cursor',()=>{
 const base={...common,empty:true,totals:{total:'0'}};
 assert.throws(()=>presentReport('COMPLAINTS',{...base,rows:[{id,reference:'CMP-1'}]},false));
 assert.throws(()=>presentReport('COMPLAINTS',{...base,rows:[],nextCursor:'unexpected'},false));
});

test('grouped drilldown requires the corresponding detailed report grant',()=>{
 const row={id,label:'Party A',count:'1',amount:'100'},result={...common,rows:[row],totals:{total:'1',amount:'100'}};
 assert.equal(presentReport('CUSTOMER_SALES',result,false).rows[0].detailPath,undefined);
 assert.equal(presentReport('CUSTOMER_SALES',{...result,actions:['reports.sales.view']},false).rows[0].detailPath,'/reports/SALES/'+id);
 assert.equal(presentReport('SUPPLIER_PURCHASE',result,false).rows[0].detailPath,undefined);
 const purchase=presentReport('SUPPLIER_PURCHASE',{...result,actions:['reports.purchase.view']},false);
 assert.equal(purchase.rows[0].detailPath,'/reports/PURCHASE/'+id);assert.ok(!purchase.columns.some(c=>c.kind==='MINOR'));
});
test('stock report links to the real family and SKU only with master view permission',()=>{
 const familyId='e64483c1-9dae-4b05-9b18-39b99695dc4d';
 const result={...common,rows:[{id,familyId,location:'A',product:'Phone',sku:'PH-1',unit:'Each',available:'3',damaged:'1',outgoingTransit:'2'}],totals:{total:'1'}};
 for(const key of ['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK']){
  assert.equal(presentReport(key,result,false).rows[0].detailPath,undefined);
  const row=presentReport(key,{...result,actions:['products.master.view']},false).rows[0];
  assert.equal(row.detailPath,'/products/'+familyId+'/skus/'+id);assert.ok(!JSON.stringify(row.cells).includes(familyId));
 }
});

test('workforce and issued payroll aggregates expose only approved summary fields',()=>{
 const staff=presentReport('WORKFORCE',{...common,actions:['reports.workforce.view'],rows:[{id,location:'Warehouse 1',count:'2',employeeName:'Private Name',salary:'999'}],totals:{total:'2'}},false);
 assert.equal(staff.totals[0].label,'Eligible employees');assert.ok(!JSON.stringify(staff).includes('Private Name'));assert.ok(!JSON.stringify(staff).includes('999'));
 const payroll={...common,rows:[{id,location:'Warehouse 1',count:'2',gross:'900',deduction:'100',net:'800',employeeName:'Private Name'}],totals:{total:'2',gross:'900',deduction:'100',net:'800'}};
 for(const actions of [[],['reports.issued_payroll.view'],['attendance.payroll.view']])assert.throws(()=>presentReport('ISSUED_PAYROLL',{...payroll,actions},false));
 const result=presentReport('ISSUED_PAYROLL',{...payroll,actions:['reports.issued_payroll.view','attendance.payroll.view']},false);
 assert.equal(result.totals.find(t=>t.key==='net').value,'800');assert.ok(!JSON.stringify(result).includes('Private Name'));assert.equal(result.rows[0].detailPath,undefined);
});

test('Finance DO report requires receiving meaning, grant and complete conserved facts',()=>{
 const amounts={invoicePayable:'1884800',expectedNet:'1518408',customerDue:'366392',actualCustomer:'316200',remainingCustomer:'50192'};
 const row={id,reference:'INV-1',date:'2026-11-30',location:'Branch A',customer:'Fixture Customer',lender:'Fixture Lender',doNumber:'DO-001',rawNetDisbursement:'15184.08',emailStatus:'NOT_REQUIRED',...amounts,privateEmail:'secret@example.test'};
 const input={...common,actions:['reports.finance_do.view'],rows:[row],totals:{total:'1',...amounts},amountMeaning:'EXPECTED_FINANCE_NOT_SETTLEMENT'};
 const p=presentReport('FINANCE_DO',input,false);assert.equal(p.columns.length,13);assert.equal(p.totals.length,6);assert.equal(p.rows[0].cells.find(c=>c.key==='remainingCustomer').value,'50192');assert.ok(!JSON.stringify(p).includes('secret@example.test'));assert.equal(p.rows[0].detailPath,undefined);
 for(const change of [{actions:[]},{amountMeaning:null},{totals:{total:'1'}},{rows:[{...row,actualCustomer:'316201'}]}])assert.throws(()=>presentReport('FINANCE_DO',{...input,...change},false));
 assert.deepEqual(reportColumns('FINANCE_DO',input.actions,false,false),[]);
});
