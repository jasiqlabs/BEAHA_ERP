/** Select already decoded MIME leaves from a server-owned authenticated reader.
 * Never infer sender trust, parse HTML or accept a client-controlled policy.
 * A mapping may explicitly select a PDF with an optional plain-text body;
 * unknown or ambiguous leaves still fail closed. */
const MAX_PDF=5*1024*1024,MAX_TEXT=256*1024,MAX_TOTAL=10*1024*1024;
export type FinanceMimeDocument={kind:'PDF';content:Buffer}|{kind:'LAYOUT_TEXT';content:string};
export type FinanceMimeSelection='SINGLE_LEAF'|'PDF_WITH_OPTIONAL_TEXT_BODY';
function invalid():never{throw Error('Finance source document could not be selected safely.');}
function decodeLeaf(raw:unknown):FinanceMimeDocument{
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))return invalid();
 const part=raw as Record<string,unknown>;
 if(Object.keys(part).length!==2||!Object.hasOwn(part,'mediaType')||!Object.hasOwn(part,'bytes')||!Buffer.isBuffer(part.bytes))return invalid();
 const bytes=part.bytes;
 if(bytes.length===0||bytes.length>MAX_TOTAL)return invalid();
 if(part.mediaType==='application/pdf'){
  if(bytes.length<8||bytes.length>MAX_PDF||bytes.subarray(0,5).toString('ascii')!=='%PDF-')return invalid();
  return {kind:'PDF',content:Buffer.from(bytes)};
 }
 if(part.mediaType==='text/plain'){
  if(bytes.length>MAX_TEXT)return invalid();
  let content:string;
  try{content=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(bytes);}catch{return invalid();}
  if(!content.trim()||/[\u0000\uFEFF]/u.test(content))return invalid();
  return {kind:'LAYOUT_TEXT',content};
 }
 return invalid();
}
export function selectFinanceMimeDocument(parts:unknown,signal?:AbortSignal,selection:FinanceMimeSelection='SINGLE_LEAF'):FinanceMimeDocument{
 if(signal?.aborted||!Array.isArray(parts))return invalid();
 if(selection==='SINGLE_LEAF')return parts.length===1?decodeLeaf(parts[0]):invalid();
 if(selection!=='PDF_WITH_OPTIONAL_TEXT_BODY'||parts.length<1||parts.length>2)return invalid();
 const decoded=Array.from(parts,decodeLeaf),pdfs=decoded.filter(d=>d.kind==='PDF');
 if(pdfs.length!==1||signal?.aborted)return invalid();
 return pdfs[0]!;
}
