import {operationDiagnostic} from '../../platform/request-observability.ts';
import type {Knex} from 'knex';
import {AttendancePrivateImages} from './attendance-private-image.ts';
/** One bounded app-local sweep; no provider I/O or file operations inside the DB transaction. */
export class AttendanceStageCleanup{
 private timer:ReturnType<typeof setInterval>|undefined;
 private running:Promise<void>|undefined;
 private readonly db:Knex;
 private readonly images:AttendancePrivateImages;
 constructor(db:Knex,images:AttendancePrivateImages){this.db=db;this.images=images;}
 onModuleInit(){this.timer=setInterval(()=>this.trigger(),15*60*1000);this.timer.unref();}
 async onModuleDestroy(){if(this.timer)clearInterval(this.timer);await this.running;}
 private trigger(){if(this.running)return;this.running=this.sweep().catch(()=>{operationDiagnostic('error','ATTENDANCE_STAGE_CLEANUP_UNAVAILABLE');}).finally(()=>{this.running=undefined;});}
 async sweep(){
  // Disabled/unconfigured storage must not generate recurring work or delete evidence.
  try{await this.images.ready();}catch{return;}
  const rows=await this.db.transaction(async tx=>{
   const due=await tx('attendance_file').whereNull('bound_at').whereNull('deleted_at').where('expires_at','<=',tx.raw("clock_timestamp() - interval '5 minutes'")).orderBy('expires_at').orderBy('id').limit(100).forUpdate().skipLocked().select('id','storage_ref','delete_claimed_at') as {id:string;storage_ref:string;delete_claimed_at:Date|null}[];
   const ids=due.filter(x=>!x.delete_claimed_at).map(x=>x.id);
   if(ids.length)await tx('attendance_file').whereIn('id',ids).whereNull('bound_at').whereNull('delete_claimed_at').update({delete_claimed_at:tx.raw('clock_timestamp()')});
   return due;
  });
  let failed=false;
  for(const row of rows){
   try{await this.images.remove(row.storage_ref);await this.db('attendance_file').where({id:row.id}).whereNull('bound_at').whereNotNull('delete_claimed_at').whereNull('deleted_at').update({deleted_at:this.db.raw('clock_timestamp()')});}
   catch{if(!failed){failed=true;operationDiagnostic('error','ATTENDANCE_STAGE_DELETE_RETRY');}}
  }
 }
}
