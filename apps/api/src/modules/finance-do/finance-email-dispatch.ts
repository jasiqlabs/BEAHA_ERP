import {operationDiagnostic} from '../../platform/request-observability.ts';
import {createHash} from 'node:crypto';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {absent,id} from '../identity/public.ts';
import {financeSaleAccess,financeInvoiceSnapshot,renderFinanceInvoice} from '../sales/public.ts';
import {resolveFinanceEmailDestination} from './finance-email-destination.ts';
import type {FinanceEmailDestination} from './finance-email-destination.ts';
import {claimInvoiceEmail,finishInvoiceEmail} from './finance-invoice-email-policy.ts';
import type {EmailBinding,EmailIntent,EmailOutcome,EmailSetting,EmailState} from './finance-invoice-email-policy.ts';
import {runFinanceSmtp} from './finance-smtp.ts';
type Env=Readonly<Record<string,string|undefined>>;type Req={token:unknown;csrf?:unknown};type Purpose='AUTO'|'RETRY';
type Row={sale_id:string;provider_id:string;setting_revision:string;destination_revision:string;state:EmailState;attempts:number;updated_at:Date};
type Sender=(destination:FinanceEmailDestination,pdf:Buffer,signal:AbortSignal)=>Promise<EmailOutcome>;
const autoActions=['finance.do.lookup','sales.pos.complete'],retryActions=['finance.history.view','finance.invoice.email.retry','sales.invoice.print'];
const staleFlightMs=120000;
const versionDigest=(p:string,v:string,d:string)=>createHash('sha256').update(JSON.stringify(['BE14_EMAIL_SETTING_V1',p,v,d])).digest('hex');
function binding(row:{provider_id:string;setting_revision:string;destination_revision:string},d:{recipient_digest:string;transport_digest:string}):EmailBinding{return {revision:versionDigest(row.provider_id,String(row.setting_revision),row.destination_revision),recipientDigest:d.recipient_digest,transportDigest:d.transport_digest};}
function state(row:Row){return {state:row.state,attempts:row.attempts};}
function eligible(row:Row,purpose:Purpose){return row.state==='PENDING'||purpose==='RETRY'&&row.state==='FAILED_NOT_SENT';}
const historyActions=['finance.history.view','sales.invoice.view'];
/** Sale authority remains in BE13. Finance metadata comes only from immutable
 * evidence and its original provider revision. No source body or destination. */
