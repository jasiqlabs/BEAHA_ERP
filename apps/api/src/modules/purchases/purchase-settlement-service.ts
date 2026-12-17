import {randomUUID} from 'node:crypto';
import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {absent,assertSamePayload,changeDigest,denied,id,invalid,requireActions,requireAdminKeys,stale} from '../identity/public.ts';
import {resolveScope,purchaseReadLocations} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {SettlementMoneyError} from '../../platform/settlement-money.ts';
import {parseLaterPurchasePayment,reviewOrdinaryPurchasePayment,PurchaseSettlementInputError} from './purchase-settlement-policy.ts';
import type {LaterPurchasePayment} from './purchase-settlement-policy.ts';
import {lockOriginalSettlementPurchase} from './purchase-settlement-source.ts';
import type {PurchaseReturnPresence} from './purchase-settlement-source.ts';
const RECORD='purchases.settlement.record',VIEW='purchases.settlement.view';
type Env=Readonly<Record<string,string|undefined>>;
type Locked=Awaited<ReturnType<typeof lockOriginalSettlementPurchase>>;
/** Only an independently verified protected configuration may supply this
 * authority. No default resolver, environment shortcut or request-supplied
 * policy. No live registration until the policy/receipt and DB gates clear. */
export type PurchaseSettlementAuthority=Readonly<{verificationRef:string;templateRevision:string;referenceRequired:boolean;mode:LaterPurchasePayment['mode'];}>;
export type PurchaseSettlementAuthorityResolver=(tx:Tx,a:AuthorizedIdentity,source:Locked,mode:LaterPurchasePayment['mode'])=>Promise<PurchaseSettlementAuthority|null>;
type Stored={id:string;document_id:string;location_id:string;actor_id:string;kind:'RECORD'|'REVERSE';request_key:string;digest:Buffer;amount_minor:string;mode:string;ordinal:string;document_display:string;before_due_minor:string;after_due_minor:string;business_date:string;recorded_at:Date};
type Totals={net:string;ordinal:string};
function validLabel(v:unknown,max:number):v is string{return typeof v==='string'&&v===v.trim()&&v.length>0&&[...v].length<=max&&!/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(v);}
function config(){return new ApiFault(409,{code:'SETTLEMENT_CONFIG_REQUIRED',message:'Payment and document rules must be configured and verified before recording this payment.'});}
function requireView(a:AuthorizedIdentity){requireActions(a,'purchases.view','purchases.cost_view','purchases.settlement.view');}
function operationKey(raw:unknown){if(typeof raw!=='string'||raw!==raw.trim())throw invalid('request','Refresh the payment form and try again.');return id(raw,'requestKey');}
async function prior(tx:Tx,a:AuthorizedIdentity,requestKey:string){return tx<Stored>('purchases_later_settlement').where({actor_id:a.user.id,kind:'RECORD',request_key:requestKey}).first();}
async function authorizeDocument(tx:Tx,a:AuthorizedIdentity,documentId:string){
 requireView(a);requireActions(a,RECORD);
 const allowed=purchaseReadLocations(tx,a).clearSelect().select('l.id');
 const h=await tx('purchases_document').where({id:documentId,state:'COMPLETED'}).whereIn('location_id',allowed).first('location_id') as {location_id:string}|undefined;
 if(!h)throw absent();
 const scope=await resolveScope(a,RECORD,h.location_id,'HISTORICAL_READ',tx);
 if(scope.type!=='BRANCH'&&scope.type!=='WAREHOUSE'||scope.id!==h.location_id)throw denied();
 return scope;
}
async function result(tx:Tx,a:AuthorizedIdentity,row:Stored){
 const scope=await authorizeDocument(tx,a,row.document_id);
 if(scope.id!==row.location_id||row.actor_id!==a.user.id||row.kind!=='RECORD')throw absent();
 return {state:'CONFIRMED' as const,documentId:row.document_id,eventId:row.id,documentDisplay:row.document_display,amountMinor:String(row.amount_minor),beforeOutstandingMinor:String(row.before_due_minor),afterOutstandingMinor:String(row.after_due_minor),recordedAt:new Date(row.recorded_at).toISOString(),mode:row.mode};
}
function parse(raw:unknown){try{return parseLaterPurchasePayment(raw);}catch(e){if(e instanceof PurchaseSettlementInputError)throw invalid(e.field,e.message);throw e;}}
function mapMoney(e:unknown):never{if(e instanceof SettlementMoneyError){if(e.code==='INVALID_AMOUNT')throw invalid('amountMinor',e.message);if(e.code==='OVERPAYMENT')throw new ApiFault(409,{code:'SETTLEMENT_OVERPAYMENT',message:e.message,field:'amountMinor'});throw new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:e.message});}throw e;}
/** Private owner service candidate. Caller retains IdentityAuthService's
 * transaction. No original invoice, stock, tax, wallet or journal changes. */
