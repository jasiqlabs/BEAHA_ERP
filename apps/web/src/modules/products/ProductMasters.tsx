import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useState} from 'react';
import type {ProductMasterView,ProductMasterCreate,ProductStatus} from '@beaha/contracts';
import {DirectoryTable,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {LoadingLabel} from '../../shared/Loading.tsx';
import {Alert,Busy,Field,Title,Footer,Pager,UnknownActions,useLogicalMutation,useUnsavedDraft,confirmDraftDiscard} from '../identity/AdminShared.tsx';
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
function Editor({kind,row,props,onDone,onCancel,onRefresh}:{kind:MasterKind;row:ProductMasterView|null;props:Props;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const {me,onUnauthorized}=props,[name,setName]=useState(row?.name??''),[abbreviation,setAbbreviation]=useState(row?.abbreviation??'');
 const action=row?P.edit:P.create,permitted=row?allowed(me,row.allowedActions,P.edit):can(me,P.create);
 const dirtyDraft=name!==(row?.name??'')||abbreviation!==(row?.abbreviation??''),clearDraft=useUnsavedDraft(dirtyDraft);
 const cancel=()=>{if(confirmDraftDiscard(dirtyDraft)){clearDraft();onCancel();}};
 const m=useLogicalMutation<Omit<ProductMasterCreate,'requestKey'>&{expectedVersion?:string}>(action,p=>row?productApi.patchMaster(kind,row.id,{...p,expectedVersion:p.expectedVersion!},me.csrfToken):productApi.createMaster(kind,p,me.csrfToken),()=>{clearDraft();onDone();},onUnauthorized,me.user.id,'master|'+kind+'|'+(row?.id??'new'),productApi.operation);
 const stale=m.error?.code==='STALE_RECORD';
 if(!permitted)return <Unavailable onBack={onCancel}/>;
 return <><main className="workspace-content product-content"><Title title={(row?'Edit ':'Create ')+masterNames[kind].single.toLowerCase()} back={m.locked?undefined:cancel}/>
 <form id="product-master-form" className="workspace-card admin-form product-form" onSubmit={e=>{e.preventDefault();if(!m.locked&&!stale)m.submit({name,...(kind==='unit'?{abbreviation}:{}),...(row?{expectedVersion:row.version}:{})});}}>
 <Field label={masterNames[kind].single+' name'} id="name" error={m.error}><input id="name" className="admin-input" value={name} onChange={e=>{setName(e.target.value);if(!stale)m.clearError();}} required maxLength={kind==='unit'?80:120} disabled={m.locked} aria-invalid={m.error?.field==='name'}/></Field>
 {kind==='unit'&&<Field label="Abbreviation" id="abbreviation" error={m.error}><input id="abbreviation" className="admin-input" value={abbreviation} onChange={e=>{setAbbreviation(e.target.value);if(!stale)m.clearError();}} required maxLength={16} disabled={m.locked} aria-invalid={m.error?.field==='abbreviation'}/></Field>}</form>
 <Alert value={m.error}/>{stale&&<button className="secondary-button" onClick={onRefresh}>Refresh master list before retrying</button>}<UnknownActions mutation={m}/></main>
 <Footer><button className="secondary-button" disabled={m.locked} onClick={cancel}>Cancel</button><button type="submit" form="product-master-form" className="primary-button" disabled={m.locked||stale}><LoadingLabel active={m.state==='pending'}>{m.state==='pending'?'Saving…':'Save '+masterNames[kind].single.toLowerCase()}</LoadingLabel></button></Footer></>;
}
function Status({kind,row,props,onDone,onCancel,onRefresh}:{kind:MasterKind;row:ProductMasterView;props:Props;onDone:()=>void;onCancel:()=>void;onRefresh:()=>void}){
 const [confirm,setConfirm]=useState(false),{me,onUnauthorized}=props,verb=row.active?'Deactivate':'Activate';
 const m=useLogicalMutation<Omit<ProductStatus,'requestKey'>>(P.status,p=>productApi.patchMaster(kind,row.id,p,me.csrfToken),onDone,onUnauthorized,me.user.id,'master|'+kind+'|'+row.id,productApi.operation);
 if(!allowed(me,row.allowedActions,P.status))return <Unavailable onBack={onCancel}/>;
 return <><main className="workspace-content product-content"><Title title={verb+' '+masterNames[kind].single.toLowerCase()} subtitle={row.name} back={m.locked?undefined:onCancel}/><section className="workspace-card admin-form product-form"><p>{row.active?'The master will no longer be available for new selections. Existing product references remain intact.':'The master becomes available for new selections.'}</p><label className="admin-check"><input type="checkbox" checked={confirm} disabled={m.locked} onChange={e=>setConfirm(e.target.checked)}/>I confirm this status change.</label></section><Alert value={m.error}/>{m.error?.code==='STALE_RECORD'&&<button className="secondary-button" onClick={onRefresh}>Refresh master list</button>}<UnknownActions mutation={m}/></main><Footer><button className="secondary-button" disabled={m.locked} onClick={onCancel}>Cancel</button><button className="primary-button" disabled={!confirm||m.locked||m.error?.code==='STALE_RECORD'} onClick={()=>m.submit({active:!row.active,expectedVersion:row.version})}><LoadingLabel active={m.state==='pending'}>{verb}</LoadingLabel></button></Footer></>;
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
 if(mode==='create'||(mode==='edit'&&selected))return <Editor key={kind+'|'+(selected?.id??'new')} kind={kind} row={mode==='edit'?selected:null} props={props} onDone={saved} onCancel={close} onRefresh={refresh}/>;
 if(mode==='status'&&selected)return <Status key={selected.id} kind={kind} row={selected} props={props} onDone={saved} onCancel={close} onRefresh={refresh}/>;
 const rows=result.data?.items??[];
 return <main className="workspace-content product-content"><Title title={masterNames[kind].plural} subtitle="Manage product master values." back={()=>onNavigate(mastersRoot)} action={create&&<button className="primary-button" onClick={()=>{setConfirmed(false);setMode('create');}}>Create {masterNames[kind].single.toLowerCase()}</button>}/>
 {confirmed&&<p role="status" className="product-confirmed">Change confirmed.</p>}
 {!view?<p className="workspace-note">You can create master values. The directory requires view permission.</p>:<>
 <form className="admin-search product-search" onSubmit={e=>{e.preventDefault();changeSearch();}}><input className="admin-input" aria-label={'Search '+masterNames[kind].plural.toLowerCase()} placeholder="Search by name" value={search} maxLength={120} onChange={e=>setSearch(e.target.value)}/><select className="admin-select" aria-label="Status" value={status} onChange={e=>{setStatus(e.target.value);pages.reset();}}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></select><button className="secondary-button" type="button" onClick={()=>{setSearch('');setQuery('');setStatus('');pages.reset();result.reload();}}>Clear</button></form>
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={result.reload}/>:rows.length?<DirectoryTable label={masterNames[kind].plural} rows={rows} columns={[
 {key:'name',label:'Name',primary:true,render:r=>r.name},
 ...(kind==='unit'?[{key:'abbreviation',label:'Abbreviation',render:(r:ProductMasterView)=>r.abbreviation??'—'}]:[]),
 {key:'status',label:'Status',render:r=><StatusBadge active={r.active}/>},
 {key:'actions',label:'Actions',render:r=><div className="product-row-actions">{allowed(me,r.allowedActions,P.edit)&&<button className="text-button" onClick={()=>{setSelected(r);setMode('edit');}}>Edit</button>}{allowed(me,r.allowedActions,P.status)&&<button className="text-button" onClick={()=>{setSelected(r);setMode('status');}}>{r.active?'Deactivate':'Activate'}</button>}{!allowed(me,r.allowedActions,P.edit)&&!allowed(me,r.allowedActions,P.status)&&<span>Read only</span>}</div>}
 ]}><Pager count={rows.length} busy={result.busy} previous={pages.previous} next={!!result.data?.nextCursor} onPrevious={pages.back} onNext={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}/></DirectoryTable>:<><Empty/>{pages.previous&&<button className="secondary-button" onClick={pages.back}>Previous page</button>}</>}</>}
 </main>;
}
