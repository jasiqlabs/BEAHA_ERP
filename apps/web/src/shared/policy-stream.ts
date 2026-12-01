/** One same-origin session policy stream per visible authenticated tab.
 * Reconnect is bounded and all events are non-authoritative control hints. */
export function connectPolicyStream(options:{onReady:(reconnect:boolean)=>void;onLost:()=>void;onRecheck:()=>void;onRead:()=>void}){
 let current:EventSource|undefined,timer:number|undefined,stopped=false,attempt=0,connected=false;
 const allowed=()=>!stopped&&document.visibilityState==='visible'&&navigator.onLine!==false&&typeof EventSource!=='undefined';
 const close=()=>{current?.close();current=undefined;if(timer!==undefined)window.clearTimeout(timer);timer=undefined;};
 const schedule=()=>{if(!allowed()||timer!==undefined)return;const delay=Math.min(30000,1000*2**Math.min(attempt++,5));timer=window.setTimeout(()=>{timer=undefined;open();},delay);};
 function open(){
  if(!allowed()||current)return;
  try{const source=new EventSource('/api/v1/auth/policy-events');current=source;
   source.addEventListener('ready',event=>{if(current!==source||(event as MessageEvent).data!=='ready')return;const reconnect=connected;connected=true;attempt=0;options.onReady(reconnect);});
   source.addEventListener('read',event=>{if(current===source&&(event as MessageEvent).data==='read')options.onRead();});
   source.addEventListener('recheck',event=>{if(current!==source||(event as MessageEvent).data!=='recheck')return;close();options.onRecheck();schedule();});
   source.onerror=()=>{if(current!==source)return;close();options.onLost();schedule();};
  }catch{options.onLost();schedule();}
 }
 function visibility(){if(allowed())open();else{close();options.onLost();}}
 window.addEventListener('online',visibility);window.addEventListener('offline',visibility);document.addEventListener('visibilitychange',visibility);open();
 return ()=>{stopped=true;close();window.removeEventListener('online',visibility);window.removeEventListener('offline',visibility);document.removeEventListener('visibilitychange',visibility);};
}
