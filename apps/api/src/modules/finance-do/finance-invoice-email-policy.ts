/** Pure BE14 submission policy. Inputs are trusted, transaction-owned
 * snapshots, never HTTP fields. Persistence and transport remain separate. */
export type EmailSetting =
 | {enabled:false}
 | {enabled:true; revision:string; recipientDigest:string; transportDigest:string};
export type EmailBinding = {revision:string; recipientDigest:string; transportDigest:string};
export type EmailState = 'PENDING'|'IN_FLIGHT'|'ACKNOWLEDGED'|'FAILED_NOT_SENT'|'UNKNOWN'|'SUPPRESSED'|'REVIEW_REQUIRED';
export type EmailIntent = {binding:EmailBinding;state:EmailState;attempts:number};
export const MAX_EMAIL_ATTEMPTS=3;
const digest=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const valid=(v:EmailBinding)=>digest(v?.revision)&&digest(v?.recipientDigest)&&digest(v?.transportDigest);
/** Called before completing the sale. OFF needs neither recipient nor transport. */
export function planInvoiceEmail(setting:EmailSetting|null){
 if(setting?.enabled===false)return {status:'NOT_REQUIRED' as const};
 if(setting?.enabled!==true||!valid(setting))return {status:'CONFIG_REQUIRED' as const};
 const binding={revision:setting.revision,recipientDigest:setting.recipientDigest,transportDigest:setting.transportDigest};
 const intent:EmailIntent={binding,state:'PENDING',attempts:0};
 return {status:'INTENT_REQUIRED' as const,intent};
}
const unsent=(state:EmailState)=>state==='PENDING'||state==='FAILED_NOT_SENT';
const same=(a:EmailBinding,b:EmailBinding)=>a.revision===b.revision&&a.recipientDigest===b.recipientDigest&&a.transportDigest===b.transportDigest;
/** Claim only while holding the durable intent and current-setting locks.
 * Persist IN_FLIGHT before external I/O. Never resume an in-flight send. */
export function claimInvoiceEmail(intent:EmailIntent,setting:EmailSetting|null):{status:'CLAIMED'|'UNCHANGED'|'SUPPRESSED'|'REVIEW_REQUIRED';intent:EmailIntent}{
 if(!unsent(intent.state))return {status:'UNCHANGED',intent};
 if(setting?.enabled===false)return {status:'SUPPRESSED',intent:{...intent,state:'SUPPRESSED'}};
 if(setting?.enabled!==true||!valid(setting)||!valid(intent.binding)||!same(intent.binding,setting))return {status:'REVIEW_REQUIRED',intent:{...intent,state:'REVIEW_REQUIRED'}};
 if(!Number.isSafeInteger(intent.attempts)||intent.attempts<0||intent.attempts>=MAX_EMAIL_ATTEMPTS||intent.state==='PENDING'&&intent.attempts!==0||intent.state==='FAILED_NOT_SENT'&&intent.attempts===0)return {status:'REVIEW_REQUIRED',intent:{...intent,state:'REVIEW_REQUIRED'}};
 return {status:'CLAIMED',intent:{...intent,state:'IN_FLIGHT',attempts:intent.attempts+1}};
}
/** Disable only unsent work. An in-flight provider call may already have sent. */
export function suppressInvoiceEmail(intent:EmailIntent):EmailIntent{
 return unsent(intent.state)?{...intent,state:'SUPPRESSED'}:intent;
}
export type EmailOutcome='ACKNOWLEDGED'|'CONFIRMED_NOT_SENT'|'UNKNOWN';
/** The owner must compare the exact attempt under lock; a stale result cannot
 * mutate a newer attempt. Timeout/restart/ambiguous transport result is UNKNOWN. */
export function finishInvoiceEmail(intent:EmailIntent,attempt:number,outcome:EmailOutcome):EmailIntent{
 if(intent.state!=='IN_FLIGHT'||!Number.isSafeInteger(attempt)||attempt!==intent.attempts||attempt<1||attempt>MAX_EMAIL_ATTEMPTS)return intent;
 const state=outcome==='ACKNOWLEDGED'?'ACKNOWLEDGED':outcome==='CONFIRMED_NOT_SENT'?'FAILED_NOT_SENT':'UNKNOWN';
 return {...intent,state};
}
