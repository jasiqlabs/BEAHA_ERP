import {createContext,useCallback,useContext,useLayoutEffect,useState} from 'react';
import type {ReactNode,SetStateAction} from 'react';

// Only transient UI selections, never loaded records, mutation drafts or credentials.
type Store={get:(key:string)=>unknown;set:(key:string,value:unknown)=>void;clear:()=>void;nextVisit:()=>number};
function createStore():Store{
 const entries=new Map<string,unknown>();let visit=0;
 return {get:key=>entries.get(key),set:(key,value)=>{entries.delete(key);entries.set(key,value);if(entries.size>96){const first=entries.keys().next();if(!first.done)entries.delete(first.value);}},clear:()=>entries.clear(),nextVisit:()=>++visit};
}
const Context=createContext<Store|null>(null);
export function ViewPreferences({children,scope}:{children:ReactNode;scope:string}){
 const [state,setState]=useState(()=>({scope,store:createStore()}));
 // Scope changes replace the preference store, not the mounted workspace/editors.
 const current=state.scope===scope?state:{scope,store:createStore()};
 if(current!==state)setState(current);
 return <Context.Provider value={current.store}>{children}</Context.Provider>;
}
export function useViewStore(){return useContext(Context);}
export function useViewPreference<T>(key:string|null,initial:()=>T,persist?:(value:T)=>T){
 const store=useViewStore();
 function read(){const previous=key===null?undefined:store?.get(key);return previous===undefined?initial():previous as T;}
 const [state,setState]=useState(()=>({store,key,value:read()}));
 const current=state.store===store&&state.key===key?state:{store,key,value:read()};
 if(current!==state)setState(current);
 const setValue=useCallback((action:SetStateAction<T>)=>setState(previous=>{
  if(previous.store!==store||previous.key!==key)return previous;
  const value=typeof action==='function'?(action as (old:T)=>T)(previous.value):action;
  return Object.is(previous.value,value)?previous:{...previous,value};
 }),[store,key]);
 useLayoutEffect(()=>{if(key!==null)store?.set(key,persist?persist(current.value):current.value);},[store,key,current.value]);
 return [current.value,setValue] as const;
}
