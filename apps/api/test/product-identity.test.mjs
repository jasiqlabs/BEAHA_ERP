import test from 'node:test';
import assert from 'node:assert/strict';
import { ProductInputError, masterName, itemCode, barcode, variantAttributes, familyClassification, draftSkus, unitRatio, baseQuantity, exactScannerMatch } from '../src/modules/products/product-identity.ts';
const errorField = field => e => e instanceof ProductInputError && e.field === field;
const sku = (code, bar, attributes = {}, active = true) => ({ attributes, itemCode: code, barcode: bar, active });
test('master names trim and normalize case; required length applies', () => {
  assert.deepEqual(masterName('brand', ' Example Audio '), {name:'Example Audio', nameKey:'example audio'});
  assert.equal(masterName('brand','EXAMPLE AUDIO').nameKey, 'example audio');
  assert.throws(() => masterName('unit','x'.repeat(81)),errorField('name'));
  assert.throws(() => masterName('category','  '),errorField('name'));
});
test('SKU item code normalizes without numeric coercion', () => {
  assert.deepEqual(itemCode('  Ab-001  '),{itemCode:'Ab-001',itemCodeKey:'ab-001'});
  assert.throws(()=>itemCode('x'.repeat(81)),errorField('itemCode'));
});
test('barcode preserves leading zeros and case, nullable only when omitted', () => {
  assert.deepEqual(barcode(' 00123 '),{barcode:'00123',barcodeKey:'00123'});
  assert.equal(barcode('Ab').barcodeKey,'Ab');
  assert.deepEqual(barcode(null),{barcode:null,barcodeKey:null});
  assert.throws(()=>barcode(123),errorField('barcode'));
  assert.throws(()=>barcode(' '),errorField('barcode'));
});
test('service never uses physical serial tracking', () => {
  assert.deepEqual(familyClassification('SERVICE',false),{kind:'SERVICE',serialized:false});
  assert.deepEqual(familyClassification('GOODS',true),{kind:'GOODS',serialized:true});
  assert.throws(()=>familyClassification('SERVICE',true),errorField('serialized'));
  assert.throws(()=>familyClassification('OTHER',false),errorField('kind'));
});
test('attribute order and trimming cannot create different variant identities', () => {
  assert.equal(variantAttributes({' Size ':' L ','Color':'Blue'}).attributeKey,variantAttributes({Color:'Blue',Size:'L'}).attributeKey);
  assert.equal(variantAttributes({}).attributeKey,'{}');
  assert.equal(variantAttributes({'2':'b','10':'a'}).attributeKey,'{"10":"a","2":"b"}');
});
test('invalid, duplicate normalized and oversized attribute maps fail', () => {
  assert.throws(()=>variantAttributes({' Color ':'Blue',Color:'Red'}),errorField('attributes'));
  assert.throws(()=>variantAttributes({Color:1}),errorField('attributes'));
  assert.throws(()=>variantAttributes(Object.fromEntries(Array.from({length:11},(_,i)=>['key'+i,'x']))),errorField('attributes'));
});
test('JSON property named __proto__ is an own value and never changes object prototype', () => {
  const value=variantAttributes(JSON.parse('{"__proto__":"safe"}'));
  assert.equal(Object.getPrototypeOf(value.attributes),Object.prototype);
  assert.equal(Object.hasOwn(value.attributes,'__proto__'),true);
  assert.equal(value.attributes.__proto__,'safe');
});
test('family draft requires one SKU and accepts actual distinct variants', () => {
  assert.throws(()=>draftSkus([]),errorField('skus'));
  const rows=draftSkus([sku('A','00123',{Color:'Red'}),sku('B','00124',{Color:'Blue'})]);
  assert.equal(rows.length,2);assert.equal(rows[0].barcodeKey,'00123');
  assert.equal(draftSkus([sku('A',null,{},false)])[0].active,false);
});
test('draft rejects duplicate attributes, normalized item codes and barcodes independently', () => {
  assert.throws(()=>draftSkus([sku('A','1',{Color:'Red'}),sku('B','2',{' Color ':'Red'})]),errorField('attributes'));
  assert.throws(()=>draftSkus([sku('A','1',{Color:'Red'}),sku(' a ','2',{Color:'Blue'})]),errorField('itemCode'));
  assert.throws(()=>draftSkus([sku('A','00123',{Color:'Red'}),sku('B','00123',{Color:'Blue'})]),errorField('barcode'));
  assert.throws(()=>draftSkus([{...sku('A',null),unexpected:true}]),errorField('skus'));
});
test('cross-identifier collision is distinct from same-type duplicates', () => {
  const rows=draftSkus([sku('00123',null,{Color:'Red'}),sku('B','00123',{Color:'Blue'})]);assert.equal(rows.length,2);
  assert.deepEqual(exactScannerMatch({skuId:'a'},{skuId:'b'}),{kind:'AMBIGUOUS',matches:[{skuId:'a'},{skuId:'b'}]});
  assert.deepEqual(exactScannerMatch({skuId:'a'},{skuId:'a'}),{kind:'UNIQUE',match:{skuId:'a'}});
  assert.deepEqual(exactScannerMatch(null,null),{kind:'NONE'});
});
test('unit ratios reduce exactly and reject zero or overflow', () => {
  assert.deepEqual(unitRatio('24','2'),{numerator:'12',denominator:'1'});
  assert.throws(()=>unitRatio('12','0'),errorField('denominator'));
  assert.throws(()=>unitRatio('9223372036854775808','1'),errorField('numerator'));
});
test('base conversion uses exact decimal and rational arithmetic', () => {
  assert.equal(baseQuantity('2','12','1',false),'24');
  assert.equal(baseQuantity('0.000003','1','3',false),'0.000001');
  assert.equal(baseQuantity('1.25','2','1',false),'2.5');
  assert.equal(baseQuantity('0','1','1',false),'0');
});
test('nonrepresentable precision, overflow and invalid inputs fail without rounding', () => {
  assert.throws(()=>baseQuantity('1','1','3',false),errorField('quantity'));
  assert.throws(()=>baseQuantity('999999999999.999999','2','1',false),errorField('quantity'));
  assert.throws(()=>baseQuantity('1.0000001','1','1',false),errorField('quantity'));
  assert.throws(()=>baseQuantity('1e2','1','1',false),errorField('quantity'));
  assert.throws(()=>baseQuantity(0.1,'1','1',false),errorField('quantity'));
});
test('serialized base quantities must be whole', () => {
  assert.equal(baseQuantity('1','12','1',true),'12');
  assert.throws(()=>baseQuantity('1','1','2',true),errorField('quantity'));
});
test('variant key size is bounded in UTF-8 bytes before database indexing', () => {
  assert.throws(() => variantAttributes({Color:'😀'.repeat(600)}), errorField('attributes'));
  assert.equal(variantAttributes({Color:'Blue'}).attributeKey,'{"Color":"Blue"}');
});
