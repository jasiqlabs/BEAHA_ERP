import test from 'node:test';
import assert from 'node:assert/strict';
import { CustomerInputError, normalizeCustomerMobile, parseCustomerCreate, parseCustomerLookup, parseCustomerDirectory } from '../src/modules/customers/customer-input.ts';
const branch = '10000000-0000-4000-8000-000000000001';
const key = '10000000-0000-4000-8000-000000000002';
const input = { name: ' Synthetic Customer ', mobile: '60000 00001', locationId: branch, requestKey: key };
const invalid = field => error => error instanceof CustomerInputError && error.field === field;
test('local and +91 formatting resolve to one normalized identity', () => {
  for (const mobile of ['6000000001', '60000 00001', '+91 60000-00001', '+916000000001']) assert.equal(normalizeCustomerMobile(mobile), '+916000000001');
});
test('rejects partial, numeric, foreign, malformed and nonapproved mobile formatting', () => {
  for (const mobile of [6000000001, '', '600000000', '60000000012', '5000000001', '+446000000001', '916000000001', '06000000001', '+91(60000)00001', '60000\t00001', '6000000001\n', '६००००००००१', '6'.repeat(41)]) assert.throws(() => normalizeCustomerMobile(mobile), invalid('mobile'));
});
test('create returns only approved normalized inputs and no fabricated address', () => {
  assert.deepEqual(parseCustomerCreate(input), {name:'Synthetic Customer', mobile:'+916000000001', address:null, locationId:branch, requestKey:key});
  assert.equal(parseCustomerCreate({...input,address:'   '}).address,null);
  assert.equal(parseCustomerCreate({...input,address:null}).address,null);
});
test('supports customer names and addresses in local scripts', () => {
  const result = parseCustomerCreate({...input,name:' परीक्षण ग्राहक ',address:'  प्रथम तल\r\n पुणे  '});
  assert.equal(result.name,'परीक्षण ग्राहक'); assert.equal(result.address,'प्रथम तल\n पुणे');
});
test('rejects blank, invalid or overlong name', () => {
  for (const name of ['', '   ', 5, 'x'.repeat(121), 'Name\nOther','Name\u0000Other','\ud800']) assert.throws(() => parseCustomerCreate({...input,name}),invalid('name'));
  assert.equal(parseCustomerCreate({...input,name:'x'.repeat(120)}).name.length,120);
});
test('rejects invalid or overlong address; preserves valid multiline input', () => {
  for (const address of [5, {}, 'x'.repeat(501), 'Line\u0000Two','\ud800']) assert.throws(() => parseCustomerCreate({...input,address}),invalid('address'));
  assert.equal(parseCustomerCreate({...input,address:'x'.repeat(500)}).address.length,500);
  assert.equal(parseCustomerCreate({...input,address:'Line 1\r\nLine 2'}).address,'Line 1\nLine 2');
});
test('create rejects unrelated data and non-object or inherited body', () => {
  for (const extra of [{walletBalance:100},{role:'admin'},{createdBy:branch},{customerId:branch},{invoiceHistory:[]},{active:true},JSON.parse('{"__proto__":{"x":1}}')]) assert.throws(() => parseCustomerCreate({...input,...extra}),invalid('request'));
  for (const body of [null,[],Object.create(input),{name:'Customer'}]) assert.throws(() => parseCustomerCreate(body),invalid('request'));
});
test('location and operation key are validated separately without authorizing scope', () => {
  assert.throws(() => parseCustomerCreate({...input,locationId:'invalid'}),invalid('locationId'));
  assert.throws(() => parseCustomerCreate({...input,requestKey:'invalid'}),invalid('requestKey'));
  assert.equal(parseCustomerCreate({...input,requestKey:'ABCDEF00-0000-4000-8000-000000000002'}).requestKey,'abcdef00-0000-4000-8000-000000000002');
});
test('lookup requires exact normalized mobile and a single branch selector', () => {
  assert.deepEqual(parseCustomerLookup({mobile:'+91 60000-00001',locationId:branch}),{mobile:'+916000000001',locationId:branch});
  assert.throws(() => parseCustomerLookup({mobile:'60000',locationId:branch}),invalid('mobile'));
  assert.throws(() => parseCustomerLookup({mobile:['6000000001'],locationId:branch}),invalid('mobile'));
  assert.throws(() => parseCustomerLookup({mobile:'6000000001',locationId:[branch]}),invalid('locationId'));
});
test('lookup rejects directory, enumeration and unrelated request fields', () => {
  for (const query of [{mobile:'6000000001'},{mobile:'6000000001',locationId:branch,search:'Customer'},{mobile:'6000000001',locationId:branch,limit:50},{mobile:'6000000001',locationId:branch,includeHistory:true},{mobile:'6000000001',locationId:branch,role:'admin'}]) assert.throws(() => parseCustomerLookup(query),invalid('request'));
});
test('directory input uses bounded pages and optional search only', () => {
  assert.deepEqual(parseCustomerDirectory({locationId:branch}), {locationId:branch,match:{kind:'all'},limit:25,cursor:undefined});
  assert.deepEqual(parseCustomerDirectory({locationId:branch,search:'  Test Customer ',limit:'50',cursor:'abc_123'}),{locationId:branch,match:{kind:'partial',value:'Test Customer'},limit:50,cursor:'abc_123'});
});
test('directory uses exact normalized mobile or partial name and mobile digits', () => {
  assert.deepEqual(parseCustomerDirectory({locationId:branch,search:'+91 60000-00001'}).match,{kind:'exactMobile',value:'+916000000001'});
  assert.deepEqual(parseCustomerDirectory({locationId:branch,search:'7999'}).match,{kind:'partial',value:'7999',mobileDigits:'7999'});
  assert.deepEqual(parseCustomerDirectory({locationId:branch,search:'60000-000'}).match,{kind:'partial',value:'60000-000',mobileDigits:'60000000'});
  assert.deepEqual(parseCustomerDirectory({locationId:branch,search:'A%_!'}).match,{kind:'partial',value:'A%_!'});
});
test('directory rejects oversized or malformed input without coercion', () => {
  for (const search of [null,[],5,'x'.repeat(121),'A\nB','\ud800']) assert.throws(()=>parseCustomerDirectory({locationId:branch,search}),invalid('search'));
  for (const limit of [null,0,25,'0','51','01','2.5','100','1e1','-1']) assert.throws(()=>parseCustomerDirectory({locationId:branch,limit}),invalid('limit'));
  for (const cursor of [null,[],5,'','bad=','x'.repeat(4097)]) assert.throws(()=>parseCustomerDirectory({locationId:branch,cursor}),invalid('cursor'));
});
test('directory rejects unsupported filters and scope arrays', () => {
  for (const extra of [{includeHistory:true},{mobile:'6000000001'},{offset:'1'},{active:true},{warehouseId:branch}]) assert.throws(()=>parseCustomerDirectory({locationId:branch,...extra}),invalid('request'));
  assert.throws(()=>parseCustomerDirectory({locationId:[branch]}),invalid('locationId'));
});

