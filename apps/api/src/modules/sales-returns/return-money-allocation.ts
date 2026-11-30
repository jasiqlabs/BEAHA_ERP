/** BE16 exact arithmetic candidate. The caller must supply a separately verified
 * applicable return policy. The supported half-up vector is approved for synthetic
 * QA only; this module is not an approval source, tax engine or posting authority. */
export type AllocationRule='CUMULATIVE_HALF_UP';
export type ReturnMoney={taxableMinor:string;preTaxDiscountMinor:string;postTaxDiscountMinor:string;cgstMinor:string;sgstMinor:string;igstMinor:string};
export type SourceMoney=ReturnMoney&{baseQty:string;classification:'GST'|'LAWFUL_NON_GST';basis:'INCLUSIVE'|'EXCLUSIVE';grossMinor:string;discountMinor:string;linePayableMinor:string};
export type AllocatedMoney=ReturnMoney&{baseQty:string;grossMinor:string;discountMinor:string;linePayableMinor:string};
export class ReturnMoneyError extends Error{}
const MAX=9223372036854775807n,SCALE=1000000n;
const KEYS=['taxableMinor','preTaxDiscountMinor','postTaxDiscountMinor','cgstMinor','sgstMinor','igstMinor'] as const;
type Values=Record<(typeof KEYS)[number],bigint>;
const reject=(message:string):never=>{throw new ReturnMoneyError(message);};
function money(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)return reject('Review the recorded original and returned amounts.');return BigInt(v);}
function bounded(v:bigint){if(v<0n||v>MAX)return reject('The return amount is outside the supported range.');return v;}
function quantity(v:unknown,positive=false){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(v))return reject('Review the return quantities.');const [w='0',f='']=v.split('.'),n=BigInt(w)*SCALE+BigInt(f.padEnd(6,'0'));if(positive&&!n)return reject('Enter a positive return quantity.');return n;}
function quantityText(n:bigint){const f=String(n%SCALE).padStart(6,'0').replace(/0+$/,'');return String(n/SCALE)+(f?'.'+f:'');}
function values(m:ReturnMoney):Values{return Object.fromEntries(KEYS.map(k=>[k,money(m[k])])) as Values;}
function derive(v:Values,basis:SourceMoney['basis'],classification:SourceMoney['classification']){
 const tax=bounded(v.cgstMinor+v.sgstMinor+v.igstMinor),discount=bounded(v.preTaxDiscountMinor+v.postTaxDiscountMinor);
 if(classification==='LAWFUL_NON_GST'&&tax!==0n||v.igstMinor>0n&&(v.cgstMinor>0n||v.sgstMinor>0n))return reject('The recorded tax components do not reconcile.');
 const payable=bounded(v.taxableMinor+tax-v.postTaxDiscountMinor);
 const gross=bounded(basis==='INCLUSIVE'?payable+discount:v.taxableMinor+v.preTaxDiscountMinor);
 if(discount>gross)return reject('The recorded discount does not reconcile.');
 return {grossMinor:gross,discountMinor:discount,linePayableMinor:payable};
}
function cumulative(total:Values,q:bigint,original:bigint):Values{
 return Object.fromEntries(KEYS.map(k=>[k,(2n*total[k]*q+original)/(2n*original)])) as Values;
}
/** Increment = cumulative entitlement after selection minus actual prior allocation.
 * Validate both historical and new derived totals; never independently round the
 * payable or gross. Refuse incompatible history or negative incremental components. */
export function allocateReturnLine(source:SourceMoney,previous:AllocatedMoney,requestedBaseQty:string,rule:AllocationRule):AllocatedMoney{
 if(rule!=='CUMULATIVE_HALF_UP'||!['GST','LAWFUL_NON_GST'].includes(source.classification)||!['INCLUSIVE','EXCLUSIVE'].includes(source.basis))return reject('Verified return allocation rules are required.');
 const originalQty=quantity(source.baseQty,true),priorQty=quantity(previous.baseQty),requested=quantity(requestedBaseQty,true),afterQty=priorQty+requested;
 if(afterQty>originalQty)return reject('The return exceeds the original quantity.');
 const original=values(source),prior=values(previous),originalDerived=derive(original,source.basis,source.classification),priorDerived=derive(prior,source.basis,source.classification);
 for(const k of ['grossMinor','discountMinor','linePayableMinor'] as const)if(money(source[k])!==originalDerived[k]||money(previous[k])!==priorDerived[k])return reject('The recorded original or prior return totals do not reconcile.');
 const before=cumulative(original,priorQty,originalQty),after=cumulative(original,afterQty,originalQty);
 if(KEYS.some(k=>prior[k]!==before[k]))return reject('Previous returns require review under the verified allocation rule.');
 const delta=Object.fromEntries(KEYS.map(k=>[k,bounded(after[k]-prior[k])])) as Values;
 const nextDerived=derive(after,source.basis,source.classification),increment=derive(delta,source.basis,source.classification);
 for(const k of ['grossMinor','discountMinor','linePayableMinor'] as const)if(priorDerived[k]+increment[k]!==nextDerived[k]||nextDerived[k]>originalDerived[k])return reject('The incremental return totals do not reconcile.');
 return {baseQty:quantityText(requested),...Object.fromEntries(KEYS.map(k=>[k,String(delta[k])])) as ReturnMoney,grossMinor:String(increment.grossMinor),discountMinor:String(increment.discountMinor),linePayableMinor:String(increment.linePayableMinor)};
}
/** Document round-off is a separate verified rule. This candidate only accepts
 * zero original adjustment and reconciled line totals, never allocates round-off. */
