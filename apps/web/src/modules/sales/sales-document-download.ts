import {RequestFault} from '../../shared/api.ts';
const unavailable=()=>new RequestFault(0,{code:'INVALID_RESPONSE',message:'The document could not be confirmed. Try again.'});
const network=()=>new RequestFault(0,{code:'NETWORK',message:'The document could not be downloaded. Try again.'});
/** Only current sales document paths; abort on page, record, actor or scope changes. */
export async function downloadSaleDocument(id:string,receiptId:string|undefined,lifecycle:AbortSignal){
 const valid=(v:string)=>/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
 if(!valid(id)||receiptId!==undefined&&!valid(receiptId))throw new RequestFault(404,{code:'NOT_FOUND',message:'The recorded document is unavailable.'});
 const path='/api/v1/sales/'+id+(receiptId===undefined?'/invoice.pdf':'/receipts/'+receiptId+'.pdf');
 return downloadRecordedPdf(path,receiptId===undefined?'invoice.pdf':'receipt.pdf',lifecycle);
}
export async function downloadEstimateDocument(id:string,lifecycle:AbortSignal){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))throw new RequestFault(404,{code:'NOT_FOUND',message:'The estimate is unavailable.'});
 return downloadRecordedPdf('/api/v1/estimates/'+id+'/pdf','estimate.pdf',lifecycle);
}
async function downloadRecordedPdf(path:string,filename:string,lifecycle:AbortSignal){
 const signal=AbortSignal.any([lifecycle,AbortSignal.timeout(60000)]);
 signal.throwIfAborted();
 let response:Response;
 try{response=await fetch(path,{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'application/pdf'},signal});signal.throwIfAborted();}catch{throw network();}
 if(!response.ok)throw new RequestFault(response.status,{code:'DOCUMENT_UNAVAILABLE',message:response.status===409?'The recorded document does not have a supported verified print format. Contact your administrator.':'The recorded document is unavailable. Try again.'});
 if(response.headers.get('Content-Type')!=='application/pdf'||!response.body)throw unavailable();
 const max=32*1024*1024,reader=response.body.getReader(),chunks:ArrayBuffer[]=[];let n=0,finished=false;
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener('abort',cancel,{once:true});
 try{
  signal.throwIfAborted();
  for(;;){const part=await reader.read();signal.throwIfAborted();if(part.done){finished=true;break;}n+=part.value.byteLength;if(n>max)throw unavailable();chunks.push(Uint8Array.from(part.value).buffer);}
 }catch(e){if(e instanceof RequestFault)throw e;throw network();}
 finally{signal.removeEventListener('abort',cancel);if(!finished)cancel();reader.releaseLock();}
 const blob=new Blob(chunks,{type:'application/pdf'});
 if(n<8||await blob.slice(0,5).text()!=='%PDF-')throw unavailable();
 // No await between the final lifecycle check and the browser download.
 signal.throwIfAborted();
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 try{a.href=url;a.download=filename;document.body.append(a);a.click();}
 finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
