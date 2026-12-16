import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {PageStatusCards} from '../../shared/DirectorySummary.tsx';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import {RecordActions} from '../identity/RecordActions.tsx';
import type {RecordAction} from '../identity/record-actions.ts';
import {MasterEditor} from './ProductMasters.tsx';
import type {MasterKind} from './product-api.ts';
import {DirectoryTable,DirectoryRecordName,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {Busy,Title,Pager,Field} from '../identity/AdminShared.tsx';
import {C} from './catalog-api.ts';
import {P,productApi,variantLabel} from './product-api.ts';
import {allowed,can,masterNames,root,useCursor,useLoad,MasterPicker,Empty,Retry,Unavailable} from './ProductShared.tsx';
import {StockQuantity,retailPrice} from './ProductReadPresentation.tsx';
import type {ProductFamilyView,ProductSkuView} from '@beaha/contracts';
import type {Choice,Props} from './ProductShared.tsx';
type Filters={kind:''|'GOODS'|'SERVICE';active:string;brand:Choice|null;group:Choice|null;category:Choice|null};
const defaults=():Filters=>({kind:'',active:'',brand:null,group:null,category:null});
function FamilyVariantPreview({family,props}:{family:ProductFamilyView;props:Props}){
 const {me,onNavigate,onUnauthorized,workingLocation}=props,stock=can(me,'inventory.stock.view'),price=can(me,'products.pricing.view'),locationId=stock?workingLocation?.id:undefined;
 const pages=useCursor(),result=useLoad(()=>productApi.skus(family.id,{cursor:pages.cursor,limit:25,locationId}),JSON.stringify([me.policyVersion,family.id,pages.cursor,locationId]),onUnauthorized);
 useActiveReadRefresh(!result.busy,result.reload,!result.error);
 const rows=result.data?.items??[];
 return <section id="product-variant-preview" className="product-variant-preview" aria-label="Sellable items in this group"><div className="product-variant-preview-heading"><strong>{family.variantCount===1?'Sellable item':'Variants'}{family.variantCount!==undefined?' ('+family.variantCount+')':''}</strong><button type="button" className="text-button" onClick={()=>onNavigate(root+'/'+family.id+'/skus')}>Manage variants</button></div>
 {result.busy?<Busy message="Loading sellable items…"/>:result.error?<Retry error={result.error} reload={result.reload}/>:rows.length?<DirectoryTable<ProductSkuView> label="Item variants" rows={rows} columns={[
 {key:'variant',label:'Variant',primary:true,render:row=><DirectoryRecordName name={variantLabel(row.attributes)} onOpen={()=>onNavigate(root+'/'+family.id+'/skus/'+row.id)}/>},
 {key:'code',label:'Item code',render:row=>row.itemCode},
 {key:'barcode',label:'Barcode',render:row=>row.barcode??'—'},
 ...(price?[{key:'price',label:'Selling price',numeric:true,render:(row:ProductSkuView)=>retailPrice(row.sellingPriceMinor)}]:[]),
 ...(stock?[{key:'qty',label:'Available qty',numeric:true,render:(row:ProductSkuView)=><StockQuantity qty={locationId?row.availableQty:undefined} unit={family.baseUnitName} service={family.kind==='SERVICE'} inactive={!row.eligible}/>}]:[]),
 {key:'status',label:'Status',render:row=><StatusBadge active={row.eligible}/>},
 {key:'actions',label:'Actions',render:row=>{const path=root+'/'+family.id+'/skus/'+row.id;const actions:RecordAction[]=[{label:'View item',path}];if(allowed(me,row.allowedActions,P.edit))actions.push({label:'Edit variant',path:path+'/edit'});if(price)actions.push({label:'View selling prices',path:path+'/rates'});if(stock&&locationId&&row.availableQty!==undefined)actions.push({label:'View stock',path:'/inventory/stock/'+row.id});return <RecordActions name={variantLabel(row.attributes)} scopeKey={me.policyVersion+'|'+(locationId??'')+'|'+row.id+'|'+row.version} actions={actions} onNavigate={onNavigate} onUnauthorized={onUnauthorized}/>;}}
 ]}>{(pages.previous||!!result.data?.nextCursor)&&<Pager count={rows.length} pageNumber={pages.pageNumber} busy={result.busy} previous={pages.previous} next={!!result.data?.nextCursor} onPrevious={pages.back} onNext={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}/>}</DirectoryTable>:<><Empty message="No sellable items on this page"/>{pages.previous&&<button type="button" className="secondary-button" onClick={pages.back}>Previous page</button>}</>}</section>;
}
export function FamilyDirectory(props:Props){
 const {me,onNavigate,onUnauthorized,workingLocation}=props;
 const stock=can(me,'inventory.stock.view'),locationId=stock?workingLocation?.id:undefined;
 const [quickKind,setQuickKind]=useState<MasterKind|null>(null),[quickNotice,setQuickNotice]=useState(''),quickMenu=useRef<HTMLDetailsElement>(null);
 const lastQuick=useRef<MasterKind|null>(null);
 useLayoutEffect(()=>{if(lastQuick.current&&!quickKind&&!document.documentElement.matches('[data-suspended]'))quickMenu.current?.querySelector('summary')?.focus();lastQuick.current=quickKind;},[quickKind]);
 useEffect(()=>{function outside(e:PointerEvent){if(quickMenu.current?.open&&!quickMenu.current.contains(e.target as Node))quickMenu.current.open=false;}document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[]);
 const [expanded,setExpanded]=useState<{id:string;queryKey:string}|null>(null);
 const view=can(me,P.view),create=can(me,P.create);
 const [search,setSearch]=useViewPreference('products:search',()=>''),[query,setQuery]=useViewPreference('products:query',()=>''),[filters,setFilters]=useViewPreference<Filters>('products:filters',defaults),[draft,setDraft]=useState<Filters>(defaults),[showFilters,setShowFilters]=useState(false),pages=useCursor();
 const q={search:query,kind:filters.kind,active:filters.active,brandId:filters.brand?.id,groupId:filters.group?.id,categoryId:filters.category?.id,cursor:pages.cursor,limit:25,locationId};
 const result=useLoad(()=>view?productApi.families(q):Promise.resolve({items:[],nextCursor:null,identifierMatch:{kind:'NONE' as const}}),JSON.stringify([me.policyVersion,view,q]),onUnauthorized);
 useActiveReadRefresh(view&&!result.busy,result.reload);
 useDebouncedSearch(search,query,value=>{setQuery(value);pages.reset();},view);
 if(!view&&!create)return <Unavailable onBack={()=>onNavigate('/home')}/>;
 const rows=result.data?.items??[],match=result.data?.identifierMatch,queryKey=JSON.stringify(q);
 const expandedRow=expanded?.queryKey===queryKey?rows.find(row=>row.id===expanded.id):undefined;
 const choices=match?.kind==='AMBIGUOUS'?match.matches:match?.kind==='UNIQUE'?[match.match]:[];
 function clear(){setSearch('');setQuery('');setFilters(defaults());setDraft(defaults());setShowFilters(false);pages.reset();result.reload();}
 return <main className="workspace-content product-content enterprise-admin"><Title title="Items" subtitle={stock&&workingLocation?'Available stock at '+workingLocation.name:'Manage products, variants, pricing and related settings.'} action={create&&<div className="product-heading-actions"><details className="product-quick-menu" ref={quickMenu} onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.currentTarget.open=false;e.currentTarget.querySelector('summary')?.focus();}}}><summary className="secondary-button"><WorkspaceIcon name="package"/>Quick add <WorkspaceIcon name="chevronDown"/></summary><div className="product-quick-menu-items">{(['brand','category','group','unit','tag'] as const).map(kind=><button key={kind} type="button" onClick={()=>{quickMenu.current?.removeAttribute('open');setQuickNotice('');setQuickKind(kind);}}>+ Add {masterNames[kind].single.toLowerCase()}</button>)}</div></details><button className="primary-button" onClick={()=>onNavigate(root+'/new')}>+ Add item</button></div>}/>
 {quickNotice&&<p role="status" className="product-confirmed">{quickNotice}</p>}
 {view&&stock&&!workingLocation&&<p className="workspace-note">Choose a working branch or warehouse to see available quantities.</p>}
 {view&&<PageStatusCards rows={result.data?.items} busy={result.busy} noun="Product groups" status={filters.active==='true'?'active':filters.active==='false'?'inactive':'all'} onStatus={value=>{setFilters(v=>({...v,active:value==='all'?'':String(value==='active')}));pages.reset();setExpanded(null);}}/>}
 <div className="admin-actions product-directory-tabs"><span className="product-directory-tab" aria-current="page">Grouped items</span>{can(me,C.view)&&<button type="button" className="secondary-button" onClick={()=>onNavigate("/catalog")}>All items · branch catalog</button>}<button className="secondary-button" onClick={()=>onNavigate(root+'/masters')}>Product masters</button></div>
 {!view?<p className="workspace-note">You can create products. Viewing the directory requires view permission.</p>:<>
 <form className="enterprise-filter-panel" onSubmit={e=>{e.preventDefault();setQuery(search.trim());pages.reset();result.reload();}}><div className="enterprise-filter-grid"><Field label="Item search" id="item-search"><input id="item-search" className="admin-input" aria-label="Search product name, item code or barcode" placeholder="Name / item code / barcode" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/></Field>{(['brand','category'] as const).map(kind=><MasterPicker key={kind} kind={kind} label={masterNames[kind].single} id={'filter-'+kind} selected={filters[kind]} onSelect={value=>{setFilters(v=>({...v,[kind]:value}));pages.reset();}} onUnauthorized={onUnauthorized} optional/>)}<Field label="Status" id="item-status"><select id="item-status" className="admin-select" value={filters.active} onChange={e=>{const active=e.target.value;setFilters(v=>({...v,active}));pages.reset();}}><option value="">All statuses</option><option value="true">Active</option><option value="false">Inactive</option></select></Field></div><div className="enterprise-filter-footer"><small>Search by item name, item code or barcode.</small><div><button type="button" className="secondary-button" aria-expanded={showFilters} onClick={()=>{setDraft(filters);setShowFilters(v=>!v);}}>More filters</button><button type="button" className="secondary-button" onClick={clear}>Reset</button></div></div></form>

 {showFilters&&<section className="workspace-card admin-form product-form" aria-label="Product filters"><label>Kind<select className="admin-select" value={draft.kind} onChange={e=>setDraft(f=>({...f,kind:e.target.value as Filters['kind']}))}><option value="">All kinds</option><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></label>
 <MasterPicker kind="group" label="Group" id="filter-group" selected={draft.group} onSelect={group=>setDraft(v=>({...v,group}))} onUnauthorized={onUnauthorized} optional/>
 <div className="admin-actions"><button className="primary-button" onClick={()=>{setFilters(v=>({...v,kind:draft.kind,group:draft.group}));pages.reset();setShowFilters(false);}}>Apply filters</button><button className="secondary-button" onClick={()=>setShowFilters(false)}>Cancel</button></div></section>}
 {result.busy?<Busy/>:result.error?<Retry error={result.error} reload={result.reload}/>:<>
 {choices.length>0&&<section className="workspace-card admin-list" aria-label="Exact identifier results"><h2>{match?.kind==='AMBIGUOUS'?'Multiple exact identifier matches':'Exact identifier match'}</h2><p>Choose the intended item explicitly. Exact matches are shown separately from directory filters.</p>{choices.map(c=><article className="admin-row" key={c.skuId}><div><strong>{c.name}</strong><p>{variantLabel(c.attributes)} · {c.itemCode}{c.barcode?' · '+c.barcode:''}</p><p>{c.active?'Active':'Inactive'}</p></div><button className="text-button" onClick={()=>onNavigate(root+'/'+c.familyId+'/skus/'+c.skuId)}>Open item</button></article>)}</section>}
 {rows.length?<DirectoryTable label="Product families" rows={rows} expanded={expandedRow?{id:expandedRow.id,content:<FamilyVariantPreview key={expandedRow.id+'|'+(locationId??'')} family={expandedRow} props={props}/>} :undefined} columns={[
 {key:'name',label:'Item',primary:true,render:r=><div className="product-group-name"><button type="button" className="product-expand-trigger" aria-label={(expandedRow?.id===r.id?'Collapse ':'Expand ')+r.name} aria-expanded={expandedRow?.id===r.id} aria-controls={expandedRow?.id===r.id?'product-variant-preview':undefined} onClick={()=>setExpanded(expandedRow?.id===r.id?null:{id:r.id,queryKey})}><WorkspaceIcon name={expandedRow?.id===r.id?'chevronDown':'chevron'}/></button><DirectoryRecordName name={r.name} detail={[r.variantCount===undefined?'':r.variantCount===1?'1 sellable item':r.variantCount+' sellable items',r.serialized?'Serial tracked':r.kind==='SERVICE'?'Service':'Quantity tracked'].filter(Boolean).join(' · ')} onOpen={()=>onNavigate(root+'/'+r.id)}/></div>},
 {key:'kind',label:'Kind',render:r=>r.kind==='GOODS'?'Goods':'Service'},
 {key:'category',label:'Category',render:r=>r.categoryName??'—'},
 {key:'group',label:'Group',render:r=>r.groupName??'—'},
 {key:'brand',label:'Brand',render:r=>r.brandName??'—'},
 {key:'unit',label:'Base unit',render:r=>r.baseUnitName},
 ...(stock?[{key:'qty',label:'Available qty',numeric:true,render:(r:ProductFamilyView)=><StockQuantity qty={locationId?r.availableQty:undefined} unit={r.baseUnitName} service={r.kind==='SERVICE'} inactive={!r.active}/>}]:[]),
 {key:'status',label:'Status',render:r=><StatusBadge active={r.active}/>},
 {key:'actions',label:'Actions',render:r=>{const path=root+'/'+r.id,actions:RecordAction[]=[{label:'View item',path}];if(allowed(me,r.allowedActions,P.edit))actions.push({label:'Edit item',path:path+'/edit'});if(allowed(me,r.allowedActions,P.status))actions.push({label:r.active?'Deactivate':'Activate',path:path+'/status',danger:r.active});return <RecordActions name={r.name} scopeKey={me.policyVersion+'|'+r.id+'|'+r.version} actions={actions} onNavigate={onNavigate} onUnauthorized={onUnauthorized}/>;}}
 ]}><Pager count={rows.length} pageNumber={pages.pageNumber} busy={result.busy} previous={pages.previous} next={!!result.data?.nextCursor} onPrevious={pages.back} onNext={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}/></DirectoryTable>:<><Empty/>{pages.previous&&<button className="secondary-button" onClick={pages.back}>Previous page</button>}</>}
 </>}</>}
 {create&&quickKind&&<MasterEditor key={quickKind} kind={quickKind} row={null} props={props} onDone={()=>{setQuickNotice(masterNames[quickKind].single+' saved.');setQuickKind(null);}} onCancel={()=>setQuickKind(null)} onRefresh={()=>setQuickKind(null)}/>}
 </main>;
}
