import {useEffect,useId,useState} from 'react';
import {roleApi,bad} from './admin-api.ts';
import {locationApi} from '../locations/location-api.ts';
import {notice,Alert} from './AdminShared.tsx';
import type {Notice} from './AdminShared.tsx';

export function LocationDirectoryFilter({type,value,onChange,onUnauthorized,labelOverride}:{labelOverride?:string;type:'BRANCH'|'WAREHOUSE'|'ROLE';value:string;onChange:(v:string)=>void;onUnauthorized:()=>void}){
 const label=type==='BRANCH'?'branch':type==='WAREHOUSE'?'warehouse':'role',plural=type==='BRANCH'?'branches':type==='WAREHOUSE'?'warehouses':'roles',id=useId();
 const [search,setSearch]=useState(''),[request,setRequest]=useState<{search:string;cursor:string|null}>({search:'',cursor:null});
 const [rows,setRows]=useState<{id:string;name:string;active:boolean}[]>([]),[selected,setSelected]=useState<{id:string;name:string}|null>(null),[next,setNext]=useState<string|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState<Notice|null>(null);
 useEffect(()=>{let current=true;setBusy(true);setError(null);setRows([]);setNext(null);
  const query={search:request.search,cursor:request.cursor,limit:50};
  const result=type==='ROLE'?roleApi.roles(query):locationApi.list({...query,type});
  void result.then(p=>{if(current){if(type!=='ROLE'&&p.items.some(r=>!('type'in r)||r.type!==type))return bad();setRows(p.items.map(r=>({id:r.id,name:r.name,active:r.active})));setNext(p.nextCursor);}}).catch(e=>{if(current){const n=notice(e);setError(n);setSelected(null);if(n.status===401)onUnauthorized();}}).finally(()=>{if(current)setBusy(false);});
  return()=>{current=false;};
 },[type,request,onUnauthorized]);
 return <div className="admin-location-filter"><label htmlFor={id}>{labelOverride??(type==='BRANCH'?'Branch':type==='WAREHOUSE'?'Warehouse':'Role')}</label><select id={id} className="admin-select" value={value} disabled={busy||!!error} onChange={e=>{const row=rows.find(r=>r.id===e.target.value);if(row)setSelected(row);onChange(e.target.value);}}><option value="">All {plural}</option>{value&&!rows.some(r=>r.id===value)&&<option value={value}>{selected?.id===value?selected.name:'Previously selected '+label}</option>}{rows.map(r=><option key={r.id} value={r.id}>{r.name}{r.active?'':' · Inactive'}</option>)}</select>{busy?<small role="status">Loading {plural}…</small>:error?<><Alert value={error}/><button type="button" className="text-button" onClick={()=>setRequest(q=>({...q,cursor:null}))}>Retry options</button></>:null}{(next||request.cursor||request.search)&&<details className="enterprise-option-search"><summary>Find more {plural}</summary><div className="admin-location-lookup"><input className="admin-input" aria-label={'Search '+label} value={search} maxLength={120} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setRequest({search,cursor:null});}}}/><button type="button" className="secondary-button" onClick={()=>setRequest({search,cursor:null})}>Find</button></div><div className="admin-actions">{(request.cursor||request.search)&&<button type="button" className="text-button" disabled={busy} onClick={()=>{setSearch('');setRequest({search:'',cursor:null});}}>All options</button>}{next&&<button type="button" className="text-button" disabled={busy} onClick={()=>setRequest(q=>({...q,cursor:next}))}>Next options</button>}</div></details>}</div>;
}
