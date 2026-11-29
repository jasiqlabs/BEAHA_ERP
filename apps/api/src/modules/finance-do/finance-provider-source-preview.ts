import {createFinanceProviderSourceReview} from './finance-provider-source-review.ts';
import {previewDraftFinanceDocuments} from './finance-mailbox-documents.ts';
import type {IsolatedPdfDecoder} from './finance-mailbox-documents.ts';
import {decodeFinancePdf} from './finance-pdf-decoder.ts';
import type {DraftReviewSetup} from './finance-lookup.ts';
import {normalizeFinanceDo} from './finance-format.ts';
const unavailable=()=>({status:'LOOKUP_UNAVAILABLE' as const});
type Prepare=ReturnType<typeof createFinanceProviderSourceReview>;
/** Internal candidate path only. The entire operation, including the DB reads
 * and final current-permission check, shares one 15-second wall-clock budget.
 * No matched result is verified or persisted by this function. */
export function createFinanceProviderSourcePreview(prepare:Prepare,decoder:IsolatedPdfDecoder={decode:decodeFinancePdf}){
 return async(req:Parameters<Prepare>[0],target:string,expected:string,requestedDo:unknown,signal?:AbortSignal)=>{
  let ref:string;try{ref=normalizeFinanceDo(requestedDo);}catch{return {status:'UNSUPPORTED_FORMAT' as const};}
  if(signal?.aborted)return unavailable();
  const controller=new AbortController(),abort=()=>controller.abort(),start=performance.now(),timer=setTimeout(abort,15000);
  signal?.addEventListener('abort',abort,{once:true});let stop=()=>{};
  try{
   const cancelled=new Promise<never>((_,reject)=>{stop=()=>reject(Error('Cancelled'));controller.signal.addEventListener('abort',stop,{once:true});});
   if(signal?.aborted){abort();return await cancelled;}
   const result=await Promise.race([cancelled,(async()=>{
    const review=await prepare(req,target,expected,controller.signal),{binding,format,layoutRules}=review.configuration;
    if(controller.signal.aborted||review.state!=='DRAFT_REVIEW')return unavailable();
    const setup:DraftReviewSetup={state:'DRAFT_REVIEW',providerId:binding.providerId,revision:binding.configurationRevision,mailboxRef:binding.mailboxRef,sender:binding.sender,format};
    const match=await previewDraftFinanceDocuments(setup,layoutRules,ref,review.reader,decoder,controller.signal);
    if(controller.signal.aborted)return unavailable();
    await review.assertCurrent();return match;
   })()]);
   return controller.signal.aborted||performance.now()-start>=15000?unavailable():result;
  }catch{return unavailable();}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);controller.signal.removeEventListener('abort',stop);controller.abort();}
 };
}