test('edit and correction accept only their own fields and exact positive int64 revision',async()=>{
 const {parseCustomerEdit,parseCustomerCorrection,parseCustomerDetail}=await import('../src/modules/customers/customer-input.ts');
 const locationId='10000000-0000-4000-8000-000000000001',requestKey='10000000-0000-4000-8000-000000000002',base={locationId,requestKey,expectedVersion:'1'};
 assert.deepEqual(parseCustomerEdit({...base,name:' Revised ',address:'  '}),{...base,name:'Revised',address:null});
 assert.deepEqual(parseCustomerCorrection({...base,mobile:'+91 60000-00001'}),{...base,mobile:'+916000000001'});
 for(const version of [0,1,'0','01','-1','9223372036854775808','1.0'])assert.throws(()=>parseCustomerEdit({...base,expectedVersion:version,name:'Test'}));
 for(const extra of [{mobile:'6000000001'},{createdBy:requestKey},{wallet:'0'}])assert.throws(()=>parseCustomerEdit({...base,name:'Test',...extra}));
 assert.throws(()=>parseCustomerEdit(base));assert.throws(()=>parseCustomerCorrection({...base,mobile:'6000000001',name:'Test'}));
 assert.deepEqual(parseCustomerDetail({locationId}),{locationId});assert.throws(()=>parseCustomerDetail({locationId,history:true}));
});

test('directory facets are explicit allowlisted inputs; older queries unchanged',()=>{
 const x=parseCustomerDirectory({locationId:branch,includeSummary:'true',createdPeriod:'this_month',purchaseActivity:'purchased',storeCredit:'positive'});
 assert.deepEqual(x.directory,{includeSummary:true,createdPeriod:'this_month',purchaseActivity:'purchased',storeCredit:'positive'});
 for(const [field,value] of [['includeSummary',true],['includeSummary','false'],['createdPeriod','future'],['purchaseActivity','all'],['storeCredit',['positive']]])assert.throws(()=>parseCustomerDirectory({locationId:branch,[field]:value}),invalid(field));
 assert.equal(parseCustomerDirectory({locationId:branch}).directory,undefined);
});
