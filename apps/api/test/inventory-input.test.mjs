import test from 'node:test';
import assert from 'node:assert/strict';
import {parseInwardEntry,quantityScaled,quantityText,validateInwardLine,InventoryInputError} from '../src/modules/inventory/inventory-input.ts';
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const base={locationId:id(1),requestKey:id(2),reason:' Opening stock ',lines:[{skuId:id(3),unitId:id(4),qty:'3.000000'}]};
const error=field=>e=>e instanceof InventoryInputError&&e.field===field;
const unit=(n=1,imei='000000000000001')=>({serial:' Serial-'+n+' ',imeis:[imei]});
const serialized=(units,qty='1')=>({...base,lines:[{...base.lines[0],qty,newUnits:units}]});
const goods={kind:'GOODS',active:true,serialized:false,familyId:id(9)};
test('strict inward input normalizes quantities, reason and UUID; unknown fields rejected',()=>{
 assert.deepEqual(parseInwardEntry(base),{...base,reason:'Opening stock',lines:[{...base.lines[0],qty:'3',newUnits:[]}]});
 for(const extra of [{availableQty:'99'},{actorId:id(5)},{selectedUnitIds:[id(6)]}])assert.throws(()=>parseInwardEntry({...base,lines:[{...base.lines[0],...extra}]}),error('lines'));
});
test('exact positive numeric(18,6) boundaries use integer arithmetic',()=>{
 assert.equal(quantityScaled('999999999999.999999'),999999999999999999n);
 assert.equal(quantityText(quantityScaled('0.000001')),'0.000001');
 for(const q of ['0','0.000000','-1','1.0000001','1000000000000','1e2','01','1.',' 1',1])assert.throws(()=>quantityScaled(q),error('quantity'));
});
test('one physical unit with two IMEIs retains leading zero and counts once',()=>{
 const x=parseInwardEntry(serialized([{serial:' AbC-01 ',imeis:['000000000000002','000000000000001']}]));
 assert.deepEqual(x.lines[0].newUnits,[{serial:'AbC-01',serialKey:'abc-01',imeis:['000000000000001','000000000000002']}]);
 assert.equal(validateInwardLine(x.lines[0],{...goods,serialized:true},'1').baseQty,'1');
});
test('invalid and duplicate IMEIs and normalized same-SKU serials fail before persistence',()=>{
 for(const imei of ['123','00000000000000a','000000000000001 ',123456789012345])assert.throws(()=>parseInwardEntry(serialized([unit(1,imei)])),error('imei'));
 assert.throws(()=>parseInwardEntry(serialized([unit(1),unit(2)],'2')),error('imei'));
 assert.throws(()=>parseInwardEntry(serialized([{serial:' AbC ',imeis:[]},{serial:'abc',imeis:[]}],'2')),error('serial'));
});
test('same serial across different SKUs is not prematurely treated as a global serial collision',()=>{
 const x=parseInwardEntry({...base,lines:[{...base.lines[0],qty:'1',newUnits:[unit(1)]},{...base.lines[0],skuId:id(8),qty:'1',newUnits:[unit(1,'000000000000002')]}]});
 assert.equal(x.lines.length,2);
});
test('same photo stage cannot be bound to multiple units',()=>{
 assert.throws(()=>parseInwardEntry(serialized([{...unit(1),photoStageId:id(10)},{...unit(2,'000000000000002'),photoStageId:id(10)}],'2')),error('photoStageId'));
});
test('100 lines and 500 physical units accepted; over-limit rejected',()=>{
 const line=base.lines[0];
 assert.equal(parseInwardEntry({...base,lines:Array.from({length:100},()=>line)}).lines.length,100);
 assert.throws(()=>parseInwardEntry({...base,lines:Array.from({length:101},()=>line)}),error('lines'));
 const units=Array.from({length:501},(_,i)=>({serial:'S'+i,imeis:[]}));
 assert.equal(parseInwardEntry(serialized(units.slice(0,500),'500')).lines[0].newUnits.length,500);
 assert.throws(()=>parseInwardEntry(serialized(units,'501')),error('newUnits'));
});
test('actual product classification and exact converted quantity control unit count',()=>{
 const line=parseInwardEntry(base).lines[0];
 assert.equal(validateInwardLine(line,goods,'24').baseQty,'24');
 assert.throws(()=>validateInwardLine(line,{...goods,kind:'SERVICE'},'3'),error('product'));
 assert.throws(()=>validateInwardLine(line,{...goods,active:false},'3'),error('product'));
 const one=parseInwardEntry(serialized([unit()])).lines[0];
 assert.throws(()=>validateInwardLine(one,goods,'1'),error('newUnits'));
 for(const q of ['2','1.5'])assert.throws(()=>validateInwardLine(one,{...goods,serialized:true},q),error('newUnits'));
});

test('family availability total preserves exact decimal quantities beyond single-SKU bound',async()=>{
 const {familyQuantityText}=await import('../src/modules/inventory/inventory-catalog-availability.ts');
 assert.equal(familyQuantityText('0.000000'),'0');assert.equal(familyQuantityText('1000000000000.125000'),'1000000000000.125');assert.equal(familyQuantityText('1000'),'1000');
 for(const v of ['-1','1.0000001','NaN','1e3'])assert.throws(()=>familyQuantityText(v));
});
