import {useEffect,useState} from 'react';
import type {AuthMe,LocationOption} from '@beaha/contracts';
import {notice} from '../identity/AdminShared.tsx';
import type {Notice} from '../identity/AdminShared.tsx';
export type Props={me:AuthMe;path:string;workingLocation?:LocationOption;onNavigate:(path:string)=>void;onUnauthorized:()=>void};
export type Scope=Props&{location:LocationOption};
export type Page<T>={items:T[];nextCursor:string|null};
export const has=(me:AuthMe,a:string)=>me.deliveredActions.includes(a);
export function usePage<T>(key:string,load:()=>Promise<Page<T>>,unauthorized:()=>void){
 const [result,setResult]=useState<{key:string;data:Page<T>|null;error:Notice|null}>({key:'',data:null,error:null});
 useEffect(()=>{let live=true;void load().then(data=>{if(live)setResult({key,data,error:null});}).catch(e=>{if(live){const n=notice(e);setResult({key,data:null,error:n});if(n.status===401)unauthorized();}});return()=>{live=false;};},[key]);
 return result.key===key?result:null;
}