export function unroundedReturnDocument(originalLinePayable:readonly string[],originalPayable:string,originalRounding:string,previousReturnTotals:readonly string[],newLineTotals:readonly string[]){
 if(originalRounding!=='0'||!originalLinePayable.length||!newLineTotals.length)return reject('Verified document rounding rules are required.');
 const sum=(v:readonly string[])=>bounded(v.reduce((a,x)=>a+money(x),0n));
 const original=sum(originalLinePayable),prior=sum(previousReturnTotals),next=sum(newLineTotals);
 if(original!==money(originalPayable)||prior+next>original)return reject('The return total exceeds the original invoice or its amounts do not reconcile.');return String(next);
}
/** Pure conservation guard only: eligibleReceivedMinor must be established by
 * a verified payment/return policy, never inferred from invoice payable or a DO. */
export function validateReturnSettlement(input:{returnMinor:string;eligibleReceivedMinor:string;previousSettledMinor:string;refundMinor:string;creditMinor:string}){
 const value=money(input.returnMinor),eligible=money(input.eligibleReceivedMinor),prior=money(input.previousSettledMinor),refund=money(input.refundMinor),credit=money(input.creditMinor);
 if(prior>eligible||refund+credit>value||refund+credit>eligible-prior)return reject('The refund or store credit exceeds the verified eligible received amount.');
 return {refundMinor:String(refund),creditMinor:String(credit),settledMinor:String(refund+credit)};
}

// Shared exact parsers for the owner review assembly; no new rounding rule.
export {money as parseReturnMoney,quantity as parseReturnQuantity,quantityText as formatReturnQuantity};

export type ReturnDocumentRule='ZERO_ORIGINAL_ROUNDING'|'CUMULATIVE_SIGNED_ROUNDING';
/** Allocate only the already recorded signed document adjustment. Historical
 * document totals must agree with the cumulative entitlement at every review. */
export function allocateReturnDocument(input:{originalLinePayable:readonly string[];originalPayable:string;originalRounding:string;previousLinePayable:readonly string[];previousDocumentTotal:string;newLinePayable:readonly string[];rule:ReturnDocumentRule}){
 const {originalLinePayable,originalPayable,originalRounding,previousLinePayable,previousDocumentTotal,newLinePayable,rule}=input;
 if(!originalLinePayable.length||!newLinePayable.length||!/^(0|-?[1-9][0-9]{0,18})$/.test(originalRounding))return reject('Verified document rounding rules are required.');
 const adjustment=BigInt(originalRounding),absolute=adjustment<0n?-adjustment:adjustment;
 if(absolute>MAX||rule!==(adjustment===0n?'ZERO_ORIGINAL_ROUNDING':'CUMULATIVE_SIGNED_ROUNDING'))return reject('Verified document rounding rules are required.');
 const sum=(v:readonly string[])=>bounded(v.reduce((a,x)=>a+money(x),0n));
 const original=sum(originalLinePayable),prior=sum(previousLinePayable),next=sum(newLinePayable),after=prior+next,originalTotal=money(originalPayable),priorTotal=money(previousDocumentTotal);
 if(after>original||bounded(original+adjustment)!==originalTotal||original===0n&&adjustment!==0n)return reject('The return total exceeds the original invoice or its amounts do not reconcile.');
 const entitlement=(q:bigint)=>original===0n?0n:(adjustment<0n?-1n:1n)*((2n*absolute*q+original)/(2n*original));
 const previousAdjustment=entitlement(prior),nextAdjustment=entitlement(after)-previousAdjustment;
 if(bounded(prior+previousAdjustment)!==priorTotal)return reject('Previous document round-off amounts require review.');
 const returnMinor=bounded(next+nextAdjustment),cumulativeTotal=bounded(priorTotal+returnMinor);
 if(cumulativeTotal>originalTotal||after===original&&cumulativeTotal!==originalTotal)return reject('The return total exceeds the original invoice or its amounts do not reconcile.');
 return {returnMinor:String(returnMinor),documentRoundingMinor:String(nextAdjustment)};
}
