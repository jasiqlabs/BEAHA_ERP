import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import type {originalPurchaseEligibility} from '../purchases/public.ts';
import type {validatePurchaseReturnSelection} from './purchase-return-eligibility.ts';
export type PurchaseSource=Awaited<ReturnType<typeof originalPurchaseEligibility>>;
export type Selection=ReturnType<typeof validatePurchaseReturnSelection>;
export type Component={label:string;amountMinor:string};
export type Amounts={baseQty:string;grossMinor:string;discountMinor:string;taxableMinor:string;taxMinor:string;payableMinor:string;components:Component[]};
export type PriorAmounts=Amounts&{sourceLineId:string};
export type History={lines:PriorAmounts[];totalMinor:string;settledMinor:string};
export type Basis='INCLUSIVE'|'EXCLUSIVE';
export type Authority={purchaseRef:string;locationId:string;policyRevision:string;verificationRef:string;eligibleReceivedMinor:string;allocationRule:'CUMULATIVE_HALF_UP';basisByLine:Record<string,Basis>};
export type Settlement={kind:'SUPPLIER_REFUND'|'SUPPLIER_CREDIT';amountMinor:string;modeLabel?:string;reference?:string};
export class PurchaseReturnMoneyError extends Error{}
export class PurchaseReturnPermissionError extends Error{}
const MAX=9223372036854775807n,SCALE=1000000n,TTL=300000;
const fail=(message='The verified supplier return policy or recorded amounts could not be confirmed.'):never=>{throw new PurchaseReturnMoneyError(message);};
const hex=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
export function minor(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)return fail();return BigInt(v);}
function bounded(n:bigint){if(n<0n||n>MAX)return fail('The return amount is outside the supported range.');return n;}
export function scaled(v:unknown,positive=false){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return fail('Review the original and selected quantities.');const [w='0',f='']=v.split('.'),n=BigInt(w)*SCALE+BigInt(f.padEnd(6,'0'));if(positive&&!n)return fail('Select a positive quantity.');return n;}
function qty(n:bigint){const f=String(n%SCALE).padStart(6,'0').replace(/0+$/,'');return String(n/SCALE)+(f?'.'+f:'');}
function sum(values:readonly bigint[]){return bounded(values.reduce((n,v)=>n+v,0n));}
function label(v:unknown,max:number){if(typeof v!=='string'||!v.trim()||[...v.trim()].length>max||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v))return fail('Review the supplier settlement or original tax labels.');return v.trim();}
function components(raw:readonly Component[]){if(!Array.isArray(raw)||raw.length>16)return fail();return raw.map(c=>{label(c?.label,80);return {label:c.label,amountMinor:minor(c?.amountMinor)};});}
function derive(base:bigint,discount:bigint,taxParts:readonly bigint[],basis:Basis){const tax=sum(taxParts),payable=bounded(base+tax),gross=bounded((basis==='INCLUSIVE'?payable:base)+discount);return {grossMinor:String(gross),discountMinor:String(discount),taxableMinor:String(base),taxMinor:String(tax),payableMinor:String(payable)};}
function original(l:PurchaseSource['lines'][number],basis:Basis):Amounts{
 const f=l.financial;if(!f||basis!=='INCLUSIVE'&&basis!=='EXCLUSIVE'||f.classification!=='GST'&&f.classification!=='LAWFUL_NON_GST')return fail();
 const cs=components(f.components),m=derive(minor(f.taxableMinor),minor(f.discountMinor),cs.map(c=>c.amountMinor),basis);
 if(m.taxMinor!==f.taxMinor||m.payableMinor!==f.payableMinor||f.classification==='LAWFUL_NON_GST'&&m.taxMinor!=='0')return fail();
 // Source price basis is not inferred from current catalog. The protected
 // authority must establish which recorded gross reconciles with the original
 // entered unit price; unsupported/ambiguous verified variants fail closed.
 const expectedGross=(2n*minor(f.unitCostMinor)*scaled(l.enteredQty,true)+SCALE)/(2n*SCALE);
 if(expectedGross!==minor(m.grossMinor))return fail('The original purchase price basis requires verified review.');
 return {baseQty:qty(scaled(l.baseQty,true)),...m,components:cs.map(c=>({label:c.label,amountMinor:String(c.amountMinor)}))};
}
const fields=['grossMinor','discountMinor','taxableMinor','taxMinor','payableMinor'] as const;
function equal(a:Amounts,b:Amounts){return scaled(a.baseQty)===scaled(b.baseQty)&&fields.every(k=>minor(a[k])===minor(b[k]))&&a.components.length===b.components.length&&a.components.every((c,i)=>c.label===b.components[i]?.label&&minor(c.amountMinor)===minor(b.components[i]?.amountMinor));}
/** The half-up rule is a supported technical variant; no default legal policy. */
export function cumulativePurchaseAmounts(source:Amounts,q:string,basis:Basis):Amounts{
 const n=scaled(q),total=scaled(source.baseQty,true);if(n>total||basis!=='INCLUSIVE'&&basis!=='EXCLUSIVE')return fail('The return exceeds the original quantity.');
 const cs=components(source.components),round=(v:bigint)=>(2n*v*n+total)/(2n*total);
 const originalDerived=derive(minor(source.taxableMinor),minor(source.discountMinor),cs.map(c=>c.amountMinor),basis);
 if(fields.some(k=>originalDerived[k]!==source[k]))return fail();
 const parts=cs.map(c=>round(c.amountMinor)),m=derive(round(minor(source.taxableMinor)),round(minor(source.discountMinor)),parts,basis);
 return {baseQty:qty(n),...m,components:cs.map((c,i)=>({label:c.label,amountMinor:String(parts[i])}))};
}
function delta(before:Amounts,after:Amounts,basis:Basis):Amounts{
 const parts=after.components.map((c,i)=>bounded(minor(c.amountMinor)-minor(before.components[i]?.amountMinor)));
 const m=derive(bounded(minor(after.taxableMinor)-minor(before.taxableMinor)),bounded(minor(after.discountMinor)-minor(before.discountMinor)),parts,basis);
 if(fields.some(k=>minor(before[k])+minor(m[k])!==minor(after[k])))return fail();
 return {baseQty:qty(scaled(after.baseQty)-scaled(before.baseQty)),...m,components:after.components.map((c,i)=>({label:c.label,amountMinor:String(parts[i])}))};
}
export function purchaseSourceDigest(s:PurchaseSource){
 return createHash('sha256').update(JSON.stringify(['BE17_PURCHASE_SOURCE_V1',s.purchaseRef,s.locationId,s.supplierId,s.invoiceDate,s.payableMinor,s.paidMinor,s.lines.map(l=>[l.sourceLineId,l.skuId,l.enteredQty,l.baseQty,l.financial])])).digest('hex');
}
export function settlementEntries(raw:unknown,actions:readonly string[],cap:string):Settlement[]{
 if(!Array.isArray(raw)||raw.length>20)return fail('Review the supplier settlement.');
 const entries=raw.map((v:unknown):Settlement=>{
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['kind','amountMinor','modeLabel','reference'].includes(k)))return fail('Review the supplier settlement.');
  const x=v as Record<string,unknown>,kind=x.kind;
  if(kind!=='SUPPLIER_REFUND'&&kind!=='SUPPLIER_CREDIT')return fail('Choose a valid supplier refund or credit.');
  if(!actions.includes(kind==='SUPPLIER_REFUND'?'purchase_returns.refund_record':'purchase_returns.credit_record'))throw new PurchaseReturnPermissionError('Permission is required to record the supplier settlement.');
  const n=minor(x.amountMinor);if(!n)return fail('Enter a positive supplier settlement amount.');
  return {kind,amountMinor:String(n),...(x.modeLabel!==undefined?{modeLabel:label(x.modeLabel,120)}:{}),...(x.reference!==undefined?{reference:label(x.reference,160)}:{})};
 });
 if(sum(entries.map(e=>minor(e.amountMinor)))>minor(cap))return fail('The supplier refund and credit exceed the verified eligible amount.');
 return entries;
}
type Actor={actorId:string;roleId:string;policyVersion:string};
export function preparePurchaseReturn(s:PurchaseSource,h:History,selection:Selection,reason:string,p:Authority,actor:Actor,entries:readonly Settlement[]){
 if(p.purchaseRef!==s.purchaseRef||p.locationId!==s.locationId||!hex(p.policyRevision)||!hex(p.verificationRef)||p.allocationRule!=='CUMULATIVE_HALF_UP'||!actor.actorId||!actor.roleId||!actor.policyVersion||!reason.trim()||!selection.length||!s.lines.length||s.lines.length>100||!p.basisByLine||Object.keys(p.basisByLine).length!==s.lines.length)return fail();
 const paid=minor(s.paidMinor),payable=minor(s.payableMinor),eligible=minor(p.eligibleReceivedMinor),settled=minor(h.settledMinor),priorTotal=minor(h.totalMinor);if(eligible>paid||paid>payable||settled>eligible||settled>priorTotal)return fail();
 const sources=new Map(s.lines.map(l=>[l.sourceLineId,l])),prior=new Map(h.lines.map(l=>[l.sourceLineId,l])),requested=new Map(selection.map(l=>[l.sourceLineId,l]));
 if(sources.size!==s.lines.length||prior.size!==h.lines.length||requested.size!==selection.length||[...prior.keys(),...requested.keys()].some(k=>!sources.has(k)))return fail();
 let originalTotal=0n,historyTotal=0n;
 const rows:{sourceLineId:string;unitRef:string|null;amounts:Amounts}[]=[],allocations:{sourceLineId:string;amounts:Amounts}[]=[];
 for(const l of s.lines){
  const basis=p.basisByLine[l.sourceLineId],o=original(l,basis),recorded=prior.get(l.sourceLineId),before=cumulativePurchaseAmounts(o,recorded?.baseQty??'0',basis);
  if(recorded&&!equal(recorded,before))return fail('Previous purchase returns require review under the verified allocation rule.');
  originalTotal+=minor(o.payableMinor);historyTotal+=minor(before.payableMinor);
  const req=requested.get(l.sourceLineId);if(!req)continue;
  const n=scaled(req.baseQty,true),end=cumulativePurchaseAmounts(o,qty(scaled(before.baseQty)+n),basis);
  allocations.push({sourceLineId:l.sourceLineId,amounts:delta(before,end,basis)});
  if(l.serialized?n!==BigInt(req.unitRefs.length)*SCALE:req.unitRefs.length!==0)return fail();
  let running=before;for(const unitRef of l.serialized?[...req.unitRefs].sort():[null]){
   if(rows.length>=600)return fail('Select fewer purchase return items.');
   const next=cumulativePurchaseAmounts(o,qty(scaled(running.baseQty)+(unitRef===null?n:SCALE)),basis);
   rows.push({sourceLineId:l.sourceLineId,unitRef,amounts:delta(running,next,basis)});running=next;
  }
  if(!equal(running,end))return fail();
 }
 const value=sum(allocations.map(a=>minor(a.amounts.payableMinor)));
 if(originalTotal!==payable||historyTotal!==priorTotal||priorTotal+value>payable||sum(rows.map(a=>minor(a.amounts.payableMinor)))!==value)return fail();
 const remaining=eligible-settled,maximumSettlementMinor=String(remaining<value?remaining:value);
 const refund=sum(entries.filter(e=>e.kind==='SUPPLIER_REFUND').map(e=>minor(e.amountMinor))),credit=sum(entries.filter(e=>e.kind==='SUPPLIER_CREDIT').map(e=>minor(e.amountMinor)));
 if(refund+credit>minor(maximumSettlementMinor))return fail('The supplier refund and credit exceed the verified eligible amount.');
 const result={status:'REVIEWED' as const,invoiceDisplay:s.invoiceDisplay,selection,returnMinor:String(value),maximumSettlementMinor,allocations,refundMinor:String(refund),creditMinor:String(credit),message:'The supplier return has been reviewed. No stock, refund or credit has been recorded.'};
 const context=JSON.stringify(['BE17_RETURN_REVIEW_V1',actor,purchaseSourceDigest(s),h,selection,reason,p,entries,result]);
 return {result,rows,context,entries};
}
type Prepared=ReturnType<typeof preparePurchaseReturn>;
function signature(context:string,expires:number,key:Buffer){if(!Buffer.isBuffer(key)||key.length<32)return fail();return createHmac('sha256',key).update(JSON.stringify([context,expires])).digest();}
export function signPurchaseReturn(p:Prepared,now:number,key:Buffer){if(!Number.isSafeInteger(now)||now<0||now>8640000000000000-TTL)return fail();const expires=now+TTL;return {...p.result,fingerprint:'v1.'+expires+'.'+signature(p.context,expires,key).toString('hex'),expiresAt:new Date(expires).toISOString()};}
export function matchesPurchaseReturn(token:unknown,p:Prepared,now:number,key:Buffer){if(typeof token!=='string'||!Number.isSafeInteger(now)||now<0)return false;const m=/^v1\.([1-9][0-9]{0,15})\.([0-9a-f]{64})$/.exec(token);if(!m)return false;const expires=Number(m[1]);if(!Number.isSafeInteger(expires)||expires<=now||expires-now>TTL)return false;try{return timingSafeEqual(Buffer.from(m[2]!,'hex'),signature(p.context,expires,key));}catch{return false;}}
