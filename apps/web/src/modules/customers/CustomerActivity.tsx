import {useEffect,useState} from 'react';
import type {ReactNode} from 'react';
import type {AuthMe,LocationOption,CustomerDetail,SaleSummary,CustomerPurchasedProduct,WalletHistoryEntry,ReturnHistorySummary,ComplaintSummary} from '@beaha/contracts';
import {SummaryCards} from '../../shared/DirectorySummary.tsx';
import type {SummaryMetric} from '../../shared/DirectorySummary.tsx';
import {DirectoryTable,RecordStatusBadge} from '../../shared/DirectoryTable.tsx';
import type {DirectoryColumn} from '../../shared/DirectoryTable.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {Alert,Busy,Pager,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {salesHistoryApi} from '../sales/sales-history-api.ts';
import {walletApi,inrText,W} from '../wallet/wallet-api.ts';
import {returnHistoryApi} from '../sales-returns/return-api.ts';
import {complaintApi} from '../complaints/complaint-api.ts';
import {customer360Api} from './customer-360-api.ts';

type Props={me:AuthMe;branch:LocationOption;customer:CustomerDetail;onNavigate:(path:string)=>void;onUnauthorized:()=>void;onInvoiceHistory?:()=>void;children:ReactNode};
type Tab='overview'|'invoices'|'products'|'wallet'|'returns'|'complaints';
type ReadState<T>={key:string;data:T|null;error:Notice|null};
const historyAction='sales.history.view',invoiceAction='sales.invoice.view';
const formatDay=(day:string)=>new Intl.DateTimeFormat('en-IN',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
const formatInstant=(value:string)=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(value));
const money=(value:string)=>inrText(value);
function useRead<T>(enabled:boolean,key:string,load:()=>Promise<T>,onUnauthorized:()=>void){
 const [result,setResult]=useState<ReadState<T>|null>(null);
 useEffect(()=>{
  let live=true;if(!enabled)return;
  void load().then(data=>{if(live)setResult({key,data,error:null});}).catch(e=>{if(live){const error=notice(e);setResult({key,data:null,error});if(error.status===401)onUnauthorized();}});
  return()=>{live=false;};
 },[enabled,key]);
 return enabled&&result?.key===key?result:null;
}
type Page<T>={items:T[];nextCursor:string|null};
function HistoryTable<T extends {id:string}>({label,description,scopeKey,load,columns,onUnauthorized,action,compact=false}:{label:string;description:string;scopeKey:string;load:(cursor:string|null)=>Promise<Page<T>>;columns:DirectoryColumn<T>[];onUnauthorized:()=>void;action?:ReactNode;compact?:boolean}){
 const [stack,setStack]=useState<(string|null)[]>([null]),[rev,setRev]=useState(0);
 const cursor=stack.at(-1)??null,key=JSON.stringify([scopeKey,cursor,rev]);
 const result=useRead(true,key,()=>load(cursor),onUnauthorized),data=result?.data,items=compact?data?.items.slice(0,5):data?.items;
 return <section className="customer-activity-section" aria-label={label}>
  <div className="workspace-card customer-activity-heading"><div><h2>{label}</h2><p>{description}</p></div><div className="customer-activity-actions">{action}<button type="button" className="secondary-button" onClick={()=>setRev(n=>n+1)} disabled={!result}><WorkspaceIcon name="refresh"/> Refresh</button></div></div>
  {!result?<Busy message={'Loading '+label.toLowerCase()+'…'}/>:result.error?<div className="workspace-card customer-card"><Alert value={result.error}/><p>No records could be confirmed. Refresh to try again.</p></div>:items?.length?<DirectoryTable label={label} rows={items} columns={columns}/>:<section className="workspace-card admin-empty"><h2>No records found</h2><p>There are no matching records in your authorized scope.</p></section>}
  {!compact&&data&&(stack.length>1||data.nextCursor)&&<Pager count={data.items.length} pageNumber={stack.length} previous={stack.length>1} next={!!data.nextCursor} busy={false} onPrevious={()=>setStack(s=>s.length>1?s.slice(0,-1):s)} onNext={()=>{if(data.nextCursor)setStack(s=>[...s,data.nextCursor]);}}/>}
 </section>;
}
export function CustomerActivity({me,branch,customer,onNavigate,onUnauthorized,onInvoiceHistory,children}:Props){
 const may=(...keys:string[])=>keys.every(k=>me.deliveredActions.includes(k));
 const canSales=may(historyAction),canProducts=may(historyAction,invoiceAction);
 const canBalance=may('customers.lookup',W.balance),canWalletHistory=may('customers.lookup',W.history);
 const canReturns=may('sales_returns.view','sales_returns.history'),canComplaints=may('complaints.view');
 const [tab,setTab]=useState<Tab>('overview'),[revision,setRevision]=useState(0);
 const scope=JSON.stringify([me.user.id,me.policyVersion,branch.id,customer.id]);
 const summary=useRead(canSales,scope+'|sales|'+revision,()=>customer360Api.summary(customer.id),onUnauthorized);
 const balance=useRead(canBalance,scope+'|wallet|'+revision,()=>walletApi.balance(customer.id,branch.id),onUnauthorized);
 const tabs:{key:Tab;label:string}[]=[{key:'overview',label:'Overview'}];
 if(canSales)tabs.push({key:'invoices',label:'Invoices'});
 if(canProducts)tabs.push({key:'products',label:'Purchased products'});
 if(canBalance||canWalletHistory)tabs.push({key:'wallet',label:'Wallet'});
 if(canReturns)tabs.push({key:'returns',label:'Returns'});
 if(canComplaints)tabs.push({key:'complaints',label:'Complaints & warranty'});
 const current=tabs.some(t=>t.key===tab)?tab:'overview';
 const cards:SummaryMetric[]=[];
 const s=summary?.data;
 if(canSales)cards.push(
  {key:'purchases',label:'Total purchases',value:s?money(s.totalMinor):summary?'Unavailable':'Loading…',icon:'cart',description:'Billed before returns'},
  {key:'invoices',label:'Total invoices',value:s?BigInt(s.invoiceCount).toLocaleString('en-IN'):summary?'Unavailable':'Loading…',icon:'receipt',description:'Authorized branches'},
  {key:'last',label:'Last purchase',value:s?(s.lastPurchaseDate?formatDay(s.lastPurchaseDate):'No purchases'):summary?'Unavailable':'Loading…',icon:'calendar',description:'Latest invoice date'}
 );
 if(canBalance)cards.push({key:'wallet',label:'Wallet balance',value:balance?.data?money(balance.data.balanceMinor):balance?'Unavailable':'Loading…',icon:'wallet',description:'Central store credit'});
 const salesColumns:DirectoryColumn<SaleSummary>[]=[
  {key:'invoice',label:'Invoice',primary:true,render:r=>may(invoiceAction)&&r.allowedActions.includes(invoiceAction)?<button type="button" className="text-button" onClick={()=>onNavigate('/sales/'+r.id)}>{r.invoiceDisplay}</button>:r.invoiceDisplay},
  {key:'date',label:'Date',render:r=>formatDay(r.businessDate)},{key:'branch',label:'Branch',render:r=>r.branchName},
  {key:'total',label:'Amount',numeric:true,render:r=>money(r.payableMinor)}
 ];
 const invoicePanel=(compact=false)=><HistoryTable key={scope+(compact?'|recent':'|invoices')} compact={compact} label={compact?'Recent invoices':'Invoices'} description="Committed invoices in your authorized branches." scopeKey={scope} load={cursor=>salesHistoryApi.list({customerId:customer.id,cursor:cursor??undefined})} columns={salesColumns} onUnauthorized={onUnauthorized} action={compact?<button type="button" className="text-button" onClick={()=>setTab('invoices')}>View all invoices</button>:onInvoiceHistory?<button type="button" className="secondary-button" onClick={onInvoiceHistory}>Open full history</button>:undefined}/>;
 const productColumns:DirectoryColumn<CustomerPurchasedProduct>[]=[
  {key:'product',label:'Product',primary:true,render:r=><>{r.productLabel}<small className="directory-secondary">{r.quantity.replace(/(\.\d*?)0+$/,'$1').replace(/\.$/,'')} {r.unitLabel}</small></>},
  {key:'invoice',label:'Invoice',render:r=><><button type="button" className="text-button" onClick={()=>onNavigate('/sales/'+r.saleId)}>{r.invoiceDisplay}</button><small className="directory-secondary">{formatDay(r.businessDate)} · {r.branchName}</small></>},
  {key:'serial',label:'Serial number',render:r=>r.serial??'Not applicable'},
  {key:'imei',label:'IMEI',render:r=>r.imeis.length?<div className="customer-imeis">{r.imeis.map(v=><span key={v}>{v}</span>)}</div>:r.serial===null?'Not applicable':'Not recorded'}
 ];
 type WalletRow=WalletHistoryEntry&{id:string};
 const walletColumns:DirectoryColumn<WalletRow>[]=[
  {key:'entry',label:'Transaction',primary:true,render:r=><>{r.sourceLabel}<small className="directory-secondary">{r.referenceDisplay??'No reference'}</small></>},
  {key:'date',label:'Date',render:r=>formatInstant(r.at)},{key:'branch',label:'Branch',render:r=>r.locationName},
  {key:'direction',label:'Type',render:r=><RecordStatusBadge label={r.direction==='CREDIT'?'Credit':'Debit'} tone={r.direction==='CREDIT'?'success':'neutral'}/>},
  {key:'amount',label:'Amount',numeric:true,render:r=>money(r.amountMinor)}
 ];
 type ReturnRow=ReturnHistorySummary&{id:string};
 const returnColumns:DirectoryColumn<ReturnRow>[]=[
  {key:'number',label:'Return',primary:true,render:r=><button type="button" className="text-button" onClick={()=>onNavigate('/sales-returns/history/'+r.returnRef)}>Return {r.returnNumber}</button>},
  {key:'date',label:'Date',render:r=>formatDay(r.businessDate)},{key:'invoice',label:'Original invoice',render:r=>r.originalInvoiceDisplay},{key:'branch',label:'Branch',render:r=>r.branchName},
  {key:'total',label:'Returned amount',numeric:true,render:r=>money(r.totalMinor)},{key:'refund',label:'Refund',numeric:true,render:r=>money(r.refundMinor)},{key:'credit',label:'Store credit',numeric:true,render:r=>money(r.creditMinor)}
 ];
 const complaintColumns:DirectoryColumn<ComplaintSummary>[]=[
  {key:'number',label:'Complaint',primary:true,render:r=><button type="button" className="text-button" onClick={()=>onNavigate('/complaints/'+r.id)}>{r.numberDisplay}</button>},
  {key:'product',label:'Product',render:r=>r.productName},{key:'branch',label:'Branch',render:r=>r.branchName},{key:'date',label:'Date',render:r=>formatInstant(r.createdAt)},
  {key:'kind',label:'Type',render:r=>r.kind==='WARRANTY'?'Warranty':'Service'},{key:'status',label:'Status',render:r=><RecordStatusBadge label={r.state==='RESOLVED'?'Resolved':'Pending'} tone={r.state==='RESOLVED'?'success':'warning'}/>}
 ];
 return <>
  {cards.length>0&&<div className="customer-kpi-area"><SummaryCards cards={cards} busy={false} caption={canSales&&canBalance?"Sales totals cover your authorized branches; wallet is central store credit.":canSales?"Sales totals cover your authorized branches.":"Wallet balance is central store credit."} label="Customer overview totals"/>{(summary?.error||balance?.error)&&<div className="workspace-card customer-kpi-error"><Alert value={summary?.error??balance?.error??null}/><button className="secondary-button" onClick={()=>setRevision(n=>n+1)}>Refresh totals</button></div>}</div>}
  <nav className="customer-profile-tabs" aria-label="Customer information sections">{tabs.map(t=><button type="button" key={t.key} aria-pressed={current===t.key} onClick={()=>setTab(t.key)}>{t.label}</button>)}</nav>
  <div className="customer-activity-body" key={scope+'|'+current}>
  {current==='overview'&&<>{children}{canSales&&invoicePanel(true)}</>}
  {current==='invoices'&&canSales&&invoicePanel()}
  {current==='products'&&canProducts&&<HistoryTable label="Purchased products" description="Original completed invoice items and recorded physical identifiers, including items later returned." scopeKey={scope} load={cursor=>customer360Api.products(customer.id,cursor)} columns={productColumns} onUnauthorized={onUnauthorized}/>}
  {current==='wallet'&&<>{canBalance&&<section className="workspace-card customer-profile-info"><h2>Available store credit</h2><p className="customer-wallet-amount">{balance?.data?money(balance.data.balanceMinor):balance?'Unavailable':'Loading…'}</p><p className="customer-muted">Central store credit, not the net movement in the displayed history.</p></section>}{canWalletHistory&&<HistoryTable label="Wallet transactions" description="Credit and debit entries in your authorized branches." scopeKey={scope} load={async cursor=>{const p=await walletApi.history(customer.id,{},cursor);return {items:p.items.map(r=>({...r,id:r.entryRef})),nextCursor:p.nextCursor};}} columns={walletColumns} onUnauthorized={onUnauthorized}/>}</>}
  {current==='returns'&&canReturns&&<HistoryTable label="Sales returns" description="Completed returns linked to this customer's original invoices in authorized branches." scopeKey={scope} load={async cursor=>{const p=await returnHistoryApi.list({customerId:customer.id,cursor:cursor??undefined});return {items:p.items.map(r=>({...r,id:r.returnRef})),nextCursor:p.nextCursor};}} columns={returnColumns} onUnauthorized={onUnauthorized}/>}
  {current==='complaints'&&canComplaints&&<HistoryTable label="Complaints & warranty" description="Complaint and warranty records explicitly linked to this customer in authorized branches." scopeKey={scope} load={cursor=>complaintApi.list({customerId:customer.id},cursor??undefined,me.deliveredActions)} columns={complaintColumns} onUnauthorized={onUnauthorized}/>}
  </div>
 </>;
}
