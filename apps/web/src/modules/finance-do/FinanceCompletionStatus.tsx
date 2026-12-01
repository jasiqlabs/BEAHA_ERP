import {useEffect,useRef,useState} from 'react';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import type {FinanceSaleHistoryDetail} from '@beaha/contracts';
import {notice} from '../identity/AdminShared.tsx';
import {financeEmailApi} from './finance-email-api.ts';
import {emailStatusLabel,FinanceEmailResponseError} from './finance-email-response.ts';
/** Refresh is read-only. Explicit original cashier recovery is a separate POST
 * against the already committed invoice, never a second sale. */
export function FinanceCompletionStatus({saleId,csrf,onUnauthorized,optional=false}:{saleId:string;csrf:string;onUnauthorized:()=>void;optional?:boolean}){
 const [revision,setRevision]=useState(0),[state,setState]=useState<{status:FinanceSaleHistoryDetail['emailStatus']|null;busy:boolean;error:string;denied?:boolean}>({status:null,busy:true,error:''});
 const [processing,setProcessing]=useState(false),[message,setMessage]=useState('');
 const lock=useRef(false),mounted=useRef(true),automaticChecks=useRef(0);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 useEffect(()=>{let active=true;setState({status:null,busy:true,error:''});void financeEmailApi.completionStatus(saleId).then(v=>{if(active)setState({status:v.status,busy:false,error:''});}).catch(e=>{if(active){const n=notice(e);if(n.status===401)onUnauthorized();setState({status:null,busy:false,denied:n.status===403||n.status===404,error:e instanceof FinanceEmailResponseError?e.message:'The email status could not be confirmed. The sale is saved.'});}});return()=>{active=false;};},[saleId,revision]);
 const pending=state.status==='PENDING'||state.status==='IN_FLIGHT';
 useEffect(()=>{if(!pending||state.busy||processing||automaticChecks.current>=3)return;const delay=[2000,4000,8000][automaticChecks.current]!;const timer=window.setTimeout(()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false){automaticChecks.current++;setRevision(v=>v+1);}},delay);return()=>window.clearTimeout(timer);},[pending,state.busy,processing,revision,saleId]);
 useActiveReadRefresh(!state.busy&&!processing&&pending,()=>setRevision(v=>v+1));
 async function resume(){
  if(lock.current||state.busy||!pending)return;
  lock.current=true;setProcessing(true);setMessage('');
  try{const v=await financeEmailApi.resume(saleId,csrf);if(mounted.current)setMessage(v.status==='DOCUMENT_UNAVAILABLE'?'The invoice could not be prepared. No new email was sent.':emailStatusLabel(v.status));}
  catch(e){if(mounted.current){const n=notice(e);if(n.status===401)onUnauthorized();setMessage(n.status===403||n.status===404?'You cannot recover this invoice email with your current access.':'The submission outcome could not be confirmed. Check its status; do not repost the sale.');}}
  finally{lock.current=false;if(mounted.current){setProcessing(false);setRevision(v=>v+1);}}
 }
 if(optional&&(state.denied||state.busy&&!message))return null;
 return <section className="pos-line" aria-label="Invoice email status"><strong>Invoice email</strong>{state.busy?<p role="status">Checking saved email status…</p>:state.status?<p role="status">{emailStatusLabel(state.status)}</p>:<p role="alert" className="pos-error">{state.error}</p>}{message&&<p role="status">{message}</p>}<p className="pos-muted">The invoice and receipts remain saved regardless of email status. {pending?'Recover the existing submission without posting another sale. An uncertain email will not be resent.':''}</p><div className="pos-register-actions"><button type="button" className="secondary-button" disabled={state.busy||processing} onClick={()=>{setMessage('');setRevision(v=>v+1);}}>Check email status</button>{pending&&<button type="button" className="secondary-button" disabled={state.busy||processing} onClick={()=>void resume()}>{processing?'Checking submission…':state.status==='PENDING'?'Resume pending email':'Reconcile submission status'}</button>}</div></section>;
}
