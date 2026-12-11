import {useEffect,useId,useState} from 'react';
import {roleApi,bad} from './admin-api.ts';
import {locationApi} from '../locations/location-api.ts';
import {notice,Alert} from './AdminShared.tsx';
import type {Notice} from './AdminShared.tsx';

export function LocationDirectoryFilter({type,value,onChange,onUnauthorized}:{type:'BRANCH'|'WAREHOUSE'|'ROLE';value:string;onChange:(v:string)=>void;onUnauthorized:()=>void}){
 const label=type==='BRANCH'?'branch':type==='WAREHOUSE'?'warehouse':'role',plural=type==='BRANCH'?'branches':type==='WAREHOUSE'?'warehouses':'roles',searchId=useId();
 const [search,setSearch]=useState(''),[request,setRequest]=useState<{search:string;cursor:string|null}>({search:'',cursor:null});
 const [rows,setRows]=useState<{id:string;name:string;active:boolean}[]>([]),[next,setNext]=useState<string|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState<Notice|null>(null);
 useEffect(()=>{let current=true;setBusy(true);setError(null);setRows([]);setNext(null);
  const query={search:request.search,cursor:request.cursor,limit:25};
  const result=type==='ROLE'?roleApi.roles(query):locationApi.list({...query,type});
  void result.then(p=>{if(current){if(type!=='ROLE'&&p.items.some(r=>!('type'in r)||r.type!==type))return bad();setRows(p.items.map(r=>({id:r.id,name:r.name,active:r.active})));setNext(p.nextCursor);}}).catch(e=>{if(current){const n=notice(e);setError(n);if(n.status===401)onUnauthorized();}}).finally(()=>{if(current)setBusy(false);});
  return()=>{current=false;};
 },[type,request,onUnauthorized]);
 return <div className="admin-location-filter"><label htmlFor={searchId}>Find {label}</label><div className="admin-location-lookup"><input id={searchId} className="admin-input" aria-label={'Search '+label} value={search} maxLength={120} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setRequest({search,cursor:null});}}}/><button type="button" className="secondary-button" onClick={()=>setRequest({search,cursor:null})}>Find</button></div><label>{type==='BRANCH'?'Branch':type==='WAREHOUSE'?'Warehouse':'Role'}<select className="admin-select" value={value} onChange={e=>onChange(e.target.value)}><option value="">All {plural}</option>{value&&!rows.some(r=>r.id===value)&&<option value={value}>Previously selected {label}</option>}{rows.map(r=><option key={r.id} value={r.id}>{r.name}{r.active?'':' · Inactive'}</option>)}</select></label>{busy?<span role="status">Loading {label} options…</span>:error?<Alert value={error}/>:!rows.length?<span>No matching {label} options.</span>:null}<div className="admin-actions">{request.cursor&&<button type="button" className="text-button" disabled={busy} onClick={()=>setRequest(q=>({...q,cursor:null}))}>First page</button>}{next&&<button type="button" className="text-button" disabled={busy} onClick={()=>setRequest(q=>({...q,cursor:next}))}>Next options</button>}</div></div>;
}
