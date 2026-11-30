import type {JournalAccount,JournalAccountCreate,JournalAccountEdit,JournalAccountOption,JournalAccountOptions,JournalAccountPage,JournalBranchOptions,JournalCreate,JournalDetail,JournalEdit,JournalPost,JournalHistoryPage,JournalPage,JournalSummary,JournalLine,OperationResult} from '@beaha/contracts';
import {RequestFault} from '../../shared/api.ts';
import {array,bad,boolean,params,read,record,segment,string,write} from '../identity/admin-api.ts';
const MAX=9223372036854775807n;
function accessChanged():never{throw new RequestFault(409,{code:'WORKSPACE_ACCESS_CHANGED',message:'Your journal access changed. Refresh your permissions.'});}
function uuid(v:unknown){const s=string(v);return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)?s.toLowerCase():bad();}
function label(v:unknown,max:number){const s=string(v);return s.trim()&&[...s].length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u.test(s)?s:bad();}
function int(v:unknown,positive=false,signed=false){const s=string(v);return (signed?/^(0|-?[1-9][0-9]{0,18})$/:positive?/^[1-9][0-9]{0,18}$/:/^(0|[1-9][0-9]{0,18})$/).test(s)&&BigInt(s)<=MAX&&BigInt(s)>=-MAX?s:bad();}
function date(v:unknown){const s=string(v),d=new Date(s+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!s.startsWith('0000-')&&Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:bad();}
function cursor(v:unknown){if(v===null)return null;const s=string(v);return s.length<=4096&&/^[A-Za-z0-9_-]+$/.test(s)?s:bad();}
function allowed(v:unknown,actions:readonly string[],view:string,keys:readonly string[]){const a=array(v,string);if(!a.includes(view)||new Set(a).size!==a.length||a.some(k=>!keys.includes(k)))return bad();if(a.some(k=>!actions.includes(k)))return accessChanged();return a;}
function option(v:unknown):JournalAccountOption{const r=record(v);return {id:uuid(r.id),code:label(r.code,40),name:label(r.name,120)};}
export function parseAccount(v:unknown,actions:readonly string[]):JournalAccount{const r=record(v);return {...option(r),active:boolean(r.active),version:int(r.version,true),allowedActions:allowed(r.allowedActions,actions,'journals.accounts.view',['journals.accounts.view','journals.accounts.edit','journals.accounts.change_status'])};}
function page<T extends {id:string}>(v:unknown,parse:(v:unknown)=>T){const r=record(v),items=array(r.items,parse);if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length)return bad();return {items,nextCursor:cursor(r.nextCursor)};}
export function parseJournal(v:unknown,actions:readonly string[]):JournalSummary{
 const r=record(v),state=r.state;if(state!=='DRAFT'&&state!=='POSTED')return bad();
 const debitMinor=int(r.debitMinor),creditMinor=int(r.creditMinor),differenceMinor=int(r.differenceMinor,false,true);
 const a=allowed(r.allowedActions,actions,'journals.view',['journals.view','journals.edit','journals.post','journals.correct','journals.history']);
 if(BigInt(debitMinor)-BigInt(creditMinor)!==BigInt(differenceMinor)||state==='DRAFT'&&(r.numberDisplay!==undefined||a.includes('journals.correct'))||state==='POSTED'&&((a.includes('journals.edit')||a.includes('journals.post'))||!/^JV-[1-9][0-9]{0,18}$/.test(string(r.numberDisplay))||debitMinor==='0'||differenceMinor!=='0'))return bad();
 return {id:uuid(r.id),branchId:uuid(r.branchId),branchName:label(r.branchName,500),referenceDate:date(r.referenceDate),state,...(state==='POSTED'?{numberDisplay:string(r.numberDisplay)}:{}),debitMinor,creditMinor,differenceMinor,version:int(r.version,true),allowedActions:a};
}
export function parseJournalDetail(v:unknown,id:string,actions:readonly string[]):JournalDetail{
 const r=record(v),s=parseJournal(r,actions);if(s.id!==id)return bad();
 const lines=array(r.lines,(v):JournalLine=>{const l=record(v),debitMinor=int(l.debitMinor),creditMinor=int(l.creditMinor),ordinal=l.ordinal;if(typeof ordinal!=='number'||!Number.isSafeInteger(ordinal)||ordinal<1||ordinal>100||(debitMinor==='0')===(creditMinor==='0'))return bad();return {ordinal,accountId:uuid(l.accountId),code:label(l.code,40),name:label(l.name,120),active:boolean(l.active),debitMinor,creditMinor,tag:l.tag===null?null:label(l.tag,120)};});
 if(!lines.length||lines.length>100||lines.some((l,i)=>l.ordinal!==i+1)||lines.reduce((n,l)=>n+BigInt(l.debitMinor),0n)!==BigInt(s.debitMinor)||lines.reduce((n,l)=>n+BigInt(l.creditMinor),0n)!==BigInt(s.creditMinor))return bad();
 let correctionSource:JournalDetail['correctionSource'];
 if(r.correctionSource!==undefined){const q=record(r.correctionSource),source=uuid(q.id),numberDisplay=string(q.numberDisplay);if(source===id||!/^JV-[1-9][0-9]{0,18}$/.test(numberDisplay)||Object.keys(q).some(k=>!['id','numberDisplay'].includes(k)))return bad();if(!actions.includes('journals.correct')&&s.allowedActions.some(k=>k==='journals.edit'||k==='journals.post'))return bad();correctionSource={id:source,numberDisplay};}
 return {...s,narration:label(r.narration,1000),lines,...(correctionSource?{correctionSource}:{})};
}
export function amountMinor(v:string):string|null{
 const s=v.trim();if(!s)return '0';if(!/^(?:0|[1-9][0-9]{0,16})(?:\.[0-9]{1,2})?$/.test(s))return null;
 const [whole,fraction='']=s.split('.');const n=BigInt(whole!)*100n+BigInt(fraction.padEnd(2,'0'));return n<=MAX?n.toString():null;
}
export function amountText(v:string){const n=BigInt(v),a=n<0n?-n:n;return (n<0n?'-':'')+(a/100n).toString()+'.'+(a%100n).toString().padStart(2,'0');}
export function draftAmounts(lines:readonly {debit:string;credit:string}[]){
 let debit=0n,credit=0n;for(const l of lines){const d=amountMinor(l.debit),c=amountMinor(l.credit);if(d===null||c===null||(d==='0')===(c==='0'))return null;debit+=BigInt(d);credit+=BigInt(c);}
 if(!lines.length||lines.length>100||debit>MAX||credit>MAX)return null;return {debitMinor:String(debit),creditMinor:String(credit),differenceMinor:String(debit-credit)};
}
function confirmed(v:unknown,target?:{id:string;version:string}):OperationResult{const r=record(v);if(r.state!=='CONFIRMED')return bad();const resultRef=uuid(r.resultRef),resultVersion=int(r.resultVersion,true);if(target?(resultRef!==target.id||BigInt(resultVersion)!==BigInt(target.version)+1n):resultVersion!=='1')return bad();return {state:'CONFIRMED',resultRef,resultVersion};}
export function parseJournalHistory(v:unknown):JournalHistoryPage{
 const r=record(v),items=array(r.items,(q):JournalHistoryPage['items'][number]=>{const x=record(q),action=x.action;if(action!=='journals.create'&&action!=='journals.edit'&&action!=='journals.post')return bad();const at=string(x.at);if(!Number.isFinite(Date.parse(at)))return bad();return {action,at,version:int(x.version,true),actorDisplay:label(x.actorDisplay,120)};});
 if(items.length>50||items.some((x,i)=>i>0&&BigInt(items[i-1]!.version)<=BigInt(x.version)))return bad();
 return {items,nextCursor:cursor(r.nextCursor)};
}
export type JournalFilters={search?:string;branchIds?:string;from?:string;to?:string;state?:'DRAFT'|'POSTED'};
export const journalApi={
 async accounts(search:string,active:boolean|undefined,next:string|undefined,actions:readonly string[]):Promise<JournalAccountPage>{if(!actions.includes('journals.accounts.view'))return accessChanged();return page(await read('/journals/accounts'+params({search,active,cursor:next})),v=>parseAccount(v,actions));},
 async account(id:string,actions:readonly string[]){const r=parseAccount(await read('/journals/accounts/'+segment(id)),actions);return r.id===id?r:bad();},
 async accountOptions(branchId:string,action:'journals.create'|'journals.edit',search:string):Promise<JournalAccountOptions>{const r=record(await read('/journals/options/accounts'+params({branchId,action,search}))),items=array(r.items,option);if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length)return bad();return {items};},
 async branches(search:string,action:'journals.view'|'journals.create'):Promise<JournalBranchOptions>{const r=record(await read('/journals/options/branches'+params({search,action}))),items=array(r.items,v=>{const x=record(v);return {id:uuid(x.id),name:label(x.name,500),active:boolean(x.active)};});if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length||action==='journals.create'&&items.some(i=>!i.active))return bad();return {items};},
 async list(filters:JournalFilters,next:string|undefined,actions:readonly string[]):Promise<JournalPage>{if(!actions.includes('journals.view'))return accessChanged();return page(await read('/journals'+params({...filters,cursor:next})),v=>parseJournal(v,actions));},
 async detail(id:string,actions:readonly string[]){return parseJournalDetail(await read('/journals/'+segment(id)),id,actions);},
 async createAccount(body:JournalAccountCreate,csrf:string){return confirmed(await write('/journals/accounts','POST',body,csrf));},
 async editAccount(id:string,body:JournalAccountEdit,csrf:string){return confirmed(await write('/journals/accounts/'+segment(id),'PATCH',body,csrf),{id,version:body.expectedVersion});},
 async create(body:JournalCreate,csrf:string){return confirmed(await write('/journals','POST',body,csrf));},
 async edit(id:string,body:JournalEdit,csrf:string){return confirmed(await write('/journals/'+segment(id),'PATCH',body,csrf),{id,version:body.expectedVersion});},
 async history(id:string,next:string|undefined){return parseJournalHistory(await read('/journals/'+segment(id)+'/history'+params({cursor:next})));},
 async post(id:string,body:JournalPost,csrf:string){return confirmed(await write('/journals/'+segment(id)+'/post','POST',body,csrf),{id,version:body.expectedVersion});},
 async operation(key:string,action:string,target?:{id:string;version:string}){if(!['journals.accounts.create','journals.accounts.edit','journals.accounts.change_status','journals.create','journals.edit','journals.post'].includes(action))return bad();return confirmed(await read('/journals/operations/'+segment(key)+params({action})),target);}
};