export async function recordLaterPurchasePayment(tx:Tx,a:AuthorizedIdentity,documentValue:unknown,raw:unknown,key:Buffer,returnPresence?:PurchaseReturnPresence,resolveAuthority?:PurchaseSettlementAuthorityResolver){
 const payment=parse(raw),documentId=operationKey(documentValue);
 const historical=await authorizeDocument(tx,a,documentId);
 const digest=changeDigest(key,RECORD,documentId,{...payment});
 await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['purchases|'+a.user.id+'|'+RECORD+'|'+payment.requestKey]);
 const existing=await prior(tx,a,payment.requestKey);
 if(existing){
  if(existing.document_id!==documentId||existing.location_id!==historical.id)throw new ApiFault(409,{code:'OPERATION_CONFLICT',message:'This payment attempt belongs to different details. Refresh before submitting.'});
  assertSamePayload(existing.digest,digest);return result(tx,a,existing);
 }
 // Resolve exact current location and original invoice lock before evaluating
 // latest return history or money. Missing authority is a safe business failure.
 if(!resolveAuthority||!returnPresence)throw config();
 try{
  const locked=await lockOriginalSettlementPurchase(tx,a,documentId,returnPresence);
  const totals=await tx('purchases_later_settlement').where({document_id:documentId}).select(tx.raw("coalesce(sum(CASE kind WHEN 'RECORD' THEN amount_minor::numeric ELSE -amount_minor::numeric END),0)::text AS net"),tx.raw('coalesce(max(ordinal),0)::text AS ordinal')).first() as Totals|undefined;
  if(!totals||!/^(0|[1-9][0-9]{0,18})$/.test(totals.ordinal))throw config();
  const review=reviewOrdinaryPurchasePayment(locked.issue,{hasCommittedReturn:false,laterNetMinor:totals.net},payment);
  const authority=await resolveAuthority(tx,a,locked,payment.mode);
  if(!authority||authority.mode!==payment.mode||typeof authority.referenceRequired!=='boolean'||!validLabel(authority.verificationRef,160)||!validLabel(authority.templateRevision,160))throw config();
  if(authority.referenceRequired&&!payment.reference)throw invalid('reference','Enter the payment reference for this method.');
  const last=BigInt(totals.ordinal),initial=0n,ordinal=(last>initial?last:initial)+1n;
  if(ordinal>9223372036854775807n)throw config();
  const display='PAY-'+locked.invoiceDisplay+'-'+ordinal;
  if(!validLabel(display,120))throw config();
  const eventId=randomUUID();
  const snapshot={invoiceDisplay:locked.invoiceDisplay,partyName:locked.partyName,locationName:locked.locationName,issuePayableMinor:locked.issue.payableMinor,issuePaidMinor:locked.issue.paidMinor,expectedFinanceMinor:'0',beforeOutstandingMinor:review.before.partyOutstandingMinor,afterOutstandingMinor:review.after.partyOutstandingMinor,amountMinor:payment.amountMinor,mode:payment.mode,documentDisplay:display,templateRevision:authority.templateRevision,verificationRef:authority.verificationRef};
  // Trigger independently validates source arithmetic, sequence and same-parent
  // return exclusion; server generates authoritative business date.
  await tx('purchases_later_settlement').insert({id:eventId,document_id:documentId,location_id:locked.locationId,supplier_id:locked.supplierId,actor_id:a.user.id,kind:'RECORD',request_key:payment.requestKey,digest,amount_minor:payment.amountMinor,mode:payment.mode,reference_display:payment.reference??null,remarks:payment.remarks??null,ordinal:ordinal.toString(),document_display:display,template_revision:authority.templateRevision,document_snapshot:JSON.stringify(snapshot),before_due_minor:review.before.partyOutstandingMinor,after_due_minor:review.after.partyOutstandingMinor,business_date:tx.raw("(clock_timestamp() AT TIME ZONE 'Asia/Kolkata')::date")});
  const row=await prior(tx,a,payment.requestKey);
  if(!row||row.id!==eventId)throw stale();
  return result(tx,a,row);
 }catch(e){return mapMoney(e);}
}
export async function laterPurchasePaymentStatus(tx:Tx,a:AuthorizedIdentity,requestValue:unknown){
 requireView(a);requireActions(a,RECORD);
 const row=await prior(tx,a,operationKey(requestValue));
 return row?result(tx,a,row):{state:'UNKNOWN' as const};
}
export class PurchaseSettlementService{
 readonly auth:IdentityAuthService;readonly env:Env;readonly returns?:PurchaseReturnPresence;readonly authority?:PurchaseSettlementAuthorityResolver;
 constructor(auth:IdentityAuthService,env:Env,returns?:PurchaseReturnPresence,authority?:PurchaseSettlementAuthorityResolver){this.auth=auth;this.env=env;this.returns=returns;this.authority=authority;}
 record(req:{token:unknown;csrf?:unknown},documentId:unknown,raw:unknown){
  return this.auth.authorize(req.token,{actions:[VIEW,RECORD],mutation:true,csrf:req.csrf},(tx,a)=>recordLaterPurchasePayment(tx,a,documentId,raw,requireAdminKeys(this.env).operation,this.returns,this.authority));
 }
 status(req:{token:unknown},key:unknown){return this.auth.authorize(req.token,{actions:[VIEW,RECORD],interactive:true},(tx,a)=>laterPurchasePaymentStatus(tx,a,key));}
}
/** Internal presence projection for the receiving return owner, under its
 * already-authorized original invoice SHARE/UPDATE lock. */
export async function hasLaterPurchaseSettlement(tx:Tx,documentId:string):Promise<boolean>{
 const row=await tx('purchases_later_settlement').where({document_id:documentId}).first('id');
 return row!==undefined;
}
