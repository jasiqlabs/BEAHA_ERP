import {AsyncResource} from 'node:async_hooks';
import {operationDiagnostic} from '../../platform/request-observability.ts';
type Wake={key:string;run:()=>Promise<void>};
/** Process-local, bounded wake optimization only. The committed BE14 intent
 * is authoritative. No polling, automatic retry, or persisted session token. */
export class FinancePostCommitWake {
 private waiting:Wake[]=[];
 private active=new Map<string,Promise<void>>();
 private scheduled=false;
 private closed=false;
 enqueue(key:string,run:()=>Promise<void>):boolean{
  if(this.closed)return false;
  if(this.active.has(key)||this.waiting.some(w=>w.key===key))return true;
  if(this.waiting.length>=10)return false;
  this.waiting.push({key,run:AsyncResource.bind(async()=>{try{await run();}catch(error){operationDiagnostic('error','FINANCE_INVOICE_EMAIL_POST_COMMIT',error);}})});
  this.schedule();
  return true;
 }
 private schedule(){
  if(this.closed||this.scheduled||!this.waiting.length||this.active.size>=2)return;
  this.scheduled=true;
  setImmediate(()=>{this.scheduled=false;this.pump();});
 }
 private pump(){
  if(this.closed)return;
  while(this.waiting.length&&this.active.size<2){
   const w=this.waiting.shift()!;
   const running=Promise.resolve().then(w.run).finally(()=>{this.active.delete(w.key);this.schedule();});
   this.active.set(w.key,running);
  }
 }
 async close(){
  this.closed=true;
  if(this.waiting.length)operationDiagnostic('warn','FINANCE_EMAIL_WAKE_PENDING_SHUTDOWN');
  this.waiting=[];
  await Promise.all([...this.active.values()]);
 }
}
