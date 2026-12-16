import {useDebouncedSearch} from '../../shared/use-debounced-search.ts';
import {DirectoryTable,StatusBadge} from '../../shared/DirectoryTable.tsx';
import {useViewPreference} from '../../shared/view-preferences.tsx';
import {useActiveReadRefresh} from '../../shared/use-active-read-refresh.ts';
import {useState} from 'react';
import type {LocationOption,ProductCatalogView} from '@beaha/contracts';
import {Busy,Title,Pager,Field} from '../identity/AdminShared.tsx';
import {can,useLoad,useCursor,MasterPicker,Empty,Retry,Unavailable} from './ProductShared.tsx';
import type {Props,Choice} from './ProductShared.tsx';
import {catalogApi,C} from './catalog-api.ts';
import type {CatalogScope,CatalogQuery} from './catalog-api.ts';
import {displayMoney} from './pricing-api.ts';
import {L,locationApi} from '../locations/location-api.ts';
import './products.css';
import './catalog.css';

type CatalogProps=Props&{workingLocation?:LocationOption};
type Filters={kind:''|'GOODS'|'SERVICE';active:boolean;brand:Choice|null;category:Choice|null;group:Choice|null};
const initial=():Filters=>({kind:'',active:true,brand:null,category:null,group:null});
const price=(item:ProductCatalogView)=>!Object.hasOwn(item,'sellingPriceMinor')?'Price restricted':displayMoney(item.sellingPriceMinor);
function Description({item}:{item:ProductCatalogView}){return <div className="catalog-description"><strong>{item.name}</strong><span>{item.variantLabel} · {item.itemCode}</span><span>{[item.brandName,item.categoryName,item.groupName].filter(Boolean).join(' · ')||item.kind}</span>{!item.active&&<span className="workspace-note">Inactive · historical only</span>}</div>;}
function List({scope,me,onNavigate,onUnauthorized}:Props&{scope:CatalogScope}){
 const [search,setSearch]=useViewPreference('catalog:search',()=>''),[applied,setApplied]=useViewPreference('catalog:applied-search',()=>''),[showFilters,setShowFilters]=useState(false),[draft,setDraft]=useState<Filters>(initial),[filters,setFilters]=useViewPreference<Filters>('catalog:filters',initial),pages=useCursor();
 const master=can(me,C.master);
 const q:CatalogQuery={search:applied,kind:filters.kind||undefined,brandId:master?filters.brand?.id:undefined,categoryId:master?filters.category?.id:undefined,groupId:master?filters.group?.id:undefined,active:master?filters.active:true,limit:25,cursor:pages.cursor};
 const result=useLoad(()=>catalogApi.list(scope,q),JSON.stringify([scope.locationId,scope.policyVersion,q]),onUnauthorized);
 useActiveReadRefresh(!result.busy,result.reload,!result.error);
 useDebouncedSearch(search,applied,value=>{setApplied(value);pages.reset();},true);
 function apply(){setApplied(search.trim());pages.reset();result.reload();}
 function clear(){setSearch('');setApplied('');setDraft(initial());setFilters(initial());setShowFilters(false);pages.reset();result.reload();}
 return <><form className="catalog-search admin-search" onSubmit={e=>{e.preventDefault();apply();}}><input className="admin-input" aria-label="Search catalog" placeholder="Product, brand, category, item code or barcode" maxLength={120} value={search} onChange={e=>setSearch(e.target.value)}/><button type="button" className="secondary-button" aria-expanded={showFilters} onClick={()=>{setDraft(filters);setShowFilters(v=>!v);}}>Filters</button><button type="button" className="secondary-button" onClick={clear}>Clear</button><button type="button" className="secondary-button" disabled={result.busy} onClick={result.reload}>Refresh</button></form>
 {showFilters&&<section className="workspace-card admin-form" aria-label="Catalog filters"><Field label="Product type" id="catalog-kind"><select className="admin-select" id="catalog-kind" value={draft.kind} onChange={e=>setDraft(v=>({...v,kind:e.target.value as Filters['kind']}))}><option value="">All types</option><option value="GOODS">Goods</option><option value="SERVICE">Service</option></select></Field>
 {master?<><MasterPicker kind="brand" label="Brand" id="catalog-brand" selected={draft.brand} onSelect={brand=>setDraft(v=>({...v,brand}))} onUnauthorized={onUnauthorized} optional/><MasterPicker kind="category" label="Category" id="catalog-category" selected={draft.category} onSelect={category=>setDraft(v=>({...v,category}))} onUnauthorized={onUnauthorized} optional/><MasterPicker kind="group" label="Group" id="catalog-group" selected={draft.group} onSelect={group=>setDraft(v=>({...v,group}))} onUnauthorized={onUnauthorized} optional/><Field label="Status" id="catalog-status"><select className="admin-select" id="catalog-status" value={String(draft.active)} onChange={e=>setDraft(v=>({...v,active:e.target.value==='true'}))}><option value="true">Active items</option><option value="false">Inactive items (historical only)</option></select></Field></>:<p className="workspace-note">Search by brand or category name. Master filters require master viewing access.</p>}
 <div className="admin-actions"><button className="primary-button" onClick={()=>{setFilters(draft);setApplied(search.trim());pages.reset();setShowFilters(false);result.reload();}}>Apply filters</button><button className="secondary-button" onClick={()=>setShowFilters(false)}>Cancel</button></div></section>}
 {result.busy?<Busy message="Loading catalog…"/>:result.error?<Retry error={result.error} reload={()=>{pages.reset();result.reload();}}/>:result.data&&<>{result.data.identifierMatches.length>0&&<section className="workspace-card catalog-panel" aria-label="Exact identifier matches"><h2>{result.data.identifierMatches.length>1?'Multiple exact matches — choose an item':'Exact identifier match'}</h2>{result.data.identifierMatches.map(item=><div className="catalog-row" key={item.skuId}><Description item={item}/><span>{item.matchReason==='BOTH'?'Item code and barcode':item.matchReason==='BARCODE'?'Barcode':'Item code'}</span><button className="secondary-button" onClick={()=>onNavigate('/catalog/'+item.skuId)}>Open match</button></div>)}</section>}
 {result.data.items.length===0?<Empty message="No matching products"/>:<DirectoryTable<ProductCatalogView&{id:string}> label="All items" rows={result.data.items.map(item=>({...item,id:item.skuId}))} columns={[{key:"name",label:"Item",primary:true,render:item=><Description item={item}/>},{key:"barcode",label:"Barcode",render:item=>item.barcode??"—"},{key:"brand",label:"Brand",render:item=>item.brandName??"—"},{key:"group",label:"Group",render:item=>item.groupName??"—"},{key:"category",label:"Category",render:item=>item.categoryName??"—"},...(can(me,C.price)?[{key:"price",label:"Selling price",numeric:true,render:(item:ProductCatalogView)=>price(item)}]:[]),...(can(me,"inventory.stock.view")?[{key:"stock",label:"Available stock",numeric:true,render:(item:ProductCatalogView)=>item.availability==="CURRENT"?item.availableQty+" "+item.unitLabel:"Unavailable"}]:[]),{key:"status",label:"Status",render:item=><StatusBadge active={item.active}/>},{key:"actions",label:"Actions",render:item=><div className="product-row-actions"><button className="text-button" onClick={()=>onNavigate("/catalog/"+item.skuId)}>Open</button>{master&&<button className="text-button" onClick={()=>onNavigate("/products/"+item.familyId+"/skus/"+item.skuId)}>Manage</button>}</div>}]}/>}
 <Pager count={result.data.items.length} previous={pages.previous} next={!!result.data.nextCursor} busy={result.busy} onPrevious={pages.back} onNext={()=>{if(result.data?.nextCursor)pages.next(result.data.nextCursor);}}/></>}
 </>;
}
function Detail({scope,skuId,onUnauthorized}:Props&{scope:CatalogScope;skuId:string}){
 const result=useLoad(()=>catalogApi.detail(scope,skuId),scope.locationId+'|'+scope.policyVersion+'|'+skuId,onUnauthorized);
 useActiveReadRefresh(!result.busy,result.reload,!result.error);
 if(result.busy)return <Busy message="Loading product…"/>;if(result.error)return <Retry error={result.error} reload={result.reload}/>;if(!result.data)return null;
 const item=result.data.item,rows=[['Item code',item.itemCode],['Barcode',item.barcode??'Not assigned'],['Type',item.kind==='GOODS'?'Goods':'Service'],['Unit',item.unitLabel],['Brand',item.brandName??'Not assigned'],['Category',item.categoryName??'Not assigned'],['Group',item.groupName??'Not assigned'],['Selling price',price(item)],['Availability',item.availability==='CURRENT'?item.availableQty+' '+item.unitLabel+' available':'Availability unavailable']];
 return <section className="workspace-card catalog-panel"><Description item={item}/><button type="button" className="secondary-button" onClick={result.reload}>Refresh product</button><dl className="catalog-detail">{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>{!item.active?<p role="status">Inactive item. Cannot select for billing.</p>:!item.priceConfigured?<p role="status">Price not configured. Cannot select for billing.</p>:null}</section>;
}
export function ProductCatalog(props:CatalogProps){
 const {me,path,onNavigate,onUnauthorized,workingLocation}=props;
 const permitted=can(me,C.view),contextAllowed=can(me,L.context);
 const locations=useLoad(()=>permitted&&contextAllowed?locationApi.context():Promise.resolve(null),me.user.id+'|'+me.policyVersion+'|'+permitted+'|'+contextAllowed,onUnauthorized);
 if(!permitted)return <Unavailable onBack={()=>onNavigate('/home')}/>;
 const selected=locations.data?.policyVersion===me.policyVersion?locations.data.branches.find(b=>b.active&&b.id===workingLocation?.id&&workingLocation?.type==='BRANCH'):undefined;
 const detail=path!=='/catalog',scope=selected?{locationId:selected.id,policyVersion:me.policyVersion,actions:me.deliveredActions}:null;
 return <main className="workspace-content"><Title title={detail?'Product detail':'All items by branch'} subtitle={selected?'Working branch: '+selected.name:'Choose an authorized working branch.'} back={detail?()=>onNavigate('/catalog'):undefined}/>
 <p className="workspace-note">Displayed price and availability are snapshots. Billing uses the current authorized values at review and confirmation.</p><div className="catalog-context">{!detail&&can(me,C.master)&&<button type="button" className="secondary-button" onClick={()=>onNavigate("/products")}>Grouped items</button>}{contextAllowed&&<button className="secondary-button" onClick={()=>onNavigate('/working-location')}>{selected?'Change working branch':'Choose working branch'}</button>}</div>
 {!contextAllowed?<p role="alert">Working location access is required. Contact your administrator.</p>:locations.busy?<Busy message="Checking working branch…"/>:locations.error?<Retry error={locations.error} reload={locations.reload}/>:!scope?<p role="status">No authorized branch selected. Choose a permitted active branch to view the catalog.</p>:detail?<Detail key={scope.locationId+'|'+scope.policyVersion+'|'+path} {...props} scope={scope} skuId={path.slice('/catalog/'.length)}/>:<List key={scope.locationId+'|'+scope.policyVersion} {...props} scope={scope}/>}
 </main>;
}
