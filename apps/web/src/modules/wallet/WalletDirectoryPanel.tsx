import {useEffect,useId,useState} from 'react';
import type {ReactNode} from 'react';
import type {AuthMe,CustomerMinimal,WalletDirectoryEntry,WalletDirectoryPage} from '@beaha/contracts';
import {DirectoryTable,DirectoryRecordName,RecordStatusBadge} from '../../shared/DirectoryTable.tsx';
import {RecordActions} from '../identity/RecordActions.tsx';
import {SummaryCards} from '../../shared/DirectorySummary.tsx';
import type {SummaryMetric} from '../../shared/DirectorySummary.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {Alert,Field,Pager,ReadField,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {BranchChoices,WalletDialog,WalletSkeleton} from './WalletHistoryPanel.tsx';
import {walletApi,inrText} from './wallet-api.ts';
import type {WalletDirectoryFilters} from './wallet-api.ts';

type BranchOption={id:string;name:string};
type Props={me:AuthMe;active?:boolean;customer?:CustomerMinimal;revision?:number;onUnauthorized:()=>void;onOpenCustomer?:(customer:CustomerMinimal)=>void;renderCustomerPicker?:(customer:CustomerMinimal|null,onSelect:(customer:CustomerMinimal|null)=>void)=>ReactNode};
const dateLabel=(s:string)=>new Date(s).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});
const countLabel=(s:string|undefined)=>s===undefined?undefined:BigInt(s).toLocaleString('en-IN');
type Source=NonNullable<WalletDirectoryFilters['source']>;

