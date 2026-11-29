import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import type {FinanceEmailDestination} from './finance-email-destination.ts';
import type {EmailOutcome} from './finance-invoice-email-policy.ts';
const MAX_PDF=10*1024*1024,MAX_INPUT=14*1024*1024+32768;
/** Fixed one-shot TLS SMTP child. Any ambiguous failure after launch is UNKNOWN,
 * not retryable. Only the child can certify failure before submission. */
export function runFinanceSmtp(destination:FinanceEmailDestination,pdf:Buffer,signal:AbortSignal):Promise<EmailOutcome>{
 if(signal.aborted||!Buffer.isBuffer(pdf)||pdf.length<8||pdf.length>MAX_PDF||pdf.subarray(0,5).toString()!=='%PDF-')return Promise.resolve('CONFIRMED_NOT_SENT');
 const {recipient,from,host,port,username,password}=destination;
 const input=Buffer.from(JSON.stringify({recipient,from,host,port,username,password,pdf:pdf.toString('base64')}));
 if(input.length>MAX_INPUT){input.fill(0);return Promise.resolve('CONFIRMED_NOT_SENT');}
 return new Promise(resolve=>{
  const chunks:Buffer[]=[];let size=0,done=false;
  const child=spawn('/usr/bin/python3',['-I','-B',fileURLToPath(new URL('../../../runtime/finance-smtp.py',import.meta.url))],{cwd:'/',env:{LANG:'C.UTF-8',LC_ALL:'C.UTF-8'},stdio:['pipe','pipe','pipe'],shell:false});
  const finish=(outcome:EmailOutcome,kill=false)=>{if(done)return;done=true;clearTimeout(timer);signal.removeEventListener('abort',abort);input.fill(0);for(const b of chunks)b.fill(0);if(kill){child.kill('SIGKILL');child.stdin.destroy();child.stdout.destroy();child.stderr.destroy();}resolve(outcome);};
  const abort=()=>finish('UNKNOWN',true),timer=setTimeout(abort,20000);
  child.on('error',abort);child.stdin.on('error',abort);child.stdout.on('error',abort);child.stderr.on('error',abort);
  child.stderr.on('data',(b:Buffer)=>{b.fill(0);abort();});
  child.stdout.on('data',(b:Buffer)=>{if(done){b.fill(0);return;}size+=b.length;if(size>256){b.fill(0);abort();return;}chunks.push(b);});
  child.on('close',code=>{if(done)return;if(code!==0||signal.aborted){abort();return;}let body:Buffer|undefined;try{body=Buffer.concat(chunks);const v=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(body));if(!v||Object.keys(v).length!==1||!['ACKNOWLEDGED','CONFIRMED_NOT_SENT','UNKNOWN'].includes(v.outcome)){abort();return;}finish(v.outcome);}catch{abort();}finally{body?.fill(0);}});
  signal.addEventListener('abort',abort,{once:true});if(signal.aborted){abort();return;}child.stdin.end(input);
 });
}
