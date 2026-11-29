import test from 'node:test';
import assert from 'node:assert/strict';
import {downloadSaleDocument} from '../src/modules/sales/sales-document-download.ts';
const sale='10000000-0000-4000-8000-000000000001',receipt='10000000-0000-4000-8000-000000000002';
const pdf=()=>new Response('%PDF-1.4\nsynthetic',{headers:{'Content-Type':'application/pdf'}});
function browser(t){
 const downloads=[],removed=[];
 t.mock.method(URL,'createObjectURL',()=> 'blob:synthetic');
 t.mock.method(URL,'revokeObjectURL',()=>{});
 const original=globalThis.document;
 globalThis.document={body:{append(){}},createElement(){return {href:'',download:'',click(){downloads.push(this.download);},remove(){removed.push(true);}};}};
 t.after(()=>{if(original===undefined)delete globalThis.document;else globalThis.document=original;});
 return {downloads,removed};
}
test('authorized document uses same-origin PDF route and downloads once',async t=>{
 const b=browser(t);t.mock.method(globalThis,'fetch',async(path,init)=>{assert.equal(path,`/api/v1/sales/${sale}/receipts/${receipt}.pdf`);assert.equal(init.credentials,'same-origin');assert.equal(init.cache,'no-store');assert.equal(init.redirect,'error');return pdf();});
 await downloadSaleDocument(sale,receipt,new AbortController().signal);assert.deepEqual(b.downloads,['receipt.pdf']);assert.equal(b.removed.length,1);
});
test('already cancelled request never calls fetch or downloads',async t=>{
 const b=browser(t),c=new AbortController();c.abort();const f=t.mock.method(globalThis,'fetch',async()=>pdf());await assert.rejects(downloadSaleDocument(sale,undefined,c.signal));assert.equal(f.mock.callCount(),0);assert.deepEqual(b.downloads,[]);
});
test('scope change before response prevents a late download',async t=>{
 const b=browser(t),c=new AbortController();let resolve;t.mock.method(globalThis,'fetch',()=>new Promise(r=>{resolve=r;}));const pending=downloadSaleDocument(sale,undefined,c.signal);c.abort();resolve(pdf());await assert.rejects(pending);assert.deepEqual(b.downloads,[]);
});
test('scope change during body read cancels the stream and prevents download',async t=>{
 const b=browser(t),c=new AbortController();let cancelled=0,started;const begun=new Promise(r=>{started=r;});const stream=new ReadableStream({pull(){started();return new Promise(()=>{});},cancel(){cancelled++;}});
 t.mock.method(globalThis,'fetch',async()=>new Response(stream,{headers:{'Content-Type':'application/pdf'}}));const pending=downloadSaleDocument(sale,undefined,c.signal);await begun;await new Promise(r=>setImmediate(r));c.abort();await assert.rejects(pending);assert.equal(cancelled,1);assert.deepEqual(b.downloads,[]);
});
test('scope change while checking PDF signature prevents click',async t=>{
 const b=browser(t),c=new AbortController(),original=Blob.prototype.text;t.mock.method(Blob.prototype,'text',async function(){const result=await original.call(this);c.abort();return result;});t.mock.method(globalThis,'fetch',async()=>pdf());await assert.rejects(downloadSaleDocument(sale,undefined,c.signal));assert.deepEqual(b.downloads,[]);
});
test('denied, malformed and invalid document routes never download',async t=>{
 const b=browser(t);let result=new Response('Denied',{status:403});const f=t.mock.method(globalThis,'fetch',async()=>result);const signal=new AbortController().signal;await assert.rejects(downloadSaleDocument(sale,undefined,signal),e=>e.status===403);result=new Response('not a pdf',{headers:{'Content-Type':'application/pdf'}});await assert.rejects(downloadSaleDocument(sale,undefined,signal),e=>e.details.code==='INVALID_RESPONSE');await assert.rejects(downloadSaleDocument('../private',undefined,signal),e=>e.status===404);assert.equal(f.mock.callCount(),2);assert.deepEqual(b.downloads,[]);
});
