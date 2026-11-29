import {spawn} from 'node:child_process';
import {extractFinanceLayoutRows} from './finance-layout-text.ts';
import type {ExtractedRow} from './finance-format.ts';
const MAX_PDF=5*1024*1024,MAX_TEXT=256*1024,MAX_PAGES=40,DEADLINE=10000;
/** Candidate adapter for an isolated PDF decoding runtime. Do not call from
 * an unsandboxed live HTTP or mail worker. No paths, credentials or commands
 * originate in the document; no temporary documents or diagnostic content. */
export class FinancePdfError extends Error{constructor(){super('The finance PDF could not be read safely.');this.name='FinancePdfError';}}
const invalid=()=>new FinancePdfError();
export function normalizeDecodedPdfText(input:unknown):string{
 if(typeof input!=='string'||Buffer.byteLength(input,'utf8')>MAX_TEXT||!input.endsWith('\f')||(input.match(/\f/g)?.length??0)>MAX_PAGES)throw invalid();
 // Poppler's observed U+0374 ETX glyph artifact is not a separator or a digit.
 // Preserve corruption as a visible sentinel; never remove it or join fragments.
 const s=input.replaceAll('\u0374\u0003','\u0374\uFFFD');
 if(/[\p{Cf}\p{Cs}\x00-\x08\x0b\x0e-\x1f\x7f]/u.test(s)||!s.trim())throw invalid();return s;
}
export async function decodeFinancePdf(pdf:unknown,signal?:AbortSignal):Promise<string>{
 if(!Buffer.isBuffer(pdf)||pdf.length<8||pdf.length>MAX_PDF||pdf.subarray(0,5).toString('ascii')!=='%PDF-'||signal?.aborted)throw invalid();
 return new Promise((resolve,reject)=>{
  let done=false,bytes=0;const chunks:Buffer[]=[];
  const proc=spawn('/usr/bin/pdftotext',['-layout','-enc','UTF-8','-f','1','-l',String(MAX_PAGES+1),'-','-'],{cwd:'/',env:{LANG:'C.UTF-8',LC_ALL:'C.UTF-8'},stdio:['pipe','pipe','pipe'],shell:false});
  const finish=(error?:FinancePdfError,text?:string)=>{if(done)return;done=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);for(const b of chunks)b.fill(0);chunks.length=0;if(error){proc.kill('SIGKILL');proc.stdin.destroy();proc.stdout.destroy();proc.stderr.destroy();reject(error);}else resolve(text!);};
  const abort=()=>finish(invalid()),timer=setTimeout(abort,DEADLINE);
  proc.on('error',abort);proc.stdin.on('error',abort);proc.stdout.on('error',abort);proc.stderr.on('error',abort);
  // A parser diagnostic can signal partial output. Do not treat it as a complete search.
  proc.stderr.on('data',(b:Buffer)=>{b.fill(0);abort();});
  proc.stdout.on('data',(value:Buffer)=>{if(done)return;bytes+=value.length;if(bytes>MAX_TEXT){value.fill(0);abort();return;}chunks.push(value);});
  proc.on('close',(code)=>{if(done)return;if(code!==0){abort();return;}let raw:Buffer|undefined;try{raw=Buffer.concat(chunks);const text=normalizeDecodedPdfText(new TextDecoder('utf-8',{fatal:true}).decode(raw));finish(undefined,text);}catch{abort();}finally{raw?.fill(0);}});
  signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted){abort();return;}proc.stdin.end(pdf);
 });
}
/** Decode and extract only selected mapped rows, without claiming sender
 * authentication, DO eligibility, monetary approval or durable evidence. */
export async function extractFinancePdfRows(format:unknown,layoutRules:unknown,pdf:unknown,signal?:AbortSignal):Promise<ExtractedRow[]>{
 const source=await decodeFinancePdf(pdf,signal);if(signal?.aborted)throw invalid();
 try{return extractFinanceLayoutRows(format,layoutRules,source);}catch{throw invalid();}
}
