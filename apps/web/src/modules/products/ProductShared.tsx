import {useEffect,useState} from 'react';
import type {AuthMe,ProductMasterView} from '@beaha/contracts';
import {Alert,Busy,Field,Pager,Title,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {productApi,P} from './product-api.ts';
import type {MasterKind} from './product-api.ts';
export type Props={me:AuthMe;path:string;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
export const root='/products';
export const can=(me:AuthMe,action:string)=>me.deliveredActions.includes(action);
export const allowed=(me:AuthMe,actions:readonly string[],action:string)=>can(me,action)&&actions.includes(action);
export const masterNames:Record<MasterKind,{single:string;plural:string;description:string}>={brand:{single:'Brand',plural:'Brands',description:'Brand names'},group:{single:'Group',plural:'Groups',description:'Product groups'},category:{single:'Category',plural:'Categories',description:'Product categories'},tag:{single:'Tag',plural:'Tags',description:'Product tags'},unit:{single:'Unit',plural:'Units',description:'Unit names and abbreviations'}};
export type Choice={id:string;name:string;active?:boolean};
export function useLoad<T>(load:()=>Promise<T>,key:string,onUnauthorized:()=>void){
 const [state,setState]=useState<{key:string;data:T|null;error:Notice|null;busy:boolean}>({key:'',data:null,error:null,busy:true}),[rev,setRev]=useState(0);
 const token=key+'|'+rev;
 useEffect(()=>{let live=true;setState({key:token,data:null,error:null,busy:true});void load().then(data=>{if(live)setState({key:token,data,error:null,busy:false});}).catch(e=>{if(live){const error=notice(e);setState({key:token,data:null,error,busy:false});if(error.status===401)onUnauthorized();}});return()=>{live=false;};},[token]);
 return {...(state.key===token?state:{data:null,error:null,busy:true}),reload:()=>setRev(n=>n+1)};
}
export function useCursor(){
 const [stack,setStack]=useState<(string|null)[]>([null]);
 return {cursor:stack.at(-1)??null,previous:stack.length>1,reset:()=>setStack([null]),back:()=>setStack(s=>s.length>1?s.slice(0,-1):s),next:(cursor:string)=>setStack(s=>[...s,cursor])};
}
export function Unavailable({onBack}:{onBack:()=>void}){return <main className="workspace-content"><Title title="Access unavailable" back={onBack}/><p role="alert">This product action is unavailable with your current access.</p></main>;}
export function Empty({message='No matching records'}:{message?:string}){return <section className="workspace-card admin-empty"><h2>{message}</h2><p>Try another search or review your filters.</p></section>;}
export function Retry({error,reload}:{error:Notice;reload:()=>void}){return <><Alert value={error}/><button className="secondary-button" onClick={reload}>Refresh</button></>;}
function Choices({kind,onChoose,onClose,selected,onUnauthorized}:{kind:MasterKind;onChoose:(r:Choice)=>void;onClose:()=>void;selected:Choice|null;onUnauthorized:()=>void}){
 const [search,setSearch]=useState(''),[query,setQuery]=useState(''),pages=useCursor(),result=useLoad(()=>productApi.masters(kind,{active:true,search:query,cursor:pages.cursor,limit:25}),kind+'|'+query+'|'+(pages.cursor??''),onUnauthorized);
 return <section className="product-picker" aria-label={'Choose '+masterNames[kind].single.toLowerCase()}>
 <div className="admin-search"><input className="admin-input" aria-label={'Search '+masterNames[kind].plural.toLowerCase()} placeholder={'Search '+masterNames[kind].plural.toLowerCase()} maxLength={120} value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();setQuery(search.trim());pages.reset();result.reload();}}}/><button type="button" className="secondary-button" onClick={()=>{setQuery(search.trim());pages.reset();result.reload();}}>Search</button></div>
 {result.busy?<Busy message="Loading available choices…"/>:result.error?<><Alert value={result.error}/><button type="button" className="secondary-button" onClick={result.reload}>Refresh choices</button></>:result.data?.items.length?<div className="product-choice-list">{result.data.items.map(r=><button type="button" className="secondary-button" key={r.id} aria-pressed={selected?.id===r.id} onClick={()=>onChoose(r)}>{r.name}{r.abbreviation?' · '+r.abbreviation:''}</button>)}</div>:<p>No active choices match.</p>}
 {result.data&&(pages.previous||result.data.nextCursor)&&<div className="admin-pager"><span>{result.data.items.length} results</span><div><button type="button" className="secondary-button" disabled={!pages.previous} onClick={pages.back}>Previous</button><button type="button" className="secondary-button" disabled={!result.data.nextCursor} onClick={()=>result.data?.nextCursor&&pages.next(result.data.nextCursor)}>Next</button></div></div>}
 <button type="button" className="text-button" onClick={onClose}>Close choices</button></section>;
}
/** Lazy, paginated, active-only selector; no API call until the operator opens it. */
export function MasterPicker({kind,label,id,selected,onSelect,onUnauthorized,disabled=false,optional=false,error}:{kind:MasterKind;label:string;id:string;selected:Choice|null;onSelect:(r:Choice|null)=>void;onUnauthorized:()=>void;disabled?:boolean;optional?:boolean;error?:Notice|null}){
 const [open,setOpen]=useState(false);
 return <div className="product-picker-wrap"><Field label={label} id={id} error={error}><button type="button" id={id} className="secondary-button product-select" disabled={disabled} aria-expanded={open&&!disabled} onClick={()=>setOpen(v=>!v)}>{selected?selected.name+(selected.active===false?' · Inactive':''):'Choose '+label.toLowerCase()}</button></Field>
 {optional&&selected&&<button type="button" className="text-button" disabled={disabled} onClick={()=>{onSelect(null);setOpen(false);}}>Clear {label.toLowerCase()}</button>}
 {open&&!disabled&&<Choices kind={kind} selected={selected} onChoose={row=>{onSelect(row);setOpen(false);}} onClose={()=>setOpen(false)} onUnauthorized={onUnauthorized}/>}</div>;
}
export function MasterPageNav({rows,cursor,next,busy,onBack,onNext}:{rows:readonly ProductMasterView[];cursor:ReturnType<typeof useCursor>;next:string|null;busy:boolean;onBack?:()=>void;onNext?:()=>void}){
 return <Pager count={rows.length} previous={cursor.previous} next={!!next} busy={busy} onPrevious={onBack??cursor.back} onNext={onNext??(()=>{if(next)cursor.next(next);})}/>;
}
