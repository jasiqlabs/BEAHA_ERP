/** Browser-local invalidation hints contain no business data, actor, branch,
 * request key or record ID. They are never authority and are not persisted. */
export type WorkspaceHint='read'|'policy';
const channelName='beaha-workspace-refresh-v1';
const eventName='beaha-workspace-refresh';
export const policyMutationHint=(action:string):WorkspaceHint=>/^(?:identity\.users\.|identity\.roles\.|locations\.|employees\.)/.test(action)?'policy':'read';
export const validWorkspaceHint=(v:unknown):v is WorkspaceHint=>v==='read'||v==='policy';
export function notifyLocalWorkspace(hint:WorkspaceHint){if(typeof window!=='undefined'&&validWorkspaceHint(hint))try{window.dispatchEvent(new CustomEvent(eventName,{detail:hint}));}catch{/* authoritative reads remain available */}}
export function publishWorkspaceHint(action:string){
 if(typeof window==='undefined')return;
 const hint=policyMutationHint(action);
 notifyLocalWorkspace(hint);
 // Business hints cross devices/tabs only through the server's scoped stream.
 if(hint!=='policy')return;
 try{if(typeof BroadcastChannel!=='undefined'){const channel=new BroadcastChannel(channelName);try{channel.postMessage(hint);}finally{channel.close();}}}catch{/* focus/manual refresh remains available */}
}
export function subscribeWorkspaceHint(callback:(hint:WorkspaceHint)=>void,includeLocal=true):()=>void{
 if(typeof window==='undefined')return ()=>{};
 const receive=(v:unknown)=>{if(validWorkspaceHint(v))callback(v);};
 const local=(event:Event)=>receive((event as CustomEvent<unknown>).detail);
 if(includeLocal)window.addEventListener(eventName,local);
 let channel:BroadcastChannel|undefined;
 try{if(typeof BroadcastChannel!=='undefined'){channel=new BroadcastChannel(channelName);channel.onmessage=e=>{if(e.data==='policy')receive(e.data);};}}catch{/* optional browser capability */}
 return ()=>{if(includeLocal)window.removeEventListener(eventName,local);channel?.close();};
}

let liveConnected=false;
const connectionListeners=new Set<()=>void>();
export function setWorkspaceLiveConnected(value:boolean){if(liveConnected===value)return;liveConnected=value;for(const listen of connectionListeners)listen();}
export function workspaceLiveConnected(){return liveConnected;}
export function subscribeWorkspaceConnection(listener:()=>void){connectionListeners.add(listener);return ()=>{connectionListeners.delete(listener);};}
