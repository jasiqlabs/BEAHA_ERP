import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLocationCreate,parseLocationPatch,parseRegistrationInput,parseRegistrationLink,parseDirectoryQuery,locationNamePrefix,LocationInputError,parseLocationAssociation,associationPair,requireAssociationChange} from '../src/modules/locations/location-input.ts';
const requestKey='15c68f16-0b4c-43cb-8f5e-000000000001';
const create={type:'BRANCH',name:' Example branch ',requestKey};
const registration={legalName:' Synthetic legal name ',registeredAddress:'Synthetic address',stateCode:'27',active:false,requestKey};
const field=name=>error=>error instanceof LocationInputError && error.field===name;
test('independent branch and warehouse inputs, no automatic linkage',()=>{
 assert.deepEqual(parseLocationCreate(create),{type:'BRANCH',name:'Example branch',address:null,requestKey});
 assert.equal(parseLocationCreate({...create,type:'WAREHOUSE',address:' Street 1 '}).address,'Street 1');
 assert.throws(()=>parseLocationCreate({...create,branchId:requestKey}),field('request'));
 assert.throws(()=>parseLocationCreate({...create,type:'STORE'}),field('type'));
});
test('bounded, trimmed names and addresses; reject malformed inputs',()=>{
 for(const name of ['','  ','x'.repeat(121),'A\u0000B',42])assert.throws(()=>parseLocationCreate({...create,name}),field('name'));
 assert.throws(()=>parseLocationCreate({...create,address:'x'.repeat(501)}),field('address'));
 assert.throws(()=>parseLocationCreate({...create,address:[]}),field('address'));
 assert.equal(parseLocationCreate({...create,address:'  '}).address,null);
});
test('immutable type and explicit patch fields; null clears address',()=>{
 const base={expectedVersion:'1',requestKey};
 assert.deepEqual(parseLocationPatch({...base,address:null}),{...base,address:null});
 assert.deepEqual(parseLocationPatch({...base,name:' New name '}),{...base,name:'New name'});
 for(const x of [{...base},{...base,type:'WAREHOUSE',name:'Name'},{...base,active:false,name:'Name'}])assert.throws(()=>parseLocationPatch(x),field('request'));
});
test('positive int64 versions and v4 operation keys',()=>{
 for(const expectedVersion of ['0','-1','01','9223372036854775808',1])assert.throws(()=>parseLocationPatch({expectedVersion,requestKey,name:'Name'}),field('expectedVersion'));
 assert.equal(parseLocationPatch({expectedVersion:'9223372036854775807',requestKey,name:'Name'}).expectedVersion,'9223372036854775807');
 assert.throws(()=>parseLocationCreate({...create,requestKey:'invalid'}),field('requestKey'));
});
test('registration shape preserves absent GSTIN without inventing a legal identity',()=>{
 assert.deepEqual(parseRegistrationInput(registration,false),{...registration,legalName:'Synthetic legal name',gstin:null});
 assert.equal(parseRegistrationInput({...registration,gstin:null},false).gstin,null);
 assert.throws(()=>parseRegistrationInput({...registration,registeredAddress:' '},false),field('registeredAddress'));
 assert.throws(()=>parseRegistrationInput({...registration,legalName:' '},false),field('legalName'));
 assert.throws(()=>parseRegistrationInput({...registration,registeredAddress:'x'.repeat(501)},false),field('registeredAddress'));
});
test('registration shape rejects invalid state prefix and malformed identifiers',()=>{
 for(const gstin of ['bad','26ABCDEFGHIJKLM','27ABCDEFGHIJKL!'])assert.throws(()=>parseRegistrationInput({...registration,gstin},false),field('gstin'));
 assert.equal(parseRegistrationInput({...registration,gstin:'27abcdefghijklm'},false).gstin,'27ABCDEFGHIJKLM');
 for(const stateCode of ['7','abc',27])assert.throws(()=>parseRegistrationInput({...registration,stateCode},false),field('stateCode'));
});
test('strict registration create/edit version and status shapes; no client authority fields',()=>{
 assert.throws(()=>parseRegistrationInput({...registration,active:'true'},false),field('active'));
 assert.throws(()=>parseRegistrationInput({...registration,validated:true},false),field('request'));
 assert.throws(()=>parseRegistrationInput(registration,true),field('request'));
 assert.equal(parseRegistrationInput({...registration,expectedVersion:'2'},true).expectedVersion,'2');
 assert.throws(()=>parseRegistrationInput({...registration,expectedVersion:'2'},false),field('request'));
});
test('registration linking and explicit unlink have strict version and key fields',()=>{
 const link={registrationId:requestKey,expectedVersion:'2',requestKey};
 assert.deepEqual(parseRegistrationLink(link),link);
 assert.deepEqual(parseRegistrationLink({...link,registrationId:null}),{...link,registrationId:null});
 for(const registrationId of ['',undefined,'invalid',[],42])assert.throws(()=>parseRegistrationLink({...link,registrationId}),field('registrationId'));
 assert.throws(()=>parseRegistrationLink({...link,expectedVersion:'0'}),field('expectedVersion'));
 assert.throws(()=>parseRegistrationLink({...link,validated:true}),field('request'));
});
test('directory query has bounded defaults, separate type filter and explicit status',()=>{
 assert.deepEqual(parseDirectoryQuery({},'locations'),{search:'',status:undefined,limit:25,cursor:undefined});
 assert.deepEqual(parseDirectoryQuery({search:' Name ',type:'WAREHOUSE',status:'inactive',limit:'50',cursor:'abc_123'},'locations'),{search:'Name',status:'inactive',limit:50,cursor:'abc_123',type:'WAREHOUSE'});
 assert.equal(parseDirectoryQuery({search:'x'.repeat(160)},'registrations').search.length,160);
 assert.throws(()=>parseDirectoryQuery({type:'BRANCH'},'registrations'),field('request'));
 assert.throws(()=>parseDirectoryQuery({search:'x'.repeat(121)},'locations'),field('search'));
 assert.throws(()=>parseDirectoryQuery({search:'x'.repeat(161)},'registrations'),field('search'));
});
test('query rejects forged scope, repeated params, oversized pages and malformed cursor',()=>{
 for(const limit of ['0','51','01',1,['25','50']])assert.throws(()=>parseDirectoryQuery({limit},'locations'),field('limit'));
 for(const cursor of ['', 'a b', 'a/b','a'.repeat(4097),['a','b']])assert.throws(()=>parseDirectoryQuery({cursor},'locations'),field('cursor'));
 for(const status of ['true','all',false,['active','inactive']])assert.throws(()=>parseDirectoryQuery({status},'locations'),field('status'));
 assert.throws(()=>parseDirectoryQuery({locationIds:[requestKey]},'locations'),field('request'));
 assert.throws(()=>parseDirectoryQuery({search:['a','b']},'registrations'),field('search'));
});
test('literal prefix escapes wildcards and escape character, without altering ordinary names',()=>{
 assert.equal(locationNamePrefix('A%_!B'),'A!%!_!!B%');
 assert.equal(locationNamePrefix('Main Branch'),'Main Branch%');
 assert.equal(locationNamePrefix(''),'%' );
});

