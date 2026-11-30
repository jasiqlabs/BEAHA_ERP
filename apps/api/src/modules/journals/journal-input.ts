import {id,invalid} from '../identity/public.ts';

const MAX=9223372036854775807n;
function fields(raw:unknown,required:readonly string[],optional:readonly string[]=[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw))||required.some(k=>!Object.hasOwn(raw,k))||Object.keys(raw).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('request','Review the journal details.');
 return raw as Record<string,unknown>;
}
function label(v:unknown,field:string,max:number,multi=false){
 if(typeof v!=='string'||(multi?/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u:/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u).test(v))throw invalid(field,'Enter valid '+field+'.');
 const s=v.trim();if(!s||[...s].length>max)throw invalid(field,'Enter '+field+' of 1 to '+max+' characters.');return s;
}
export function journalVersion(v:unknown){
 if(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>MAX)throw invalid('expectedVersion','Refresh the record before trying again.');return v;
}
export function journalDate(v:unknown){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid('referenceDate','Choose a valid reference date.');
 const d=new Date(v+'T00:00:00.000Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid('referenceDate','Choose a valid reference date.');return v;
}
function minor(v:unknown,field:string){
 if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(v)||BigInt(v)>MAX)throw invalid(field,'Enter a valid non-negative amount in paise.');return v;
}
export type JournalLineInput={accountId:string;debitMinor:string;creditMinor:string;tag:string|null};
export function journalTotals(lines:readonly Pick<JournalLineInput,'debitMinor'|'creditMinor'>[]){
 let debit=0n,credit=0n;
 for(const l of lines){const d=BigInt(minor(l.debitMinor,'debitMinor')),c=BigInt(minor(l.creditMinor,'creditMinor'));if((d>0n)===(c>0n))throw invalid('lines','Enter a positive amount on one side only.');debit+=d;credit+=c;}
 if(debit>MAX||credit>MAX)throw invalid('lines','Total exceeds the supported amount.');
 return {debitMinor:debit.toString(),creditMinor:credit.toString(),differenceMinor:(debit-credit).toString(),balanced:debit>0n&&debit===credit};
}
export function journalLines(v:unknown):JournalLineInput[]{
 if(!Array.isArray(v)||v.length<1||v.length>100)throw invalid('lines','Enter between 1 and 100 journal lines.');
 const lines=v.map(raw=>{const x=fields(raw,['accountId','debitMinor','creditMinor'],['tag']);return {accountId:id(x.accountId,'accountId'),debitMinor:minor(x.debitMinor,'debitMinor'),creditMinor:minor(x.creditMinor,'creditMinor'),tag:x.tag===undefined||x.tag===null||x.tag===''?null:label(x.tag,'tag',120)};});journalTotals(lines);return lines;
}
export function accountCreate(raw:unknown){const x=fields(raw,['code','name','requestKey']);return {code:label(x.code,'code',40),name:label(x.name,'name',120),requestKey:id(x.requestKey,'requestKey')};}
export function accountEdit(raw:unknown){
 const x=fields(raw,['expectedVersion','requestKey'],['code','name','active']);if(!['code','name','active'].some(k=>Object.hasOwn(x,k)))throw invalid('request','Enter at least one change.');
 if(Object.hasOwn(x,'active')&&typeof x.active!=='boolean')throw invalid('active','Choose a valid account status.');
 return {...(Object.hasOwn(x,'code')?{code:label(x.code,'code',40)}:{}),...(Object.hasOwn(x,'name')?{name:label(x.name,'name',120)}:{}),...(Object.hasOwn(x,'active')?{active:x.active as boolean}:{}),expectedVersion:journalVersion(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};
}
/** A status command must represent an actual transition, not an audit-only update. */
export function validateAccountStatusChange(current:boolean,requested:boolean|undefined){
 if(requested!==undefined&&requested===current)throw invalid('active','This account already has the selected status. Refresh the account before making another change.');
}
export function journalCreate(raw:unknown){
 const x=fields(raw,['branchId','referenceDate','narration','lines','requestKey'],['correctionOf']);return {branchId:id(x.branchId,'branchId'),referenceDate:journalDate(x.referenceDate),narration:label(x.narration,'narration',1000,true),lines:journalLines(x.lines),correctionOf:x.correctionOf==null?null:id(x.correctionOf,'correctionOf'),requestKey:id(x.requestKey,'requestKey')};
}
export function journalEdit(raw:unknown){
 const x=fields(raw,['expectedVersion','requestKey'],['referenceDate','narration','lines']);if(!['referenceDate','narration','lines'].some(k=>Object.hasOwn(x,k)))throw invalid('request','Enter at least one change.');
 return {...(Object.hasOwn(x,'referenceDate')?{referenceDate:journalDate(x.referenceDate)}:{}),...(Object.hasOwn(x,'narration')?{narration:label(x.narration,'narration',1000,true)}:{}),...(Object.hasOwn(x,'lines')?{lines:journalLines(x.lines)}:{}),expectedVersion:journalVersion(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};
}

export function journalPost(raw:unknown){const x=fields(raw,['expectedVersion','requestKey']);return {expectedVersion:journalVersion(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};}
export function postingTotals(lines:readonly Pick<JournalLineInput,'debitMinor'|'creditMinor'>[]){
 const totals=journalTotals(lines);
 if(lines.length<2||lines.length>100||!totals.balanced)throw invalid('lines','Debits and credits must balance before posting.');
 return totals;
}
