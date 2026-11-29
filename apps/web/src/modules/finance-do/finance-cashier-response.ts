/** Cashier-visible DTO only; strict parsing rejects unconfirmed or private data. */
export const cashierActions=['finance.do.lookup','sales.pos.view','sales.pos.quote','sales.pos.payment_record','products.pricing.view','customers.lookup'] as const;
export const sourceFields=[['doNumber','DO number'],['netDisbursement','Net disbursement (source amount)'],['financedAmount','Financed amount (source amount)'],['lenderDownPayment','Lender-stated down payment'],['collectedDownPayment','Source-stated collected down payment'],['totalDownPayment','Total down payment (source amount)'],['deductions','Deductions (source amount)'],['applicationReference','Application reference'],['loanReference','Loan reference'],['validityText','Validity'],['issueDate','Issue date']] as const;
type Field=typeof sourceFields[number][0];
export const lookupFailures=['INVALID_INPUT','LOOKUP_UNAVAILABLE','CONFIG_REQUIRED','LOOKUP_PENDING','NO_MATCH','AMBIGUOUS','UNSUPPORTED_FORMAT','STALE_QUOTE','STALE_REVIEW','EXPIRED','IDENTITY_MISMATCH','CONTEXT_REQUIRED','REQUEST_CONFLICT'] as const;
export type LookupFailure=typeof lookupFailures[number];
export type LookupEvidence={status:'EVIDENCE_RECORDED';evidenceId:string;expiresAt:string;fields:Record<Field,string|null>};
export type LookupResult=LookupEvidence|{status:LookupFailure};
export type Provider={id:string;name:string};
export type ProviderPage={status:'AVAILABLE';items:Provider[];nextCursor:string|null}|{status:'INVALID_INPUT'|'LOOKUP_UNAVAILABLE'};
export class CashierResponseError extends Error{constructor(){super('The finance lookup could not be confirmed.');}}
const bad=():never=>{throw new CashierResponseError();};
const exact=(v:unknown,keys:readonly string[])=>{if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==keys.length||keys.some(k=>!Object.hasOwn(v,k)))return bad();return v as Record<string,unknown>;};
const uuid=(v:unknown)=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v))return bad();return v;};
const text=(v:unknown,max:number)=>{if(typeof v!=='string'||!v.trim()||v.length>max||/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(v))return bad();return v;};
const amount=(v:unknown)=>{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,14})(?:\.[0-9]{1,6})?$/.test(v))return bad();return v;};
export function normalizeDo(v:string){return text(v,256).trim();}
export const isMoney=(key:string)=>sourceFields.slice(1,7).some(([k])=>k===key);
export function parseProviderPage(v:unknown,after:string|null):ProviderPage{
 if(!v||typeof v!=='object'||!('status'in v))return bad();if(v.status==='INVALID_INPUT'||v.status==='LOOKUP_UNAVAILABLE'){exact(v,['status']);return {status:v.status};}
 const x=exact(v,['status','items','nextCursor']);if(x.status!=='AVAILABLE'||!Array.isArray(x.items)||x.items.length>50)return bad();
 const items=x.items.map(item=>{const a=exact(item,['id','name']);return {id:uuid(a.id),name:text(a.name,100)};});const nextCursor=x.nextCursor===null?null:uuid(x.nextCursor);
 if(items.some((a,i)=>i>0&&items[i-1]!.id>=a.id||after!==null&&a.id<=after)||nextCursor!==null&&(after!==null&&nextCursor<=after||items.some(a=>a.id>nextCursor)))return bad();
 return {status:'AVAILABLE',items,nextCursor};
}
export function parseLookup(v:unknown,requestedDo:string,quoteExpiresAt:string,now=Date.now()):LookupResult{
 if(!v||typeof v!=='object'||!('status'in v))return bad();
 if(v.status!=='EVIDENCE_RECORDED'){const status=lookupFailures.find(k=>k===v.status);if(!status)return bad();exact(v,['status']);return {status};}
 const x=exact(v,['status','evidenceId','expiresAt','fields']),raw=exact(x.fields,sourceFields.map(([k])=>k)),fields={} as Record<Field,string|null>;
 for(const [key] of sourceFields){const val=raw[key];if(val===null&&key!=='doNumber'&&key!=='netDisbursement'){fields[key]=null;continue;}fields[key]=isMoney(key)?amount(val):text(val,256);}
 const expiresAt=text(x.expiresAt,24),expiry=Date.parse(expiresAt),quoteExpiry=Date.parse(quoteExpiresAt);if(fields.doNumber!==normalizeDo(requestedDo)||!Number.isFinite(quoteExpiry)||!Number.isFinite(expiry)||new Date(expiry).toISOString()!==expiresAt||expiry>quoteExpiry)return bad();
 const evidenceId=uuid(x.evidenceId);if(expiry<=now)return {status:'STALE_REVIEW'};
 return {status:'EVIDENCE_RECORDED',evidenceId,expiresAt,fields};
}
/** Format raw source decimals without Number conversion, rounding or inference. */
export function displaySourceAmount(v:string){const [whole,decimal]=amount(v).split('.');return '₹'+BigInt(whole!).toLocaleString('en-IN')+(decimal===undefined?'':'.'+decimal);}
export function displayReviewedMinor(v:string){if(!/^(0|[1-9][0-9]{0,18})$/.test(v))return bad();const n=BigInt(v);return '₹'+(n/100n).toLocaleString('en-IN')+'.'+String(n%100n).padStart(2,'0');}
export function cashierAllowed(actions:readonly string[]){return cashierActions.every(a=>actions.includes(a));}
export function lookupRequestKey(previous:{providerId:string;doNumber:string;requestKey:string}|null,providerId:string,doNumber:string,newKey:()=>string){const normalized=normalizeDo(doNumber);return previous&&previous.providerId===providerId&&previous.doNumber===normalized?previous:{providerId,doNumber:normalized,requestKey:newKey()};}

