import {createHmac,timingSafeEqual} from 'node:crypto';
import {allocateReturnLine,allocateReturnDocument,validateReturnSettlement,ReturnMoneyError,parseReturnMoney as money,parseReturnQuantity as qty,formatReturnQuantity as quantity} from './return-money-allocation.ts';
import type {AllocatedMoney,SourceMoney,ReturnDocumentRule} from './return-money-allocation.ts';
import type {validateReturnSelection} from './return-eligibility.ts';

type Selection=ReturnType<typeof validateReturnSelection>;
export type ReturnReviewSource={saleRef:string;branchId:string;invoiceDisplay:string;classification:SourceMoney['classification'];roundingAdjustmentMinor:string;payableMinor:string;paidMinor:string;expectedFinanceMinor:string;lines:readonly {sourceLineId:string;baseQty:string;priceBasis:SourceMoney['basis'];preDiscountMinor:string;itemDiscountMinor:string;billDiscountMinor:string;postTaxDiscountMinor:string;taxableMinor:string;cgstMinor:string;sgstMinor:string;igstMinor:string;linePayableMinor:string}[]};
export type PriorMoney={sourceLineId:string;baseQty:string;discountMinor:string;postTaxDiscountMinor:string;taxableMinor:string;cgstMinor:string;sgstMinor:string;igstMinor:string;linePayableMinor:string};
export type ReturnFinancialHistory={lines:readonly PriorMoney[];totalMinor:string;settledMinor:string};
/** A trusted server resolver must establish the actual applicable approval and
 * received entitlement. This is a narrow supported technical variant, not a
 * business default, browser input, approval flag or finance-linked policy. */
export type VerifiedReturnAuthority={saleRef:string;branchId:string;policyRevision:string;verificationRef:string;allocationRule:'CUMULATIVE_HALF_UP';documentRule:ReturnDocumentRule;paymentRule:'VERIFIED_ORDINARY_RECEIVED_ENTITLEMENT';eligibleReceivedMinor:string};
export type ReviewActor={actorId:string;roleId:string;policyVersion:string};
const ZERO:AllocatedMoney={baseQty:'0',grossMinor:'0',discountMinor:'0',preTaxDiscountMinor:'0',postTaxDiscountMinor:'0',taxableMinor:'0',cgstMinor:'0',sgstMinor:'0',igstMinor:'0',linePayableMinor:'0'};
const MAX=9223372036854775807n,TTL=300000;
const reject=():never=>{throw new ReturnMoneyError('The verified return policy or recorded financial facts could not be confirmed.');};
const digest=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
function sourceMoney(s:ReturnReviewSource,l:ReturnReviewSource['lines'][number]):SourceMoney{
 const d=money(l.itemDiscountMinor)+money(l.billDiscountMinor),post=money(l.postTaxDiscountMinor);if(post>d||d>MAX)return reject();
 return {classification:s.classification,basis:l.priceBasis,baseQty:l.baseQty,grossMinor:l.preDiscountMinor,discountMinor:String(d),preTaxDiscountMinor:String(d-post),postTaxDiscountMinor:l.postTaxDiscountMinor,taxableMinor:l.taxableMinor,cgstMinor:l.cgstMinor,sgstMinor:l.sgstMinor,igstMinor:l.igstMinor,linePayableMinor:l.linePayableMinor};
}
function priorMoney(p:PriorMoney|undefined,basis:SourceMoney['basis']):AllocatedMoney{
 if(!p)return ZERO;const d=money(p.discountMinor),post=money(p.postTaxDiscountMinor),payable=money(p.linePayableMinor),base=money(p.taxableMinor);if(post>d)return reject();
 return {baseQty:quantity(qty(p.baseQty)),grossMinor:String(basis==='INCLUSIVE'?payable+d:base+d-post),discountMinor:String(d),preTaxDiscountMinor:String(d-post),postTaxDiscountMinor:String(post),taxableMinor:String(base),cgstMinor:String(money(p.cgstMinor)),sgstMinor:String(money(p.sgstMinor)),igstMinor:String(money(p.igstMinor)),linePayableMinor:String(payable)};
}
/** Compose the reviewed financial read from original immutable facts, actual
 * prior allocations and an independently supplied verified authority. No stock,
 * wallet, document or outstanding balance changes; no permission to settle. */
