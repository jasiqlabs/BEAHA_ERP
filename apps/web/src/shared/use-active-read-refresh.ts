import {useEffect,useRef,useSyncExternalStore} from 'react';
import {subscribeWorkspaceHint,subscribeWorkspaceConnection,workspaceLiveConnected} from './workspace-invalidation.ts';
/** Retain one pending invalidation across busy reads. */
export function useActiveReadRefresh(enabled:boolean,refresh:()=>void,activeFallback=false){
 const live=useSyncExternalStore(subscribeWorkspaceConnection,workspaceLiveConnected,()=>false);
 const latest=useRef(refresh);latest.current=refresh;
 const ready=useRef(enabled);ready.current=enabled;
 const pending=useRef(false),last=useRef(0),schedule=useRef<()=>void>(()=>{});
 useEffect(()=>{
  let timer:number|undefined;
  const run=()=>{if(!pending.current||!ready.current||document.visibilityState!=='visible'||navigator.onLine===false)return;
   const delay=500-(Date.now()-last.current);
   if(delay>0){if(timer===undefined)timer=window.setTimeout(()=>{timer=undefined;run();},delay);return;}
   pending.current=false;last.current=Date.now();latest.current();
  };
  schedule.current=run;
  const request=()=>{pending.current=true;run();};
  const unsubscribe=subscribeWorkspaceHint(request);
  window.addEventListener('focus',request);window.addEventListener('online',request);document.addEventListener('visibilitychange',request);
  return()=>{unsubscribe();if(timer!==undefined)window.clearTimeout(timer);schedule.current=()=>{};window.removeEventListener('focus',request);window.removeEventListener('online',request);document.removeEventListener('visibilitychange',request);};
 },[]);
 useEffect(()=>{if(enabled)schedule.current();},[enabled]);
 useEffect(()=>{if(!enabled||!activeFallback||live)return;const timer=window.setTimeout(()=>{pending.current=true;schedule.current();},15000);return()=>window.clearTimeout(timer);},[enabled,activeFallback,live]);
}
