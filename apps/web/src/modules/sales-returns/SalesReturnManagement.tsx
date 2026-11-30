import {useEffect,useRef,useState} from 'react';
import type {AuthMe,LocationOption,ReturnEligibleDetail,ReturnEligibleLine,ReturnInvoiceCandidate,ReturnReviewResult,ReturnSelection} from '@beaha/contracts';
import {Alert,Busy,Field,ReadField,Title,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {displayMinor,displaySignedMinor} from '../sales/pos-response.ts';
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
  let total=0n;for(const [condition,value] of choices){if(!value.trim())continue;const q=scaledQuantity(value.trim());if(q===null||q===0n)throw new Error('Enter a positive base quantity with up to six decimal places.');total+=q;result.push({sourceLineId:l.sourceLineId,baseQty:quantityText(q),unitRefs:[],condition});}
  if(total>remaining)throw new Error('The selected quantity exceeds the remaining quantity for '+l.productName+'.');
 }
 if(!result.length||result.length>100)throw new Error('Select between 1 and 100 eligible return items.');
 return result;
}
export function SalesReturnManagement(p:Props){
 const branch=p.workingLocation,allowed=['sales_returns.view','sales_returns.lookup','locations.context'].every(k=>p.me.deliveredActions.includes(k));
 if(!allowed||!branch?.active||branch.type!=='BRANCH')return <main className="workspace-content return-page"><Title title="Sales returns" back={()=>p.onNavigate('/home')}/><section className="workspace-card return-panel"><p role="alert">{!allowed?'Sales returns are unavailable with your current permissions.':'Choose an active retail branch to find the original invoice.'}</p>{allowed&&<button className="primary-button" onClick={()=>p.onNavigate('/working-location')}>Choose branch</button>}</section></main>;
 return <ReturnWorkspace key={JSON.stringify([p.me.user.id,p.me.policyVersion,branch.id])} {...p} branch={branch}/>;
}
function ReturnWorkspace(p:Props&{branch:LocationOption}){
 const canReview=p.me.deliveredActions.includes('sales_returns.quote'),[invoice,setInvoice]=useState(''),[matches,setMatches]=useState<ReturnInvoiceCandidate[]|null>(null),[detail,setDetail]=useState<ReturnEligibleDetail|null>(null),[draft,setDraft]=useState<Record<string,Draft>>({}),[reason,setReason]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState<Notice|null>(null),[review,setReview]=useState<ReturnReviewResult|null>(null);
 const seq=useRef(0),active=useRef(false);
 useEffect(()=>()=>{seq.current++;active.current=false;},[]);
 function resetDetail(){setDetail(null);setDraft({});setReason('');setReview(null);}
 function failure(e:unknown){const n=notice(e);setError(n);if(n.status===401||n.status===403||n.status===404){resetDetail();setMatches(null);if(n.status===401)p.onUnauthorized();}}
 async function run<T>(work:()=>Promise<T>,apply:(v:T)=>void){if(active.current)return;const i=++seq.current;active.current=true;setBusy(true);setError(null);try{const v=await work();if(i===seq.current)apply(v);}catch(e){if(i===seq.current)failure(e);}finally{if(i===seq.current){active.current=false;setBusy(false);}}}
 function search(){if(active.current)return;resetDetail();setMatches(null);if(!invoice.trim()){setError({message:'Enter the original invoice number.',field:'return-invoice'});return;}void run(()=>returnApi.candidates(p.branch.id,invoice.trim()),v=>setMatches(v.items));}
 function open(sale:ReturnInvoiceCandidate){if(active.current)return;resetDetail();void run(()=>returnApi.detail(p.branch.id,sale.saleRef),setDetail);}
 function update(id:string,change:Partial<Draft>){setReview(null);setDraft(old=>({...old,[id]:{...(old[id]??blank()),...change}}));setError(null);}
 function submit(){if(!canReview||!detail||active.current)return;setReview(null);let lines:ReturnSelection[];try{lines=selected(detail.lines,draft);if(!reason.trim())throw new Error('Enter the reason for this return.');}catch(e){setError({message:e instanceof Error?e.message:'Review the return items.'});return;}
  void run(()=>returnApi.review({branchId:p.branch.id,originalSaleRef:detail.saleRef,lines,reason:reason.trim(),settlement:[]},detail.invoiceDisplay,p.me.csrfToken),setReview);
 }
 return <main className="workspace-content return-page">
 <Title title="Sales returns" subtitle={p.branch.name+' · Original invoice eligibility'} back={detail?()=>{if(!active.current){resetDetail();setError(null);}}:()=>p.onNavigate('/home')}/>
 {!detail&&<form className="workspace-card return-panel" onSubmit={e=>{e.preventDefault();search();}}>
 <h2>Find original invoice</h2><Field label="Original invoice number" id="return-invoice" error={error}><input id="return-invoice" className="admin-input" value={invoice} onChange={e=>{setInvoice(e.target.value);setMatches(null);setError(null);}} maxLength={120} disabled={busy} placeholder="Enter invoice number"/></Field>
 <div className="return-actions"><button className="primary-button" disabled={busy}>Find invoice</button></div></form>}
 {!detail&&<Alert value={error?.field==='return-invoice'?null:error}/>} {busy&&<Busy message="Checking return eligibility…"/>}
 {!detail&&!busy&&matches&&<section className="workspace-card return-panel"><h2>Matching invoices</h2>{!matches.length?<p>No matching invoice is available in this branch.</p>:matches.map(m=><article className="return-row" key={m.saleRef}><div><strong>{m.invoiceDisplay}</strong><p>{m.customerName} · {m.businessDate}</p><p>Original bill: {displayMinor(m.payableMinor)}</p></div><button className="secondary-button" onClick={()=>open(m)}>Select invoice</button></article>)}</section>}
 {detail&&<><section className="workspace-card return-panel"><h2>Original invoice</h2><div className="return-grid"><ReadField label="Invoice number" value={detail.invoiceDisplay}/><ReadField label="Customer" value={detail.customerName}/><ReadField label="Invoice date" value={detail.businessDate}/><ReadField label="Original bill total" value={displayMinor(detail.originalPayableMinor)}/><ReadField label="Recorded customer payment" value={displayMinor(detail.originalPaidMinor)}/></div>{detail.financeLinked&&<p className="workspace-note">Finance-linked invoice. Verified finance return rules are required.</p>}</section>
 <form className="workspace-card return-panel" onSubmit={e=>{e.preventDefault();submit();}}><h2>Eligible original items</h2><p className="workspace-note">Select the quantity and condition. The original invoice is not changed.</p>
 {detail.lines.map((l,i)=>{const d=draft[l.sourceLineId]??blank(),enabled=canReview&&!busy&&scaledQuantity(l.remainingBaseQty)!>0n;return <article className="return-item" key={l.sourceLineId}><h3>{l.productName}</h3><p>Original: {l.originalBaseQty} base units · Remaining: {l.remainingBaseQty} base units</p>
 {l.serialized?l.eligibleUnits.length?l.eligibleUnits.map((u,j)=><div className="return-row" key={u.unitRef}><div><strong>Serial: {u.serialDisplay}</strong>{u.imeis.map(im=><p key={im}>IMEI: {im}</p>)}</div><Field label="Item condition" id={'unit-'+i+'-'+j}><select id={'unit-'+i+'-'+j} className="admin-select" disabled={!enabled} value={d.units[u.unitRef]??''} onChange={e=>update(l.sourceLineId,{units:{...d.units,[u.unitRef]:e.target.value as Draft['units'][string]}})}><option value="">Not selected</option><option value="RESALABLE">Resalable</option><option value="NON_RESALABLE">Damaged / not resalable</option></select></Field></div>):<p>No eligible physical items remain.</p>:<div className="return-grid">{(l.kind==='SERVICE'?(['service'] as const):(['resalable','damaged'] as const)).map(k=><Field key={k} id={'qty-'+i+'-'+k} label={k==='service'?'Service return quantity':k==='resalable'?'Resalable quantity':'Damaged quantity'}><input className="admin-input" id={'qty-'+i+'-'+k} inputMode="decimal" value={d[k]} disabled={!enabled} maxLength={19} onChange={e=>update(l.sourceLineId,{[k]:e.target.value})}/></Field>)}</div>}</article>;})}
 {canReview?<><Field label="Reason for return" id="return-reason"><textarea id="return-reason" className="admin-input" maxLength={500} rows={3} value={reason} disabled={busy} onChange={e=>{setReason(e.target.value);setReview(null);setError(null);}}/></Field><Alert value={error}/><div className="return-actions"><button className="primary-button" disabled={busy}>Review return</button><button type="button" className="secondary-button" disabled={busy} onClick={()=>{resetDetail();setError(null);}}>Choose another invoice</button></div></>:<p className="workspace-note">Read-only access. You do not have permission to review a return.</p>}
 </form>{review&&<section className="workspace-card return-panel" aria-label="Return review"><h2>Return review</h2><p role="status">{review.message}</p>{review.status==='REVIEWED'&&<><div className="return-grid"><ReadField label="Reviewed return value" value={displayMinor(review.returnMinor)}/><ReadField label="Verified maximum settlement" value={displayMinor(review.maximumSettlementMinor)}/>{review.documentRoundingMinor&&review.documentRoundingMinor!=='0'&&<ReadField label="Allocated original invoice round-off" value={displaySignedMinor(review.documentRoundingMinor)}/>}</div><p className="workspace-note">Review only. Separate refund or store-credit permission and confirmation are required.</p>{review.allocations.map(a=><article className="return-row" key={a.sourceLineId}><div><strong>{detail.lines.find(l=>l.sourceLineId===a.sourceLineId)?.productName??'Original item'}</strong><p>Returned quantity: {a.amounts.baseQty} · Tax: {displayMinor(String(BigInt(a.amounts.cgstMinor)+BigInt(a.amounts.sgstMinor)+BigInt(a.amounts.igstMinor)))} · Discount: {displayMinor(a.amounts.discountMinor)}</p></div><strong>{displayMinor(a.amounts.linePayableMinor)}</strong></article>)}</>}<p>Selected items checked against the original invoice. No refund or stock change has been made.</p><button className="secondary-button" disabled={busy} onClick={()=>setReview(null)}>Back to selection</button></section>}</>}
 </main>;
}
