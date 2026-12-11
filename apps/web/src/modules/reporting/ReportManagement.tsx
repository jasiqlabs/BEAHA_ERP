import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {useViewPreference,useViewStore} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useEffect,useState} from 'react';
import type {AuthMe,LocationOption,ReportCatalog,ReportCatalogItem,ReportLocation,ReportResult,ReportDashboard,ReportKey,ReportCell,ReportColumn,ReportSourceFilter} from '@beaha/contracts';
import {Title,Field,Alert,Busy,Pager,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {reportApi,idDimensions,namedOptions,minorText,displayStatus,dateText,groupReportDrilldown} from './report-api.ts';
import type {Filters,NamedOption} from './report-api.ts';
import '../../shared/return-workspace.css';
import './reporting.css';
type Props={workingLocation?:LocationOption;me:AuthMe;path:string;onNavigate:(path:string)=>void;onUnauthorized:()=>void;onAccessChanged:()=>void};
const groups:{label:string;keys:ReportKey[]}[]=[
 {label:'Sales and purchases',keys:['SALES','CUSTOMER_SALES','PURCHASE','SUPPLIER_PURCHASE','SALES_RETURN','PURCHASE_RETURN']},
 {label:'Inventory and transfers',keys:['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK','STOCK_TRANSFER']},
 {label:'Payment and tax',keys:['PAYMENT_MODE','FINANCE_DO','WALLET','GST','NON_GST']},
 {label:'Operations',keys:['ESTIMATE','DELIVERY','LEADS','COMPLAINTS']},
 {label:'Workforce and payroll',keys:['WORKFORCE','ATTENDANCE','ISSUED_PAYROLL']}
];
const labels:Record<string,string>={customerId:'Customer',supplierId:'Supplier',skuId:'Product / item code',employeeId:'Employee',deliveryType:'Delivery type',status:'Status',state:'Transfer status',direction:'Direction',category:'Document category',mode:'Payment mode',lender:'Lender',brand:'Brand',product:'Product name'};
const enums:Partial<Record<ReportKey,Record<string,string[]>>>={
 STOCK_TRANSFER:{state:['DRAFT','IN_TRANSIT','RECEIVED']},PAYMENT_MODE:{direction:['SALE','PURCHASE']},
 GST:{direction:['SALE','PURCHASE'],category:['SALE','PURCHASE','SALES_RETURN','PURCHASE_RETURN']},
 NON_GST:{direction:['SALE','PURCHASE'],category:['SALE','PURCHASE','SALES_RETURN','PURCHASE_RETURN']},
 ESTIMATE:{status:['OPEN','CONVERTED']},DELIVERY:{status:['PENDING','DISPATCHED','DELIVERED']},
 LEADS:{status:['NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED','CONVERTED','LOST']},
 COMPLAINTS:{status:['PENDING','RESOLVED']},ATTENDANCE:{status:['PRESENT','ABSENT','NOT_MARKED','UNKNOWN']}
};
function reportPath(key:ReportKey){return '/reports/view/'+key.toLowerCase().replaceAll('_','-');}
type FixedReport={filter:Filters;label:string};
type ReportEntry={initial?:ReportSourceFilter;origin:string;fixed?:FixedReport};
function matchesReport(key:ReportKey,path:string){const base=reportPath(key);return path===base||(path.startsWith(base+'/')&&/^[a-z0-9-]{1,36}$/.test(path.slice(base.length+1)));}

function month(){const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const part=(type:string)=>parts.find(p=>p.type===type)?.value??'';const prefix=part('year')+'-'+part('month');return {from:prefix+'-01',to:prefix+'-'+part('day')};}
function scopeFor(c:ReportCatalog,item?:ReportCatalogItem){return c.locations.filter(l=>!item||item.locationType==='ANY'||l.type===item.locationType);}
function AppliedScope({c,filter,dated,item}:{c:ReportCatalog;filter:Filters;dated:boolean;item?:ReportCatalogItem}){
 const eligible=scopeFor(c,item),ids=filter.locationIds?.split(',')??[],selected=eligible.filter(l=>ids.includes(l.id));
 const scope=filter.locationIds===undefined?'All authorized locations':selected.length!==ids.length?'Selection needs review':selected.length===1?selected[0]!.name+' · '+(selected[0]!.type==='BRANCH'?'Branch':'Warehouse'):selected.length+' selected locations';
 return <div className="report-applied-scope" aria-label="Applied reporting filters"><div><span>Reporting scope</span><strong>{scope}</strong>{filter.locationIds!==undefined&&selected.length===ids.length&&selected.length>1&&<small>{selected.map(l=>l.name).join(' · ')}</small>}</div><div><span>{dated?'Reporting period':'Reporting basis'}</span><strong>{dated&&filter.from&&filter.to?dateText(filter.from)+' – '+dateText(filter.to):dated?'Choose a period':'Current snapshot'}</strong></div></div>;
}
function errorAccess(n:Notice){return n.status===401||n.status===403||n.code==='REPORT_ACCESS_CHANGED'||n.code==='SCOPE_LIMIT';}
function useReportLoad<T>(load:()=>Promise<T>,signature:string,active:boolean,onFailure:(n:Notice)=>void){
 const [value,setValue]=useState<{signature:string;data:T}|null>(null),[failed,setFailed]=useState<{signature:string;notice:Notice}|null>(null),[pending,setPending]=useState(true),[revision,setRevision]=useState(0);
 const k=signature+'|'+revision;
 useEffect(()=>{let live=true;setValue(null);setFailed(null);setPending(active);if(active)void load().then(data=>{if(live)setValue({signature:k,data});}).catch(e=>{if(live){const n=notice(e);setFailed({signature:k,notice:n});onFailure(n);}}).finally(()=>{if(live)setPending(false);});return()=>{live=false;};},[k,active]);
 const data=value?.signature===k?value.data:null,error=failed?.signature===k?failed.notice:null;
 return {data,error,busy:active&&(pending||!data&&!error),retry:()=>setRevision(n=>n+1)};
}
function ScopeField({locations,value,onChange}:{locations:ReportLocation[];value:string|undefined;onChange:(v:string|undefined)=>void}){
 const ids=value?.split(',')??[];
 const matches=(type:ReportLocation['type'])=>{const list=locations.filter(l=>l.type===type);return list.length>0&&list.length===ids.length&&list.every(l=>ids.includes(l.id));};
 const inferred=value===undefined?'all':matches('BRANCH')?'branches':matches('WAREHOUSE')?'warehouses':'custom';
 const [mode,setMode]=useState(inferred);
 // Choosing every location of one type manually must not close the custom checklist.
 const actual=value===undefined?'all':mode==='custom'?'custom':inferred;
 useEffect(()=>{if(value===undefined)setMode('all');},[value]);
 function change(m:string){setMode(m as typeof inferred);if(m==='all')onChange(undefined);else if(m==='branches'||m==='warehouses'){const refs=locations.filter(l=>l.type===(m==='branches'?'BRANCH':'WAREHOUSE')).map(l=>l.id);onChange(refs.join(','));}else onChange(value??'');}
 return <div className="report-scope"><Field label="Reporting locations" id="report-location-mode"><select id="report-location-mode" className="admin-select" value={actual} onChange={e=>change(e.target.value)}><option value="all">All authorized locations</option>{locations.some(l=>l.type==='BRANCH')&&<option value="branches">All authorized branches</option>}{locations.some(l=>l.type==='WAREHOUSE')&&<option value="warehouses">All authorized warehouses</option>}<option value="custom">Choose locations</option></select></Field>
 {actual==='custom'&&<fieldset className="report-locations"><legend>Choose permitted locations</legend>{locations.length?locations.map(l=><label key={l.id}><input type="checkbox" checked={ids.includes(l.id)} onChange={e=>onChange((e.target.checked?[...ids,l.id]:ids.filter(id=>id!==l.id)).join(','))}/><span>{l.name} · {l.type==='BRANCH'?'Branch':'Warehouse'}{l.active?'':' · Historical'}</span></label>):<p>No authorized locations.</p>}</fieldset>}
 {value!==undefined&&(!value||ids.length>100)&&<p className="field-error" role="alert">Choose between 1 and 100 locations, or use all authorized locations.</p>}</div>;
}
function NamedFilter({p,item,field,filter,value,onChange,valid,onAccess}:{p:Props;item:ReportCatalogItem;field:string;locations:ReportLocation[];filter:Filters;value:string|undefined;onChange:(id:string|undefined)=>void;valid:boolean;onAccess:(n:Notice)=>void}){
 const scope=JSON.stringify([filter.locationIds,filter.from,filter.to,item.key,field]);
 return <SearchableSelect key={scope} id={'filter-'+field} label={labels[field]??'Filter'} value={value??''} placeholder="All" clearLabel="All" disabled={!valid} load={async search=>{const x=await namedOptions(item,field,filter,search);return {items:x.items.map(row=>({id:row.id,name:row.label})),nextCursor:null,hasMore:x.hasMore};}} onChange={id=>onChange(id||undefined)} errorMessage={e=>notice(e).message} onError={e=>{const n=notice(e);if(n.status===401)p.onUnauthorized();if(errorAccess(n)){onChange(undefined);onAccess(n);}}}/>;
}

function FilterForm({p,c,item,draft,setDraft,onApply,onReset,busy,onAccess}:{p:Props;c:ReportCatalog;item?:ReportCatalogItem;draft:Filters;setDraft:(f:Filters)=>void;onApply:()=>void;onReset:()=>void;busy:boolean;onAccess:(n:Notice)=>void}){
 const locations=scopeFor(c,item),dated=!item||item.dated,validLocations=draft.locationIds===undefined||!!draft.locationIds&&draft.locationIds.split(',').length<=100&&draft.locationIds.split(',').every(id=>locations.some(l=>l.id===id));
 const validDates=!dated||!!draft.from&&!!draft.to&&draft.from<=draft.to&&(Date.parse(draft.to)-Date.parse(draft.from))/86400000<366;
 return <form className="workspace-card return-panel" onSubmit={e=>{e.preventDefault();if(validDates&&validLocations)onApply();}}><h2>Filters</h2><ScopeField locations={locations} value={draft.locationIds} onChange={v=>{const next:Filters={...draft,locationIds:v};for(const k of idDimensions)delete next[k];setDraft(next);}}/>
 <div className="return-grid">{dated&&<><Field label="From date" id="report-from"><input className="admin-input" id="report-from" type="date" required value={draft.from??''} onChange={e=>setDraft({...Object.fromEntries(Object.entries(draft).filter(([k])=>!idDimensions.has(k))),from:e.target.value})}/></Field><Field label="To date" id="report-to"><input className="admin-input" id="report-to" type="date" required value={draft.to??''} onChange={e=>setDraft({...Object.fromEntries(Object.entries(draft).filter(([k])=>!idDimensions.has(k))),to:e.target.value})}/></Field></>}
 {item?.dimensions.map(k=>idDimensions.has(k)?<NamedFilter key={k+'|'+JSON.stringify([draft.locationIds,draft.from,draft.to])} p={p} item={item} field={k} locations={locations} filter={draft} valid={validLocations&&validDates} onAccess={onAccess} value={draft[k]} onChange={v=>setDraft({...draft,[k]:v})}/>:<Field key={k} label={labels[k]??'Filter'} id={'filter-'+k}>{enums[item.key]?.[k]?<select className="admin-select" id={'filter-'+k} value={draft[k]??''} onChange={e=>setDraft({...draft,[k]:e.target.value||undefined})}><option value="">All</option>{enums[item.key]![k].map(v=><option key={v} value={v}>{displayStatus(v)}</option>)}</select>:<input className="admin-input" id={'filter-'+k} value={draft[k]??''} maxLength={120} onChange={e=>setDraft({...draft,[k]:e.target.value||undefined})}/>}</Field>)}</div>
 {!validDates&&<p className="field-error" role="alert">Choose a valid period of up to 366 calendar days.</p>}{!validLocations&&draft.locationIds&&<p className="field-error" role="alert">Review the selected locations. Choose only currently permitted locations before applying filters.</p>}
 <div className="return-actions"><button type="button" className="secondary-button" onClick={onReset}>Reset filters</button><button className="primary-button" type="submit" disabled={busy||!validDates||!validLocations}>{item?'Run report':'Apply filters'}</button></div></form>;
}
function Cell({col,cell}:{col:ReportColumn;cell:ReportCell|undefined}){
 if(!cell)return <span>—</span>;
 if(col.kind==='COMPONENTS')return cell.components?.length?<ul className="report-cell-list">{cell.components.map((x,i)=><li key={i}>{x.label}: {minorText(x.amount)}</li>)}</ul>:<span>—</span>;
 if(col.kind==='QUANTITIES')return cell.quantities?.length?<ul className="report-cell-list">{cell.quantities.map((x,i)=><li key={i}><strong>{x.product} · {x.sku}</strong><span>{x.quantity} {x.unit} · In transit {x.transit}</span></li>)}</ul>:<span>—</span>;
 const v=cell.value;if(v===null||v===undefined||v==='')return <span>—</span>;
 return <span className={col.kind==='STATUS'?'report-status':undefined}>{col.kind==='MINOR'?minorText(v):col.kind==='DATE'?dateText(v):col.kind==='STATUS'?displayStatus(v):v}</span>;
}
function Results({r,onOpen}:{r:ReportResult;onOpen:(path:string,label:string)=>void}){
 const actionLabel=r.key==='CUSTOMER_SALES'||r.key==='SUPPLIER_PURCHASE'?'View invoices':['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK'].includes(r.key)?'View product':'View record';
 return <><section className="report-metrics" aria-label="Report totals">{r.totals.map(t=><article key={t.key} className="workspace-card report-metric"><span>{t.label}</span><strong>{t.kind==='MINOR'?minorText(t.value):t.value}</strong></article>)}</section>
 <section className="workspace-card return-panel"><h2>Report records</h2><p className="workspace-subtitle">{r.scopeLabel} · Snapshot {dateText(r.snapshotAt)}</p>{r.key==='ISSUED_PAYROLL'?<p>Issued payslips only. Totals use stored amounts and original recorded workplaces, not current salary or attendance recalculation.</p>:r.amountMeaning==='MATCHING_LINES'||r.amountMeaning==='CLASSIFIED_LINE_SUBTOTAL_BEFORE_DOCUMENT_ROUNDING'?<p>Matching line amounts only; document rounding and unrelated payments are not included.</p>:r.amountMeaning==='SCOPED_LEDGER_FLOW'?<p>Scoped movements, not the customer’s total wallet balance.</p>:r.amountMeaning==='EXPECTED_FINANCE_NOT_SETTLEMENT'?<p>Expected finance allocation is not proof of lender settlement. Recorded customer allocations and remaining customer due are separate. Source net preserves its original precision.</p>:null}
 {r.empty?<p>No records in selected scope and period. Adjust filters or refresh.</p>:!r.rows.length?<p>No records on this page. Refresh to start again.</p>:<><div className="report-table-wrap" tabIndex={0} aria-label="Scrollable report records"><table className="report-table"><thead><tr>{r.columns.map(c=><th scope="col" key={c.key}>{c.label}</th>)}{r.rows.some(x=>x.detailPath)&&<th scope="col">Source</th>}</tr></thead><tbody>{r.rows.map(row=><tr key={row.rowKey}>{r.columns.map(c=><td key={c.key}><Cell col={c} cell={row.cells.find(x=>x.key===c.key)}/></td>)}{r.rows.some(x=>x.detailPath)&&<td>{row.detailPath&&<button type="button" className="text-button" onClick={()=>onOpen(row.detailPath!,row.cells.find(x=>x.key==='label')?.value??'Selected party')}>{actionLabel}</button>}</td>}</tr>)}</tbody></table></div><div className="report-mobile-list">{r.rows.map(row=><article className="report-record" key={row.rowKey}><dl>{r.columns.map(c=><div key={c.key}><dt>{c.label}</dt><dd><Cell col={c} cell={row.cells.find(x=>x.key===c.key)}/></dd></div>)}</dl>{row.detailPath&&<button className="secondary-button" onClick={()=>onOpen(row.detailPath!,row.cells.find(x=>x.key==='label')?.value??'Selected party')}>{actionLabel}</button>}</article>)}</div></>}</section></>;
}
function ReportView({p,c,item,initial,back,accessChanged,fixed,preferenceKey,onDrill}:{p:Props;c:ReportCatalog;item:ReportCatalogItem;initial?:ReportSourceFilter;back:()=>void;accessChanged:(n:Notice)=>void;fixed?:FixedReport;preferenceKey?:string;onDrill:(key:ReportKey,fixed:FixedReport)=>void}){
 const defaults=()=>fixed?{...fixed.filter}:initial?({...item.dated?month():{},...initial}):({...item.dated?month():{},...(scopeFor(c,item).some(l=>l.id===p.workingLocation?.id)?{locationIds:p.workingLocation!.id}:{})}),[draft,setDraft]=useViewPreference<Filters>(preferenceKey?preferenceKey+':draft':null,defaults),[applied,setApplied]=useViewPreference<Filters>(preferenceKey?preferenceKey+':applied':null,defaults),[cursor,setCursor]=useState<string|undefined>(),[prior,setPrior]=useState<(string|undefined)[]>([]),[filterVisible,setFilterVisible]=useState(true),[run,setRun]=useState(item.available);
 const [sourceError,setSourceError]=useState<Notice|null>(null);
 const q=useReportLoad(()=>reportApi.report(item,applied,cursor,p.me.deliveredActions),JSON.stringify([item.key,applied,cursor,c.scopeRevision,p.me.policyVersion]),run,accessChanged);
 function apply(){setSourceError(null);setApplied({...draft});setCursor(undefined);setPrior([]);setRun(true);q.retry();}
 function openSource(path:string,label:string){setSourceError(null);try{const next=groupReportDrilldown(item.key,path,applied);if(next){if(!c.reports.some(r=>r.key===next.key&&r.available)){accessChanged({status:403,message:'Report access changed. Refresh your access.'});return;}onDrill(next.key,{filter:next.filter,label});}else p.onNavigate(path);}catch{setSourceError({message:'The source record could not be confirmed. Refresh the report and try again.'});}}
 useActiveReadRefresh(run&&!q.busy,()=>{setSourceError(null);q.retry();});
 return <><Title title={item.label+' report'} subtitle={fixed?fixed.label+' · '+(applied.from??'')+' to '+(applied.to??'')+' · Same report filters':item.key==='WORKFORCE'?'Current eligible employees by workplace':item.key==='ISSUED_PAYROLL'?'Issued payslips · Period start dates within selected range':item.dated?'Authorized records for the selected period':'Current stock snapshot · No historical reconstruction'} back={back} action={!fixed?<button className="secondary-button" onClick={()=>setFilterVisible(v=>!v)}>{filterVisible?'Hide filters':'Filters'}</button>:undefined}/>
 {!item.available?<section className="workspace-card return-panel"><h2>Finance DO report unavailable</h2><p>Verified lender setup and receiving approval are required. No unverified amounts or zero totals are displayed.</p><button className="secondary-button" onClick={back}>Back to reports</button></section>:<><AppliedScope c={c} filter={applied} dated={item.dated} item={item}/>{!fixed&&filterVisible&&<FilterForm p={p} c={c} onAccess={accessChanged} item={item} draft={draft} setDraft={setDraft} busy={q.busy} onApply={apply} onReset={()=>setDraft(defaults())}/>}<Alert value={q.error}/><Alert value={sourceError}/>{q.busy?<Busy message="Loading report…"/>:q.data?<><Results r={q.data} onOpen={openSource}/><section className="workspace-card return-panel"><Pager previous={prior.length>0} next={!!q.data.nextCursor} onPrevious={()=>{setCursor(prior.at(-1));setPrior(x=>x.slice(0,-1));}} onNext={()=>{if(q.data?.nextCursor){setPrior(x=>[...x,cursor]);setCursor(q.data.nextCursor);}}} busy={q.busy} count={q.data.rows.length}/><p className="workspace-subtitle">Each page is a current snapshot. Results may change between pages.</p><button className="secondary-button" onClick={()=>{setSourceError(null);setPrior([]);setCursor(undefined);q.retry();}}>Refresh report</button></section></>:<section className="workspace-card return-panel"><p>No confirmed report result.</p><button className="secondary-button" onClick={q.retry}>Retry current filters</button></section>}</>}</>;
}
function Dashboard({p,c,onOpen,accessChanged}:{p:Props;c:ReportCatalog;onOpen:(key:ReportKey,f?:ReportSourceFilter)=>void;accessChanged:(n:Notice)=>void}){
 const defaults=()=>({...month(),...(c.locations.some(l=>l.id===p.workingLocation?.id)?{locationIds:p.workingLocation!.id}:{})});
 const [draft,setDraft]=useViewPreference<Filters>('dashboard:'+c.scopeRevision+':draft',defaults),[applied,setApplied]=useViewPreference<Filters>('dashboard:'+c.scopeRevision+':applied',defaults),[show,setShow]=useState(false);
 const q=useReportLoad<ReportDashboard>(()=>reportApi.dashboard(c,applied),JSON.stringify([applied,c.scopeRevision,p.me.policyVersion]),true,accessChanged);
 useActiveReadRefresh(!q.busy,q.retry);
 return <><Title title="Dashboard" subtitle="Current authorized metrics" action={<div className="admin-actions"><button className="secondary-button" onClick={()=>setShow(v=>!v)}>{show?'Hide filters':'Filters'}</button><button type="button" className="secondary-button" disabled={q.busy} onClick={q.retry}>Refresh</button></div>}/><AppliedScope c={c} filter={applied} dated={true}/>{show&&<FilterForm p={p} c={c} onAccess={accessChanged} draft={draft} setDraft={setDraft} busy={q.busy} onApply={()=>{setApplied({...draft});q.retry();}} onReset={()=>setDraft(defaults())}/>}<Alert value={q.error}/>{q.busy?<Busy message="Loading dashboard…"/>:q.data?<section className="report-metrics" aria-label="Authorized dashboard metrics">{q.data.tiles.length?q.data.tiles.map(t=><article className="workspace-card report-metric" key={t.key}><span>{t.label}</span><strong>{t.status==='UNAVAILABLE'?'Unavailable':t.actualCount}</strong><small>{t.status==='UNAVAILABLE'?'No confirmed result':dateText(t.asOf)}</small><button className="text-button" onClick={()=>onOpen(t.key,t.sourceFilter)}>Open report</button></article>):<p>No authorized dashboard metrics for the selected locations.</p>}</section>:<button className="secondary-button" onClick={q.retry}>Retry dashboard</button>}</>;
}
export function ReportManagement(p:Props){
 const known=p.path==='/reports'||p.path==='/reports/catalog'||groups.some(g=>g.keys.some(k=>matchesReport(k,p.path)));
 if(!known)return <main className="workspace-content return-page"><Title title="Reports" back={()=>p.onNavigate('/reports')}/><Alert value={{message:'This report link is unavailable. Open the report from your permitted reports.'}}/></main>;
 return <ReportWorkspace key={p.path} p={p}/>;
}
function ReportWorkspace({p}:{p:Props}){
 const store=useViewStore(),[access,setAccess]=useState<Notice|null>(null),[revision,setRevision]=useState(0);
 const catalog=useReportLoad(()=>reportApi.catalog(p.me.deliveredActions,p.me.policyVersion),JSON.stringify([p.me.user.id,p.me.policyVersion,revision]),true,n=>{if(n.status===401)p.onUnauthorized();else if(errorAccess(n)){store?.clear();p.onAccessChanged();}});
 function revoked(n:Notice){if(n.status===401){p.onUnauthorized();return;}if(errorAccess(n)){store?.clear();setAccess({message:'Your report access changed. Previous results have been removed. Choose permitted locations again.'});p.onAccessChanged();setRevision(v=>v+1);}}
 const c=catalog.data,detail=p.path.startsWith('/reports/view/'),item=detail&&c?c.reports.find(r=>matchesReport(r.key,p.path)):undefined;
 const entryKey=item&&c?'report-entry:'+c.scopeRevision+':'+p.path:undefined;
 const entry=entryKey?store?.get(entryKey) as ReportEntry|undefined:undefined;
 function open(key:ReportKey,initial?:ReportSourceFilter,fixed?:FixedReport){
  if(!c||!store||!c.reports.some(r=>r.key===key&&(!fixed||r.available)))return;
  const next=reportPath(key)+'/'+Date.now().toString(36)+'-'+store.nextVisit().toString(36);
  store.set('report-entry:'+c.scopeRevision+':'+next,{initial,origin:p.path,fixed} satisfies ReportEntry);
  p.onNavigate(next);
 }
 const needsEntry=!!item&&p.path!==reportPath(item.key);
 const origin=entry?.origin;
 const safeOrigin=origin&&(origin==='/reports'||origin==='/reports/catalog'||c?.reports.some(r=>matchesReport(r.key,origin)))?origin:'/reports/catalog';
 return <main className="workspace-content return-page reporting-page"><nav className="report-tabs" aria-label="Reporting navigation"><button className="secondary-button" aria-pressed={p.path==='/reports'} onClick={()=>p.onNavigate('/reports')}>Dashboard</button><button className="secondary-button" aria-pressed={p.path!=='/reports'} onClick={()=>p.onNavigate('/reports/catalog')}>Reports</button></nav><Alert value={access}/><Alert value={catalog.error}/>{catalog.busy?<Busy message="Checking report access…"/>:!c?<button className="secondary-button" onClick={()=>{p.onAccessChanged();catalog.retry();}}>Refresh report access</button>:access?<button className="secondary-button" onClick={()=>p.onNavigate('/reports/catalog')}>Return to reports</button>:detail?item&&(!needsEntry||entry)?<ReportView key={p.path+'|'+c.scopeRevision} preferenceKey={'report:'+c.scopeRevision+':'+p.path} p={p} c={c} item={item} initial={entry?.initial} fixed={entry?.fixed} onDrill={(key,fixed)=>open(key,undefined,fixed)} back={()=>p.onNavigate(safeOrigin)} accessChanged={revoked}/>:<><Alert value={{message:'This report view is no longer available. Open it again from your current permitted reports.'}}/><button className="secondary-button" onClick={()=>p.onNavigate('/reports/catalog')}>Back to reports</button></>:p.path==='/reports'?<Dashboard key={c.scopeRevision} p={p} c={c} onOpen={open} accessChanged={revoked}/>:<><Title title="Reports hub" subtitle="Only granted reports and locations are shown"/><div className="report-hub">{groups.map(g=>{const visible=c.reports.filter(r=>g.keys.includes(r.key));return visible.length?<section key={g.label} className="workspace-card return-panel"><h2>{g.label}</h2>{visible.map(r=><button key={r.key} className="report-link" onClick={()=>open(r.key)}><span>{r.label}</span><span>{r.available?'Open':'Unavailable'}</span></button>)}</section>:null;})}</div>{!c.reports.length&&<p>No reports available with your current permissions.</p>}</>}</main>;
}
