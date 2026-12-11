import {useEffect,useLayoutEffect,useRef} from 'react';

export const SEARCH_DELAY_MS=250;
/** Debounce a read-only text filter. Apply other filters separately; callers reset their cursor. */
export function useDebouncedSearch(draft:string,applied:string,onApply:(value:string)=>void,enabled=true){
 const latest=useRef(onApply);
 useLayoutEffect(()=>{latest.current=onApply;},[onApply]);
 useEffect(()=>{
  const value=draft.trim();
  if(!enabled||value===applied.trim())return;
  const timer=setTimeout(()=>latest.current(value),SEARCH_DELAY_MS);
  return()=>clearTimeout(timer);
 },[draft,applied,enabled]);
}
