import type {LeadSummary,LeadDetail,LeadCreate,LeadPage,LeadStatus,LeadHistoryPage,LeadHistoryState,LeadHistoryEntry,LeadProductOptions,LeadEdit,LeadBranchOptions,LeadAssignment,LeadFollowup,LeadStatusChange,LeadEmployeeOptions,OperationResult} from '@beaha/contracts';
import {record,string,array,boolean,params,segment,read,write,bad} from '../identity/admin-api.ts';
const states=['NEW','IN_PROGRESS','FOLLOW_UP_SCHEDULED','CONVERTED','LOST'] as const;
export const leadStatusLabel:Record<LeadStatus,string>={NEW:'New',IN_PROGRESS:'In Progress',FOLLOW_UP_SCHEDULED:'Follow-up Scheduled',CONVERTED:'Converted',LOST:'Lost'};
export function leadStatusChoices(canSchedule:boolean):LeadStatus[]{return states.filter(s=>canSchedule||s!=='FOLLOW_UP_SCHEDULED');}
function uuid(v:unknown){const s=string(v);return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)?s.toLowerCase():bad();}
function version(v:unknown){const s=string(v);return /^[1-9][0-9]{0,18}$/.test(s)&&BigInt(s)<=9223372036854775807n?s:bad();}
function label(v:unknown,max=240){const s=string(v);return s.trim()&&[...s].length<=max&&!/[\u0000-\u001f\u007f]/u.test(s)?s:bad();}
function optional(v:unknown,max:number){if(v===null)return null;const s=string(v);return [...s].length<=max?s:bad();}
function mobile(v:unknown){const s=string(v);return /^\+91[6-9][0-9]{9}$/.test(s)?s:bad();}
function day(v:unknown){const s=string(v),d=new Date(s+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&!s.startsWith('0000-')&&Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:bad();}
function instant(v:unknown){const s=string(v);return Number.isFinite(Date.parse(s))?s:bad();}
function status(v:unknown):LeadStatus{return states.some(k=>k===v)?v as LeadStatus:bad();}
function cursor(v:unknown){if(v===null)return null;const s=string(v);return s.length<=4096&&/^[A-Za-z0-9_-]+$/.test(s)?s:bad();}
function summary(v:unknown,actions:readonly string[]):LeadSummary{
 const x=record(v),s=status(x.status),mobileDisplay=string(x.mobileDisplay),allowedActions=array(x.allowedActions,string);
 if(!/^\+91 •{6}[0-9]{4}$/.test(mobileDisplay)||new Set(allowedActions).size!==allowedActions.length||!allowedActions.includes('leads.view')||allowedActions.some(k=>!actions.includes(k)||!['leads.view','leads.history','leads.assign','leads.followup','leads.status','leads.edit'].includes(k))||(x.followupAt!==undefined)!==(s==='FOLLOW_UP_SCHEDULED'))return bad();
 return {id:uuid(x.id),branchId:uuid(x.branchId),branchName:label(x.branchName),name:label(x.name,120),mobileDisplay,interestLabel:label(x.interestLabel),inquiryDate:day(x.inquiryDate),expectedTimeline:label(x.expectedTimeline,120),status:s,version:version(x.version),allowedActions,...(x.assignedName!==undefined?{assignedName:label(x.assignedName,120)}:{}),...(x.followupAt!==undefined?{followupAt:instant(x.followupAt)}:{})};
}
export type LeadFilters={branchIds?:string;search?:string;status?:LeadStatus;from?:string;to?:string;employeeId?:string;followupFrom?:string;followupTo?:string;cursor?:string;includeSummary?:'true';bucket?:'open'|'overdue'|'today'|'upcoming'|'scheduled';sort?:'followup'};
export function parseLeadDirectoryCounts(v:unknown):NonNullable<LeadPage['summary']>{
 const x=record(v);function count(k:string){const n=x[k];if(typeof n!=='number'||!Number.isSafeInteger(n)||n<0)return bad();return n;}
 const result={total:count('total'),open:count('open'),overdue:count('overdue'),today:count('today'),upcoming:count('upcoming'),converted:count('converted'),lost:count('lost')};
 if(result.open+result.converted+result.lost!==result.total||result.overdue+result.today+result.upcoming>result.open)return bad();
 return result;
}
export function parseLeadPage(v:unknown,actions:readonly string[],branchId?:string):LeadPage{const x=record(v),items=array(x.items,v=>summary(v,actions));if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length||branchId&&items.some(i=>!branchId.split(',').includes(i.branchId)))return bad();return {items,nextCursor:cursor(x.nextCursor),...(Object.hasOwn(x,'summary')?{summary:parseLeadDirectoryCounts(x.summary)}:{})};}
export function parseLeadDetail(v:unknown,id:string,actions:readonly string[]):LeadDetail{
 const x=record(v),r=summary(v,actions),m=mobile(x.mobile),interestText=optional(x.interestText,240),sku=x.interestSkuId===undefined?undefined:uuid(x.interestSkuId);
 if(r.id!==id||!r.mobileDisplay.endsWith(m.slice(-4))||Boolean(sku)===Boolean(interestText)||interestText!==null&&interestText!==r.interestLabel||x.customerId!==undefined&&!actions.includes('customers.lookup'))return bad();
 if((x.assigneeActive!==undefined)!==(r.assignedName!==undefined))return bad();
 return {...r,...(x.assigneeActive!==undefined?{assigneeActive:boolean(x.assigneeActive)}:{}),mobile:m,alternateMobile:x.alternateMobile===null?null:mobile(x.alternateMobile),notes:optional(x.notes,2000),interestText,...(sku?{interestSkuId:sku}:{}),...(x.customerId!==undefined?{customerId:uuid(x.customerId)}:{})};
}
function confirmation(v:unknown):OperationResult{const x=record(v);if(x.state!=='CONFIRMED')return bad();return {state:'CONFIRMED',resultRef:uuid(x.resultRef),resultVersion:version(x.resultVersion)};}
function changed(v:unknown,id:string,expectedVersion:string):OperationResult{const r=confirmation(v);if(r.resultRef!==id||BigInt(r.resultVersion)!==BigInt(expectedVersion)+1n)return bad();return r;}
function historyState(v:unknown):LeadHistoryState{const x=record(v),s=status(x.status),assignedEmployeeId=x.assignedEmployeeId===null?null:uuid(x.assignedEmployeeId),assignedName=x.assignedName===null?null:label(x.assignedName,120),followupAt=x.followupAt===null?null:instant(x.followupAt);if(Boolean(assignedEmployeeId)!==Boolean(assignedName)||s==='FOLLOW_UP_SCHEDULED'&&!followupAt)return bad();return {status:s,assignedEmployeeId,assignedName,followupAt};}
export function parseLeadHistory(v:unknown):LeadHistoryPage{const x=record(v),items=array(x.items,(v):LeadHistoryEntry=>{const h=record(v),action=h.action;if(action!=='CREATE'&&action!=='EDIT'&&action!=='ASSIGN'&&action!=='FOLLOWUP'&&action!=='STATUS')return bad();const priorState=h.priorState===null?null:historyState(h.priorState),newState=historyState(h.newState),rev=version(h.version);if(action==='CREATE'&&(rev!=='1'||priorState!==null||newState.status!=='NEW')||action!=='CREATE'&&priorState===null)return bad();return {action,at:instant(h.at),version:rev,priorState,newState};});if(items.length>50||items.some((h,i)=>i>0&&BigInt(h.version)>=BigInt(items[i-1]!.version)))return bad();return {items,nextCursor:cursor(x.nextCursor)};}
export const leadApi={
 async list(filters:LeadFilters,actions:readonly string[]){return parseLeadPage(await read('/leads'+params(filters)),actions,filters.branchIds);},
 async detail(id:string,actions:readonly string[]){return parseLeadDetail(await read('/leads/'+segment(id)),id,actions);},
 async products(branchId:string,search:string,action:'leads.create'|'leads.edit'='leads.create'):Promise<LeadProductOptions>{const x=record(await read('/leads/options/products'+params({branchId,search,action}))),items=array(x.items,v=>{const p=record(v);return {id:uuid(p.id),label:label(p.label)};});if(items.length>50||new Set(items.map(p=>p.id)).size!==items.length)return bad();return {items};},
 async create(input:LeadCreate,csrf:string){const r=confirmation(await write('/leads','POST',input,csrf));if(r.resultVersion!=='1')return bad();return r;},
 async edit(id:string,input:LeadEdit,csrf:string){return changed(await write('/leads/'+segment(id),'PATCH',input,csrf),id,input.expectedVersion);},
 async branches(search:string):Promise<LeadBranchOptions>{const x=record(await read('/leads/options/branches'+params({search}))),items=array(x.items,v=>{const r=record(v);return {id:uuid(r.id),name:label(r.name),active:boolean(r.active)};});if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length)return bad();return {items};},
 async assignees(branchId:string|undefined,search:string):Promise<LeadEmployeeOptions>{const x=record(await read('/leads/options/assignees'+params({branchId,search}))),items=array(x.items,v=>{const r=record(v);return {id:uuid(r.id),name:label(r.name,120)};});if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length)return bad();return {items};},
 async operation(key:string,action:string){const r=confirmation(await read('/leads/operations/'+segment(key)+params({action})));if(action==='leads.create'&&r.resultVersion!=='1')return bad();return r;},
 async employees(branchId:string,search:string):Promise<LeadEmployeeOptions>{const x=record(await read('/leads/options/employees'+params({branchId,search}))),items=array(x.items,v=>{const r=record(v);return {id:uuid(r.id),name:label(r.name,120)};});if(items.length>50||new Set(items.map(i=>i.id)).size!==items.length)return bad();return {items};},
 async assign(id:string,input:LeadAssignment,csrf:string){return changed(await write('/leads/'+segment(id)+'/assign','POST',input,csrf),id,input.expectedVersion);},
 async followup(id:string,input:LeadFollowup,csrf:string){return changed(await write('/leads/'+segment(id)+'/follow-up','POST',input,csrf),id,input.expectedVersion);},
 async status(id:string,input:LeadStatusChange,csrf:string){return changed(await write('/leads/'+segment(id)+'/status','POST',input,csrf),id,input.expectedVersion);},
 async recover(id:string,key:string,action:string,expectedVersion:string){return changed(await read('/leads/operations/'+segment(key)+params({action})),id,expectedVersion);},
 async history(id:string,cursorValue?:string){return parseLeadHistory(await read('/leads/'+segment(id)+'/history'+params({cursor:cursorValue})));}
};
