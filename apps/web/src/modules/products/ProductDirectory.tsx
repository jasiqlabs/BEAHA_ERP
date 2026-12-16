import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useState} from 'react';
import {DirectoryTable,DirectoryRecordName,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {Busy,Title,Pager} from '../identity/AdminShared.tsx';
import {C} from './catalog-api.ts';
import {P,productApi,variantLabel} from './product-api.ts';
import {can,root,useCursor,useLoad,MasterPicker,Empty,Retry,Unavailable} from './ProductShared.tsx';
import type {Choice,Props} from './ProductShared.tsx';
type Filters={kind:''|'GOODS'|'SERVICE';active:string;brand:Choice|null;group:Choice|null;category:Choice|null};
const defaults=():Filters=>({kind:'',active:'',brand:null,group:null,category:null});
export function FamilyDirectory({me,onNavigate,onUnauthorized}:Props){
 const view=can(me,P.view),create=can(me,P.create);
 const [search,setSearch]=useViewPreference('products:search',()=>''),[query,setQuery]=useViewPreference('products:query',()=>''),[filters,setFilters]=useViewPreference<Filters>('products:filters',defaults),[draft,setDraft]=useState<Filters>(defaults),[showFilters,setShowFilters]=useState(false),pages=useCursor();
 const q={search:query,kind:filters.kind,active:filters.active,brandId:filters.brand?.id,groupId:filters.group?.id,categoryId:filters.category?.id,cursor:pages.cursor,limit:25};
 const result=useLoad(()=>view?productApi.families(q):Promise.resolve({items:[],nextCursor:null,identifierMatch:{kind:'NONE' as const}}),JSON.stringify([view,q]),onUnauthorized);
 useActiveReadRefresh(view&&!result.busy,result.reload);
 useDebouncedSearch(search,query,value=>{setQuery(value);pages.reset();},view);
 if(!view&&!create)return <Unavailable onBack={()=>onNavigate('/home')}/>;
 const rows=result.data?.items??[],match=result.data?.identifierMatch;
 const choices=match?.kind==='AMBIGUOUS'?match.matches:match?.kind==='UNIQUE'?[match.match]:[];
 function clear(){setSearch('');setQuery('');setFilters(defaults());setDraft(defaults());setShowFilters(false);pages.reset();result.reload();}
 return <main className="workspace-content product-content"><Title title="Items" subtitle="Manage items, variants and product masters." action={create&&<button className="primary-button" onClick={()=>onNavigate(root+'/new')}>Add item</button>}/>
 <div className="admin-actions"><span className="product-directory-tab" aria-current="page">Grouped items</span>{can(me,C.view)&&<button type="button" className="secondary-button" onClick={()=>onNavigate("/catalog")}>All items (branch catalog)</button>}<button className="secondary-button" onClick={()=>onNavigate(root+'/masters')}>Product masters</button></div>
 {!view?<p className="workspace-note">You can create products. Viewing the directory requires view permission.</p>:<>
 <form className="admin-search product-search" onSubmit={e=>{e.preventDefault();setQuery(search.trim());pages.reset();result.reload();}}><input className="admin-input" aria-label="Search product name, item code or barcode" placeholder="Name / item code / barcode" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/><button type="button" className="secondary-button" aria-expanded={showFilters} onClick={()=>{setDraft(filters);setShowFilters(v=>!v);}}>Filters</button><button type="button" className="secondary-button" onClick={clear}>Clear</button></form>
 {showFilters&&<section className="workspace-card admin-form product-form" aria-label="Product filters"><label>Kind<select className="admin-select" value={draft.kind} onChange={e=>setDraft(f=>({...f,kind:e.target.value as Filters['kind']}))}><option value="">All kinds</option><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></label>
 <label>Status<select className="admin-select" value={draft.active} onChange={e=>setDraft(f=>({...f,active:e.target.value}))}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></select></label>
 {(['brand','group','category'] as const).map(kind=><MasterPicker key={kind} kind={kind} label={kind[0].toUpperCase()+kind.slice(1)} id={'filter-'+kind} selected={draft[kind]} onSelect={v=>setDraft(f=>({...f,[kind]:v}))} onUnauthorized={onUnauthorized} optional/>)}
 <div className="admin-actions"><button className="primary-button" onClick={()=>{setFilters(draft);pages.reset();setShowFilters(false);}}>Apply filters</button><button className="secondary-button" onClick={()=>setShowFilters(false)}>Cancel</button></div></section>}
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={result.reload}/>:<>
 {choices.length>0&&<section className="workspace-card admin-list" aria-label="Exact identifier results"><h2>{match?.kind==='AMBIGUOUS'?'Multiple exact identifier matches':'Exact identifier match'}</h2><p>Choose the intended item explicitly. Exact matches are shown separately from directory filters.</p>{choices.map(c=><article className="admin-row" key={c.skuId}><div><strong>{c.name}</strong><p>{variantLabel(c.attributes)} · {c.itemCode}{c.barcode?' · '+c.barcode:''}</p><p>{c.active?'Active':'Inactive'}</p></div><button className="text-button" onClick={()=>onNavigate(root+'/'+c.familyId+'/skus/'+c.skuId)}>Open item</button></article>)}</section>}
 {rows.length?<DirectoryTable label="Product families" rows={rows} columns={[
 {key:'name',label:'Item',primary:true,render:r=><DirectoryRecordName name={r.name} onOpen={()=>onNavigate(root+'/'+r.id)}/>},
 {key:'kind',label:'Kind',render:r=>r.kind==='GOODS'?'Goods':'Service'},
 {key:'category',label:'Category',render:r=>r.categoryName??'—'},
 {key:'group',label:'Group',render:r=>r.groupName??'—'},
 {key:'brand',label:'Brand',render:r=>r.brandName??'—'},
 {key:'unit',label:'Base unit',render:r=>r.baseUnitName},
 {key:'status',label:'Status',render:r=><StatusBadge active={r.active}/>},
 {key:'actions',label:'Actions',render:r=><button className="text-button" onClick={()=>onNavigate(root+'/'+r.id)}>Open</button>}
 ]}><Pager count={rows.length} busy={result.busy} previous={pages.previous} next={!!result.data?.nextCursor} onPrevious={pages.back} onNext={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}/></DirectoryTable>:<><Empty/>{pages.previous&&<button className="secondary-button" onClick={pages.back}>Previous page</button>}</>}
 </>}</>}
 </main>;
}
