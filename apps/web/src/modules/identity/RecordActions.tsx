import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {Alert,notice} from './AdminShared.tsx';
import type {Notice} from './AdminShared.tsx';
import type {RecordAction} from './record-actions.ts';
import './record-actions.css';

type Common={name:string;onNavigate:(path:string)=>void;onUnauthorized:()=>void;scopeKey:string};
type Props=Common&{actions?:readonly RecordAction[];load?:()=>Promise<readonly RecordAction[]>};
export function RecordActions({name,onNavigate,onUnauthorized,scopeKey,actions,load}:Props){
 const trigger=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDialogElement>(null),seq=useRef(0),labelId=useId(),lastScope=useRef(scopeKey);
 const [opened,setOpened]=useState(false),[busy,setBusy]=useState(false),[items,setItems]=useState<readonly RecordAction[]>([]),[error,setError]=useState<Notice|null>(null);
 function close(){seq.current++;dialog.current?.close();setOpened(false);setItems([]);setError(null);setBusy(false);}
 async function fetchActions(){
  const n=++seq.current;setItems([]);setError(null);setBusy(true);
  try{const rows=load?await load():actions??[];if(n===seq.current)setItems(rows);}
  catch(e){if(n===seq.current){const value=notice(e);setError(value);if(value.status===401)onUnauthorized();}}
  finally{if(n===seq.current)setBusy(false);}
 }
 function open(){
  const d=dialog.current;
  if(!d||d.open||document.documentElement.dataset.privateSuspended==='true')return;
  setOpened(true);d.showModal();void fetchActions();
 }
 useLayoutEffect(()=>{
  if(lastScope.current!==scopeKey){lastScope.current=scopeKey;close();}
 },[scopeKey]);
 useLayoutEffect(()=>{
  const d=dialog.current,a=trigger.current;if(!opened||!d?.open||!a)return;
  const rect=a.getBoundingClientRect(),pad=12,w=d.offsetWidth,h=d.offsetHeight;
  const left=Math.max(pad,Math.min(rect.right-w,window.innerWidth-w-pad));
  const below=rect.bottom+6,above=rect.top-h-6;
  const top=below+h<=window.innerHeight-pad?below:above>=pad?above:Math.max(pad,window.innerHeight-h-pad);
  d.style.left=left+'px';d.style.top=top+'px';
 },[opened,busy,items,error]);
 useEffect(()=>{
  if(!opened)return;
  const dismiss=()=>close();
  const observer=new MutationObserver(()=>{if(document.documentElement.dataset.privateSuspended==='true')dismiss();});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-private-suspended']});
  window.addEventListener('resize',dismiss);
  return()=>{observer.disconnect();window.removeEventListener('resize',dismiss);seq.current++;};
 },[opened]);
 useEffect(()=>()=>{seq.current++;},[]);
 return <><button type="button" ref={trigger} className="enterprise-record-trigger" aria-haspopup="dialog" aria-expanded={opened} aria-label={'Actions for '+name} title="Record actions" onClick={open}><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button><dialog className="enterprise-record-menu" ref={dialog} aria-labelledby={labelId} onCancel={e=>{e.preventDefault();close();}} onClose={()=>{if(!dialog.current?.open)close();}} onClick={e=>{if(e.target===e.currentTarget){const box=e.currentTarget.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close();}}}><div className="enterprise-record-menu-head"><div><span id={labelId}>Record actions</span><small>{name}</small></div><button type="button" className="enterprise-record-close" aria-label="Close actions" onClick={close}>×</button></div>{busy?<p role="status">Checking available actions…</p>:error?<><Alert value={error}/><button className="secondary-button" type="button" onClick={()=>void fetchActions()}>Retry</button></>:items.length?items.map(a=><button type="button" key={a.path} className={'enterprise-record-item'+(a.danger?' enterprise-danger':'')} onClick={()=>{close();onNavigate(a.path);}}>{a.label}</button>):<p>No additional actions available.</p>}</dialog></>;
}
export function DetailActions({actions,...common}:Common&{actions:readonly RecordAction[]}){
 const primary=actions.find(a=>a.primary),others=actions.filter(a=>a!==primary);
 if(!actions.length)return null;
 return <div className="enterprise-detail-actions">{primary&&<button className="primary-button" type="button" onClick={()=>common.onNavigate(primary.path)}>{primary.label}</button>}{others.length>0&&<RecordActions {...common} actions={others}/>}</div>;
}
