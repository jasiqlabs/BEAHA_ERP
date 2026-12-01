import {operationDiagnostic} from '../../platform/request-observability.ts';
import {randomUUID} from 'node:crypto';
import type {Knex} from 'knex';
import type {PrivateImageStore} from '../../platform/private-image.ts';
/** Claims only expired, never-bound stages. Durable claim prevents rebinding; lease bounds duplicate work across processes. */
export class DeliveryPhotoCleanup{
 private timer:ReturnType<typeof setInterval>|undefined;
 private running:Promise<void>|undefined;
 private readonly db:Knex;
 private readonly images:PrivateImageStore;
 constructor(db:Knex,images:PrivateImageStore){this.db=db;this.images=images;}
 onModuleInit(){this.timer=setInterval(()=>{if(this.running)return;this.running=this.sweep().catch(()=>operationDiagnostic('error','DELIVERY_PHOTO_CLEANUP_UNAVAILABLE')).finally(()=>{this.running=undefined;});},15*60*1000);this.timer.unref();}
 async onModuleDestroy(){if(this.timer)clearInterval(this.timer);await this.running;}
 async sweep(){
  try{await this.images.ready();}catch{return;}
  const key=randomUUID();
  const rows=await this.db.transaction(async tx=>{
   const due=await tx('delivery_photo').whereNull('bound_booking_id').whereNull('bound_at').whereNull('deleted_at').where('expires_at','<=',tx.raw("clock_timestamp() - interval '5 minutes'")).where(function(){this.whereNull('cleanup_lease_until').orWhere('cleanup_lease_until','<=',tx.raw('clock_timestamp()'));}).orderBy('expires_at').orderBy('id').limit(100).forUpdate().skipLocked().select('id','storage_ref') as {id:string;storage_ref:string}[];
   if(due.length)await tx('delivery_photo').whereIn('id',due.map(x=>x.id)).update({deletion_claimed_at:tx.raw('coalesce(deletion_claimed_at,clock_timestamp())'),cleanup_lease_key:key,cleanup_lease_until:tx.raw("clock_timestamp() + interval '5 minutes'")});
   return due;
  });
  let failed=false;
  for(const row of rows){
   try{
    // Renew and verify claim before each provider call, including after a long prior call.
    const n=await this.db('delivery_photo').where({id:row.id,cleanup_lease_key:key}).whereNull('bound_at').whereNull('bound_booking_id').whereNull('deleted_at').whereNotNull('deletion_claimed_at').where('cleanup_lease_until','>',this.db.raw('clock_timestamp()')).update({cleanup_lease_until:this.db.raw("clock_timestamp() + interval '5 minutes'")});
    if(n!==1)continue;
    await this.images.remove(row.storage_ref);
    await this.db('delivery_photo').where({id:row.id,cleanup_lease_key:key}).whereNull('bound_at').whereNull('bound_booking_id').whereNull('deleted_at').update({deleted_at:this.db.raw('clock_timestamp()'),cleanup_lease_key:null,cleanup_lease_until:null});
   }catch{if(!failed){failed=true;operationDiagnostic('error','DELIVERY_PHOTO_STAGE_DELETE_RETRY');}}
  }
 }
}
