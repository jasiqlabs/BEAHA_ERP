import {PageStatusCards} from '../../shared/DirectorySummary.tsx';
import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useId,useLayoutEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {RecordActions} from '../identity/RecordActions.tsx';
import type {RecordAction} from '../identity/record-actions.ts';
import type {ProductMasterView,ProductMasterCreate,ProductStatus} from '@beaha/contracts';
import {DirectoryTable,DirectoryRecordName,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {Alert,Busy,Field,Title,Pager,UnknownActions,useLogicalMutation,useUnsavedDraft,confirmDraftDiscard} from '../identity/AdminShared.tsx';
import {productApi,P,masterKinds} from './product-api.ts';
import type {MasterKind} from './product-api.ts';
import {can,allowed,masterNames,root,useLoad,useCursor,Empty,Retry,Unavailable} from './ProductShared.tsx';
import type {Props} from './ProductShared.tsx';
const mastersRoot=root+'/masters';
export function MasterChooser(props:Props){
 const {me,onNavigate}=props,[search,setSearch]=useState('');
 if(!can(me,P.view)&&!can(me,P.create))return <Unavailable onBack={()=>onNavigate(root)}/>;
 const rows=masterKinds.filter(k=>(masterNames[k].plural+' '+masterNames[k].description).toLowerCase().includes(search.trim().toLowerCase()));
 return <main className="workspace-content product-content"><Title title="Product masters" subtitle="Choose the master you want to manage." back={()=>onNavigate(root)}/>
 <div className="admin-search"><input aria-label="Search master types" className="admin-input" placeholder="Search master types" value={search} onChange={e=>setSearch(e.target.value)}/><button className="secondary-button" onClick={()=>setSearch('')}>Clear</button></div>
 {rows.length?<section className="workspace-card admin-list" aria-label="Product master types">{rows.map(k=><article className="admin-row" key={k}><div><strong>{masterNames[k].plural}</strong><p>{masterNames[k].description}</p></div><button className="text-button" aria-label={'Open '+masterNames[k].plural} onClick={()=>onNavigate(mastersRoot+'/'+k)}>Open</button></article>)}</section>:<Empty/>}</main>;
}
/** Native dialog preserves keyboard focus and blocks background actions; no extra mutation route. */
function MasterDialog({title,subtitle,locked,onCancel,children}:{title:string;subtitle?:string;locked:boolean;onCancel:()=>void;children:ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null),label=useId();
 useLayoutEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return()=>{if(el?.open)el.close();};},[]);
 return <dialog ref={dialog} className="product-master-dialog" aria-labelledby={label} onCancel={e=>{e.preventDefault();if(!locked)onCancel();}}>
 <header className="product-master-dialog-head"><div><h2 id={label}>{title}</h2>{subtitle&&<p>{subtitle}</p>}</div><button type="button" className="secondary-button" aria-label="Close dialog" disabled={locked} onClick={onCancel}>×</button></header>{children}</dialog>;
}
export function MasterEditor({kind,row,props,onDone,onCancel,onRefresh}:{kind:MasterKind;row:ProductMasterView|null;props:Props;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const {me,onUnauthorized}=props,[name,setName]=useState(row?.name??''),[abbreviation,setAbbreviation]=useState(row?.abbreviation??'');
 const action=row?P.edit:P.create,permitted=row?allowed(me,row.allowedActions,P.edit):can(me,P.create);
 const dirtyDraft=name!==(row?.name??'')||abbreviation!==(row?.abbreviation??''),clearDraft=useUnsavedDraft(dirtyDraft);
 const cancel=()=>{if(confirmDraftDiscard(dirtyDraft)){clearDraft();onCancel();}};
 const m=useLogicalMutation<Omit<ProductMasterCreate,'requestKey'>&{expectedVersion?:string}>(action,p=>row?productApi.patchMaster(kind,row.id,{...p,expectedVersion:p.expectedVersion!},me.csrfToken):productApi.createMaster(kind,p,me.csrfToken),()=>{clearDraft();onDone();},onUnauthorized,me.user.id,'master|'+kind+'|'+(row?.id??'new'),productApi.operation);
 const stale=m.error?.code==='STALE_RECORD';
 if(!permitted)return <Unavailable onBack={onCancel}/>;
 return <MasterDialog title={(row?'Edit ':'Add ')+masterNames[kind].single.toLowerCase()} locked={m.locked} onCancel={cancel}>
 <form id="product-master-form" className="admin-form product-master-dialog-form" onSubmit={e=>{e.preventDefault();if(!m.locked&&!stale)m.submit({name,...(kind==='unit'?{abbreviation}:{}),...(row?{expectedVersion:row.version}:{})});}}>
 <Field label={masterNames[kind].single+' name'} id="name" error={m.error}><input id="name" className="admin-input" value={name} onChange={e=>{setName(e.target.value);if(!stale)m.clearError();}} required maxLength={kind==='unit'?80:120} disabled={m.locked} aria-invalid={m.error?.field==='name'}/></Field>
 {kind==='unit'&&<Field label="Abbreviation" id="abbreviation" error={m.error}><input id="abbreviation" className="admin-input" value={abbreviation} onChange={e=>{setAbbreviation(e.target.value);if(!stale)m.clearError();}} required maxLength={16} disabled={m.locked} aria-invalid={m.error?.field==='abbreviation'}/></Field>}</form>
 <Alert value={m.error}/>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh master list before retrying</button>}<UnknownActions mutation={m}/>
 <div className="product-inline-actions"><button className="secondary-button" disabled={m.locked} onClick={cancel}>Cancel</button><button type="submit" form="product-master-form" className="primary-button" disabled={m.locked||stale}><LoadingLabel active={m.state==='pending'}>{m.state==='pending'?'Saving…':'Save '+masterNames[kind].single.toLowerCase()}</LoadingLabel></button></div></MasterDialog>;
}
function Status({kind,row,props,onDone,onCancel,onRefresh}:{kind:MasterKind;row:ProductMasterView;props:Props;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const [confirm,setConfirm]=useState(false),{me,onUnauthorized}=props,verb=row.active?'Deactivate':'Activate';
 const m=useLogicalMutation<Omit<ProductStatus,'requestKey'>>(P.status,p=>productApi.patchMaster(kind,row.id,p,me.csrfToken),onDone,onUnauthorized,me.user.id,'master|'+kind+'|'+row.id,productApi.operation);
 if(!allowed(me,row.allowedActions,P.status))return <Unavailable onBack={onCancel}/>;
 return <MasterDialog title={verb+' '+masterNames[kind].single.toLowerCase()} subtitle={row.name} locked={m.locked} onCancel={onCancel}><section className="admin-form product-master-dialog-form"><p>{row.active?'The master will no longer be available for new selections. Existing product references remain intact.':'The master becomes available for new selections.'}</p><label className="admin-check"><input type="checkbox" checked={confirm} disabled={m.locked} onChange={e=>setConfirm(e.target.checked)}/>I confirm this status change.</label></section><Alert value={m.error}/>{m.error?.code==='STALE_RECORD'&&<button className="secondary-button" onClick={onRefresh}>Refresh master list</button>}<UnknownActions mutation={m}/><div className="product-inline-actions"><button className="secondary-button" disabled={m.locked} onClick={onCancel}>Cancel</button><button className="primary-button" disabled={!confirm||m.locked||m.error?.code==='STALE_RECORD'} onClick={()=>m.submit({active:!row.active,expectedVersion:row.version})}><LoadingLabel active={m.state==='pending'}>{verb}</LoadingLabel></button></div></MasterDialog>;
}
export function MasterDirectory(props:Props&{kind:MasterKind}){
 const {me,kind,onNavigate,onUnauthorized}=props,view=can(me,P.view),create=can(me,P.create);
 const [search,setSearch]=useViewPreference('master:'+kind+':search',()=>''),[query,setQuery]=useViewPreference('master:'+kind+':query',()=>''),[status,setStatus]=useViewPreference('master:'+kind+':status',()=>''),[mode,setMode]=useState<'list'|'create'|'edit'|'status'>('list'),[selected,setSelected]=useState<ProductMasterView|null>(null),[confirmed,setConfirmed]=useState(false),pages=useCursor();
 const result=useLoad(()=>view?productApi.masters(kind,{search:query,active:status,cursor:pages.cursor,limit:25}):Promise.resolve({items:[],nextCursor:null}),[view,kind,query,status,pages.cursor].join('|'),onUnauthorized);
 useActiveReadRefresh(view&&mode==='list'&&!result.busy,result.reload);
 function close(){setMode('list');setSelected(null);}
 function saved(){close();setConfirmed(true);result.reload();}
 function refresh(){close();setConfirmed(false);result.reload();}
 useDebouncedSearch(search,query,value=>{setQuery(value);pages.reset();},view&&mode==='list');
 function changeSearch(){setQuery(search.trim());pages.reset();result.reload();}
 if(!view&&!create)return <Unavailable onBack={()=>onNavigate(mastersRoot)}/>;
 const rows=result.data?.items??[];
 return <main className="workspace-content product-content enterprise-admin"><Title title={masterNames[kind].plural} subtitle={masterNames[kind].description+" · Shared product master"} back={()=>onNavigate(mastersRoot)} action={create&&<button className="primary-button" onClick={()=>{setConfirmed(false);setMode('create');}}>+ Add {masterNames[kind].single.toLowerCase()}</button>}/>
 {confirmed&&<p role="status" className="product-confirmed">Change confirmed.</p>}
 {!view?<p className="workspace-note">You can create master values. The directory requires view permission.</p>:<>
 <PageStatusCards rows={result.data?.items} busy={result.busy} noun={masterNames[kind].plural} icon={kind==='brand'||kind==='tag'?'tag':kind==='category'?'grid':'package'} status={status==='true'?'active':status==='false'?'inactive':'all'} onStatus={value=>{setStatus(value==='all'?'':String(value==='active'));pages.reset();}}/>
 <form className="enterprise-filter-panel" onSubmit={e=>{e.preventDefault();changeSearch();}}><div className="enterprise-filter-grid"><Field label="Search" id="master-search"><input id="master-search" className="admin-input" aria-label={'Search '+masterNames[kind].plural.toLowerCase()} placeholder="Search by name" value={search} maxLength={120} onChange={e=>setSearch(e.target.value)}/></Field><Field label="Status" id="master-status"><select id="master-status" className="admin-select" value={status} onChange={e=>{setStatus(e.target.value);pages.reset();}}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></select></Field></div><div className="enterprise-filter-footer"><small>Search and status follow the authorized master directory.</small><div><button className="secondary-button" type="button" onClick={()=>{setSearch('');setQuery('');setStatus('');pages.reset();result.reload();}}>Reset</button></div></div></form>
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={result.reload}/>:rows.length?<DirectoryTable label={masterNames[kind].plural} rows={rows} columns={[
 {key:'name',label:masterNames[kind].single+' name',primary:true,render:r=><DirectoryRecordName name={r.name}/>},
 ...(kind==='unit'?[{key:'abbreviation',label:'Abbreviation',render:(r:ProductMasterView)=>r.abbreviation??'—'}]:[]),
 {key:'status',label:'Status',render:r=><StatusBadge active={r.active}/>},
 {key:'actions',label:'Actions',render:r=>{const actions:RecordAction[]=[];if(allowed(me,r.allowedActions,P.edit))actions.push({label:'Edit '+masterNames[kind].single.toLowerCase(),path:'edit'});if(allowed(me,r.allowedActions,P.status))actions.push({label:r.active?'Deactivate':'Activate',path:'status',danger:r.active});return actions.length?<RecordActions name={r.name} scopeKey={me.policyVersion+'|'+kind+'|'+r.id+'|'+r.version} actions={actions} onNavigate={action=>{setConfirmed(false);setSelected(r);setMode(action==='edit'?'edit':'status');}} onUnauthorized={onUnauthorized}/>:<span>Read only</span>;}}
 ]}><Pager count={rows.length} pageNumber={pages.pageNumber} busy={result.busy} previous={pages.previous} next={!!result.data?.nextCursor} onPrevious={pages.back} onNext={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}/></DirectoryTable>:<><Empty/>{pages.previous&&<button className="secondary-button" onClick={pages.back}>Previous page</button>}</>}</>}
 {(mode==='create'||(mode==='edit'&&selected))&&<MasterEditor key={kind+'|'+(selected?.id??'new')} kind={kind} row={mode==='edit'?selected:null} props={props} onDone={saved} onCancel={close} onRefresh={refresh}/>}
 {mode==='status'&&selected&&<Status key={selected.id} kind={kind} row={selected} props={props} onDone={saved} onCancel={close} onRefresh={refresh}/>}
 </main>;
}
