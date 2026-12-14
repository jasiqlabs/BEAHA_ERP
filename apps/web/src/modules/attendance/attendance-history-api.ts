import type {AttendanceHistoryRow,AttendanceOwnHistoryPage,AttendanceRecordsPage,AttendanceReportBranch,AttendanceReportBranchPage} from '@beaha/contracts';
import {record,string,boolean,array,page,number,bad,read,params,segment} from '../identity/admin-api.ts';
import {RequestFault} from '../../shared/api.ts';
import {businessDate,serverInstant,selfieRef,SELFIE_MAX,instantOnBusinessDate} from './attendance-mark-api.ts';
export const HISTORY='attendance.own.history',RECORDS='attendance.records.view',PHOTO='attendance.records.selfie_view';
export type Status=AttendanceHistoryRow['status'];
function row(v:unknown,own:boolean,today:string):AttendanceHistoryRow{
 const x=record(v),status=x.status;
 if(status!=='PRESENT'&&status!=='ABSENT'&&status!=='NOT_MARKED'&&status!=='UNKNOWN')return bad();
 const date=businessDate(x.businessDate),scheduled=x.scheduled===null?null:boolean(x.scheduled),markedAt=x.markedAt===null?null:serverInstant(x.markedAt),markId=x.markId===null?null:selfieRef(x.markId),photoAvailable=boolean(x.photoAvailable);
 if((status==='PRESENT')!==(markedAt!==null)||date>today)return bad();
 if(status==='ABSENT'&&(scheduled!==true||date>=today)||status==='NOT_MARKED'&&(scheduled!==true||date!==today)||status==='UNKNOWN'&&scheduled===true)return bad();
 if(own&&(markId!==null||photoAvailable)||!own&&((status==='PRESENT')!==(markId!==null)||photoAvailable&&!markId))return bad();
 const geo=x.geofenceResult;if(geo!==null&&geo!=='NOT_REQUIRED'&&geo!=='WITHIN_RADIUS')return bad();
 if((status==='PRESENT')!==(geo!==null))return bad();
 const clockedOutAt=x.clockedOutAt==null?null:serverInstant(x.clockedOutAt),outGeo=x.clockOutGeofenceResult??null,outPhoto=x.clockOutPhotoAvailable===undefined?false:boolean(x.clockOutPhotoAvailable);
 if(markedAt&&!instantOnBusinessDate(markedAt,date)||clockedOutAt&&(!markedAt||!instantOnBusinessDate(clockedOutAt,date)||Date.parse(clockedOutAt)<Date.parse(markedAt))||(clockedOutAt!==null)!==(outGeo!==null)||outGeo!==null&&outGeo!=='NOT_REQUIRED'&&outGeo!=='WITHIN_RADIUS'||outPhoto&&(own||!markId||!clockedOutAt))return bad();
 return {markId,employeeName:string(x.employeeName),branchName:x.branchName===null?null:string(x.branchName),businessDate:date,status,scheduled,workStart:x.workStart===null?null:string(x.workStart),markedAt,geofenceResult:geo,photoAvailable,clockedOutAt,clockOutGeofenceResult:outGeo,clockOutPhotoAvailable:outPhoto};
}
function ownPage(v:unknown):AttendanceOwnHistoryPage{
 const x=record(v),today=businessDate(x.today),p=page(v,x=>row(x,true,today)),employeeName=string(x.employeeName);
 if(p.items.length>50||new Set(p.items.map(x=>x.businessDate)).size!==p.items.length||p.items.some(x=>x.employeeName!==employeeName))return bad();
 return {...p,today,employeeName};
}
function recordsPage(v:unknown):AttendanceRecordsPage{
 const x=record(v),today=businessDate(x.today),p=page(v,x=>row(x,false,today)),c=record(x.counts),counts={present:number(c.present),absent:number(c.absent),notMarked:number(c.notMarked),unknown:number(c.unknown)};
 if(p.items.length>50||p.items.some(x=>x.branchName===null))return bad();return {...p,today,counts};
}
function branch(v:unknown):AttendanceReportBranch{const x=record(v);return {id:selfieRef(x.id),name:string(x.name),active:boolean(x.active)};}
export type HistoryQuery={from:string;to:string;cursor?:string|null;limit?:number};
export type RecordsQuery=HistoryQuery&{branchIds?:string;status?:Status;employeeId?:string};
export const attendanceHistoryApi={
 async own(q:HistoryQuery){return ownPage(await read('/attendance/me/history'+params(q)));},
 async records(q:RecordsQuery){return recordsPage(await read('/attendance/records'+params(q)));},
 async branches(q:{search?:string;cursor?:string|null;limit?:number}):Promise<AttendanceReportBranchPage>{const p=page(await read('/attendance/records/branches'+params(q)),branch);if(p.items.length>50||new Set(p.items.map(x=>x.id)).size!==p.items.length)return bad();return p;},
 async selfie(markId:string,signal:AbortSignal,clockOut=false){
  let response:Response;try{response=await fetch('/api/v1/attendance/records/'+segment(markId)+(clockOut?'/clock-out-selfie':'/selfie'),{credentials:'same-origin',cache:'no-store',redirect:'error',headers:{Accept:'image/jpeg,image/png'},signal});}catch{throw new RequestFault(0,{code:'NETWORK',message:'The private image could not be loaded. Try again.'});}
  if(!response.ok)throw new RequestFault(response.status,{code:'SELFIE_UNAVAILABLE',message:'The requested image is unavailable.'});
  const type=response.headers.get('Content-Type');if(type!=='image/jpeg'&&type!=='image/png')return bad();
  const length=Number(response.headers.get('Content-Length'));if(!Number.isSafeInteger(length)||length<=0||length>SELFIE_MAX||!response.body)return bad();
  const reader=response.body.getReader(),chunks:ArrayBuffer[]=[];let n=0;
  try{for(;;){const part=await reader.read();if(part.done)break;n+=part.value.byteLength;if(n>SELFIE_MAX||n>length){await reader.cancel();return bad();}chunks.push(Uint8Array.from(part.value).buffer);}}finally{reader.releaseLock();}
  if(n!==length)return bad();return new Blob(chunks,{type});
 }
};
