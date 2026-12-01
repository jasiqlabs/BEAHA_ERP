import {operationDiagnostic} from '../../platform/request-observability.ts';
import type {Knex} from 'knex';
import type {PrivateImageStore} from '../../platform/private-image.ts';
/** Only expired, never-bound stages; committed images are retained. */
export class InventoryPhotoCleanup{
 private timer:ReturnType<typeof setInterval>|undefined;
 private running:Promise<void>|undefined;
 private readonly db:Knex;
 private readonly images:PrivateImageStore;
 constructor(db:Knex,images:PrivateImageStore){this.db=db;this.images=images;}
 onModuleInit(){this.timer=setInterval(()=>{if(this.running)return;this.running=this.sweep().catch(()=>{operationDiagnostic('error','INVENTORY_PHOTO_CLEANUP_UNAVAILABLE');}).finally(()=>{this.running=undefined;});},15*60*1000);this.timer.unref();}
 async onModuleDestroy(){if(this.timer)clearInterval(this.timer);await this.running;}
 async sweep(){
  try{await this.images.ready();}catch{return;}
  const rows=await this.db.transaction(async tx=>{
   const due=await tx('inventory_photo').whereNull('unit_id').whereNull('bound_at').whereNull('deleted_at').where('expires_at','<=',tx.raw("clock_timestamp() - interval '5 minutes'")).orderBy('expires_at').orderBy('id').limit(100).forUpdate().skipLocked().select('id','storage_ref','delete_claimed_at') as {id:string;storage_ref:string;delete_claimed_at:Date|null}[];
   const ids=due.filter(r=>!r.delete_claimed_at).map(r=>r.id);
   if(ids.length)await tx('inventory_photo').whereIn('id',ids).whereNull('unit_id').whereNull('bound_at').whereNull('delete_claimed_at').update({delete_claimed_at:tx.raw('clock_timestamp()')});return due;
  });
  let failed=false;
  for(const row of rows){try{await this.images.remove(row.storage_ref);await this.db('inventory_photo').where({id:row.id}).whereNull('unit_id').whereNull('bound_at').whereNotNull('delete_claimed_at').whereNull('deleted_at').update({deleted_at:this.db.raw('clock_timestamp()')});}catch{if(!failed){failed=true;operationDiagnostic('error','INVENTORY_PHOTO_STAGE_DELETE_RETRY');}}}
 }
}