export class FinanceEmailDispatch {
 private readonly auth:IdentityAuthService;private readonly env:Env;private readonly sender:Sender;
 constructor(auth:IdentityAuthService,env:Env,sender:Sender=runFinanceSmtp){this.auth=auth;this.env=env;this.sender=sender;}
 private authorize<T>(req:Req,purpose:Purpose,work:(tx:Tx,a:AuthorizedIdentity)=>Promise<T>){return this.auth.authorize(req.token,{actions:purpose==='AUTO'?autoActions:retryActions,mutation:true,csrf:req.csrf},work);}
 /** Minimal read-only status for the original authorized cashier; no history or retry grant. */
 async completionStatus(req:Req,value:unknown){const saleId=id(value,'saleId');return this.auth.authorize(req.token,{actions:autoActions,interactive:true},async(tx,a)=>{
  await financeSaleAccess(tx,a,saleId,'AUTO');const row=await tx<Row>('finance_invoice_email_intent').where({sale_id:saleId}).first('state');return {status:row?.state??'NOT_REQUIRED' as const};
 });}
 async history(req:Req,value:unknown){const saleId=id(value,'saleId');return this.auth.authorize(req.token,{actions:historyActions,interactive:true},async(tx,a)=>{
  const sale=await financeSaleAccess(tx,a,saleId,'HISTORY');
  const f=await tx('finance_do_use as u').join('finance_do_evidence as e','e.id','u.evidence_id').join('finance_provider_revision as r',function(){this.on('r.provider_id','=','e.provider_id').andOn('r.revision','=','e.provider_revision');}).where('u.sale_id',saleId).select('u.do_number','r.name',tx.raw("e.fields->>'netDisbursement' AS raw_net")).first();
  if(!f)throw absent();const mail=await tx<Row>('finance_invoice_email_intent').where({sale_id:saleId}).first();
  const canRetry=!!mail&&a.actions.includes('finance.invoice.email.retry')&&a.actions.includes('sales.invoice.print')&&(eligible(mail,'RETRY')||mail.state==='IN_FLIGHT'&&Date.now()-new Date(mail.updated_at).getTime()>=staleFlightMs);
  return {providerName:String(f.name),doNumber:String(f.do_number),rawNetDisbursement:String(f.raw_net),expectedFinanceMinor:sale.expectedFinanceMinor,actualCustomerMinor:sale.paidMinor,remainingCustomerMinor:sale.remainingCustomerMinor,emailStatus:mail?.state??'NOT_REQUIRED',canRetry};
 });}
 /** Called only after the sale transaction returned its committed result.
  * No automatic retry of a known rejection on replay. */
 async process(req:Req,value:unknown,purpose:Purpose){const saleId=id(value,'saleId');
  const prepared=await this.authorize(req,purpose,async(tx,a)=>{
   await financeSaleAccess(tx,a,saleId,purpose);const row=await tx<Row>('finance_invoice_email_intent').where({sale_id:saleId}).first();
   if(!row)return {status:'NOT_REQUIRED' as const};
   if(!eligible(row,purpose))return {status:row.state};
   return {status:'PREPARED' as const,snapshot:await financeInvoiceSnapshot(tx,a,saleId,purpose)};
  });
  if(prepared.status!=='PREPARED'){
   if(prepared.status==='IN_FLIGHT'&&purpose==='RETRY')return this.recover(req,saleId,purpose);
   return {status:prepared.status};
  }
  let pdf:Buffer;try{pdf=await renderFinanceInvoice(prepared.snapshot);}catch(error){operationDiagnostic('error','FINANCE_INVOICE_DOCUMENT_UNAVAILABLE',error);return {status:'DOCUMENT_UNAVAILABLE' as const};}
  try{
   const claim=await this.authorize(req,purpose,async(tx,a)=>{
    await financeSaleAccess(tx,a,saleId,purpose);const initial=await tx<Row>('finance_invoice_email_intent').where({sale_id:saleId}).first();if(!initial)return {status:'NOT_REQUIRED' as const};
    const p=await tx('finance_provider as p').join('finance_provider_revision as r',function(){this.on('r.provider_id','=','p.id').andOn('r.revision','=','p.current_revision');}).where('p.id',initial.provider_id).select('r.status').forShare('p').first();
    const row=await tx<Row>('finance_invoice_email_intent').where({sale_id:saleId}).forUpdate().first();if(!row||row.provider_id!==initial.provider_id)throw absent();if(!eligible(row,purpose))return {status:row.state};
    const old=await tx('finance_email_destination').where({provider_id:row.provider_id,revision:row.destination_revision}).first('recipient_digest','transport_digest');if(!old)throw absent();
    const intent:EmailIntent={binding:binding(row,old),state:row.state,attempts:row.attempts};
    const setting=await tx('finance_email_setting').where({provider_id:row.provider_id}).orderBy('revision','desc').first('revision','enabled','destination_revision');
    const dest=resolveFinanceEmailDestination(this.env,row.provider_id);let current:EmailSetting|null=null;
    if(!setting||setting.enabled===false||!p||p.status==='DISABLED'||p.status==='ARCHIVED')current={enabled:false};
    else if(p.status==='ENABLED'&&dest){const d=await tx('finance_email_destination').where({provider_id:row.provider_id,revision:setting.destination_revision,active:true,recipient_digest:dest.recipientDigest,transport_digest:dest.transportDigest}).first('recipient_digest','transport_digest');if(d)current={enabled:true,...binding({provider_id:row.provider_id,setting_revision:String(setting.revision),destination_revision:setting.destination_revision},d)};}
    const planned=claimInvoiceEmail(intent,current),next=planned.intent;
    if(planned.status==='UNCHANGED')return {status:row.state};
    if(await tx('finance_invoice_email_intent').where({sale_id:saleId,state:row.state,attempts:row.attempts}).update({state:next.state,attempts:next.attempts})!==1)throw absent();
    if(planned.status!=='CLAIMED'||!dest)return {status:next.state};
    await tx('finance_invoice_email_attempt').insert({sale_id:saleId,attempt:next.attempts,phase:'CLAIM',state:'IN_FLIGHT',actor_id:a.user.id});
    return {status:'CLAIMED' as const,attempt:next.attempts,destination:dest};
   });
   if(claim.status!=='CLAIMED')return {status:claim.status};
   let outcome:EmailOutcome='UNKNOWN';try{outcome=await this.sender(claim.destination,pdf,AbortSignal.timeout(20000));}catch(error){operationDiagnostic('warn','FINANCE_EMAIL_OUTCOME_UNKNOWN',error);/* ambiguous provider outcome, never retry automatically */}
   return await this.authorize(req,purpose,async(tx,a)=>{
    await financeSaleAccess(tx,a,saleId,purpose);const row=await tx<Row>('finance_invoice_email_intent').where({sale_id:saleId}).forUpdate().first();if(!row)throw absent();
    // Exact attempt and state are the authoritative compare-and-set. A stale
    // worker cannot overwrite UNKNOWN or a later attempt.
    if(row.state!=='IN_FLIGHT'||row.attempts!==claim.attempt)return {status:row.state};
    const old=await tx('finance_email_destination').where({provider_id:row.provider_id,revision:row.destination_revision}).first('recipient_digest','transport_digest');if(!old)throw absent();
    const next=finishInvoiceEmail({binding:binding(row,old),...state(row)},claim.attempt,outcome);
    if(await tx('finance_invoice_email_intent').where({sale_id:saleId,state:'IN_FLIGHT',attempts:claim.attempt}).update({state:next.state,attempts:next.attempts})!==1)throw absent();await tx('finance_invoice_email_attempt').insert({sale_id:saleId,attempt:claim.attempt,phase:'RESULT',state:next.state,actor_id:a.user.id});return {status:next.state};
   });
  }finally{pdf.fill(0);}
 }
 private recover(req:Req,saleId:string,purpose:Purpose){return this.authorize(req,purpose,async(tx,a)=>{await financeSaleAccess(tx,a,saleId,purpose);const row=await tx<Row>('finance_invoice_email_intent').where({sale_id:saleId}).forUpdate().first();if(!row)return {status:'NOT_REQUIRED' as const};if(row.state==='IN_FLIGHT'&&Date.now()-new Date(row.updated_at).getTime()>=staleFlightMs){if(await tx('finance_invoice_email_intent').where({sale_id:saleId,state:'IN_FLIGHT',attempts:row.attempts}).update({state:'UNKNOWN'})!==1)throw absent();await tx('finance_invoice_email_attempt').insert({sale_id:saleId,attempt:row.attempts,phase:'RESULT',state:'UNKNOWN',actor_id:a.user.id});return {status:'UNKNOWN' as const};}return {status:row.state};});}
}
