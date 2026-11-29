import {parseFormatDraft,rawAmount,previewFinanceFormat,FINANCE_SOURCE_FIELDS} from './finance-format.ts';
import type {ExtractedRow} from './finance-format.ts';
/** Draft extraction from bounded, already-decoded layout text; never authenticates a source. */
const MONEY=new Set(['netDisbursement','financedAmount','lenderDownPayment','collectedDownPayment','totalDownPayment','deductions']);
const MAX_BYTES=256*1024,MAX_LINES=4000;
const invalid=()=>new Error('Unsupported finance document layout.');
function record(x:unknown):Record<string,unknown>{if(!x||typeof x!=='object'||Array.isArray(x)||![Object.prototype,null].includes(Object.getPrototypeOf(x)))throw invalid();return x as Record<string,unknown>;}
function label(s:string){return s.trim().replace(/:$/,'').trim().replace(/ +/g,' ').toLowerCase();}
function amount(s:string){if(s.includes(',')){if(!/^(?:[1-9][0-9]{0,2}(?:,[0-9]{3})+|[1-9][0-9]?(?:,[0-9]{2})+,[0-9]{3})(?:\.[0-9]{1,6})?$/.test(s))throw invalid();s=s.replaceAll(',','');}return rawAmount(s);}
type Rule={offset:number;allowIdenticalRepeat:boolean;valueCount:number};
export type LayoutRules=Record<string,{offset:number;allowIdenticalRepeat:boolean;valueCount?:number}>;
function rules(raw:unknown,fields:ReadonlySet<string>){const x=record(raw),out=new Map<string,Rule>();for(const [k,v] of Object.entries(x)){if(!fields.has(k))throw invalid();const rule=record(v);if(Object.keys(rule).some(p=>p!=='offset'&&p!=='allowIdenticalRepeat'&&p!=='valueCount')||typeof rule.offset!=='number'||!Number.isInteger(rule.offset)||rule.offset<1||rule.offset>4||typeof rule.allowIdenticalRepeat!=='boolean')throw invalid();const valueCount=rule.valueCount??1;if(typeof valueCount!=='number'||!Number.isInteger(valueCount)||valueCount<1||valueCount>4||MONEY.has(k)&&rule.offset>valueCount||!MONEY.has(k)&&rule.valueCount!==undefined)throw invalid();out.set(k,{offset:rule.offset,allowIdenticalRepeat:rule.allowIdenticalRepeat,valueCount});}return out;}
/** Canonical stored rule representation; no orphan rules or executable configuration. */
export function normalizeFinanceLayoutRules(format:unknown,raw:unknown):LayoutRules{
 const d=parseFormatDraft(format);return canonicalRules(rules(raw,new Set(Object.keys(d.labels))));
}
export function normalizeFinanceLayoutRuleInput(raw:unknown):LayoutRules{return canonicalRules(rules(raw,new Set(FINANCE_SOURCE_FIELDS)));}
function canonicalRules(selected:Map<string,Rule>):LayoutRules{const out:LayoutRules={};
 for(const [k,v] of [...selected.entries()].sort(([a],[b])=>a.localeCompare(b)))out[k]={offset:v.offset,allowIdenticalRepeat:v.allowIdenticalRepeat,...(MONEY.has(k)?{valueCount:v.valueCount}:{})};
 return out;
}
export function extractFinanceLayoutRows(format:unknown,layoutRules:unknown,source:unknown):ExtractedRow[]{
 const d=parseFormatDraft(format);const configured=Object.fromEntries(Object.entries(d.labels).map(([k,v])=>[k,label(v)]));const selected=rules(layoutRules,new Set(Object.keys(configured)));
 const byLabel=new Map<string,string>();for(const [k,l] of Object.entries(configured)){if(!l||l.includes('\uFFFD')||byLabel.has(l))throw invalid();byLabel.set(l,k);}
 if(typeof source!=='string'||source.length>MAX_BYTES||new TextEncoder().encode(source).byteLength>MAX_BYTES||/[\p{Cf}\p{Cs}\x00-\x08\x0b\x0e-\x1f\x7f]/u.test(source))throw invalid();
 const lines=source.split(/\r\n|[\n\r\f]/);if(lines.length>MAX_LINES)throw invalid();const result=new Map<string,string>();
 for(const line of lines){const cells=line.trim().split(/ {2,}|\t+/).map(v=>v.trim());if(line.includes('\uFFFD')&&cells.some(c=>byLabel.has(label(c))||byLabel.has(label(c.replaceAll('\uFFFD','').replaceAll('\u0374','')))))throw invalid();for(let i=0;i<cells.length;i++){const k=byLabel.get(label(cells[i]!));if(!k)continue;const rule=selected.get(k)??{offset:1,allowIdenticalRepeat:false,valueCount:1};const v=cells[i+rule.offset];if(!v||v.length>256||byLabel.has(label(v)))throw invalid();for(let j=i+1;j<i+rule.offset;j++){if(byLabel.has(label(cells[j]!)))throw invalid();}if(MONEY.has(k)){for(let j=1;j<=rule.valueCount;j++){const cell=cells[i+j];if(!cell||byLabel.has(label(cell)))throw invalid();amount(cell);}const following=cells[i+rule.valueCount+1];if(following&&/^[+\-]?[0-9]/.test(following))throw invalid();}const value=MONEY.has(k)?amount(v):v;const before=result.get(k);if(before!==undefined&&(!rule.allowIdenticalRepeat||before!==value))throw invalid();result.set(k,value);}}
 return [...result].map(([k,value])=>({label:d.labels[k as keyof typeof d.labels]!,value}));
}
export function previewFinanceLayout(format:unknown,layoutRules:unknown,requestedDo:unknown,source:unknown){try{const rows=extractFinanceLayoutRows(format,layoutRules,source);return previewFinanceFormat(format,requestedDo,rows);}catch{return {status:'UNSUPPORTED_FORMAT' as const};}}
