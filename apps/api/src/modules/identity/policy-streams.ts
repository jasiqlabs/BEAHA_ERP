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
type Entry={session:string;actor:string;close:(recheck:boolean)=>void};
export class PolicyStreams {
 private entries=new Set<Entry>();
 private revision=0;
 private stopped=false;
 get epoch(){return this.revision;}
 get size(){return this.entries.size;}
 constructor(private readonly capacity=128,private readonly perActor=4){}
 attach(response:PolicyStreamResponse,binding:{session:string;actor:string;ttlMs:number;epoch:number}):'attached'|'full'|'closed'{
  if(this.stopped||response.destroyed||response.writableEnded)return 'closed';
  if(this.entries.size>=this.capacity||[...this.entries].filter(e=>e.actor===binding.actor).length>=this.perActor)return 'full';
  let done=false,heartbeat:ReturnType<typeof setInterval>|undefined,expiry:ReturnType<typeof setTimeout>|undefined;
  const detach=()=>{if(done)return;done=true;this.entries.delete(entry);if(heartbeat!==undefined)clearInterval(heartbeat);if(expiry!==undefined)clearTimeout(expiry);response.removeListener('close',detach);response.removeListener('error',detach);};
  const close=(recheck:boolean)=>{if(done)return;detach();try{if(response.destroyed||response.writableEnded)return;if(recheck&&!response.write('event: recheck\ndata: recheck\n\n')){response.destroy();return;}response.end();}catch{try{response.destroy();}catch{/* closed */}}};
  const entry:Entry={session:binding.session,actor:binding.actor,close};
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
 /** Called only after an actual committed policy revision change. All tabs
  * must reauthorize because the current policy epoch is shared already. */
 invalidatePolicy(){this.revision++;for(const e of [...this.entries])e.close(true);}
 revokeSession(session:string){this.revision++;for(const e of [...this.entries])if(e.session===session)e.close(true);}
 shutdown(){this.stopped=true;for(const e of [...this.entries])e.close(false);}
}