export function prepareFinancialReturn(s:ReturnReviewSource,history:ReturnFinancialHistory,selection:Selection,reason:string,policy:VerifiedReturnAuthority,actor:ReviewActor){
 if(policy.saleRef!==s.saleRef||policy.branchId!==s.branchId||!digest(policy.policyRevision)||!digest(policy.verificationRef)||policy.allocationRule!=='CUMULATIVE_HALF_UP'||policy.paymentRule!=='VERIFIED_ORDINARY_RECEIVED_ENTITLEMENT'||s.expectedFinanceMinor!=='0'||!actor.actorId||!actor.roleId||!actor.policyVersion||!reason.trim()||!selection.length||!s.lines.length||s.lines.length>100)return reject();
 const eligible=money(policy.eligibleReceivedMinor),paid=money(s.paidMinor),payable=money(s.payableMinor),settled=money(history.settledMinor),priorTotal=money(history.totalMinor);if(eligible>paid||paid>payable||settled>eligible||settled>priorTotal)return reject();
 const prior=new Map(history.lines.map(l=>[l.sourceLineId,l])),sourceIds=new Set(s.lines.map(l=>l.sourceLineId));if(prior.size!==history.lines.length||sourceIds.size!==s.lines.length||[...prior.keys()].some(k=>!sourceIds.has(k)))return reject();
 const requested=new Map<string,bigint>();for(const l of selection){if(!sourceIds.has(l.sourceLineId)||qty(l.baseQty)<=0n)return reject();requested.set(l.sourceLineId,(requested.get(l.sourceLineId)??0n)+qty(l.baseQty));}
 const allocations:{sourceLineId:string;amounts:AllocatedMoney}[]=[],priorTotals:string[]=[],originalTotals:string[]=[];
 for(const l of s.lines){const original=sourceMoney(s,l),p=priorMoney(prior.get(l.sourceLineId),original.basis);originalTotals.push(original.linePayableMinor);priorTotals.push(p.linePayableMinor);
  // Validate every source and historical allocation, including unselected lines.
  allocateReturnLine(original,ZERO,original.baseQty,policy.allocationRule);
  if(qty(p.baseQty)>0n){const expected=allocateReturnLine(original,ZERO,p.baseQty,policy.allocationRule);if(Object.keys(ZERO).some(k=>p[k as keyof AllocatedMoney]!==expected[k as keyof AllocatedMoney]))return reject();}
  else if(Object.keys(ZERO).some(k=>p[k as keyof AllocatedMoney]!==ZERO[k as keyof AllocatedMoney]))return reject();
  const q=requested.get(l.sourceLineId);if(q!==undefined)allocations.push({sourceLineId:l.sourceLineId,amounts:allocateReturnLine(original,p,quantity(q),policy.allocationRule)});
 }
 const {returnMinor,documentRoundingMinor}=allocateReturnDocument({originalLinePayable:originalTotals,originalPayable:s.payableMinor,originalRounding:s.roundingAdjustmentMinor,previousLinePayable:priorTotals,previousDocumentTotal:history.totalMinor,newLinePayable:allocations.map(x=>x.amounts.linePayableMinor),rule:policy.documentRule});
 const remaining=eligible-settled,maximumSettlementMinor=String(remaining<money(returnMinor)?remaining:money(returnMinor));validateReturnSettlement({returnMinor,eligibleReceivedMinor:String(eligible),previousSettledMinor:String(settled),refundMinor:maximumSettlementMinor,creditMinor:'0'});
 const result={status:'REVIEWED' as const,invoiceDisplay:s.invoiceDisplay,selection,returnMinor,...(documentRoundingMinor==='0'?{}:{documentRoundingMinor}),maximumSettlementMinor,allocations,message:'The selected return value has been reviewed. No refund, credit or stock change has been recorded.'};
 // Bind exact ordered selection, original/previous financial facts, role, current
 // policy epoch and explicit approval. A token is not completion authority.
 const context=JSON.stringify(['BE16_RETURN_REVIEW_V1',actor,s,history,selection,reason.trim(),policy,result]);return {result,context};
}
function signature(context:string,expires:number,key:Buffer){if(key.length<32)return reject();return createHmac('sha256',key).update(JSON.stringify([context,expires])).digest();}
export function signFinancialReturn(prepared:ReturnType<typeof prepareFinancialReturn>,now:number,key:Buffer){if(!Number.isSafeInteger(now)||now<0||now>8640000000000000-TTL)return reject();const expires=now+TTL;return {...prepared.result,fingerprint:'v1.'+expires+'.'+signature(prepared.context,expires,key).toString('hex'),expiresAt:new Date(expires).toISOString()};}
export function matchesFinancialReturn(fingerprint:unknown,prepared:ReturnType<typeof prepareFinancialReturn>,now:number,key:Buffer){if(typeof fingerprint!=='string'||!Number.isSafeInteger(now)||now<0)return false;const m=/^v1\.([1-9][0-9]{0,15})\.([0-9a-f]{64})$/.exec(fingerprint);if(!m)return false;const expires=Number(m[1]);if(!Number.isSafeInteger(expires)||expires<=now||expires-now>TTL)return false;try{return timingSafeEqual(Buffer.from(m[2]!,'hex'),signature(prepared.context,expires,key));}catch{return false;}}

