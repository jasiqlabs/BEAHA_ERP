import test from 'node:test';
import assert from 'node:assert/strict';
import {groupReportDrilldown,parseReport,parseCatalog} from '../src/modules/reporting/report-api.ts';
const id='c974c7c1-715b-45c9-9800-b4bc65ea0a4e',family='e64483c1-9dae-4b05-9b18-39b99695dc4d',branch='7c5c2156-1f92-426f-b6c0-05f127df8a08';
const applied={locationIds:branch,from:'2026-11-01',to:'2026-11-30',skuId:family};
test('customer and supplier invoice links retain the exact applied filters',()=>{
 for(const [source,target,field] of [['CUSTOMER_SALES','SALES','customerId'],['SUPPLIER_PURCHASE','PURCHASE','supplierId']]){
  assert.deepEqual(groupReportDrilldown(source,'/reports/'+target+'/'+id,applied),{key:target,filter:{...applied,[field]:id}});
  assert.throws(()=>groupReportDrilldown(source,'/reports/'+target+'/'+id,{...applied,[field]:family}));
 }
 assert.equal(groupReportDrilldown('SALES','/sales/'+id,applied),null);
 assert.throws(()=>groupReportDrilldown('CUSTOMER_SALES','/reports/PURCHASE/'+id,applied));
 assert.throws(()=>groupReportDrilldown('SUPPLIER_PURCHASE','/reports/PURCHASE/not-a-ref',applied));
});
test('report response permits only the corresponding target and product grants',()=>{
 const base={columns:[],rows:[{rowKey:'1',cells:[]}],totals:[{key:'total',label:'Total',kind:'COUNT',value:'1'}],scopeLabel:'A',snapshotAt:'2026-11-30T00:00:00Z',empty:false,nextCursor:null,amountMeaning:null};
 const check=(key,path,actions)=>{
  const item={key,columns:[]},sourceAction='reports.'+key.toLowerCase()+'.view',result={...base,key,rows:[{...base.rows[0],detailPath:path}]};
  assert.equal(parseReport(result,item,[sourceAction,...actions]).rows[0].detailPath,path);
  assert.throws(()=>parseReport(result,item,[sourceAction]));
  assert.throws(()=>parseReport(result,item,[]));
  assert.throws(()=>parseReport({...result,rows:[{...base.rows[0],detailPath:path+'/bad'}]},item,[sourceAction,...actions]));
 };
 check('CUSTOMER_SALES','/reports/SALES/'+id,['reports.sales.view']);
 check('SUPPLIER_PURCHASE','/reports/PURCHASE/'+id,['reports.purchase.view']);
 for(const key of ['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK'])check(key,'/products/'+family+'/skus/'+id,['products.master.view']);
});
test('empty result with continuation cursor is rejected',()=>{
 const item={key:'COMPLAINTS',columns:[]};
 const result={key:item.key,columns:[],rows:[],totals:[{key:'total',label:'Total',kind:'COUNT',value:'0'}],scopeLabel:'A',snapshotAt:'2026-11-30T00:00:00Z',empty:true,nextCursor:'unexpected',amountMeaning:null};
 assert.throws(()=>parseReport(result,item,['reports.complaints.view']));
});

test('issued payroll is rejected without both explicit grants, including catalog responses',()=>{
 const actions=['reports.issued_payroll.view','attendance.payroll.view'],item={key:'ISSUED_PAYROLL',label:'Issued payroll',locationType:'ANY',dated:true,dimensions:[],columns:[],available:true};
 const catalog={reports:[item],locations:[],scopeRevision:'1',policyVersion:'1'};
 const result={key:item.key,columns:[],rows:[],totals:[{key:'total',label:'Issued payslips',kind:'COUNT',value:'0'}],scopeLabel:'A',snapshotAt:'2026-11-30T00:00:00Z',empty:true,nextCursor:null,amountMeaning:null};
 for(const missing of [[],[actions[0]],[actions[1]]]){assert.throws(()=>parseCatalog(catalog,missing,'1'));assert.throws(()=>parseReport(result,item,missing));}
 assert.equal(parseCatalog(catalog,actions,'1').reports[0].key,item.key);assert.equal(parseReport(result,item,actions).empty,true);
});

test('policy mismatch and missing report grant are explicit access-change faults',()=>{
 const item={key:'COMPLAINTS',label:'Complaints',locationType:'BRANCH',dated:true,dimensions:[],columns:[],available:true};
 const catalog={reports:[item],locations:[],scopeRevision:'2',policyVersion:'2'};
 const result={key:item.key,columns:[],rows:[],totals:[{key:'total',label:'Total',kind:'COUNT',value:'0'}],scopeLabel:'A',snapshotAt:'2026-11-30T00:00:00Z',empty:true,nextCursor:null,amountMeaning:null};
 const accessChanged=e=>e.status===409&&e.details.code==='REPORT_ACCESS_CHANGED';
 assert.throws(()=>parseCatalog(catalog,['reports.complaints.view'],'1'),accessChanged);
 assert.throws(()=>parseReport(result,item,[]),e=>e.status===403&&e.details.code==='REPORT_ACCESS_CHANGED');
 assert.equal(parseCatalog(catalog,['reports.complaints.view'],'2').policyVersion,'2');
 assert.equal(parseReport(result,item,['reports.complaints.view']).empty,true);
});

test('Finance DO browser rejects unavailable or unlabeled financial results',()=>{
 const item={key:'FINANCE_DO',columns:[],available:true},actions=['reports.finance_do.view'];
 const result={key:item.key,columns:[],rows:[],totals:[{key:'total',label:'Total',kind:'COUNT',value:'0'}],scopeLabel:'A',snapshotAt:'2026-11-30T00:00:00Z',empty:true,nextCursor:null,amountMeaning:'EXPECTED_FINANCE_NOT_SETTLEMENT'};
 assert.equal(parseReport(result,item,actions).amountMeaning,'EXPECTED_FINANCE_NOT_SETTLEMENT');assert.throws(()=>parseReport(result,{...item,available:false},actions));assert.throws(()=>parseReport({...result,amountMeaning:null},item,actions));assert.throws(()=>parseReport(result,item,[]));
});
