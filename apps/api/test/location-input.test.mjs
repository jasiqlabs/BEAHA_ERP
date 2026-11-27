import test from 'node:test';
import assert from 'node:assert/strict';
import {parseLocationCreate,parseLocationPatch,parseRegistrationInput,LocationInputError} from '../src/modules/locations/location-input.ts';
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
