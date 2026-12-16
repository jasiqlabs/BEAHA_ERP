import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {RequestFault,safeDisplayMessage,safeSupportReference} from '../../shared/api.ts';
import {identityApi} from './admin-api.ts';
import {publishWorkspaceHint} from '../../shared/workspace-invalidation.ts';
import {recoveryWarning} from './recovery-warning.ts';
import {locationChangeBlocked} from '../../shared/working-location-preference.ts';
import {LogicalAttemptLock} from '../../shared/logical-attempt-lock.ts';
import {financeSaleRecoveryRevoked} from './form-review.ts';
import './admin.css';
import {LoadingState,LoadingLabel} from '../../shared/Loading.tsx';

// This registry contains only mounted-editor tokens, never draft payloads or private records.
const dirtyEditors=new Set<symbol>();
function draftUnload(e:BeforeUnloadEvent){if(dirtyEditors.size){e.preventDefault();e.returnValue='';}}
function setDraftDirty(token:symbol,dirty:boolean){
 if(dirty)dirtyEditors.add(token);else dirtyEditors.delete(token);
 if(dirtyEditors.size)window.addEventListener('beforeunload',draftUnload);
 else window.removeEventListener('beforeunload',draftUnload);
}
export function useUnsavedDraft(dirty:boolean){
 const token=useRef(Symbol());
 useLayoutEffect(()=>{const key=token.current;setDraftDirty(key,dirty);return()=>setDraftDirty(key,false);},[dirty]);
 // Confirmed mutation callbacks can release their own guard before navigating.
 return useCallback(()=>setDraftDirty(token.current,false),[]);
}
export function confirmDraftDiscard(dirty:boolean){
 return !dirty||window.confirm('You have unfinished changes. Leave without saving them? If a submission was not confirmed, check its status before trying again.');
}
export function confirmDraftLeave(){return confirmDraftDiscard(dirtyEditors.size>0);}

