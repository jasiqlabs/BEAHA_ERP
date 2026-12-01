import {useEffect,useRef} from 'react';
import {subscribeWorkspaceHint} from './workspace-invalidation.ts';
/** Targeted read-only refresh. Optional fallback is at most one refresh per
 * 15 seconds after the last completed read, only while visible/online. */
export function useActiveReadRefresh(enabled:boolean,refresh:()=>void,activeFallback=false){
 const latest=useRef(refresh);latest.current=refresh;
 useEffect(()=>{if(!enabled)return;let last=0;
  const run=()=>{if(document.visibilityState!=='visible'||navigator.onLine===false)return;const now=Date.now();if(now-last<1000)return;last=now;latest.current();};
  const unsubscribe=subscribeWorkspaceHint(run);
  const timer=activeFallback?window.setTimeout(run,15000):undefined;
  window.addEventListener('focus',run);window.addEventListener('online',run);document.addEventListener('visibilitychange',run);
  return()=>{unsubscribe();if(timer!==undefined)window.clearTimeout(timer);window.removeEventListener('focus',run);window.removeEventListener('online',run);document.removeEventListener('visibilitychange',run);};
 },[enabled,activeFallback]);
}
