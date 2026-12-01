import {canReceiveWorkspaceChange} from '../../platform/workspace-changes.ts';
import type {WorkspaceChange,WorkspaceStreamAudience} from '../../platform/workspace-changes.ts';
/** Single-instance, session-bound control channel. No record payload or
 * location IDs leave the server; the existing auth/me and owner reads are
 * authoritative. A stream is not a session extension or access grant. */
export type PolicyStreamResponse={
 destroyed?:boolean;writableEnded?:boolean;
 setHeader(name:string,value:string):void;flushHeaders():void;
 write(chunk:string):boolean;end():void;destroy():void;
 once(event:'close'|'error',listener:()=>void):unknown;
 removeListener(event:'close'|'error',listener:()=>void):unknown;
};
type Entry={session:string;actor:string;audience?:WorkspaceStreamAudience;close:(recheck:boolean)=>void;read:()=>void};
export class PolicyStreams {
 private entries=new Set<Entry>();
 private revision=0;
 private stopped=false;
 get epoch(){return this.revision;}
 get size(){return this.entries.size;}
 private readonly capacity:number;
 private readonly perActor:number;
 constructor(capacity=128,perActor=4){this.capacity=capacity;this.perActor=perActor;}
 attach(response:PolicyStreamResponse,binding:{session:string;actor:string;ttlMs:number;epoch:number;audience?:WorkspaceStreamAudience}):'attached'|'full'|'closed'{
  if(this.stopped||response.destroyed||response.writableEnded)return 'closed';
  if(this.entries.size>=this.capacity||[...this.entries].filter(e=>e.actor===binding.actor).length>=this.perActor)return 'full';
  let done=false,heartbeat:ReturnType<typeof setInterval>|undefined,expiry:ReturnType<typeof setTimeout>|undefined,deferred:ReturnType<typeof setTimeout>|undefined,lastRead=0;
  const detach=()=>{if(done)return;done=true;this.entries.delete(entry);if(heartbeat!==undefined)clearInterval(heartbeat);if(expiry!==undefined)clearTimeout(expiry);if(deferred!==undefined)clearTimeout(deferred);response.removeListener('close',detach);response.removeListener('error',detach);};
  const close=(recheck:boolean)=>{if(done)return;detach();try{if(response.destroyed||response.writableEnded)return;if(recheck&&!response.write('event: recheck\ndata: recheck\n\n')){response.destroy();return;}response.end();}catch{try{response.destroy();}catch{/* closed */}}};
  const read=()=>{if(done)return;const send=()=>{deferred=undefined;if(done)return;lastRead=Date.now();try{if(!response.write('event: read\ndata: read\n\n'))close(false);}catch{close(false);}};const wait=500-(Date.now()-lastRead);if(wait<=0){if(deferred!==undefined)clearTimeout(deferred);send();}else if(deferred===undefined)deferred=setTimeout(send,wait);};
  const entry:Entry={session:binding.session,actor:binding.actor,audience:binding.audience,close,read};
  response.once('close',detach);response.once('error',detach);this.entries.add(entry);
  try{
   response.setHeader('Content-Type','text/event-stream; charset=utf-8');response.setHeader('Cache-Control','private, no-store, no-transform');response.setHeader('X-Accel-Buffering','no');response.flushHeaders();
   if(binding.epoch!==this.revision||binding.ttlMs<=0){close(true);return 'closed';}
   if(!response.write('event: ready\ndata: ready\n\n')){close(false);return 'closed';}
   heartbeat=setInterval(()=>{try{if(!response.write(': keepalive\n\n'))close(false);}catch{close(false);}},20000);
   expiry=setTimeout(()=>close(true),Math.min(binding.ttlMs,300000));
   return 'attached';
  }catch{close(false);return 'closed';}
 }
 publish(changes:readonly WorkspaceChange[]){for(const e of [...this.entries])if(e.audience&&changes.some(c=>canReceiveWorkspaceChange(e.audience!,c)))e.read();}
 /** Called only after an actual committed policy revision change. All tabs
  * must reauthorize because the current policy epoch is shared already. */
 invalidatePolicy(){this.revision++;for(const e of [...this.entries])e.close(true);}
 revokeSession(session:string){this.revision++;for(const e of [...this.entries])if(e.session===session)e.close(true);}
 shutdown(){this.stopped=true;for(const e of [...this.entries])e.close(false);}
}
