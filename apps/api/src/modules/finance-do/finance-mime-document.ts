/** Draft MIME selection for an authenticated reader. Inputs are decoded leaf
 * parts, not raw MIME, HTML, sender proof or a caller-controlled HTTP payload.
 * Until a provider-specific selection rule is verified, require exactly one
 * supported leaf; never silently skip an unsupported or ambiguous document. */
const MAX_PDF=5*1024*1024,MAX_TEXT=256*1024,MAX_TOTAL=10*1024*1024;
export type FinanceMimeDocument={kind:'PDF';content:Buffer}|{kind:'LAYOUT_TEXT';content:string};
function invalid():never{throw Error('Finance source document could not be selected safely.');}
export function selectFinanceMimeDocument(parts:unknown,signal?:AbortSignal):FinanceMimeDocument{
 if(signal?.aborted||!Array.isArray(parts)||parts.length!==1)return invalid();
 const raw:unknown=parts[0];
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
