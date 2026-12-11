import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSummaryFlag,parseDirectorySummary,directorySummary} from '../src/platform/directory-summary.ts';
import {parseDirectoryQuery} from '../src/modules/locations/location-input.ts';

test('summary flag is strict and opt-in; legacy association parser rejects it',()=>{
 assert.equal(parseSummaryFlag(undefined),false);
 assert.equal(parseSummaryFlag('false'),false);
 assert.equal(parseSummaryFlag('true'),true);
 for(const invalid of [true,1,'1','TRUE','',[],null])assert.throws(()=>parseSummaryFlag(invalid),e=>e.status===422&&e.safe.field==='includeSummary');
 assert.equal(parseDirectoryQuery({includeSummary:'true'},'locations',true).includeSummary,true);
 assert.equal(parseDirectoryQuery({includeSummary:'false'},'registrations',true).includeSummary,undefined);
 assert.throws(()=>parseDirectoryQuery({includeSummary:'true'},'locations'));
 assert.throws(()=>parseDirectoryQuery({includeSummary:[]},'locations',true));
});
test('counts require complete, exact, safe nonnegative integers and reconcile',()=>{
 assert.deepEqual(parseDirectorySummary({total:'45',active:'31',inactive:'14'}),{total:45,active:31,inactive:14});
 assert.deepEqual(parseDirectorySummary({total:'0',active:'0',inactive:'0'}),{total:0,active:0,inactive:0});
 for(const row of [null,{}, {total:'3',active:'1',inactive:'1'}, {total:'9007199254740992',active:'9007199254740992',inactive:'0'}, {total:'0',active:null,inactive:0}, {total:'1',active:-1,inactive:2}, {total:'1e0',active:1,inactive:0}])assert.throws(()=>parseDirectorySummary(row),e=>e.status===503&&e.safe.code==='SUMMARY_UNAVAILABLE');
});
test('aggregate clones existing owner query and does not alter the paginated source',async()=>{
 const calls=[],source={clone(){calls.push('clone');return copy;}},copy={
 clearSelect(){calls.push('clearSelect');return this;},
 select(value){calls.push(['select',value]);return this;},
 async first(){calls.push('first');return {total:'29',active:'20',inactive:'9'};}
 };
 const tx={raw(sql,bindings){assert.match(sql,/FILTER/);assert.deepEqual(bindings,['u.active','u.active']);return 'aggregate';}};
 assert.deepEqual(await directorySummary(tx,source,'u'),{total:29,active:20,inactive:9});
 assert.deepEqual(calls,['clone','clearSelect',['select','aggregate'],'first']);
});

test('directory sorting is strictly allowlisted and ascending is backward compatible',async()=>{
 const {parseDirectorySort}=await import('../src/platform/directory-summary.ts');
 assert.equal(parseDirectorySort(undefined),'asc');assert.equal(parseDirectorySort('asc'),'asc');assert.equal(parseDirectorySort('desc'),'desc');
 for(const invalid of ['name','DESC','desc;select 1',[],{},null])assert.throws(()=>parseDirectorySort(invalid));
 assert.deepEqual(parseDirectoryQuery({sort:'asc'},'locations',true),parseDirectoryQuery({},'locations',true));
 assert.equal(parseDirectoryQuery({sort:'desc'},'locations',true).sort,'desc');
 assert.equal(parseDirectoryQuery({sort:'desc'},'registrations',true).sort,'desc');
 assert.throws(()=>parseDirectoryQuery({sort:'desc'},'locations'));assert.throws(()=>parseDirectoryQuery({sort:['asc','desc']},'registrations',true));
});

test('reference directory date range and association filters validate actual inputs',async()=>{
 const {directoryDate}=await import('../src/platform/directory-summary.ts');
 assert.equal(directoryDate(undefined,'createdFrom'),undefined);
 assert.equal(directoryDate('2024-02-29','createdFrom'),'2024-02-29');
 for(const bad of ['2026-02-29','2026-13-01','2026-1-01','0000-01-01','2026-12-32',[]])assert.throws(()=>directoryDate(bad,'createdTo'));
 const id='15c68f16-0b4c-43cb-8f5e-000000000002';
 assert.equal(parseDirectoryQuery({type:'WAREHOUSE',associatedLocationId:id},'locations',true).associatedLocationId,id);
 assert.throws(()=>parseDirectoryQuery({associatedLocationId:id},'registrations',true));
 assert.throws(()=>parseDirectoryQuery({registrationLink:'other'},'locations',true));
 assert.throws(()=>parseDirectoryQuery({stateCode:'ABC'},'registrations',true));
 assert.throws(()=>parseDirectoryQuery({gstStatus:[]},'registrations',true));
});