export function WalletDirectoryPanel({me,customer,revision=0,active=true,onUnauthorized,onOpenCustomer,renderCustomerPicker}:Props){
 const fixed=!!customer,field=useId();
 const [chosen,setChosen]=useState<CustomerMinimal|null>(null),[branches,setBranches]=useState<BranchOption[]>([]),[from,setFrom]=useState(''),[to,setTo]=useState(''),[source,setSource]=useState<Source|''>(''),[direction,setDirection]=useState<'CREDIT'|'DEBIT'|'ALL'>(fixed?'ALL':'CREDIT');
 const [filters,setFilters]=useState<WalletDirectoryFilters>(()=>({customerId:customer?.id,direction:fixed?'ALL':'CREDIT'})),[pages,setPages]=useState<(string|null)[]>([null]),[pageRevision,setPageRevision]=useState(revision),[rev,setRev]=useState(0),[detail,setDetail]=useState<WalletDirectoryEntry|null>(null),[error,setError]=useState<Notice|null>(null);
 const [result,setResult]=useState<{key:string;data:WalletDirectoryPage|null;error:Notice|null}|null>(null);
 const currentPages=pageRevision===revision?pages:[null],cursor=currentPages.at(-1)??null,key=JSON.stringify([me.user.id,me.policyVersion,filters,cursor,rev,revision]),current=result?.key===key?result:null,data=current?.data;
 const allowed=me.deliveredActions.includes('wallet.history_view')&&me.deliveredActions.includes('customers.lookup')&&me.deliveredActions.includes('customers.view');
 useEffect(()=>{if(pageRevision!==revision){setPageRevision(revision);setPages([null]);setDetail(null);}},[revision,pageRevision]);
 useEffect(()=>{if(!allowed||!active)return;let live=true;void walletApi.directory(filters,cursor).then(data=>{if(live)setResult({key,data,error:null});}).catch(e=>{if(live){const error=notice(e);setResult({key,data:null,error});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[key,allowed,active]);
 function update(next:WalletDirectoryFilters){setFilters(next);setPages([null]);setDetail(null);setError(null);setRev(n=>n+1);}
 function apply(){if(from&&to&&from>to){setError({message:'Choose an end date on or after the start date.'});return;}update({customerId:customer?.id??chosen?.id,locationIds:branches.length?branches.map(b=>b.id).join(','):undefined,from:from||undefined,to:to||undefined,direction:fixed?direction:'CREDIT',source:source||undefined});}
 function clear(){setChosen(null);setBranches([]);setFrom('');setTo('');setSource('');setDirection(fixed?'ALL':'CREDIT');update({customerId:customer?.id,direction:fixed?'ALL':'CREDIT'});}
 function refresh(){setPages([null]);setDetail(null);setRev(n=>n+1);}
 function changeDirection(next:'CREDIT'|'DEBIT'|'ALL'){setDirection(next);setSource('');}
 const money=(s:string|undefined)=>s===undefined?undefined:inrText(s);
 const cards:SummaryMetric[]=fixed?[
  {key:'credits',label:'Total credits',value:money(data?.creditMinor),icon:'wallet',tone:'success'},
  {key:'debits',label:'Total debits',value:money(data?.debitMinor),icon:'receipt',tone:'neutral'},
  {key:'net',label:'Net movement',value:money(data?.netMinor),icon:'chart',tone:'primary'}
 ]:[
  {key:'credits',label:'Total credits',value:money(data?.creditMinor),icon:'wallet',tone:'success'},
  {key:'count',label:'Credit transactions',value:countLabel(data?.creditCount),icon:'receipt',tone:'primary'},
  {key:'customers',label:'Customers credited',value:countLabel(data?.customerCount),icon:'users',tone:'neutral'}
 ];
 if(!active)return null;
 if(!allowed)return <section className="workspace-card wallet-panel"><p role="alert">You do not have access to the transaction directory.</p></section>;
 return <section className="wallet-ledger wallet-directory" aria-label={fixed?'Customer store credit history':'Store credit directory'}>
 <SummaryCards cards={cards} busy={!current} label={fixed?'Customer transaction totals':'Store credit totals'} caption={!current?'Loading totals…':current.error?'Totals unavailable. Refresh to try again.':fixed?'Totals follow applied filters across all pages. Net movement is not the available balance.':'Credits across your authorized branches and applied filters, including all result pages.'}/>
 <section className="workspace-card wallet-filter-bar wallet-directory-filters" aria-label="Transaction filters">
 {!fixed&&renderCustomerPicker?.(chosen,setChosen)}
 <BranchChoices selected={branches} onSelect={setBranches} onUnauthorized={onUnauthorized}/>
 {fixed&&<Field id={field+'-direction'} label="Transaction type"><select className="admin-input" id={field+'-direction'} value={direction} onChange={e=>changeDirection(e.target.value as typeof direction)}><option value="ALL">All transactions</option><option value="CREDIT">Credits</option><option value="DEBIT">Debits</option></select></Field>}
 <Field id={field+'-source'} label="Source"><select className="admin-input" id={field+'-source'} value={source} onChange={e=>setSource(e.target.value as Source|'')}><option value="">All sources</option>{direction!=='DEBIT'&&<><option value="MANUAL_CREDIT">Manual credit</option><option value="RETURN_CREDIT">Return credit</option></>}{fixed&&direction!=='CREDIT'&&<option value="SALE_DEBIT">Sale debit</option>}</select></Field>
 <Field id={field+'-from'} label="From date"><input id={field+'-from'} className="admin-input" type="date" max={to||undefined} value={from} onChange={e=>setFrom(e.target.value)}/></Field>
 <Field id={field+'-to'} label="Through date"><input id={field+'-to'} className="admin-input" type="date" min={from||undefined} value={to} onChange={e=>setTo(e.target.value)}/></Field>
 <div className="wallet-filter-actions"><button type="button" className="primary-button" onClick={apply}>Apply filters</button><button type="button" className="secondary-button" onClick={clear}>Clear</button>{!fixed&&chosen&&onOpenCustomer&&<button type="button" className="secondary-button" onClick={()=>onOpenCustomer(chosen)}>View customer history</button>}</div><Alert value={error}/>
 </section>
 <section className="workspace-card wallet-ledger-heading"><div><h2>{fixed?'Transaction history':'Credit transactions'}</h2><p>{fixed?'Credit and debit movements recorded for this customer.':'Store credit recorded in your authorized branches.'}</p></div><button className="secondary-button wallet-icon-button" type="button" aria-label="Refresh transactions" title="Refresh transactions" onClick={refresh}><WorkspaceIcon name="refresh"/></button></section>
 {!current?<WalletSkeleton message="Loading transactions…"/>:current.error?<section className="workspace-card wallet-panel"><Alert value={current.error}/><button type="button" className="secondary-button" onClick={clear}>Reset filters and refresh</button></section>:data&&<DirectoryTable label={fixed?'Customer transaction history':'Credit transactions'} rows={data.items.map(e=>({...e,id:e.entryRef}))} columns={[
 ...(fixed?[]:[{key:'customer',label:'Customer',primary:true,render:(e:WalletDirectoryEntry)=><DirectoryRecordName name={e.customer.name} detail={e.customer.mobileDisplay} avatar onOpen={onOpenCustomer?()=>onOpenCustomer(e.customer):undefined}/>}]),
 {key:'date',label:'Date & time',primary:fixed,render:e=>dateLabel(e.at)},
 {key:'source',label:'Source',render:e=><DirectoryRecordName name={e.sourceLabel} detail={e.referenceDisplay??undefined}/>},
 {key:'branch',label:'Branch',render:e=>e.locationName},
 {key:'actor',label:'Recorded by',render:e=>e.actorDisplay},
 ...(fixed?[{key:'status',label:'Type',render:(e:WalletDirectoryEntry)=><RecordStatusBadge label={e.direction==='CREDIT'?'Credit':'Debit'} tone={e.direction==='CREDIT'?'success':'neutral'}/>}]:[]),
 {key:'amount',label:'Amount',numeric:true,render:e=><strong className={e.direction==='CREDIT'?'wallet-positive':'wallet-negative'}>{e.direction==='CREDIT'?'+':'−'}{inrText(e.amountMinor)}</strong>},
 {key:'actions',label:'Actions',render:e=><RecordActions name={e.customer.name} scopeKey={key} onUnauthorized={onUnauthorized} actions={[...(!fixed&&onOpenCustomer?[{label:'View history',path:'history'}]:[]),{label:'View details',path:'details'}]} onNavigate={action=>{if(action==='history'&&!fixed&&onOpenCustomer)onOpenCustomer(e.customer);else if(action==='details')setDetail(e);}}/>}
 ]}>{!data.items.length&&<div className="wallet-empty"><WorkspaceIcon name="receipt"/><h3>No matching transactions</h3><p>{fixed?'Try another branch, source or date range.':'Try another customer, branch, source or date range.'}</p></div>}
 <Pager count={data.items.length} pageNumber={currentPages.length} previous={currentPages.length>1} next={!!data.nextCursor} busy={false} onPrevious={()=>{setDetail(null);setPages(p=>p.length>1?p.slice(0,-1):p);}} onNext={()=>{setDetail(null);const next=data.nextCursor;if(next)setPages(p=>p.at(-1)===next?p:[...p,next]);}}/></DirectoryTable>}
 {detail&&data?.items.some(e=>e.entryRef===detail.entryRef)&&<WalletDialog title="Transaction details" onClose={()=>setDetail(null)}><div className="wallet-receipt-amount"><RecordStatusBadge label={detail.direction==='CREDIT'?'Credit':'Debit'} tone={detail.direction==='CREDIT'?'success':'neutral'}/><strong>{detail.direction==='CREDIT'?'+':'−'}{inrText(detail.amountMinor)}</strong></div><ReadField label="Customer" value={detail.customer.name}/><ReadField label="Branch" value={detail.locationName}/><ReadField label="Recorded by" value={detail.actorDisplay}/><ReadField label="Source" value={detail.sourceLabel}/><ReadField label="Date & time" value={dateLabel(detail.at)}/>{detail.referenceDisplay&&<ReadField label="Reference" value={detail.referenceDisplay}/>}<div className="wallet-dialog-actions"><button type="button" className="primary-button" onClick={()=>setDetail(null)}>Done</button></div></WalletDialog>}
 </section>;
}