test('BW01 strict link request and two positive int64 endpoint versions',()=>{
 const x={linked:true,expectedVersion:'1',otherExpectedVersion:'2',requestKey};
 assert.deepEqual(parseLocationAssociation(x),x);
 assert.deepEqual(parseLocationAssociation({...x,linked:false}),{...x,linked:false});
 for(const v of ['0','01','9223372036854775808',1,null])assert.throws(()=>parseLocationAssociation({...x,otherExpectedVersion:v}),field('otherExpectedVersion'));
 assert.throws(()=>parseLocationAssociation({...x,linked:'true'}),field('linked'));
 assert.throws(()=>parseLocationAssociation({...x,grant:true}),field('request'));
 assert.throws(()=>parseLocationAssociation({...x,requestKey:'bad'}),field('requestKey'));
});
test('BW01 normalized optional branch/warehouse pair and inactive unlink',()=>{
 const a={id:'A',type:'BRANCH',active:true},w={id:'W',type:'WAREHOUSE',active:true};
 assert.deepEqual(associationPair(a,w,true),{branch_id:'A',warehouse_id:'W'});
 assert.deepEqual(associationPair(w,a,true),{branch_id:'A',warehouse_id:'W'});
 assert.throws(()=>associationPair(a,{...a,id:'B'},true),field('otherLocation'));
 assert.throws(()=>associationPair(a,{...w,id:'A'},true),field('otherLocation'));
 assert.throws(()=>associationPair(a,{...w,active:false},true),field('otherLocation'));
 assert.deepEqual(associationPair(a,{...w,active:false},false),{branch_id:'A',warehouse_id:'W'});
});
test('BW01 duplicate or absent link rejects a new operation without altering pair',()=>{
 assert.doesNotThrow(()=>requireAssociationChange(false,true));
 assert.doesNotThrow(()=>requireAssociationChange(true,false));
 assert.throws(()=>requireAssociationChange(true,true),field('linked'));
 assert.throws(()=>requireAssociationChange(false,false),field('linked'));
});
