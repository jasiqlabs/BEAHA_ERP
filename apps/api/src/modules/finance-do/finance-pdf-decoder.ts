import {spawn} from 'node:child_process';
import {extractFinanceLayoutRows} from './finance-layout-text.ts';
import type {ExtractedRow} from './finance-format.ts';
const MAX_PDF=5*1024*1024,MAX_TEXT=256*1024,MAX_PAGES=40,DEADLINE=10000;
/** Bounded native decoding, exclusively through the fixed sandbox. */
export class FinancePdfError extends Error{constructor(){super('The finance PDF could not be read safely.');this.name='FinancePdfError';}}
const invalid=()=>new FinancePdfError();
export function normalizeDecodedPdfText(input:unknown):string{
 if(typeof input!=='string'||Buffer.byteLength(input,'utf8')>MAX_TEXT||!input.endsWith('\f')||(input.match(/\f/g)?.length??0)>MAX_PAGES)throw invalid();
 // Poppler's observed U+0374 ETX glyph artifact is not a separator or a digit.
 // Preserve corruption as a visible sentinel; never remove it or join fragments.
 const s=input.replaceAll('\u0374\u0003','\u0374\uFFFD');
 if(/[\p{Cf}\p{Cs}\x00-\x08\x0b\x0e-\x1f\x7f]/u.test(s)||!s.trim())throw invalid();return s;
}
/** Fixed Linux sandbox; the native parser is never launched directly. The
 * deployment must supply patched non-setuid bubblewrap, prlimit and Poppler.
 * No application files, host network, inherited secrets or caller paths. */
export function financePdfSandboxCommand(){
 return {file:'/usr/bin/prlimit',args:['--as=536870912','--cpu=8','--core=0','--nofile=64','--fsize=8388608','--','/usr/bin/bwrap',
 '--unshare-user','--unshare-pid','--unshare-net','--unshare-ipc','--unshare-uts','--disable-userns','--cap-drop','ALL','--die-with-parent','--new-session','--clearenv',
 '--ro-bind','/usr/bin/pdftotext','/usr/bin/pdftotext','--ro-bind','/usr/lib','/usr/lib','--ro-bind','/lib','/lib','--ro-bind-try','/lib64','/lib64',
 '--ro-bind','/usr/share/poppler','/usr/share/poppler','--ro-bind','/usr/share/fonts','/usr/share/fonts','--ro-bind','/etc/fonts','/etc/fonts','--ro-bind-try','/usr/share/fontconfig','/usr/share/fontconfig',
 '--dev','/dev','--size','8388608','--tmpfs','/tmp','--remount-ro','/','--chdir','/tmp',
 '--setenv','LANG','C.UTF-8','--setenv','LC_ALL','C.UTF-8','--setenv','HOME','/tmp','--setenv','XDG_CACHE_HOME','/tmp','--','/usr/bin/pdftotext','-layout','-enc','UTF-8','-f','1','-l',String(MAX_PAGES+1),'-','-']};
}
// Retain the process slot until close even on abort, so repeated cancellation
// cannot accumulate an unbounded number of native parsers.
const MAX_DECODERS=2;let active=0;
export async function decodeFinancePdf(pdf:unknown,signal?:AbortSignal):Promise<string>{
 if(!Buffer.isBuffer(pdf)||pdf.length<8||pdf.length>MAX_PDF||pdf.subarray(0,5).toString('ascii')!=='%PDF-'||signal?.aborted||process.platform!=='linux'||active>=MAX_DECODERS)throw invalid();
 const input=Buffer.from(pdf),command=financePdfSandboxCommand();active++;
 return new Promise((resolve,reject)=>{
  let done=false,bytes=0;const chunks:Buffer[]=[];
  let proc:ReturnType<typeof spawn>;
  try{proc=spawn(command.file,command.args,{cwd:'/',env:{LANG:'C.UTF-8',LC_ALL:'C.UTF-8'},stdio:['pipe','pipe','pipe'],shell:false});}catch{active--;input.fill(0);reject(invalid());return;}
  const finish=(error?:FinancePdfError,text?:string)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);for(const b of chunks)b.fill(0);chunks.length=0;if(error){proc.kill('SIGKILL');proc.stdin?.destroy();proc.stdout?.destroy();proc.stderr?.destroy();reject(error);}else resolve(text!);};
  const abort=()=>finish(invalid()),timer=setTimeout(abort,DEADLINE);
  proc.on('error',abort);proc.stdin?.on('error',abort);proc.stdout?.on('error',abort);proc.stderr?.on('error',abort);
  proc.stderr?.on('data',(b:Buffer)=>{b.fill(0);abort();});
  proc.stdout?.on('data',(value:Buffer)=>{if(done){value.fill(0);return;}bytes+=value.length;if(bytes>MAX_TEXT){value.fill(0);abort();return;}chunks.push(value);});
  proc.once('close',(code)=>{active--;input.fill(0);if(done)return;if(code!==0||signal?.aborted){abort();return;}let raw:Buffer|undefined;try{raw=Buffer.concat(chunks);const text=normalizeDecodedPdfText(new TextDecoder('utf-8',{fatal:true}).decode(raw));finish(undefined,text);}catch{abort();}finally{raw?.fill(0);}});
  signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted||!proc.stdin||!proc.stdout||!proc.stderr){abort();return;}proc.stdin.end(input);
 });
}
/** Decode and extract only selected mapped rows, without claiming sender
 * authentication, DO eligibility, monetary approval or durable evidence. */
export async function extractFinancePdfRows(format:unknown,layoutRules:unknown,pdf:unknown,signal?:AbortSignal):Promise<ExtractedRow[]>{
 const source=await decodeFinancePdf(pdf,signal);if(signal?.aborted)throw invalid();
 try{return extractFinanceLayoutRows(format,layoutRules,source);}catch{throw invalid();}
}
