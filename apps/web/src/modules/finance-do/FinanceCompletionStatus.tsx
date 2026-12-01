import {useEffect,useRef,useState} from 'react';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import type {FinanceSaleHistoryDetail} from '@beaha/contracts';
import {notice} from '../identity/AdminShared.tsx';
import {financeEmailApi} from './finance-email-api.ts';
import {emailStatusLabel,FinanceEmailResponseError} from './finance-email-response.ts';
/** Read-only checkout status. Refresh never submits or retries an email. */
export function FinanceCompletionStatus({saleId,onUnauthorized}:{saleId:string;onUnauthorized:()=>void}){
 const [revision,setRevision]=useState(0),[state,setState]=useState<{status:FinanceSaleHistoryDetail['emailStatus']|null;busy:boolean;error:string}>({status:null,busy:true,error:''});
 useEffect(()=>{let active=true;setState({status:null,busy:true,error:''});void financeEmailApi.completionStatus(saleId).then(v=>{if(active)setState({status:v.status,busy:false,error:''});}).catch(e=>{if(active){const n=notice(e);if(n.status===401)onUnauthorized();setState({status:null,busy:false,error:e instanceof FinanceEmailResponseError?e.message:'The email status could not be confirmed. The sale is saved.'});}});return()=>{active=false;};},[saleId,revision]);
 const automaticChecks=useRef(0);
 const pending=state.status==='PENDING'||state.status==='IN_FLIGHT';
 useEffect(()=>{if(!pending||state.busy||automaticChecks.current>=3)return;const delay=[2000,4000,8000][automaticChecks.current]!;const timer=window.setTimeout(()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false){automaticChecks.current++;setRevision(v=>v+1);}},delay);return()=>window.clearTimeout(timer);},[pending,state.busy,revision,saleId]);
 useActiveReadRefresh(!state.busy&&pending,()=>setRevision(v=>v+1));
 return <section className="pos-line" aria-label="Invoice email status"><strong>Invoice email</strong>{state.busy?<p role="status">Checking saved email status…</p>:state.status?<p role="status">{emailStatusLabel(state.status)}</p>:<p role="alert" className="pos-error">{state.error}</p>}<p className="pos-muted">The invoice and receipts remain saved regardless of email status. {pending?'Email processing is separate; check its status without posting another sale.':''}</p><button type="button" className="secondary-button" disabled={state.busy} onClick={()=>{setState({status:null,busy:true,error:''});setRevision(v=>v+1);}}>Check email status</button></section>;
}
