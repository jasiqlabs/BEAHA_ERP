import type {FinanceSourceProof} from './finance-source-proof.ts';
/** Provisional BE14 literal mapping only. Transport authentication, source
 * validity, money policy and authorization are separate; a match is not approval. */
export const FINANCE_FIELDS=['doNumber','netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions','applicationReference','loanReference','validityText','issueDate'] as const;
export const FINANCE_SOURCE_FIELDS=[...FINANCE_FIELDS,'customerMobile','deviceIMEI'] as const;
type Field=typeof FINANCE_SOURCE_FIELDS[number];
type Mapping=Partial<Record<Field,string>>&{doNumber:string;netDisbursement:string};
export type FormatDraft={providerId:string;labels:Mapping};
export type ExtractedRow={label:string;value:string};
export type Candidate={authenticatedSender:string;rows:readonly ExtractedRow[];sourceProof?:FinanceSourceProof};
export class FinanceFormatError extends Error{}
const invalid=()=>new FinanceFormatError('Review the lender format and required field labels.');
function object(v:unknown):Record<string,unknown>{if(!v||typeof v!=='object'||Array.isArray(v)||![Object.prototype,null].includes(Object.getPrototypeOf(v)))throw invalid();return v as Record<string,unknown>;}
function text(v:unknown,max:number):string{if(typeof v!=='string'||v.length>max||/[\p{Cc}\p{Cf}\p{Cs}\uFFFD]/u.test(v)||!v.trim())throw invalid();return v.trim();}
function label(v:unknown){return text(v,120).replace(/ +/g,' ').toLowerCase();}
function providerId(v:unknown):string{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))throw invalid();return v.toLowerCase();}
export function parseFormatDraft(raw:unknown):FormatDraft{
 const x=object(raw);if(Object.keys(x).some(k=>k!=='providerId'&&k!=='labels'))throw invalid();
 const fields=object(x.labels),values:Partial<Record<Field,string>>={},used=new Set<string>();
 for(const [k,v] of Object.entries(fields)){if(!FINANCE_SOURCE_FIELDS.includes(k as Field))throw invalid();const n=label(v);if(used.has(n))throw invalid();used.add(n);values[k as Field]=n;}
 if(!values.doNumber||!values.netDisbursement)throw invalid();return {providerId:providerId(x.providerId),labels:values as Mapping};
}
/** Copy literal labels only, never credentials, verification or enablement. */
export function copyFormatDraft(source:unknown,target:unknown):FormatDraft{const d=parseFormatDraft(source);return parseFormatDraft({providerId:providerId(target),labels:d.labels});}
export function rawAmount(v:unknown):string{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,14})(?:\.[0-9]{1,6})?$/.test(v))throw invalid();return v;}
export function normalizeFinanceSender(v:unknown){const s=text(v,254);if(!/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9.-]+$/.test(s))throw invalid();const i=s.lastIndexOf('@');return s.slice(0,i)+'@'+s.slice(i+1).toLowerCase();}
export function normalizeFinanceDo(v:unknown){return text(v,256);}
function index(rows:readonly ExtractedRow[]){if(!Array.isArray(rows)||rows.length>200)throw invalid();const out=new Map<string,string[]>();for(const r of rows){const k=label(r.label),v=text(r.value,256),values=out.get(k)??[];values.push(v);out.set(k,values);}return out;}
const AMOUNTS=new Set<Field>(['netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions']);
function readFields(mapping:Mapping,rows:Map<string,string[]>){const out:Partial<Record<Field,string|null>>={};for(const k of FINANCE_SOURCE_FIELDS){const l=mapping[k];if(!l){out[k]=null;continue;}const v=rows.get(l);if(!v){if(k==='doNumber'||k==='netDisbursement')throw invalid();out[k]=null;continue;}if(v.length!==1)throw invalid();out[k]=AMOUNTS.has(k)?rawAmount(v[0]):v[0]!;}return out;}
/** Only called with authenticated envelope identities from a trusted transport.
 * Candidate rows must be produced by a separately verified bounded extractor. */
export function matchFinanceEvidence(format:unknown,expectedSender:unknown,requestedDo:unknown,candidates:readonly Candidate[]){
 const d=parseFormatDraft(format),from=normalizeFinanceSender(expectedSender),ref=normalizeFinanceDo(requestedDo);
 if(!Array.isArray(candidates)||candidates.length>20)return {status:'UNSUPPORTED_FORMAT' as const};
 const matches:Array<{rows:Map<string,string[]>;sourceProof?:FinanceSourceProof}>=[];
 try{for(const c of candidates){if(normalizeFinanceSender(c.authenticatedSender)!==from)continue;const rows=index(c.rows),ids=rows.get(d.labels.doNumber);if(!ids)throw invalid();if(ids.length!==1)throw invalid();if(ids[0]===ref)matches.push({rows,...(c.sourceProof?{sourceProof:c.sourceProof}:{})});}}catch{return {status:'UNSUPPORTED_FORMAT' as const};}
 if(matches.length>1)return {status:'AMBIGUOUS' as const};if(!matches.length)return {status:'NO_MATCH' as const};
 try{return {status:'MATCHED_CANDIDATE' as const,providerId:d.providerId,fields:readFields(d.labels,matches[0]!.rows),...(matches[0]!.sourceProof?{sourceProof:matches[0]!.sourceProof}:{})};}catch{return {status:'UNSUPPORTED_FORMAT' as const};}
}

/** Admin-only untrusted sample preview. No sender, provenance or verified evidence. */
export function previewFinanceFormat(format:unknown,requestedDo:unknown,sampleRows:unknown){
 const d=parseFormatDraft(format),ref=normalizeFinanceDo(requestedDo);
 if(!Array.isArray(sampleRows)||sampleRows.length>200||!sampleRows.length)throw invalid();
 const rows=sampleRows.map(raw=>{const r=object(raw);if(Object.keys(r).length!==2||!Object.hasOwn(r,'label')||!Object.hasOwn(r,'value'))throw invalid();return {label:text(r.label,120),value:text(r.value,256)};});
 const indexed=index(rows),ids=indexed.get(d.labels.doNumber);
 if(!ids||ids.length!==1)return {status:'UNSUPPORTED_FORMAT' as const};
 if(ids[0]!==ref)return {status:'NO_MATCH' as const};
 try{return {status:'PREVIEW_MATCH' as const,fields:readFields(d.labels,indexed)};}catch{return {status:'UNSUPPORTED_FORMAT' as const};}
}
