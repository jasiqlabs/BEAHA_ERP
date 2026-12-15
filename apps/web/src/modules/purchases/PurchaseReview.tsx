import {useEffect,useRef,useState} from 'react';
import type {AuthMe,PurchaseQuoteResult,PurchaseCompletionRequest} from '@beaha/contracts';
import {Alert,Busy,Title,UnknownActions,notice,useLogicalMutation} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {P,purchaseApi} from './purchase-api.ts';
import {rupees} from './purchase-money.ts';
import './purchases.css';
type Props={me:AuthMe;id:string;version:string;locationId:string;invoice:string;locationName:string;onUnauthorized:()=>void;onCancel:()=>void;onDone:()=>void;onTaxSettings?:()=>void};
/** A reviewed amount is server-owned. No positive confirmation from client arithmetic or a draft. */
export function PurchaseReview({me,id,version,locationId,invoice,locationName,onUnauthorized,onCancel,onDone,onTaxSettings}:Props){
 const [q,setQ]=useState<PurchaseQuoteResult|null>(null),[busy,setBusy]=useState(false),[err,setErr]=useState<Notice|null>(null),[confirm,setConfirm]=useState(false),[saved,setSaved]=useState(false);
 const seq=useRef(0),loading=useRef(false);
 useEffect(()=>()=>{seq.current++;},[]);
 const mutation=useLogicalMutation<Omit<PurchaseCompletionRequest,'requestKey'>>(P.complete,p=>purchaseApi.complete(id,p,me.csrfToken),()=>setSaved(true),onUnauthorized,me.user.id,locationId+'|'+id,purchaseApi.operation);
 const permitted=[P.complete,P.view,P.cost,P.enter].every(k=>me.deliveredActions.includes(k));
 async function review(){if(loading.current||mutation.locked||!permitted)return;const s=++seq.current;loading.current=true;setBusy(true);setQ(null);setErr(null);mutation.clearError();setConfirm(false);
  try{const result=await purchaseApi.quote(id,version,me.csrfToken);if(s===seq.current)setQ(result);}catch(e){if(s===seq.current){const n=notice(e);setErr(n);if(n.status===401)onUnauthorized();}}finally{if(s===seq.current){loading.current=false;setBusy(false);}}
 }
 function post(){if(!permitted||!confirm||mutation.locked||q?.state!=='REVIEWED'||mutation.error)return;setConfirm(false);mutation.submit({expectedVersion:q.expectedVersion,reviewedPolicyFingerprint:q.reviewedPolicyFingerprint});}
 if(!permitted)return <section className="workspace-card"><p role="alert">Purchase completion is unavailable in your current access.</p><button type="button" className="secondary-button" onClick={onCancel}>Return to draft</button></section>;
 if(saved)return <section className="workspace-card purchase-form"><h2 role="status">Purchase completed</h2><p>The purchase is confirmed. Eligible stock and recorded payments were posted with it.</p><button className="primary-button" type="button" onClick={onDone}>View purchase</button></section>;
 return <><Title title="Review purchase" subtitle={invoice+' · '+locationName} back={mutation.locked||busy?undefined:onCancel}/>
 <section className="workspace-card purchase-form"><h2>Verify totals before completion</h2><p className="workspace-note">The current saved draft, tax setup and payment allocations will be checked. No stock or payment is posted by reviewing.</p>{!mutation.locked&&<div className="admin-actions"><button type="button" className="primary-button" disabled={busy} onClick={()=>void review()}>{q?'Review current totals':'Review totals'}</button><button type="button" className="secondary-button" disabled={busy} onClick={onCancel}>Return to draft</button></div>}</section>
 {busy&&<Busy message="Checking purchase totals…"/>}<Alert value={err}/><Alert value={mutation.error}/>
 {q?.state==='CONFIG_REQUIRED'&&<section className="workspace-card purchase-form"><h2>Tax setup required</h2><p role="status">{q.message}</p><p className="workspace-note">The draft remains saved. After the applicable setup has been verified, return to the draft, review the supplier invoice facts and review the totals again. No stock or payment has been posted.</p>{onTaxSettings&&!mutation.locked&&!busy&&<button type="button" className="secondary-button" onClick={onTaxSettings}>Open Tax settings</button>}</section>}
 {q?.state==='REVIEWED'&&!mutation.locked&&!mutation.error&&<><section className="workspace-card purchase-form"><h2>Reviewed lines</h2>{q.lines.map((l,i)=><article className="purchase-line" key={i}><strong>{l.productName}</strong><p>{l.qty} {l.unitLabel} · Unit cost ₹{rupees(l.unitCostMinor)}</p><p>Discount ₹{rupees(l.discountMinor)} · Taxable ₹{rupees(l.taxableMinor)}</p>{l.components.map((c,j)=><p key={j}>{c.label} ₹{rupees(c.amountMinor)}</p>)}<strong>Line total ₹{rupees(l.payableMinor)}</strong></article>)}</section><section className="workspace-card purchase-form"><h2>Reviewed totals</h2><dl className="purchase-facts"><dt>Tax</dt><dd>₹{rupees(q.taxMinor)}</dd><dt>Payable</dt><dd>₹{rupees(q.payableMinor)}</dd><dt>Proposed payment</dt><dd>₹{rupees(q.paidMinor)}</dd><dt>Outstanding</dt><dd>₹{rupees(q.outstandingMinor)}</dd></dl>{confirm?<section className="purchase-confirm"><h3>Complete this purchase?</h3><p>Eligible stock and recorded payments will be posted together. Completed purchase facts cannot be edited.</p><div className="admin-actions"><button className="primary-button" type="button" onClick={post}>Confirm completion</button><button className="secondary-button" type="button" onClick={()=>setConfirm(false)}>Cancel</button></div></section>:<button className="primary-button" type="button" onClick={()=>setConfirm(true)}>Complete purchase</button>}</section></>}
 {mutation.state==='pending'&&<Busy message="Completing purchase…"/>}<UnknownActions mutation={mutation}/>
 {mutation.error&&!mutation.locked&&<p role="status" className="workspace-note">Return to the draft or review current totals again before making another attempt.</p>}</>;
}
