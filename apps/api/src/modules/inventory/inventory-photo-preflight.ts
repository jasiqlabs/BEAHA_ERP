/** Private stage metadata and byte checks; only owner-scoped rows may reach the reader. */
export type InventoryPhotoStage={
 id:string;actor_id:string;location_id:string;unit_id:string|null;stored_at:Date|null;bound_at:Date|null;expires_at:Date;delete_claimed_at:Date|null;deleted_at:Date|null;
 storage_ref:string;sha256:Buffer;byte_size:number;
};
export type StageByteReader={read(ref:string,size:number,hash:Buffer):Promise<Buffer>};
export function usableInventoryStage(row:InventoryPhotoStage,actorId:string,locationId:string,now:Date){
 return row.actor_id===actorId&&row.location_id===locationId&&row.unit_id===null&&row.stored_at!==null&&row.bound_at===null&&row.delete_claimed_at===null&&row.deleted_at===null&&row.expires_at>now;
}
export async function verifyInventoryStageBytes(rows:readonly InventoryPhotoStage[],reader:StageByteReader|undefined):Promise<boolean>{
 if(!rows.length)return true;
 if(!reader)return false;
 // Sequential verification bounds memory to a single decoded private file.
 for(const row of rows){
  if(!Number.isSafeInteger(row.byte_size)||row.byte_size<1||row.byte_size>5*1024*1024||!Buffer.isBuffer(row.sha256)||row.sha256.length!==32)return false;
  try{await reader.read(row.storage_ref,row.byte_size,row.sha256);}catch{return false;}
 }
 return true;
}