export type Notice={message:string;field?:string;code?:string;status?:number;supportRef?:string};
export function notice(e:unknown):Notice{
 if(e instanceof RequestFault)return {message:e.details.message,field:e.details.field,code:e.details.code,status:e.status,supportRef:e.details.supportRef};
 return {message:'We could not confirm this action. Check your connection and try again.',status:0};
}
export function Alert({value}:{value:Notice|null}){const supportRef=safeSupportReference(value?.supportRef);return value?<div className="admin-alert" role="alert">{safeDisplayMessage(value.message)}{supportRef&&<div>Support reference: {supportRef}</div>}</div>:null;}
/** Common directory empty and recoverable read states. Mutation errors retain their original flows. */
export function DirectoryEmpty({title,children}:{title:string;children?:ReactNode}){return <section className="workspace-card admin-empty"><h2>{title}</h2>{children}</section>;}
export function DirectoryReadError({error,onRetry,label='Refresh list'}:{error:Notice;onRetry:()=>void;label?:string}){return <><Alert value={error}/><button type="button" className="secondary-button" onClick={onRetry}>{label}</button></>;}
export function Busy({message}:{message?:string}={}){return <LoadingState className="workspace-card" message={message}/>;}
export function Footer({children}:{children:ReactNode}){return <footer className="workspace-footer admin-footer">{children}</footer>;}
export function Title({title,subtitle,back,action}:{title:string;subtitle?:string;back?:()=>void;action?:ReactNode}){return <div className="admin-page-heading"><div className="admin-title-row"><div>{back&&<button type="button" className="text-button admin-back" onClick={back}><span aria-hidden="true">← </span>Back</button>}<h1>{title}</h1>{subtitle&&<p className="workspace-subtitle">{subtitle}</p>}</div>{action&&<div className="admin-heading-action">{action}</div>}</div></div>;}
/** Stable first paint; no previously authorized record is reused. */
export function DetailLoading({title,onBack}:{title:string;onBack:()=>void}){return <main className="workspace-content enterprise-admin"><Title title={title} back={onBack}/><section className="workspace-card enterprise-detail-loading" aria-busy="true"><span role="status">Loading details…</span><div aria-hidden="true" className="enterprise-skeleton-heading"/><div aria-hidden="true" className="enterprise-skeleton-grid">{Array.from({length:4},(_,i)=><div key={i}><span/><strong/></div>)}</div></section></main>;}
/** Secondary read only starts when the user asks for it; unmount on collapse. */
export function DeferredSection({title,description,children}:{title:string;description:string;children:ReactNode}){
 const [open,setOpen]=useState(false),id=useId();
 return <section className="workspace-card enterprise-deferred"><button type="button" className="enterprise-disclosure" aria-expanded={open} aria-controls={id} onClick={()=>setOpen(v=>!v)}><span><strong>{title}</strong><small>{description}</small></span><span aria-hidden="true" className="enterprise-disclosure-arrow">{open?'−':'+'}</span></button><div id={id} hidden={!open}>{open&&children}</div></section>;
}
export function Pager({previous,next,onPrevious,onNext,busy,count,total,pageNumber}:{previous:boolean;next:boolean;onPrevious:()=>void;onNext:()=>void;busy:boolean;count:number;total?:number;pageNumber?:number}){return <div className="admin-pager"><span>{pageNumber!==undefined?'Page '+pageNumber+' · ':''}{count} current results{total!==undefined?' · '+total.toLocaleString('en-IN')+' matching':''}</span><div><button type="button" className="secondary-button" disabled={!previous||busy} onClick={onPrevious}>Previous</button><button type="button" className="secondary-button" disabled={!next||busy} onClick={onNext}>Next</button></div></div>;}
export function Field({label,id,error,children}:{label:string;id:string;error?:Notice|null;children:ReactNode}){
 const wrapper=useRef<HTMLDivElement>(null),feedbackId=useId(),invalid=error?.field===id;
 useEffect(()=>{
  if(!invalid)return;
  const input=document.getElementById(id);
  if(!input||!wrapper.current?.contains(input)||!(input instanceof HTMLElement))return;
  const previousInvalid=input.getAttribute('aria-invalid'),previousDescription=input.getAttribute('aria-describedby');
  input.setAttribute('aria-invalid','true');
  input.setAttribute('aria-describedby',[previousDescription,feedbackId].filter(Boolean).join(' '));
  if(!input.matches(':disabled,[aria-disabled="true"]')&&input.getClientRects().length)input.focus();
  return ()=>{
   if(previousInvalid===null)input.removeAttribute('aria-invalid');else input.setAttribute('aria-invalid',previousInvalid);
   if(previousDescription===null)input.removeAttribute('aria-describedby');else input.setAttribute('aria-describedby',previousDescription);
  };
 },[invalid,id,feedbackId]);
 return <div ref={wrapper} className="admin-field"><label htmlFor={id}>{label}</label>{children}{invalid&&error&&<p id={feedbackId} role="alert" className="field-error">{safeDisplayMessage(error.message)}</p>}</div>;
}
export function ReadField({label,value}:{label:string;value:ReactNode}){return <div className="admin-field admin-read-field"><span className="field-label">{label}</span><div className="readonly-value">{value}</div></div>;}
export function History({load,onUnauthorized}:{onUnauthorized?:()=>void;load:(cursor:string|null)=>Promise<{items:{at:string;actorDisplay:string;actionLabel:string;summary:string}[];nextCursor:string|null}>}){
 const [rows,setRows]=useState<{at:string;actorDisplay:string;actionLabel:string;summary:string}[]>([]),[next,setNext]=useState<string|null>(null),[pending,setPending]=useState(true),[error,setError]=useState<Notice|null>(null);
 const seq=useRef(0);
 async function fetchPage(cursor:string|null,append=false){const id=++seq.current;setPending(true);setError(null);try{const p=await load(cursor);if(id!==seq.current)return;setRows(old=>append?[...old,...p.items]:p.items);setNext(p.nextCursor);}catch(e){if(id===seq.current){const n=notice(e);setError(n);if(n.status===401||n.status===403||n.status===404){setRows([]);setNext(null);if(n.status===401)onUnauthorized?.();}}}finally{if(id===seq.current)setPending(false);}}
 useEffect(()=>{void fetchPage(null);return()=>{seq.current++;};},[load]);
 return <section className="workspace-card admin-history"><h2>History</h2><Alert value={error}/>{pending&&!rows.length?<LoadingState message="Loading history…"/>:!rows.length&&!error?<p>No history available.</p>:rows.map((row,i)=><article key={i}><strong>{row.actionLabel}</strong><p>{row.actorDisplay} · <time dateTime={row.at}>{new Date(row.at).toLocaleString('en-IN')}</time></p><p>{row.summary}</p></article>)}{error&&<button className="text-button" onClick={()=>void fetchPage(null)}>Refresh history</button>}{next&&<button className="text-button" disabled={pending} onClick={()=>void fetchPage(next,true)}><LoadingLabel active={pending}>Load more</LoadingLabel></button>}</section>;
}
export type LogicalResult={resultRef:string};
type Pending={actor:string;action:string;payload:object&{requestKey:string}};
const pendingOperations=new Map<string,Pending>();
/** A location change must never discard a live or uncertain logical operation. */
export function workingLocationChangeBlocked(currentId?:string,requestedId?:string){return locationChangeBlocked(pendingOperations.size>0,recoveryWarning.hasInterrupted(),currentId,requestedId);}
export function canAutoSelectWorkingLocation(){return pendingOperations.size===0&&dirtyEditors.size===0;}
const logicalAttempts=new LogicalAttemptLock();
// Protect in-memory recovery context without persisting private form/payment data.
function warnBeforeUnload(event:BeforeUnloadEvent){if(pendingOperations.size){event.preventDefault();event.returnValue='';}}
function syncUnloadProtection(){
 recoveryWarning.setPending(pendingOperations.size>0);
 if(typeof window==='undefined')return;
 if(pendingOperations.size)window.addEventListener('beforeunload',warnBeforeUnload);
 else window.removeEventListener('beforeunload',warnBeforeUnload);
}
function removePending(key:string){pendingOperations.delete(key);syncUnloadProtection();}
export function clearLogicalOperations(){recoveryWarning.preserve();pendingOperations.clear();syncUnloadProtection();}
export function hasLogicalOperation(actor:string,action:string,scope:string){return pendingOperations.has(actor+'|'+action+'|'+scope);}
export function retainLogicalOperations(actor:string,actions:string[]){
 for(const [key,p] of pendingOperations){
  const payload=p.payload as Record<string,unknown>;
  const pricing=p.action==='products.pricing.edit'||p.action==='products.pricing.minimum_edit'||p.action==='products.cost.edit';
  const pricingRevoked=pricing&&(!actions.includes('products.master.view')||(('saleMinor'in payload||'mrpMinor'in payload||'discountApplicable'in payload||'taxClassId'in payload)&&(!actions.includes('products.pricing.view')||!actions.includes('products.pricing.edit')))||('minimumMinor'in payload&&(!actions.includes('products.pricing.view')||!actions.includes('products.pricing.minimum_edit')))||('purchaseMinor'in payload&&(!actions.includes('products.cost.view')||!actions.includes('products.cost.edit')))||('taxClassId'in payload&&!actions.includes('products.tax.view')));
  const saleQuote=payload.quoteInput as {payments?:Array<{mode:string}>;lines?:Array<{requestedUnitPriceMinor?:string;itemRuleRef?:string}>;billRuleRef?:string;couponCode?:string;deliveryDetails?:{photoStageId?:string}}|undefined;
  const saleRevoked=(p.action==='sales.pos.complete'||p.action==='estimates.convert')&&(!['sales.pos.view','sales.pos.quote','customers.lookup','products.pricing.view','locations.context'].every(k=>actions.includes(k))||!!saleQuote?.payments?.length&&!actions.includes('sales.pos.payment_record')||!!saleQuote?.payments?.some(v=>v.mode==='WALLET')&&!actions.includes('wallet.balance_view')||!!saleQuote?.lines?.some(v=>v.requestedUnitPriceMinor!==undefined)&&!actions.includes('sales.pos.price_override')||!!(saleQuote?.billRuleRef||saleQuote?.couponCode||saleQuote?.lines?.some(v=>v.itemRuleRef))&&(!actions.includes('sales.pos.discount_apply')||!actions.includes('discounts.apply'))||!!saleQuote?.deliveryDetails?.photoStageId&&!actions.includes('delivery.bookings.photo_upload'));
  const returnQuote=payload.quoteInput as {settlement?:Array<{kind:string}>}|undefined;
  const returnRevoked=p.action==='sales_returns.complete'&&(!['sales_returns.view','sales_returns.lookup','sales_returns.quote','sales_returns.complete','locations.context'].every(k=>actions.includes(k))||!!returnQuote?.settlement?.some(v=>v.kind==='RECORDED_REFUND')&&!actions.includes('sales_returns.refund_record')||!!returnQuote?.settlement?.some(v=>v.kind==='INTERNAL_STORE_CREDIT')&&!['sales_returns.credit_record','wallet.credit','customers.lookup'].every(k=>actions.includes(k)));
  const purchaseReturnRevoked=p.action==='purchase_returns.complete'&&(!['purchase_returns.view','purchase_returns.lookup','purchase_returns.quote','purchase_returns.complete','purchases.cost_view','locations.context'].every(k=>actions.includes(k))||!!returnQuote?.settlement?.some(v=>v.kind==='SUPPLIER_REFUND')&&!actions.includes('purchase_returns.refund_record')||!!returnQuote?.settlement?.some(v=>v.kind==='SUPPLIER_CREDIT')&&!actions.includes('purchase_returns.credit_record'));
  const journalRevoked=p.action.startsWith('journals.')&&(p.action.startsWith('journals.accounts.')?(!actions.includes('journals.accounts.view')||p.action==='journals.accounts.change_status'&&('code'in payload||'name'in payload)&&!actions.includes('journals.accounts.edit')):(!actions.includes('journals.view')||p.action!=='journals.post'&&!actions.includes('journals.accounts.lookup')||payload.correctionOf!=null&&!actions.includes('journals.correct')));
  const leadRevoked=p.action.startsWith('leads.')&&(!actions.includes('leads.view')||(p.action==='leads.create'&&!actions.includes('locations.context'))||(payload.customerId!=null||p.action==='leads.edit'&&Object.hasOwn(payload,'customerId'))&&!actions.includes('customers.lookup'));
  const conversionRevoked=p.action==='estimates.convert'&&(!actions.includes('estimates.view')||!actions.includes('sales.pos.complete'));
  const estimateRevoked=(p.action==='estimates.create'||p.action==='estimates.edit')&&(!['estimates.view','locations.context','customers.lookup','products.pricing.view'].every(k=>actions.includes(k))||!!saleQuote?.lines?.some(v=>v.requestedUnitPriceMinor!==undefined)&&!actions.includes('sales.pos.price_override')||!!(saleQuote?.billRuleRef||saleQuote?.lines?.some(v=>v.itemRuleRef))&&!actions.includes('discounts.apply'));
  const completeRevoked=p.action==='purchases.complete'&&(!actions.includes('purchases.cost_enter')||!actions.includes('purchases.cost_view')||!actions.includes('purchases.view'));
  const purchaseRevoked=(p.action==='purchases.create'||p.action==='purchases.edit')&&(!actions.includes('purchases.cost_enter')||(p.action==='purchases.edit'&&!actions.includes('purchases.cost_view'))||(Array.isArray(payload.proposedPayments)&&payload.proposedPayments.length>0&&!actions.includes('purchases.payment_record')));
  const salaryRevoked=(p.action==='employees.create'||p.action==='employees.edit')&&'salarySettings' in payload&&(!actions.includes('employees.payroll_settings.view')||!actions.includes('employees.payroll_settings.manage'));
  const deliveryRevoked=(p.action==='delivery.bookings.create'||p.action==='delivery.bookings.edit')&&((payload.customerId!=null&&!actions.includes('customers.lookup'))||('photoStageId' in payload&&!actions.includes('delivery.bookings.photo_upload')));
  if(journalRevoked||leadRevoked||returnRevoked||purchaseReturnRevoked||conversionRevoked||estimateRevoked||saleRevoked||financeSaleRecoveryRevoked(p.action,payload,actions)||deliveryRevoked||(p.action==='finance.providers.manage'&&!actions.includes('finance.providers.view'))||p.actor!==actor||(p.action==='wallet.credit'&&(!actions.includes('customers.lookup')||!actions.includes('locations.context')))||(p.action==='discounts.rules.manage'&&!actions.includes('discounts.rules.view'))||(p.action==='discounts.coupons.manage'&&!actions.includes('discounts.coupons.view'))||(p.action.startsWith('stock_transfers.')&&!actions.includes('stock_transfers.view'))||salaryRevoked||completeRevoked||purchaseRevoked||pricingRevoked||(p.action==='products.tax.manage'&&!actions.includes('products.tax.view'))||!actions.includes(p.action==='attendance.own.clock_out'?'attendance.own.mark':p.action)||((p.action==='attendance.own.mark'||p.action==='attendance.own.clock_out')&&!actions.includes('employees.portal.access'))||(p.action==='attendance.payroll.issue'&&(!actions.includes('attendance.payroll.view')||!actions.includes('attendance.payroll.review')))||(p.action==='attendance.payroll_policy.manage'&&!actions.includes('attendance.payroll_policy.view'))||(p.action==='attendance.settings.manage'&&!actions.includes('attendance.settings.view'))||(p.action==='attendance.roster.manage'&&!actions.includes('attendance.roster.view'))||(p.action.startsWith('identity.users.')&&!actions.includes('identity.users.view'))||(p.action.startsWith('identity.roles.')&&!actions.includes('identity.roles.view'))||(p.action==='identity.users.create'&&!actions.includes('identity.users.assign_role'))||((p.action==='identity.roles.create'||p.action==='identity.roles.change_status')&&!actions.includes('identity.roles.manage_grants'))||(p.action==='identity.roles.edit'&&'actionKeys' in payload&&!actions.includes('identity.roles.manage_grants'))||(p.action==='identity.users.edit'&&'roleId' in payload&&!actions.includes('identity.users.assign_role'))||(p.action==='locations.assign_scope'&&!actions.includes('identity.users.view'))||((p.action==='employees.edit'||p.action==='employees.change_status')&&!actions.includes('employees.view'))||((p.action==='locations.edit'||p.action==='locations.change_status')&&!actions.includes('locations.view'))||((p.action==='products.master.edit'||p.action==='products.master.status')&&!actions.includes('products.master.view'))||(p.action==='products.image.upload'&&(!actions.includes('products.master.view')||!actions.includes('products.master.edit')))||(p.action==='locations.registration.manage'&&'registrationId' in payload&&(!actions.includes('locations.view')||!actions.includes('locations.edit')))){recoveryWarning.preserve();removePending(key);}
 }
}
export function useLogicalMutation<T extends object>(action:string,execute:(payload:T&{requestKey:string})=>Promise<LogicalResult>,onConfirmed:(ref:string)=>void,onUnauthorized:()=>void,actor:string,scope:string,checkOperation:(key:string,action:string,payload:T&{requestKey:string})=>Promise<LogicalResult>=identityApi.operation,definitiveRejection?:(notice:Notice)=>boolean){
 const key=actor+'|'+action+'|'+scope;
 const restored=pendingOperations.get(key)?.payload as (T&{requestKey:string})|undefined;
 const [state,setState]=useState<'idle'|'pending'|'unknown'|'checking'>(()=>restored?'unknown':'idle'),[error,setError]=useState<Notice|null>(null);
 const saved=useRef<(T&{requestKey:string})|null>(restored??null),busy=useRef(false),mounted=useRef(true);
 const [statusChecked,setStatusChecked]=useState(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 async function send(payload:T&{requestKey:string}){
  if(busy.current||pendingOperations.get(key)?.payload!==payload)return;
  if(!logicalAttempts.acquire(payload)){setError({message:'The original request is still being processed. Check its status again shortly.'});return;}
  busy.current=true;setStatusChecked(false);setState('pending');setError(null);
  try{const result=await execute(payload);publishWorkspaceHint(action);if(!mounted.current||pendingOperations.get(key)?.payload!==payload)return;removePending(key);saved.current=null;setState('idle');onConfirmed(result.resultRef);}
  catch(e){if(!mounted.current||pendingOperations.get(key)?.payload!==payload)return;const n=notice(e);setError(n);if(n.status===401){recoveryWarning.preserve();removePending(key);saved.current=null;setState('idle');onUnauthorized();}else if(n.status===0||((n.status??500)>=500&&!definitiveRejection?.(n))){setState('unknown');}else{removePending(key);saved.current=null;setState('idle');}}
  finally{logicalAttempts.release(payload);busy.current=false;}
 }
 function submit(payload:T){if(busy.current||saved.current||pendingOperations.has(key))return;if(!recoveryWarning.canStartNew()){setError({message:'Check the previous unconfirmed change in its record or history and acknowledge the recovery notice before submitting a new change.'});return;}if(pendingOperations.size>=32){setError({message:'Resolve an earlier unconfirmed change before starting another.'});return;}try{const next={...payload,requestKey:crypto.randomUUID()};pendingOperations.set(key,{actor,action,payload:next});syncUnloadProtection();saved.current=next;void send(next);}catch{setError({message:'A secure request could not be created. Use the approved secure application connection.'});}}
 async function check(){
  const payload=saved.current;
  if(busy.current||!payload||pendingOperations.get(key)?.payload!==payload)return;
  if(!logicalAttempts.acquire(payload)){setError({message:'The original request is still being processed. Check its status again shortly.'});return;}
  busy.current=true;setState('checking');setError(null);
  try{const r=await checkOperation(payload.requestKey,action,payload);publishWorkspaceHint(action);if(!mounted.current||pendingOperations.get(key)?.payload!==payload)return;removePending(key);saved.current=null;setState('idle');onConfirmed(r.resultRef);}
  catch(e){if(!mounted.current||pendingOperations.get(key)?.payload!==payload)return;const n=notice(e);if(n.status===401){recoveryWarning.preserve();removePending(key);saved.current=null;setState('idle');onUnauthorized();}else if(n.status===403||n.code==='ACCESS_DENIED'||n.code==='GRANT_EXCEEDS_ACCESS'){recoveryWarning.preserve();removePending(key);saved.current=null;setState('idle');setError(n);}else{setStatusChecked(true);setState('unknown');setError(n.status===404?{message:'The change is not confirmed yet. Check again or retry the same request.'}:n);}}
  finally{logicalAttempts.release(payload);busy.current=false;}
 }
 return {state,error,submit,check,canRetry:statusChecked,retry:()=>{if(saved.current){if(statusChecked)void send(saved.current);else void check();}},clearError:()=>setError(null),locked:state!=='idle'};
}
export function UnknownActions({mutation}:{mutation:{state:string;check:()=>void;retry:()=>void;canRetry?:boolean}}){
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(mutation.state==='unknown'){heading.current?.focus({preventScroll:true});heading.current?.parentElement?.scrollIntoView({block:'center'});}},[mutation.state]);
 if(mutation.state!=='unknown'&&mutation.state!=='checking')return null;
 return <section className="workspace-card admin-unknown"><h2 ref={heading} tabIndex={-1}>Change not confirmed</h2><p>Check its status before trying again. Retrying uses the same request, not a new change. Keep this tab open until you resolve the result.</p><div className="admin-actions"><button className="primary-button" disabled={mutation.state==='checking'} onClick={mutation.check}><LoadingLabel active={mutation.state==='checking'}>{mutation.state==='checking'?'Checking…':'Check status'}</LoadingLabel></button><button className="secondary-button" disabled={mutation.state==='checking'||mutation.canRetry===false} onClick={mutation.retry}>Retry same request</button></div></section>;
}
