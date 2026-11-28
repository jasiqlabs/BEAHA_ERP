import test from 'node:test';
import assert from 'node:assert/strict';
import {matchTransferReceipt,verifyTransferDispatch,ReceiptMismatch} from '../src/modules/inventory/inventory-transfer-receipt-policy.ts';
const aggregate={lineRef:'A',skuId:'sku-a',unitId:'box',qty:'0.5',baseQty:'6',numerator:'12',denominator:'1',unitRefs:[]};
const serial={lineRef:'B',skuId:'sku-b',unitId:'piece',qty:'2',baseQty:'2',numerator:'1',denominator:'1',unitRefs:['u1','u2']};
const units=new Map([['u1',{unitRef:'u1',serialDisplay:'Alpha',imeis:['123456789012345','123456789012346']}],['u2',{unitRef:'u2',serialDisplay:'Beta',imeis:['223456789012345']} ]]);
const scans=[{lineId:'A',receivedBaseQty:'6.000000',scannedIdentifiers:[]},{lineId:'B',receivedBaseQty:'2',scannedIdentifiers:['alpha','123456789012345','123456789012346','Beta']}];
const journal=(line,unit=null)=>({id:line.lineRef+String(unit),line_ref:line.lineRef,sku_id:line.skuId,location_id:'source',unit_id:unit,base_qty:unit?'1':line.baseQty,available_delta:unit?'-1':'-'+line.baseQty,from_state:unit?'AVAILABLE':null,to_state:unit?'IN_TRANSIT':null,payload_digest:Buffer.alloc(32)});
const rows=[journal(aggregate),journal(serial,'u1'),journal(serial,'u2')];
test('full mixed receipt canonicalizes dual IMEIs and order to one physical identity',()=>{
 const result=matchTransferReceipt([aggregate,serial],scans,units);
 assert.deepEqual(result,[{lineId:'A',receivedBaseQty:'6',unitRefs:[]},{lineId:'B',receivedBaseQty:'2',unitRefs:['u1','u2']}]);
 assert.deepEqual(matchTransferReceipt([serial,aggregate],[{...scans[1],scannedIdentifiers:['223456789012345','123456789012346']},scans[0]],units),result);
});
test('partial, wrong, duplicate-only or extra unit receipts fail as a whole',()=>{
 for(const bad of [[{...scans[0],receivedBaseQty:'5'},scans[1]],[scans[0],{...scans[1],scannedIdentifiers:['Alpha','123456789012345']}],[scans[0],{...scans[1],scannedIdentifiers:['Alpha','Beta','unknown']}],[{...scans[0],scannedIdentifiers:['Alpha']},scans[1]],[scans[0]],[scans[0],scans[0]]])assert.throws(()=>matchTransferReceipt([aggregate,serial],bad,units),ReceiptMismatch);
});
test('ambiguous identifier and cross-line physical duplication fail closed',()=>{
 const ambiguous=new Map(units);ambiguous.set('u2',{...units.get('u2'),serialDisplay:'Alpha'});
 assert.throws(()=>matchTransferReceipt([aggregate,serial],scans,ambiguous),ReceiptMismatch);
 assert.throws(()=>matchTransferReceipt([serial,{...serial,lineRef:'C'}],[scans[1],{...scans[1],lineId:'C'}],units),ReceiptMismatch);
});
test('original dispatch journal exact quantity, source and serial set are required',()=>{
 assert.doesNotThrow(()=>verifyTransferDispatch([aggregate,serial],'source',rows));
 for(const bad of [rows.slice(0,2),[{...rows[0],base_qty:'5'},...rows.slice(1)],[{...rows[0],available_delta:'-5'},...rows.slice(1)],[rows[0],{...rows[1],location_id:'other'},rows[2]],[rows[0],rows[1],{...rows[2],unit_id:'u3'}],[rows[0],{...rows[1],to_state:'AVAILABLE'},rows[2]],[...rows,{...rows[0],line_ref:'C'}]])assert.throws(()=>verifyTransferDispatch([aggregate,serial],'source',bad),ReceiptMismatch);
});
test('dispatch snapshot remains valid independent of later catalog activity',()=>{
 assert.doesNotThrow(()=>verifyTransferDispatch([{...aggregate,active:false},serial],'source',rows));
 assert.equal(matchTransferReceipt([{...aggregate,active:false},serial],scans,units)[0].receivedBaseQty,'6');
});