/** Expand a verified aggregate review into the exact rows that will be retained
 * for each condition and each original serialized physical item. Use the same
 * cumulative allocation over actual prior quantities, not a second pro-rata
 * split of the reviewed increment. No persistence or settlement authority. */
export function prepareReturnPostingLines(s:ReturnReviewSource,history:ReturnFinancialHistory,selection:Selection,reason:string,policy:VerifiedReturnAuthority,actor:ReviewActor){
 const prepared=prepareFinancialReturn(s,history,selection,reason,policy,actor);
 const original=new Map(s.lines.map(l=>[l.sourceLineId,sourceMoney(s,l)]));
 const prior=new Map(history.lines.map(l=>[l.sourceLineId,l]));
 const running=new Map<string,AllocatedMoney>(),totals=new Map<string,AllocatedMoney>();
 const add=(a:AllocatedMoney,b:AllocatedMoney):AllocatedMoney=>({baseQty:quantity(qty(a.baseQty)+qty(b.baseQty)),grossMinor:String(money(a.grossMinor)+money(b.grossMinor)),discountMinor:String(money(a.discountMinor)+money(b.discountMinor)),preTaxDiscountMinor:String(money(a.preTaxDiscountMinor)+money(b.preTaxDiscountMinor)),postTaxDiscountMinor:String(money(a.postTaxDiscountMinor)+money(b.postTaxDiscountMinor)),taxableMinor:String(money(a.taxableMinor)+money(b.taxableMinor)),cgstMinor:String(money(a.cgstMinor)+money(b.cgstMinor)),sgstMinor:String(money(a.sgstMinor)+money(b.sgstMinor)),igstMinor:String(money(a.igstMinor)+money(b.igstMinor)),linePayableMinor:String(money(a.linePayableMinor)+money(b.linePayableMinor))});
 const rows:{sourceLineId:string;unitRef:string|null;condition:Selection[number]['condition'];amounts:AllocatedMoney}[]=[],units=new Set<string>();
 for(const l of selection){const o=original.get(l.sourceLineId);if(!o)return reject();
  if(l.unitRefs.length&&qty(l.baseQty)!==BigInt(l.unitRefs.length)*1000000n)return reject();
  const parts=l.unitRefs.length?[...l.unitRefs].sort():[null];
  for(const unitRef of parts){if(rows.length>=500||unitRef!==null&&units.has(unitRef))return reject();if(unitRef!==null)units.add(unitRef);
   const p=running.get(l.sourceLineId)??priorMoney(prior.get(l.sourceLineId),o.basis),amounts=allocateReturnLine(o,p,unitRef===null?l.baseQty:'1',policy.allocationRule);
   running.set(l.sourceLineId,add(p,amounts));totals.set(l.sourceLineId,add(totals.get(l.sourceLineId)??ZERO,amounts));rows.push({sourceLineId:l.sourceLineId,unitRef,condition:l.condition,amounts});
  }
 }
 for(const a of prepared.result.allocations){const sum=totals.get(a.sourceLineId);if(!sum||Object.keys(ZERO).some(k=>sum[k as keyof AllocatedMoney]!==a.amounts[k as keyof AllocatedMoney]))return reject();}
 return {prepared,rows};
}
