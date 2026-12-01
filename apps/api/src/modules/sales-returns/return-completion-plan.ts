import {matchesFinancialReturn,prepareReturnPostingLines} from './return-financial-review.ts';
import type {ReturnReviewSource,ReturnFinancialHistory,VerifiedReturnAuthority,ReviewActor} from './return-financial-review.ts';
import {parseReturnMoney,ReturnMoneyError} from './return-money-allocation.ts';
import type {validateReturnSelection} from './return-eligibility.ts';
export class ReturnCompletionError extends Error{
 readonly code:'ACCESS_DENIED'|'STALE_REVIEW'|'VALIDATION';
 constructor(code:ReturnCompletionError['code'],message:string){super(message);this.code=code;}
}
const deny=():never=>{throw new ReturnCompletionError('ACCESS_DENIED','You do not have permission for this return or settlement.');};
const invalid=(message:string):never=>{throw new ReturnCompletionError('VALIDATION',message);};
const required=['sales_returns.view','sales_returns.lookup','sales_returns.quote','sales_returns.complete'] as const;
const refund='sales_returns.refund_record',credit='sales_returns.credit_record';
type Settlement={kind:'RECORDED_REFUND'|'INTERNAL_STORE_CREDIT';amountMinor:string;modeLabel?:string;reference?:string};
function label(v:unknown,max:number){if(typeof v!=='string'||!v.trim()||[...v.trim()].length>max||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v))return invalid('Review the recorded refund details.');return v.trim();}
/** Validate separate settlement permissions before any wallet or stock effect.
 * A mode label/reference is a proposed record, never evidence of an actual refund. */
export function prepareSettlement(raw:unknown,actions:readonly string[],maximum:string){
 if(required.some(k=>!actions.includes(k)))return deny();
 if(!Array.isArray(raw)||raw.length>20)return invalid('Review the proposed settlement.');
 const entries:Settlement[]=[],seen=new Set<string>();let refundMinor=0n,creditMinor=0n;
 for(const v of raw){if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['kind','amountMinor','modeLabel','reference'].includes(k)))return invalid('Review the proposed settlement.');
  const x=v as Record<string,unknown>,kind=x.kind;
  if(kind!=='RECORDED_REFUND'&&kind!=='INTERNAL_STORE_CREDIT')return invalid('Choose a supported settlement type.');
  if(kind==='RECORDED_REFUND'?!actions.includes(refund):![credit,'wallet.credit','customers.lookup'].every(k=>actions.includes(k)))return deny();
  let n:bigint;try{n=parseReturnMoney(x.amountMinor);}catch(e){if(e instanceof ReturnMoneyError)return invalid('Enter a valid settlement amount.');throw e;}
  if(n===0n)return invalid('Enter a positive settlement amount.');
  if(kind==='INTERNAL_STORE_CREDIT'){
   if(seen.has(kind)||Object.hasOwn(x,'modeLabel')||Object.hasOwn(x,'reference'))return invalid('Use one internal store-credit allocation per return.');creditMinor=n;
   entries.push({kind,amountMinor:String(n)});
  }else{refundMinor+=n;entries.push({kind,amountMinor:String(n),...(Object.hasOwn(x,'modeLabel')?{modeLabel:label(x.modeLabel,120)}:{}),...(Object.hasOwn(x,'reference')?{reference:label(x.reference,160)}:{})});}
  seen.add(kind);
 }
 if(refundMinor+creditMinor>parseReturnMoney(maximum))return invalid('The refund or store credit exceeds the verified maximum settlement.');
 return {entries,refundMinor:String(refundMinor),creditMinor:String(creditMinor)};
}
/** Server-side preparation only; the caller must hold the exclusive original
 * sale lock and current identity/scope guard. No live posting is authorized by
 * a reviewed token, amount cap or mode label; verified accounting treatment
 * and applicable settlement/document authority are a separate prerequisite. */
export function prepareReturnCompletion(input:{source:ReturnReviewSource;history:ReturnFinancialHistory;selection:ReturnType<typeof validateReturnSelection>;reason:string;policy:VerifiedReturnAuthority;actor:ReviewActor;actions:readonly string[];fingerprint:unknown;now:number;key:Buffer;settlement:unknown}){
 if(required.some(k=>!input.actions.includes(k)))return deny();
 const {source,history,selection,reason,policy,actor}=input;
 const {prepared,rows}=prepareReturnPostingLines(source,history,selection,reason,policy,actor);
 if(!matchesFinancialReturn(input.fingerprint,prepared,input.now,input.key))throw new ReturnCompletionError('STALE_REVIEW','The return review has changed or expired. Review the original items again.');
 const settlement=prepareSettlement(input.settlement,input.actions,prepared.result.maximumSettlementMinor);
 return {rows,totalMinor:prepared.result.returnMinor,documentRoundingMinor:prepared.result.documentRoundingMinor??'0',...settlement};
}
