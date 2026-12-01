import {createContext,useContext,useLayoutEffect,useState} from 'react';
import type {ReactNode} from 'react';

// Only transient UI selections, never loaded records, mutation drafts or credentials.
// The provider is remounted for each actor, policy and working location.
type Store={get:(key:string)=>unknown;set:(key:string,value:unknown)=>void;clear:()=>void};
const Context=createContext<Store|null>(null);
export function ViewPreferences({children}:{children:ReactNode}){
 const [store]=useState<Store>(()=>{
  const entries=new Map<string,unknown>();
  return {get:key=>entries.get(key),set:(key,value)=>{entries.delete(key);entries.set(key,value);if(entries.size>96){const first=entries.keys().next();if(!first.done)entries.delete(first.value);}},clear:()=>entries.clear()};
 });
 return <Context.Provider value={store}>{children}</Context.Provider>;
}
export function useViewStore(){return useContext(Context);}
export function useViewPreference<T>(key:string|null,initial:()=>T){
 const store=useViewStore();
 const [value,setValue]=useState<T>(()=>{const previous=key===null?undefined:store?.get(key);return previous===undefined?initial():previous as T;});
 // Callers are mounted with a stable preference key for the lifetime of the view.
 useLayoutEffect(()=>{if(key!==null)store?.set(key,value);},[store,key,value]);
 return [value,setValue] as const;
}
