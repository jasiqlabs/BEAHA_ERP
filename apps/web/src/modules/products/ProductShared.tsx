import {SearchableSelect} from '../../shared/SearchableSelect.tsx';
import {useEffect,useState} from 'react';
import type {LocationOption,AuthMe,ProductMasterView} from '@beaha/contracts';
import {DirectoryEmpty,DirectoryReadError,Alert,Busy,Field,Pager,Title,notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
import {productApi,P} from './product-api.ts';
import type {MasterKind} from './product-api.ts';
export type Props={me:AuthMe;path:string;workingLocation?:LocationOption;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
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
 return {cursor:stack.at(-1)??null,pageNumber:stack.length,previous:stack.length>1,reset:()=>setStack([null]),back:()=>setStack(s=>s.length>1?s.slice(0,-1):s),next:(cursor:string)=>setStack(s=>[...s,cursor])};
}
export function Unavailable({onBack}:{onBack:()=>void}){return <main className="workspace-content"><Title title="Access unavailable" back={onBack}/><p role="alert">This product action is unavailable with your current access.</p></main>;}
export function Empty({message='No matching records'}:{message?:string}){return <DirectoryEmpty title={message}><p>Try another search or review your filters.</p></DirectoryEmpty>;}
export function Retry({error,reload}:{error:Notice;reload:()=>void}){return <DirectoryReadError error={error} onRetry={reload} label="Refresh"/>;}
export function MasterPicker({kind,label,id,selected,onSelect,onUnauthorized,disabled=false,optional=false,error}:{kind:MasterKind;label:string;id:string;selected:Choice|null;onSelect:(r:Choice|null)=>void;onUnauthorized:()=>void;disabled?:boolean;optional?:boolean;error?:Notice|null}){
 return <div className="product-picker-wrap"><SearchableSelect<ProductMasterView> key={kind} id={id} label={label} invalid={error?.field===id} describedBy={error?.field===id?id+'-error':undefined} value={selected?.id??''} selectedLabel={selected?selected.name+(selected.active===false?' · Inactive':''):undefined} placeholder={'Choose '+label.toLowerCase()} clearLabel={optional?'Clear '+label.toLowerCase():undefined} disabled={disabled} load={(search,cursor)=>productApi.masters(kind,{active:true,search,cursor,limit:25})} optionLabel={row=>row.name+(row.abbreviation?' · '+row.abbreviation:'')} onChange={(_,row)=>onSelect(row??null)} errorMessage={e=>notice(e).message} onError={e=>{if(notice(e).status===401)onUnauthorized();}}/>{error?.field===id&&<p id={id+'-error'} className="workspace-note" role="alert">{error.message}</p>}</div>;
}
export function MasterPageNav({rows,cursor,next,busy,onBack,onNext}:{rows:readonly ProductMasterView[];cursor:ReturnType<typeof useCursor>;next:string|null;busy:boolean;onBack?:()=>void;onNext?:()=>void}){
 return <Pager count={rows.length} previous={cursor.previous} next={!!next} busy={busy} onPrevious={onBack??cursor.back} onNext={onNext??(()=>{if(next)cursor.next(next);})}/>;
}
