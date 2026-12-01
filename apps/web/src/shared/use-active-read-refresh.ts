import {useEffect,useRef} from 'react';
/** Read-only views revalidate on return/reconnect, without background polling,
 * resetting forms or changing the current location/filter. */
export function useActiveReadRefresh(enabled:boolean,refresh:()=>void){
 const latest=useRef(refresh);latest.current=refresh;
 useEffect(()=>{if(!enabled)return;let last=0;
  const run=()=>{if(document.visibilityState!=='visible'||navigator.onLine===false)return;const now=Date.now();if(now-last<1000)return;last=now;latest.current();};
  window.addEventListener('focus',run);window.addEventListener('online',run);document.addEventListener('visibilitychange',run);
  return()=>{window.removeEventListener('focus',run);window.removeEventListener('online',run);document.removeEventListener('visibilitychange',run);};
 },[enabled]);
}
