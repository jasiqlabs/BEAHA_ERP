/** Explicit, draft-only cashier HTTP projection. Internal provenance, source
 * identity, configuration/policy metadata and arbitrary result fields never
 * cross this boundary. Technical handles are for client state, not display. */
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const unavailable=()=>({status:'LOOKUP_UNAVAILABLE' as const});
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&[Object.prototype,null].includes(Object.getPrototypeOf(v));
const safeText=(v:unknown,max:number):v is string=>typeof v==='string'&&v.length>0&&v.length<=max&&!!v.trim()&&!/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(v);
const amount=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]{0,14})(?:\.[0-9]{1,6})?$/.test(v);
const statuses=['INVALID_INPUT','LOOKUP_UNAVAILABLE','CONFIG_REQUIRED','LOOKUP_PENDING','NO_MATCH','AMBIGUOUS','UNSUPPORTED_FORMAT','STALE_QUOTE','STALE_REVIEW','EXPIRED','IDENTITY_MISMATCH','CONTEXT_REQUIRED','REQUEST_CONFLICT'] as const;
const fieldKeys=['doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText','issueDate'] as const;
const moneyFields=new Set<string>(['netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions']);
export function cashierDirectoryResponse(raw:unknown){
 if(!record(raw))return unavailable();
 if(raw.status==='INVALID_INPUT')return {status:'INVALID_INPUT' as const};
 if(raw.status!=='AVAILABLE'||!Array.isArray(raw.items)||raw.items.length>50||!(raw.nextCursor===null||uuid(raw.nextCursor)))return unavailable();
 const items:{id:string;name:string}[]=[],seen=new Set<string>();
 for(const item of raw.items){if(!record(item)||!uuid(item.id)||!safeText(item.name,100)||seen.has(item.id))return unavailable();seen.add(item.id);items.push({id:item.id,name:item.name});}
 return {status:'AVAILABLE' as const,items,nextCursor:raw.nextCursor};
}
export function cashierLookupResponse(raw:unknown){
 if(!record(raw))return unavailable();
 if(raw.status!=='EVIDENCE_RECORDED'){
  const status=statuses.find(s=>s===raw.status);return status?{status}:unavailable();
 }
 if(!uuid(raw.evidenceId)||typeof raw.expiresAt!=='string'||!record(raw.fields))return unavailable();
 const expiry=new Date(raw.expiresAt);if(!Number.isFinite(expiry.getTime())||expiry.toISOString()!==raw.expiresAt)return unavailable();
 const fields={} as Record<typeof fieldKeys[number],string|null>;
 for(const key of fieldKeys){const v=raw.fields[key];if(v===null&&key!=='doNumber'&&key!=='netDisbursement'){fields[key]=null;continue;}if(!(moneyFields.has(key)?amount(v):safeText(v,256)))return unavailable();fields[key]=v as string;}
 return {status:'EVIDENCE_RECORDED' as const,evidenceId:raw.evidenceId,expiresAt:raw.expiresAt,fields};
}

const reviewStatuses=['INVALID_INPUT','LOOKUP_UNAVAILABLE','CONFIG_REQUIRED','STALE_REVIEW','AMOUNT_MISMATCH','PAYMENT_EXCEEDS_DOWN_PAYMENT'] as const;
const minor=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]{0,18})$/.test(v)&&BigInt(v)<=9223372036854775807n;
function rawDueMatches(payable:string,net:string,due:string){
 const [whole,decimal='']=net.split('.'),scale=Math.max(2,decimal.length),factor=10n**BigInt(scale-2),units=BigInt(whole!)*10n**BigInt(scale)+BigInt(decimal.padEnd(scale,'0')),difference=BigInt(payable)*factor-units;
 if(units<=0n||difference<0n)return false;
 const digits=difference.toString().padStart(scale+1,'0');return due===digits.slice(0,-scale)+'.'+digits.slice(-scale);
}
/** A review is a projection only, never evidence of payment or sale posting. */
export function cashierReviewResponse(raw:unknown){
 if(!record(raw))return unavailable();
 if(raw.status!=='REVIEW_READY'){const status=reviewStatuses.find(v=>v===raw.status);return status?{status}:unavailable();}
 if(!uuid(raw.evidenceId)||typeof raw.expiresAt!=='string'||!record(raw.amounts)||!record(raw.sourceFields))return unavailable();
 const expiry=new Date(raw.expiresAt);if(!Number.isFinite(expiry.getTime())||expiry.toISOString()!==raw.expiresAt)return unavailable();
 const a=raw.amounts,{payableMinor,rawNetDisbursement,rawCustomerDownPayment,expectedFinanceMinor,customerDownPaymentDueMinor,proposedCustomerPaymentMinor,remainingCustomerDownPaymentMinor}=a;
 if(a.status!=='REVIEW_READY'||!amount(rawNetDisbursement)||!amount(rawCustomerDownPayment)||raw.sourceFields.netDisbursement!==rawNetDisbursement||!minor(payableMinor)||!minor(expectedFinanceMinor)||!minor(customerDownPaymentDueMinor)||!minor(proposedCustomerPaymentMinor)||!minor(remainingCustomerDownPaymentMinor)||!rawDueMatches(payableMinor,rawNetDisbursement,rawCustomerDownPayment)||BigInt(expectedFinanceMinor)<=0n||BigInt(expectedFinanceMinor)+BigInt(customerDownPaymentDueMinor)!==BigInt(payableMinor)||BigInt(proposedCustomerPaymentMinor)+BigInt(remainingCustomerDownPaymentMinor)!==BigInt(customerDownPaymentDueMinor))return unavailable();
 return {status:'REVIEW_READY' as const,evidenceId:raw.evidenceId,expiresAt:raw.expiresAt,payableMinor,rawNetDisbursement,rawCustomerDownPayment,expectedFinanceMinor,customerDownPaymentDueMinor,proposedCustomerPaymentMinor,remainingCustomerDownPaymentMinor};
}
