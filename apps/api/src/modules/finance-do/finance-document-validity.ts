import {normalizeFinanceDo} from './finance-format.ts';
/** Date interpretation is explicit provider configuration, not inferred from
 * message receipt time or a free-text expiry phrase. Calendar days use IST. */
const DAY=86400000,IST=19800000,QUOTE_TTL=300000;
const formats=['ISO_DATE','DMY_SLASH','DMY_DASH','DMY_MONTH_NAME'] as const;
type DateFormat=typeof formats[number];
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
type Policy={kind:'NO_STATED_EXPIRY';issueDateFormat:DateFormat|null}|{kind:'VALID_THROUGH_DATE';issueDateFormat:DateFormat|null;expiryDateFormat:DateFormat}|{kind:'ISSUE_DATE_PLUS_CALENDAR_DAYS';issueDateFormat:DateFormat;expectedValidityText:string;expiryOffsetDays:number};
const invalid=()=>new Error('The finance document validity could not be established.');
function exact(raw:unknown,keys:readonly string[]){if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw)))throw invalid();const x=raw as Record<string,unknown>;if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw invalid();return x;}
function dateFormat(v:unknown):DateFormat{if(typeof v!=='string'||!formats.includes(v as DateFormat))throw invalid();return v as DateFormat;}
export function parseFinanceValidityPolicy(raw:unknown):Policy{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw invalid();const kind=(raw as Record<string,unknown>).kind;
 if(kind==='NO_STATED_EXPIRY'){const x=exact(raw,['kind','issueDateFormat']);return {kind,issueDateFormat:x.issueDateFormat===null?null:dateFormat(x.issueDateFormat)};}
 if(kind==='VALID_THROUGH_DATE'){const x=exact(raw,['kind','issueDateFormat','expiryDateFormat']);return {kind,issueDateFormat:x.issueDateFormat===null?null:dateFormat(x.issueDateFormat),expiryDateFormat:dateFormat(x.expiryDateFormat)};}
 if(kind==='ISSUE_DATE_PLUS_CALENDAR_DAYS'){const x=exact(raw,['kind','issueDateFormat','expectedValidityText','expiryOffsetDays']);if(typeof x.expiryOffsetDays!=='number'||!Number.isInteger(x.expiryOffsetDays)||x.expiryOffsetDays<1||x.expiryOffsetDays>366)throw invalid();return {kind,issueDateFormat:dateFormat(x.issueDateFormat),expectedValidityText:normalizeFinanceDo(x.expectedValidityText),expiryOffsetDays:x.expiryOffsetDays};}
 throw invalid();
}
/** Strict Gregorian date, midnight IST; no parser fallback, rollover or locale guessing. */
function parseDate(raw:unknown,format:DateFormat){
 if(typeof raw!=='string')throw invalid();let y:number,m:number,d:number;
 if(format==='ISO_DATE'){const a=/^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);if(!a)throw invalid();y=Number(a[1]);m=Number(a[2]);d=Number(a[3]);}
 else if(format==='DMY_MONTH_NAME'){const a=/^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(raw);if(!a)throw invalid();d=Number(a[1]);m=months.findIndex(v=>v.toLowerCase()===a[2]!.toLowerCase())+1;y=Number(a[3]);}
 else{const a=(format==='DMY_SLASH'?/^(\d{2})\/(\d{2})\/(\d{4})$/:/^(\d{2})-(\d{2})-(\d{4})$/).exec(raw);if(!a)throw invalid();d=Number(a[1]);m=Number(a[2]);y=Number(a[3]);}
 if(y<1900||y>9999||m<1||m>12||d<1||d>31)throw invalid();const utc=Date.UTC(y,m-1,d),dt=new Date(utc);if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)throw invalid();return utc-IST;
}
export function evaluateFinanceDocumentValidity(policy:unknown,fields:{issueDate:string|null;validityText:string|null},now:number,quoteExpiresAt:number){
 if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(quoteExpiresAt)||quoteExpiresAt<=now||quoteExpiresAt-now>QUOTE_TTL)return {status:'STALE_QUOTE' as const};
 let p:Policy;try{p=parseFinanceValidityPolicy(policy);}catch{return {status:'CONFIG_REQUIRED' as const};}
 try{
  let issued:number|null=null,expiry:number|null=null;
  if(p.issueDateFormat!==null){issued=parseDate(fields.issueDate,p.issueDateFormat);if(issued>now)throw invalid();}else if(fields.issueDate!==null)throw invalid();
  if(p.kind==='NO_STATED_EXPIRY'){if(fields.validityText!==null)throw invalid();}
  else if(p.kind==='VALID_THROUGH_DATE'){expiry=parseDate(fields.validityText,p.expiryDateFormat)+DAY;}
  else{if(issued===null||fields.validityText!==p.expectedValidityText)throw invalid();expiry=issued+p.expiryOffsetDays*DAY;}
  if(expiry!==null&&issued!==null&&expiry<=issued)throw invalid();
  if(expiry!==null&&expiry<=now)return {status:'EXPIRED' as const};
  return {status:'VALID' as const,sourceExpiresAt:expiry,expiresAt:Math.min(quoteExpiresAt,expiry??quoteExpiresAt)};
 }catch{return {status:'UNSUPPORTED_FORMAT' as const};}
}
