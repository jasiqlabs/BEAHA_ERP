import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import type {RecordAction} from './record-actions.ts';
import {WorkspaceIcon} from '../../shared/WorkspaceIcon.tsx';
import './record-actions.css';

type Common={name:string;onNavigate:(path:string)=>void;onUnauthorized:()=>void;scopeKey:string};
type Props=Common&{actions:readonly RecordAction[]};
function actionIcon(a:RecordAction){return a.danger?'close':a.label.startsWith('View history')?'history':a.label.startsWith('View')?'file':a.label.startsWith('Edit')?'settings':a.label.includes('location')||a.label.includes('association')?'location':a.label.includes('mobile')?'user':'shield';}
export function RecordActions({name,onNavigate,scopeKey,actions}:Props){
 const trigger=useRef<HTMLButtonElement>(null),dialog=useRef<HTMLDialogElement>(null),labelId=useId(),lastScope=useRef(scopeKey);
 const [opened,setOpened]=useState(false);
 function close(){if(dialog.current?.open){dialog.current.close();if(document.documentElement.dataset.privateSuspended!=='true')trigger.current?.focus({preventScroll:true});}setOpened(false);}
 function position(){
  const d=dialog.current,a=trigger.current;if(!d||!a)return;
  const rect=a.getBoundingClientRect(),pad=12,w=d.offsetWidth,h=d.offsetHeight;
  const left=Math.max(pad,Math.min(rect.right-w,window.innerWidth-w-pad)),below=rect.bottom+4,above=rect.top-h-4;
  d.style.left=left+'px';d.style.top=(below+h<=window.innerHeight-pad?below:above>=pad?above:Math.max(pad,window.innerHeight-h-pad))+'px';
 }
 function open(){
  const d=dialog.current;if(!d||d.open||document.documentElement.dataset.privateSuspended==='true')return;
  // A menu is a presentation of already scoped list data; no network or async work here.
  const rect=trigger.current?.getBoundingClientRect();if(rect){d.style.left=Math.max(12,rect.right-248)+'px';d.style.top=Math.max(12,Math.min(rect.bottom+4,window.innerHeight-100))+'px';}
  d.showModal();position();setOpened(true);
 }
 useLayoutEffect(()=>{if(lastScope.current!==scopeKey){lastScope.current=scopeKey;close();}},[scopeKey]);
 useLayoutEffect(()=>{if(opened)position();},[opened,actions]);
 useEffect(()=>{
  if(!opened)return;
  const dismiss=()=>close();
  const observer=new MutationObserver(()=>{if(document.documentElement.dataset.privateSuspended==='true')dismiss();});
  observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-private-suspended']});
  window.addEventListener('resize',dismiss);
  return()=>{observer.disconnect();window.removeEventListener('resize',dismiss);};
 },[opened]);
 return <><button type="button" ref={trigger} className="enterprise-record-trigger" aria-haspopup="dialog" aria-expanded={opened} aria-label={'Actions for '+name} title="Record actions" onClick={open}><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="12" cy="5" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="12" cy="19" r="1.8"/></svg></button><dialog className="enterprise-record-menu" ref={dialog} aria-labelledby={labelId} onCancel={e=>{e.preventDefault();close();}} onClose={()=>{if(!dialog.current?.open)setOpened(false);}} onClick={e=>{if(e.target===e.currentTarget){const box=e.currentTarget.getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)close();}}}><div className="enterprise-record-menu-head"><div><span id={labelId}>Record actions</span><small>{name}</small></div><button type="button" className="enterprise-record-close" aria-label="Close actions" onClick={close}><WorkspaceIcon name="close"/></button></div>{actions.length?actions.map(a=><button type="button" key={a.path} className={'enterprise-record-item'+(a.danger?' enterprise-danger':'')} onClick={()=>{close();onNavigate(a.path);}}><WorkspaceIcon name={actionIcon(a)}/><span>{a.label}</span></button>):<p>No additional actions available.</p>}</dialog></>;
}
export function DetailActions({actions,...common}:Common&{actions:readonly RecordAction[]}){
 const primary=actions.find(a=>a.primary),others=actions.filter(a=>a!==primary);
 if(!actions.length)return null;
 return <div className="enterprise-detail-actions">{primary&&<button className="primary-button" type="button" onClick={()=>common.onNavigate(primary.path)}>{primary.label}</button>}{others.length>0&&<RecordActions {...common} actions={others}/>}</div>;
}
