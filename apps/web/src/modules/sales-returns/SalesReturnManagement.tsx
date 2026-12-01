import {FormInputFault,formInputMessage} from '../../shared/api.ts';
import {useEffect,useRef,useState} from 'react';
import type {AuthMe,LocationOption,ReturnEligibleDetail,ReturnEligibleLine,ReturnInvoiceCandidate,ReturnReviewResult,ReturnSelection,ReturnCompleteInput,ReturnConfirmed,ReturnSettlementInput} from '@beaha/contracts';
import {Alert,Busy,Field,ReadField,Title,notice,useLogicalMutation,UnknownActions,useUnsavedDraft} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {displayMinor,displaySignedMinor,rupeesToMinor} from '../sales/pos-response.ts';
import {returnApi,scaledQuantity,quantityText} from './return-api.ts';
import './returns.css';

type Props={me:AuthMe;workingLocation?:LocationOption;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
type Draft={resalable:string;damaged:string;service:string;units:Record<string,'RESALABLE'|'NON_RESALABLE'|''>};
const blank=():Draft=>({resalable:'',damaged:'',service:'',units:{}});
function selected(lines:ReturnEligibleLine[],draft:Record<string,Draft>):ReturnSelection[]{
 const result:ReturnSelection[]=[];
 for(const l of lines){const d=draft[l.sourceLineId]??blank(),remaining=scaledQuantity(l.remainingBaseQty)!;
  if(l.serialized){for(const c of ['RESALABLE','NON_RESALABLE'] as const){const refs=l.eligibleUnits.filter(u=>d.units[u.unitRef]===c).map(u=>u.unitRef).sort();if(refs.length)result.push({sourceLineId:l.sourceLineId,baseQty:String(refs.length),unitRefs:refs,condition:c});}continue;}
  const choices=l.kind==='SERVICE'?[['NOT_APPLICABLE',d.service] as const]:[['RESALABLE',d.resalable] as const,['NON_RESALABLE',d.damaged] as const];
  let total=0n;for(const [condition,value] of choices){if(!value.trim())continue;const q=scaledQuantity(value.trim());if(q===null||q===0n)throw new FormInputFault('Enter a positive base quantity with up to six decimal places.');total+=q;result.push({sourceLineId:l.sourceLineId,baseQty:quantityText(q),unitRefs:[],condition});}
  if(total>remaining)throw new FormInputFault('The selected quantity exceeds the remaining quantity for '+l.productName+'.');
 }
 if(!result.length||result.length>100)throw new FormInputFault('Select between 1 and 100 eligible return items.');
 return result;
}
export function SalesReturnManagement(p:Props){
 const branch=p.workingLocation,allowed=['sales_returns.view','sales_returns.lookup','locations.context'].every(k=>p.me.deliveredActions.includes(k));
 if(!allowed||!branch?.active||branch.type!=='BRANCH')return <main className="workspace-content return-page"><Title title="Sales returns" back={()=>p.onNavigate('/home')}/><section className="workspace-card return-panel"><p role="alert">{!allowed?'Sales returns are unavailable with your current permissions.':'Choose an active retail branch to find the original invoice.'}</p>{allowed&&<button className="primary-button" onClick={()=>p.onNavigate('/working-location')}>Choose branch</button>}</section></main>;
 return <ReturnWorkspace key={JSON.stringify([p.me.user.id,p.me.policyVersion,branch.id])} {...p} branch={branch}/>;
}
function ReturnWorkspace(p:Props&{branch:LocationOption}){
 const canReview=p.me.deliveredActions.includes('sales_returns.quote'),[invoice,setInvoice]=useState(''),[matches,setMatches]=useState<ReturnInvoiceCandidate[]|null>(null),[detail,setDetail]=useState<ReturnEligibleDetail|null>(null),[draft,setDraft]=useState<Record<string,Draft>>({}),[reason,setReason]=useState(''),[lookupBusy,setBusy]=useState(false),[error,setError]=useState<Notice|null>(null),[review,setReview]=useState<ReturnReviewResult|null>(null);
 const actions=p.me.deliveredActions,canComplete=canReview&&actions.includes('sales_returns.complete'),canRefund=canComplete&&actions.includes('sales_returns.refund_record'),canCredit=canComplete&&['sales_returns.credit_record','wallet.credit','customers.lookup'].every(k=>actions.includes(k));
 const [refund,setRefund]=useState(''),[credit,setCredit]=useState(''),[mode,setMode]=useState(''),[reference,setReference]=useState(''),[confirmOpen,setConfirmOpen]=useState(false),[settlementError,setSettlementError]=useState<Notice|null>(null),[confirmed,setConfirmed]=useState<ReturnConfirmed|null>(null);
 const resultRef=useRef<ReturnConfirmed|null>(null);
 type CompletionPayload=Omit<ReturnCompleteInput,'requestKey'>&{expectedInvoice:string;expectedTotalMinor:string};
 useUnsavedDraft(!confirmed&&(!!reason.trim()||!!refund||!!credit||!!reference||confirmOpen||Object.keys(draft).length>0));
 const mutation=useLogicalMutation<CompletionPayload>('sales_returns.complete',async payload=>{
  const {expectedInvoice,expectedTotalMinor,...input}=payload;
  const result=await returnApi.complete(input,p.me.csrfToken,{invoiceDisplay:expectedInvoice,totalMinor:expectedTotalMinor});
  resultRef.current=result;return {resultRef:result.returnRef};
 },()=>{const result=resultRef.current;if(!result)return;setConfirmed(result);resetDetail();setMatches(null);setInvoice('');setError(null);},p.onUnauthorized,p.me.user.id,p.branch.id,async (key,_action,payload)=>{const result=await returnApi.operation(key,{invoiceDisplay:payload.expectedInvoice,totalMinor:payload.expectedTotalMinor,settlement:payload.quoteInput.settlement});resultRef.current=result;return {resultRef:result.returnRef};});
 const busy=lookupBusy||mutation.locked;
 const seq=useRef(0),active=useRef(false);
 useEffect(()=>()=>{seq.current++;active.current=false;},[]);
 function clearSettlement(){setRefund('');setCredit('');setMode('');setReference('');setConfirmOpen(false);setSettlementError(null);mutation.clearError();}
 function clearReview(){setReview(null);clearSettlement();}
 function resetDetail(){setDetail(null);setDraft({});setReason('');clearReview();}
 function failure(e:unknown){const n=notice(e);setError(n);if(n.status===401||n.status===403||n.status===404){resetDetail();setMatches(null);if(n.status===401)p.onUnauthorized();}}
 async function run<T>(work:()=>Promise<T>,apply:(v:T)=>void){if(active.current||mutation.locked)return;const i=++seq.current;active.current=true;setBusy(true);setError(null);try{const v=await work();if(i===seq.current)apply(v);}catch(e){if(i===seq.current)failure(e);}finally{if(i===seq.current){active.current=false;setBusy(false);}}}
 function search(){if(active.current||mutation.locked)return;resetDetail();setMatches(null);if(!invoice.trim()){setError({message:'Enter the original invoice number.',field:'return-invoice'});return;}void run(()=>returnApi.candidates(p.branch.id,invoice.trim()),v=>setMatches(v.items));}
 function open(sale:ReturnInvoiceCandidate){if(active.current||mutation.locked)return;resetDetail();void run(()=>returnApi.detail(p.branch.id,sale.saleRef),setDetail);}
 function update(id:string,change:Partial<Draft>){if(busy)return;clearReview();setDraft(old=>({...old,[id]:{...(old[id]??blank()),...change}}));setError(null);}
 function submit(){if(!canReview||!detail||active.current||mutation.locked)return;setReview(null);setConfirmOpen(false);setSettlementError(null);mutation.clearError();let lines:ReturnSelection[];try{lines=selected(detail.lines,draft);if(!reason.trim())throw new FormInputFault('Enter the reason for this return.');}catch(e){setError({message:formInputMessage(e,'Review the return items.')});return;}
  void run(()=>returnApi.review({branchId:p.branch.id,originalSaleRef:detail.saleRef,lines,reason:reason.trim(),settlement:[]},detail.invoiceDisplay,p.me.csrfToken),setReview);
 }
 function settlementEntries():ReturnSettlementInput[]{
  if(!canComplete||review?.status!=='REVIEWED')throw new FormInputFault('Review the return before recording a settlement.');
  const r=refund.trim()?rupeesToMinor(refund.trim()):'0',c=credit.trim()?rupeesToMinor(credit.trim()):'0';
  if(r===null||c===null)throw new FormInputFault('Enter valid refund and store-credit amounts with up to two decimal places.');
  if((r!=='0'&&!canRefund)||(c!=='0'&&!canCredit))throw new FormInputFault('Permission is required for this settlement.');
  if(BigInt(r)+BigInt(c)>BigInt(review.maximumSettlementMinor))throw new FormInputFault('The settlement exceeds the verified maximum settlement.');
  const out:ReturnSettlementInput[]=[];
  if(r!=='0')out.push({kind:'RECORDED_REFUND',amountMinor:r,...(mode.trim()?{modeLabel:mode.trim()}:{}),...(reference.trim()?{reference:reference.trim()}: {})});
  if(c!=='0')out.push({kind:'INTERNAL_STORE_CREDIT',amountMinor:c});
  return out;
 }
 function reviewSettlement(){if(busy)return;setSettlementError(null);mutation.clearError();try{settlementEntries();setConfirmOpen(true);}catch(e){setSettlementError({message:formInputMessage(e,'Review the settlement amounts.')});}}
 function confirmReturn(){if(busy||!confirmOpen||!canComplete||!detail||review?.status!=='REVIEWED')return;setSettlementError(null);
  try{const entries=settlementEntries();mutation.submit({quoteInput:{branchId:p.branch.id,originalSaleRef:detail.saleRef,lines:review.selection,reason:reason.trim(),settlement:entries},reviewedFingerprint:review.fingerprint,expectedInvoice:detail.invoiceDisplay,expectedTotalMinor:review.returnMinor});}
  catch(e){setSettlementError({message:formInputMessage(e,'Review the settlement amounts.')});}
 }
 return <main className="workspace-content return-page">
 <Title title="Sales returns" subtitle={p.branch.name+' · Original invoice eligibility'} back={busy?undefined:detail?()=>{resetDetail();setError(null);}:()=>p.onNavigate('/home')}/>
 <UnknownActions mutation={mutation}/><Alert value={mutation.error}/>
 {confirmed&&<section className="workspace-card return-panel" aria-label="Return confirmation"><h2>Return confirmed</h2><p role="status">The return has been recorded successfully.</p><div className="return-grid"><ReadField label="Return number" value={confirmed.returnNumber}/><ReadField label="Original invoice" value={confirmed.originalInvoiceDisplay}/><ReadField label="Return total" value={displayMinor(confirmed.totalMinor)}/><ReadField label="Recorded refund" value={displayMinor(confirmed.refundMinor)}/><ReadField label="Store credit" value={displayMinor(confirmed.creditMinor)}/></div><div className="return-actions"><button className="primary-button" onClick={()=>setConfirmed(null)}>Start another return</button>{actions.includes('sales_returns.history')&&<button className="secondary-button" onClick={()=>p.onNavigate('/sales-returns/history/'+confirmed.returnRef)}>View recorded return</button>}</div></section>}
 {mutation.state==='pending'&&<Busy message="Recording return…"/>}
 {!confirmed&&!detail&&<form className="workspace-card return-panel" onSubmit={e=>{e.preventDefault();search();}}>
 <h2>Find original invoice</h2><Field label="Original invoice number" id="return-invoice" error={error}><input id="return-invoice" className="admin-input" value={invoice} onChange={e=>{setInvoice(e.target.value);setMatches(null);setError(null);}} maxLength={120} disabled={busy} placeholder="Enter invoice number"/></Field>
 <div className="return-actions"><button className="primary-button" disabled={busy}>Find invoice</button></div></form>}
 {!confirmed&&!detail&&<Alert value={error?.field==='return-invoice'?null:error}/>} {lookupBusy&&<Busy message="Checking return eligibility…"/>}
 {!confirmed&&!detail&&!busy&&matches&&<section className="workspace-card return-panel"><h2>Matching invoices</h2>{!matches.length?<p>No matching invoice is available in this branch.</p>:matches.map(m=><article className="return-row" key={m.saleRef}><div><strong>{m.invoiceDisplay}</strong><p>{m.customerName} · {m.businessDate}</p><p>Original bill: {displayMinor(m.payableMinor)}</p></div><button className="secondary-button" onClick={()=>open(m)}>Select invoice</button></article>)}</section>}
 {!confirmed&&detail&&<><section className="workspace-card return-panel"><h2>Original invoice</h2><div className="return-grid"><ReadField label="Invoice number" value={detail.invoiceDisplay}/><ReadField label="Customer" value={detail.customerName}/><ReadField label="Invoice date" value={detail.businessDate}/><ReadField label="Original bill total" value={displayMinor(detail.originalPayableMinor)}/><ReadField label="Recorded customer payment" value={displayMinor(detail.originalPaidMinor)}/></div>{detail.financeLinked&&<p className="workspace-note">Finance-linked invoice. Verified finance return rules are required.</p>}</section>
 <form className="workspace-card return-panel" onSubmit={e=>{e.preventDefault();submit();}}><h2>Eligible original items</h2><p className="workspace-note">Select the quantity and condition. The original invoice is not changed.</p>
 {detail.lines.map((l,i)=>{const d=draft[l.sourceLineId]??blank(),enabled=canReview&&!busy&&scaledQuantity(l.remainingBaseQty)!>0n;return <article className="return-item" key={l.sourceLineId}><h3>{l.productName}</h3><p>Original: {l.originalBaseQty} base units · Remaining: {l.remainingBaseQty} base units</p>
 {l.serialized?l.eligibleUnits.length?l.eligibleUnits.map((u,j)=><div className="return-row" key={u.unitRef}><div><strong>Serial: {u.serialDisplay}</strong>{u.imeis.map(im=><p key={im}>IMEI: {im}</p>)}</div><Field label="Item condition" id={'unit-'+i+'-'+j}><select id={'unit-'+i+'-'+j} className="admin-select" disabled={!enabled} value={d.units[u.unitRef]??''} onChange={e=>update(l.sourceLineId,{units:{...d.units,[u.unitRef]:e.target.value as Draft['units'][string]}})}><option value="">Not selected</option><option value="RESALABLE">Resalable</option><option value="NON_RESALABLE">Damaged / not resalable</option></select></Field></div>):<p>No eligible physical items remain.</p>:<div className="return-grid">{(l.kind==='SERVICE'?(['service'] as const):(['resalable','damaged'] as const)).map(k=><Field key={k} id={'qty-'+i+'-'+k} label={k==='service'?'Service return quantity':k==='resalable'?'Resalable quantity':'Damaged quantity'}><input className="admin-input" id={'qty-'+i+'-'+k} inputMode="decimal" value={d[k]} disabled={!enabled} maxLength={19} onChange={e=>update(l.sourceLineId,{[k]:e.target.value})}/></Field>)}</div>}</article>;})}
 {canReview?<><Field label="Reason for return" id="return-reason"><textarea id="return-reason" className="admin-input" maxLength={500} rows={3} value={reason} disabled={busy} onChange={e=>{setReason(e.target.value);clearReview();setError(null);}}/></Field><Alert value={error}/><div className="return-actions"><button className="primary-button" disabled={busy}>Review return</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>{resetDetail();setError(null);}}>Choose another invoice</button></div></>:<p className="workspace-note">Read-only access. You do not have permission to review a return.</p>}
 </form>{review&&<section className="workspace-card return-panel" aria-label="Return review"><h2>Return review</h2><p role="status">{review.message}</p>{review.status==='REVIEWED'&&<><div className="return-grid"><ReadField label="Reviewed return value" value={displayMinor(review.returnMinor)}/><ReadField label="Verified maximum settlement" value={displayMinor(review.maximumSettlementMinor)}/>{review.documentRoundingMinor&&review.documentRoundingMinor!=='0'&&<ReadField label="Allocated original invoice round-off" value={displaySignedMinor(review.documentRoundingMinor)}/>}</div><p className="workspace-note">Separate refund or store-credit permission and confirmation are required.</p>{review.allocations.map(a=><article className="return-row" key={a.sourceLineId}><div><strong>{detail.lines.find(l=>l.sourceLineId===a.sourceLineId)?.productName??'Original item'}</strong><p>Returned quantity: {a.amounts.baseQty} · Tax: {displayMinor(String(BigInt(a.amounts.cgstMinor)+BigInt(a.amounts.sgstMinor)+BigInt(a.amounts.igstMinor)))} · Discount: {displayMinor(a.amounts.discountMinor)}</p></div><strong>{displayMinor(a.amounts.linePayableMinor)}</strong></article>)}
 {canComplete&&<section className="return-item" aria-label="Return settlement"><h3>Settlement</h3><p className="workspace-note">Record an authorized refund already made, or issue internal store credit. No external refund is initiated by this application.</p>
 <div className="return-grid">{canRefund&&<Field label="Recorded refund (₹)" id="return-refund"><input id="return-refund" className="admin-input" inputMode="decimal" maxLength={20} value={refund} disabled={busy||confirmOpen} onChange={e=>{setRefund(e.target.value);setSettlementError(null);}} placeholder="0.00"/></Field>}{canCredit&&<Field label="Store credit (₹)" id="return-credit"><input id="return-credit" className="admin-input" inputMode="decimal" maxLength={20} value={credit} disabled={busy||confirmOpen} onChange={e=>{setCredit(e.target.value);setSettlementError(null);}} placeholder="0.00"/></Field>}</div>
 {canRefund&&refund.trim()&&rupeesToMinor(refund.trim())!=='0'&&<div className="return-grid"><Field label="Recorded refund mode (optional)" id="return-mode"><input id="return-mode" className="admin-input" maxLength={120} value={mode} disabled={busy||confirmOpen} onChange={e=>setMode(e.target.value)}/></Field><Field label="Refund reference (optional)" id="return-reference"><input id="return-reference" className="admin-input" maxLength={160} value={reference} disabled={busy||confirmOpen} onChange={e=>setReference(e.target.value)}/></Field></div>}
 {!canRefund&&!canCredit&&<p className="workspace-note">You do not have refund or store-credit permission. Only a verified return with no settlement may be confirmed.</p>}
 <Alert value={settlementError}/>
 {!confirmOpen?<button className="primary-button" disabled={busy} onClick={reviewSettlement}>Review settlement</button>:<section className="return-item" aria-label="Confirm return"><h3>Confirm return</h3><div className="return-grid"><ReadField label="Return value" value={displayMinor(review.returnMinor)}/><ReadField label="Recorded refund" value={displayMinor(refund.trim()?rupeesToMinor(refund.trim())??'0':'0')}/><ReadField label="Store credit" value={displayMinor(credit.trim()?rupeesToMinor(credit.trim())??'0':'0')}/></div><p>Confirmation will record the return, eligible stock changes and authorized settlement together. Verified posting evidence is required.</p><div className="return-actions"><button className="primary-button" disabled={busy} onClick={confirmReturn}>Confirm return</button><button className="secondary-button" disabled={busy} onClick={()=>{setConfirmOpen(false);mutation.clearError();}}>Edit settlement</button></div></section>}
 </section>}</>}<p>Selected items checked against the original invoice. No refund or stock change has been made.</p><button className="secondary-button" disabled={busy} onClick={clearReview}>Back to selection</button></section>}</>}
 </main>;
}
