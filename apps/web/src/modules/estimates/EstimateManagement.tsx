import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {AuthMe,LocationOption,EstimateDetail,EstimatePage,CustomerMinimal} from '@beaha/contracts';
import {estimateApi} from './estimate-api.ts';
import {EstimateConversion} from './EstimateConversion.tsx';
import {EstimateEditor} from './EstimateEditor.tsx';
import {displayMinor,displaySignedMinor} from '../sales/pos-response.ts';
import {posError,validMobile} from '../sales/pos-api.ts';
import {customerApi} from '../customers/customer-api.ts';
import {downloadEstimateDocument} from '../sales/sales-document-download.ts';
import {Alert,Busy,Field,Footer,Title} from '../identity/AdminShared.tsx';
import './estimates.css';
type Props={me:AuthMe;path:string;workingLocation?:LocationOption;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
const canWrite=(p:Props,action:string)=>['estimates.view','locations.context','products.pricing.view','customers.lookup',action].every(k=>p.me.deliveredActions.includes(k));
function Notice(p:Props&{message:string;choose?:boolean}){return <main className="workspace-content estimate-page"><Title title="Estimates" back={()=>p.onNavigate('/home')}/><section className="workspace-card estimate-panel"><p role="alert">{p.message}</p>{p.choose&&<button className="primary-button" onClick={()=>p.onNavigate('/working-location')}>Choose branch</button>}<button className="secondary-button" onClick={()=>p.onNavigate('/estimates')}>Back to estimates</button></section></main>;}
export function EstimateManagement(p:Props){if(!p.me.deliveredActions.includes('estimates.view'))return <Notice {...p} message="Estimates are unavailable with your current permissions."/>;if(p.path==='/estimates')return <Directory key={JSON.stringify([p.me.user.id,p.me.policyVersion,p.workingLocation?.id??null])} {...p}/>;if(p.path==='/estimates/new'){if(!canWrite(p,'estimates.create'))return <Notice {...p} message="You do not have permission to create estimates."/>;if(!p.workingLocation?.active||p.workingLocation.type!=='BRANCH')return <Notice {...p} choose message="Choose an active retail branch to create an estimate."/>;return <EstimateEditor key={p.workingLocation.id} {...p} branch={p.workingLocation}/>;}const m=/^\/estimates\/([0-9a-f-]{36})(\/edit|\/preview|\/convert)?$/i.exec(p.path);if(m?.[2]==='/convert')return <EstimateConversion {...p} id={m[1]!}/>;return m?<Detail key={p.path} {...p} id={m[1]!} mode={m[2]??''}/>:<Notice {...p} message="The estimate is unavailable."/>;}
function Directory(p:Props){
 const history=p.me.deliveredActions.includes('estimates.history'),branch=p.workingLocation?.type==='BRANCH'?p.workingLocation:undefined,canLookup=!!branch?.active&&p.me.deliveredActions.includes('customers.lookup');
 const [number,setNumber]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[state,setState]=useState<'OPEN'|'CONVERTED'|''>(''),[branchOnly,setBranchOnly]=useState(false),[mobile,setMobile]=useState(''),[customer,setCustomer]=useState<CustomerMinimal|null>(null),[lookupBusy,setLookupBusy]=useState(false),[lookupError,setLookupError]=useState(''),[filterError,setFilterError]=useState('');
 const [q,setQ]=useState<Parameters<typeof estimateApi.list>[0]>({}),[rev,setRev]=useState(0),[page,setPage]=useState<EstimatePage|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState('');
 const lookupSeq=useRef(0),lookupActive=useRef(false);
 useLayoutEffect(()=>()=>{lookupSeq.current++;lookupActive.current=false;},[]);
 useEffect(()=>{let active=true;setPage(null);setBusy(true);setError('');void estimateApi.list(q).then(v=>{if(active){if(!history&&v.items.some(e=>e.state==='CONVERTED'))throw new Error('Estimate history is unavailable.');setPage(v);}}).catch(e=>{if(active)setError(posError(e,p.onUnauthorized));}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[q,rev,history]);
 async function lookup(){
  if(!canLookup||!branch||lookupActive.current)return;
  setCustomer(null);setLookupError('');setFilterError('');
  if(!validMobile(mobile)){setLookupError('Enter a valid customer mobile number.');return;}
  const seq=++lookupSeq.current;lookupActive.current=true;setLookupBusy(true);
  try{const v=await customerApi.lookup(branch.id,mobile);if(seq!==lookupSeq.current)return;setCustomer(v);if(!v)setLookupError('No matching customer.');}
  catch(e){if(seq===lookupSeq.current)setLookupError(posError(e,p.onUnauthorized));}
  finally{if(seq===lookupSeq.current){lookupActive.current=false;setLookupBusy(false);}}
 }
 function filters(){
  if(busy||lookupActive.current)return;
  if(from&&to&&from>to){setFilterError('Choose an end date on or after the start date.');return;}
  if(branchOnly&&!branch){setFilterError('Choose an assigned retail branch.');return;}
  if(mobile.trim()&&(!canLookup||!customer)){setFilterError('Find a customer before applying the mobile filter, or clear the number.');return;}
  setFilterError('');setQ({numberSearch:number.trim(),from,to,state:history?state||undefined:'OPEN',...(branchOnly&&branch?{branchIds:branch.id}:{}),...(mobile.trim()&&customer?{customerId:customer.id}:{})});
 }
 function clear(){
  setNumber('');setFrom('');setTo('');setState('');setBranchOnly(false);setMobile('');setCustomer(null);setLookupError('');setFilterError('');setQ({});
 }
 useActiveReadRefresh(!busy&&!lookupBusy,()=>setRev(v=>v+1));
 return <main className="workspace-content estimate-page">
  <Title title="Estimates" subtitle={history?'Authorized estimates and quotation history':'Open estimates and quotations'} action={canWrite(p,'estimates.create')&&<button className="primary-button" onClick={()=>p.onNavigate('/estimates/new')}>New estimate</button>}/>
  <form className="workspace-card estimate-panel" onSubmit={e=>{e.preventDefault();filters();}}>
   <h2>Filters</h2>
   <div className="estimate-grid">
    <Field label="Estimate number" id="estimate-number"><input id="estimate-number" className="admin-input" value={number} maxLength={120} onChange={e=>setNumber(e.target.value)}/></Field>
    <Field label="From" id="estimate-from"><input id="estimate-from" className="admin-input" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></Field>
    <Field label="To" id="estimate-to"><input id="estimate-to" className="admin-input" type="date" value={to} onChange={e=>setTo(e.target.value)}/></Field>
    {history&&<Field label="Status" id="estimate-state"><select id="estimate-state" className="admin-input" value={state} onChange={e=>setState(e.target.value as typeof state)}><option value="">All statuses</option><option value="OPEN">Open</option><option value="CONVERTED">Converted</option></select></Field>}
   </div>
   {branch&&<label><input type="checkbox" checked={branchOnly} onChange={e=>setBranchOnly(e.target.checked)}/> Current branch only · {branch.name}</label>}
   {canLookup&&<><Field label="Customer mobile" id="estimate-customer-mobile"><div className="estimate-search"><input id="estimate-customer-mobile" className="admin-input" inputMode="tel" maxLength={40} disabled={lookupBusy} value={mobile} onChange={e=>{setMobile(e.target.value);setCustomer(null);setLookupError('');setFilterError('');}}/><button type="button" className="secondary-button" disabled={lookupBusy} onClick={()=>void lookup()}>{lookupBusy?'Finding…':'Find customer'}</button></div></Field>{customer&&<p role="status">{customer.name} · {customer.mobileDisplay}</p>}<Alert value={lookupError?{message:lookupError}:null}/></>}
   <div className="estimate-actions"><button className="secondary-button" disabled={busy||lookupBusy} type="submit">Apply filters</button><button type="button" className="text-button" disabled={lookupBusy} onClick={clear}>Clear filters</button></div>
   <Alert value={filterError?{message:filterError+' Previous results are unchanged.'}:null}/>
  </form>
  <Alert value={error?{message:error}:null}/>
  {busy?<Busy message="Loading estimates…"/>:error?<button className="secondary-button" onClick={()=>setRev(v=>v+1)}>Refresh estimates</button>:page&&<section className="workspace-card estimate-panel"><h2>{history?'Estimate history':'Open estimates'}</h2>{!page.items.length&&<p>No matching estimates found.</p>}{page.items.map(e=><article key={e.id} className="estimate-record"><div><strong>{e.numberDisplay}</strong><p>{e.customerName} · {e.branchName}</p><p>{e.date} · {e.state==='OPEN'?'Open':'Converted'}</p></div><strong>{displayMinor(e.totalMinor)}</strong><button className="secondary-button" onClick={()=>p.onNavigate('/estimates/'+e.id)}>View</button></article>)}<div className="estimate-actions">{q.cursor&&<button className="secondary-button" onClick={()=>setQ(v=>({...v,cursor:undefined}))}>First page</button>}{page.nextCursor&&<button className="secondary-button" onClick={()=>setQ(v=>({...v,cursor:page.nextCursor??undefined}))}>Next page</button>}</div></section>}
 </main>;
}
function Detail(p:Props&{id:string;mode:string}){const [d,setD]=useState<EstimateDetail|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(''),[rev,setRev]=useState(0),[printing,setPrinting]=useState(false);const life=useRef<AbortController|null>(null);useEffect(()=>{let active=true;const ctrl=new AbortController();life.current=ctrl;setD(null);setBusy(true);setError('');void estimateApi.detail(p.id).then(v=>{if(active)setD(v);}).catch(e=>{if(active)setError(posError(e,p.onUnauthorized));}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;ctrl.abort();};},[p.id,rev]);async function download(){if(printing||!d||!life.current)return;const signal=life.current.signal;setPrinting(true);setError('');try{await downloadEstimateDocument(d.id,signal);}catch(e){if(!signal.aborted)setError(posError(e,p.onUnauthorized));}finally{if(!signal.aborted)setPrinting(false);}}
 if(busy)return <main className="workspace-content estimate-page"><Busy message="Loading saved estimate…"/></main>;if(!d)return <main className="workspace-content estimate-page"><Title title="Estimate unavailable" back={()=>p.onNavigate('/estimates')}/><Alert value={error?{message:error}:null}/><button className="secondary-button" onClick={()=>setRev(v=>v+1)}>Refresh</button></main>;
 const edit=d.allowedActions.includes('estimates.edit')&&canWrite(p,'estimates.edit'),print=d.allowedActions.includes('estimates.print')&&p.me.deliveredActions.includes('estimates.print');
 if(p.mode==='/edit'){if(!edit||!d.quoteInput)return <Notice {...p} message="This estimate cannot be edited."/>;if(!p.workingLocation?.active||p.workingLocation.type!=='BRANCH'||p.workingLocation.id!==d.quoteInput.branchId)return <Notice {...p} choose message="Choose the estimate's original active branch to edit it."/>;return <EstimateEditor {...p} key={d.id+':'+d.version} existing={d} branch={p.workingLocation}/>;}
 if(p.mode==='/preview'&&!print)return <Notice {...p} message="You do not have permission to print this estimate."/>;
 const preview=p.mode==='/preview',convert=d.allowedActions.includes('estimates.convert')&&canWrite(p,'estimates.convert')&&['sales.pos.view','sales.pos.quote','sales.pos.complete'].every(k=>p.me.deliveredActions.includes(k));return <main className="workspace-content estimate-page"><Title title={preview?'Estimate preview':'Saved estimate'} subtitle={d.numberDisplay+' · '+(d.state==='OPEN'?'Open':'Converted')} back={()=>p.onNavigate(preview?'/estimates/'+d.id:'/estimates')}/><p className="estimate-notice">Not a tax invoice. No stock or payment reservation.</p><Alert value={error?{message:error}:null}/><section className={preview?'estimate-paper':'workspace-card estimate-panel'}><h2>{preview?'BEAHA ERP · ESTIMATE':d.numberDisplay}</h2>{preview&&<strong>NOT A TAX INVOICE</strong>}<p>{d.customerName} · {d.date}</p><p>{d.branchName}</p>{d.lines.map(l=><article className="estimate-item" key={l.ordinal}><strong>{l.productLabel}</strong><div className="estimate-total"><span>{l.qty} {l.unitLabel} · Rate per base unit {displayMinor(l.unitPriceMinor)}</span><strong>{displayMinor(l.lineTotalMinor)}</strong></div></article>)}<div className="estimate-total"><span>Gross</span><strong>{displayMinor(d.grossMinor)}</strong></div><div className="estimate-total"><span>Discount</span><strong>{displayMinor(d.discountMinor)}</strong></div><div className="estimate-total"><span>Tax</span><strong>{displayMinor(d.taxMinor)}</strong></div><div className="estimate-total"><span>Round-off</span><strong>{displaySignedMinor(d.roundingMinor)}</strong></div><div className="estimate-total estimate-grand"><span>Estimate total</span><strong>{displayMinor(d.totalMinor)}</strong></div>{d.notes&&<p className="estimate-notes">{d.notes}</p>}</section>{!preview&&d.state==='CONVERTED'&&<section className="workspace-card estimate-panel"><h2>Converted estimate</h2><p>The original estimate is saved and cannot be edited.</p>{d.linkedInvoice&&p.me.deliveredActions.includes('sales.invoice.view')&&<div className="estimate-actions"><span className="estimate-invoice-number">{d.linkedInvoice.invoiceDisplay}</span><button className="secondary-button" onClick={()=>p.onNavigate('/sales/'+d.linkedInvoice!.id)}>View invoice</button></div>}</section>}<Footer>{print&&!preview&&<button className="secondary-button" onClick={()=>p.onNavigate('/estimates/'+d.id+'/preview')}>Preview</button>}{print&&<button className="primary-button" disabled={printing} onClick={()=>void download()}>{printing?'Downloading…':'Download PDF'}</button>}{convert&&!preview&&<button className="primary-button" onClick={()=>p.onNavigate('/estimates/'+d.id+'/convert')}>Convert to invoice</button>}{edit&&!preview&&<button className="secondary-button" onClick={()=>p.onNavigate('/estimates/'+d.id+'/edit')}>Edit estimate</button>}</Footer></main>;
}