export const financeReviewFailures=['INVALID_INPUT','LOOKUP_UNAVAILABLE','CONFIG_REQUIRED','STALE_REVIEW','AMOUNT_MISMATCH','PAYMENT_EXCEEDS_DOWN_PAYMENT'] as const;
export type FinanceReviewFailure=typeof financeReviewFailures[number];
export type FinanceReview={status:'REVIEW_READY';evidenceId:string;expiresAt:string;payableMinor:string;rawNetDisbursement:string;rawCustomerDownPayment:string;expectedFinanceMinor:string;customerDownPaymentDueMinor:string;proposedCustomerPaymentMinor:string;remainingCustomerDownPaymentMinor:string};
const reviewKeys=['status','evidenceId','expiresAt','payableMinor','rawNetDisbursement','rawCustomerDownPayment','expectedFinanceMinor','customerDownPaymentDueMinor','proposedCustomerPaymentMinor','remainingCustomerDownPaymentMinor'] as const;
function minor(v:unknown){if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>9223372036854775807n)return bad();return v;}
function rawDueMatches(payable:string,net:string,due:string){
 const [whole,decimal='']=net.split('.'),scale=Math.max(2,decimal.length),factor=10n**BigInt(scale-2),units=BigInt(whole!)*10n**BigInt(scale)+BigInt(decimal.padEnd(scale,'0')),difference=BigInt(payable)*factor-units;
 if(units<=0n||difference<0n)return false;
 const digits=difference.toString().padStart(scale+1,'0');return due===digits.slice(0,-scale)+'.'+digits.slice(-scale);
}
export function parseFinanceReview(v:unknown,evidence:LookupEvidence,payableMinor:string,proposedMinor:string,now=Date.now()):FinanceReview|{status:FinanceReviewFailure}{
 if(!v||typeof v!=='object'||!('status'in v))return bad();if(v.status!=='REVIEW_READY'){const status=financeReviewFailures.find(k=>k===v.status);if(!status)return bad();exact(v,['status']);return {status};}
 const x=exact(v,reviewKeys),evidenceId=uuid(x.evidenceId),expiresAt=text(x.expiresAt,24),expiry=Date.parse(expiresAt);
 if(evidenceId!==evidence.evidenceId||expiresAt!==evidence.expiresAt||!Number.isFinite(expiry)||new Date(expiry).toISOString()!==expiresAt)return bad();
 const payable=minor(x.payableMinor),rawNetDisbursement=amount(x.rawNetDisbursement),rawCustomerDownPayment=amount(x.rawCustomerDownPayment),expectedFinanceMinor=minor(x.expectedFinanceMinor),customerDownPaymentDueMinor=minor(x.customerDownPaymentDueMinor),proposedCustomerPaymentMinor=minor(x.proposedCustomerPaymentMinor),remainingCustomerDownPaymentMinor=minor(x.remainingCustomerDownPaymentMinor);
 if(payable!==payableMinor||rawNetDisbursement!==evidence.fields.netDisbursement||proposedCustomerPaymentMinor!==proposedMinor||!rawDueMatches(payable,rawNetDisbursement,rawCustomerDownPayment)||BigInt(expectedFinanceMinor)<=0n||BigInt(expectedFinanceMinor)+BigInt(customerDownPaymentDueMinor)!==BigInt(payable)||BigInt(proposedCustomerPaymentMinor)+BigInt(remainingCustomerDownPaymentMinor)!==BigInt(customerDownPaymentDueMinor))return bad();
 if(expiry<=now)return {status:'STALE_REVIEW'};
 return {status:'REVIEW_READY',evidenceId,expiresAt,payableMinor:payable,rawNetDisbursement,rawCustomerDownPayment,expectedFinanceMinor,customerDownPaymentDueMinor,proposedCustomerPaymentMinor,remainingCustomerDownPaymentMinor};
}
