import type {AttendanceBranchOption,AttendanceBranchPage,AttendanceSettings,AttendanceSettingsInput,AttendanceRosterItem,AttendanceRosterPage,AttendanceRosterInput,AttendanceOperationResult} from '@beaha/contracts';
import {record,string,boolean,array,page,params,segment,read,write,bad} from '../identity/admin-api.ts';
export const ATT={settingsView:'attendance.settings.view',settingsManage:'attendance.settings.manage',rosterView:'attendance.roster.view',rosterManage:'attendance.roster.manage'} as const;
type Purpose='settings'|'roster';
type Query=Record<string,string|number|boolean|undefined|null>;
function ref(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function revision(v:unknown,zero=true){const s=string(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n||(!zero&&s==='0'))return bad();return s;}
function date(v:unknown){const s=string(v);if(!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(s)||s.startsWith('0000')||!Number.isFinite(Date.parse(s))||new Date(s).toISOString().slice(0,10)!==s)return bad();return s;}
function time(v:unknown){if(v===null)return null;const s=string(v);if(!/^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::[0-5][0-9])?$/.test(s))return bad();return s;}
function decimal(v:unknown,min:number,max:number,scale:number){if(v===null)return null;if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max||Number(v.toFixed(scale))!==v)return bad();return v;}
function option(v:unknown):AttendanceBranchOption{const x=record(v);return {id:ref(x.id),name:string(x.name)};}
function bounded<T extends {id:string}>(items:T[]){if(items.length>50||new Set(items.map(x=>x.id)).size!==items.length)return bad();return items;}
function settings(v:unknown):AttendanceSettings{
 const x=record(v),r={branchId:ref(x.branchId),branchName:string(x.branchName),geofenceEnabled:boolean(x.geofenceEnabled),latitude:decimal(x.latitude,-90,90,6),longitude:decimal(x.longitude,-180,180,6),radiusM:decimal(x.radiusM,0.01,9999999.99,2),workStart:time(x.workStart),version:revision(x.version),allowedActions:array(x.allowedActions,string)};
 if(r.geofenceEnabled&&(r.latitude===null||r.longitude===null||r.radiusM===null))return bad();
 if(r.version==='0'&&(r.geofenceEnabled||r.latitude!==null||r.longitude!==null||r.radiusM!==null||r.workStart!==null))return bad();return r;
}
function item(v:unknown):AttendanceRosterItem{
 const x=record(v),automatic=x.automatic===undefined?false:boolean(x.automatic),r={id:ref(x.id),name:string(x.name),scheduled:x.scheduled===null?null:boolean(x.scheduled),startTime:time(x.startTime),version:revision(x.version),...(automatic?{automatic:true}:{})};
 if((automatic?(r.version!=='0'||r.scheduled===null):((r.version==='0')!==(r.scheduled===null)))||(r.scheduled===true)!==(r.startTime!==null))return bad();return r;
}
function roster(v:unknown):AttendanceRosterPage{
 const x=record(v),p=page(v,item);return {branchId:ref(x.branchId),branchName:string(x.branchName),businessDate:date(x.businessDate),today:date(x.today),workStart:time(x.workStart),allowedActions:array(x.allowedActions,string),items:bounded(p.items),nextCursor:p.nextCursor};
}
function receipt(v:unknown,branchId:string,resultRef:string,resultDate:string|null):AttendanceOperationResult{
 const x=record(v);if(x.state!=='CONFIRMED')return bad();const r={state:'CONFIRMED' as const,resultRef:ref(x.resultRef),resultVersion:revision(x.resultVersion,false),branchId:ref(x.branchId),resultDate:x.resultDate===null?null:date(x.resultDate)};
 if(r.branchId!==branchId||r.resultRef!==resultRef||r.resultDate!==resultDate)return bad();return r;
}
export const attendanceApi={
 async branches(purpose:Purpose,q:Query):Promise<AttendanceBranchPage>{const p=page(await read('/attendance/branches'+params({...q,purpose})),option);return {...p,items:bounded(p.items)};},
 async settings(branchId:string){const result=settings(await read('/attendance/settings/'+segment(branchId)));if(result.branchId!==branchId)return bad();return result;},
 async saveSettings(branchId:string,body:AttendanceSettingsInput,csrf:string){return receipt(await write('/attendance/settings/'+segment(branchId),'PUT',body,csrf),branchId,branchId,null);},
 async roster(branchId:string,businessDate:string,q:Query){const result=roster(await read('/attendance/roster'+params({...q,branchId,businessDate})));if(result.branchId!==branchId||result.businessDate!==businessDate)return bad();return result;},
 async saveRoster(branchId:string,body:AttendanceRosterInput,csrf:string){return receipt(await write('/attendance/roster'+params({branchId}),'PUT',body,csrf),branchId,body.employeeId,body.businessDate);},
 async operation(key:string,action:string,branchId:string,resultRef:string,resultDate:string|null){return receipt(await read('/attendance/operations/'+segment(key)+params({action})),branchId,resultRef,resultDate);}
};
