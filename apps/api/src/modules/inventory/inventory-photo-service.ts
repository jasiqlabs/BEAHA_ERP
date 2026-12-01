import {operationDiagnostic} from '../../platform/request-observability.ts';
import {randomUUID} from 'node:crypto';
import {resolve,relative,isAbsolute} from 'node:path';
import {PrivateImages,ImageFault,decodePrivateImage} from '../../platform/private-image.ts';
import type {PrivateImageStore} from '../../platform/private-image.ts';
import {FirebaseInventoryImages} from '../../platform/firebase-inventory-images.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {denied,id,invalid,requireActions} from '../identity/public.ts';
import type {IdentityAuthService,Tx,AuthorizedIdentity} from '../identity/public.ts';
import {inventoryInwardLocation} from '../locations/public.ts';
import type {InventoryPhotoStage} from './inventory-photo-preflight.ts';

const UPLOAD='inventory.serial.photo_upload',INWARD='inventory.inward',EDIT='inventory.serial.photo_edit';
async function stageLocation(tx:Tx,a:AuthorizedIdentity,locationId:string){
 const action=a.actions.includes(INWARD)?INWARD:EDIT;
 if(action===EDIT)requireActions(a,'inventory.serial.view');
 return inventoryInwardLocation(tx,a,locationId,action);
}
type Req={token:unknown;csrf?:unknown};
type Env=Readonly<Record<string,string|undefined>>;
const unavailable=()=>new ApiFault(503,{code:'INVENTORY_PHOTO_STORAGE_UNAVAILABLE',message:'Private inventory photo storage is unavailable. Try again later.'});
const badStage=()=>new ApiFault(409,{code:'INVENTORY_PHOTO_STAGE_UNAVAILABLE',field:'photoStageId',message:'The selected photo is unavailable. Upload it again.'});
function imageError(e:unknown):never{
 if(e instanceof ImageFault){
  if(e.kind==='INVALID')throw invalid('photo','Choose a valid JPEG or PNG image, up to 5 MB.');
  if(e.kind==='BUSY')throw new ApiFault(429,{code:'IMAGE_BUSY',message:'Image processing is busy. Try again shortly.'});
  throw unavailable();
 }
 throw e;
}
function nested(a:string,b:string){const r=relative(resolve(a),resolve(b));return r===''||(!r.startsWith('../')&&r!=='..'&&!isAbsolute(r));}
export function inventoryPhotoStorage(env:Env):PrivateImageStore{
 if(env.BEAHA_INVENTORY_IMAGES_ENABLED!=='true')return new PrivateImages(undefined,false);
 const provider=env.BEAHA_INVENTORY_STORAGE_PROVIDER??'firebase';
 if(provider==='firebase')return new FirebaseInventoryImages(env);
 if(provider!=='local'||env.NODE_ENV==='production')return new PrivateImages(undefined,false);
 const dir=env.BEAHA_INVENTORY_PRIVATE_DIR;
 const other=[env.BEAHA_PRODUCT_PRIVATE_DIR,env.BEAHA_ATTENDANCE_PRIVATE_DIR].filter((v):v is string=>!!v);
 const enabled=env.BEAHA_INVENTORY_IMAGES_ENABLED==='true'&&!!dir&&!other.some(v=>nested(v,dir)||nested(dir,v));
 return new PrivateImages(dir,enabled);
}
async function clock(tx:Tx):Promise<Date>{return (await tx.raw('SELECT clock_timestamp() AS now')).rows[0].now as Date;}
/** US001 stage only. Unit photo read/replacement belongs to US003. No public file URL. */
export class InventoryPhotoService{
 readonly images:PrivateImageStore;
 private readonly auth:IdentityAuthService;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.images=inventoryPhotoStorage(env);}
 async stage(req:Req,locationValue:unknown,body:unknown,contentType:unknown){
  const locationId=id(locationValue,'locationId');
  const opts={actions:[UPLOAD],mutation:true,csrf:req.csrf};
  const actor=await this.auth.authorize(req.token,opts,async(tx,a)=>{
   await stageLocation(tx,a,locationId);return a.user.id;
  });
  if(!Buffer.isBuffer(body))throw invalid('photo','Choose a valid JPEG or PNG image, up to 5 MB.');
  let image;
  try{await this.images.ready();image=await decodePrivateImage(body,contentType);}catch(e){return imageError(e);}
  const stageId=randomUUID(),storageRef=this.images.newRef();
  const expires=await this.auth.authorize(req.token,opts,async(tx,a)=>{
   await stageLocation(tx,a,locationId);if(a.user.id!==actor)throw denied();
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['inventory-photo-stage|'+actor]);
   const now=await clock(tx);
   const n=await tx('inventory_photo').where({actor_id:actor}).whereNull('bound_at').whereNull('deleted_at').where('expires_at','>',now).count('* as n').first();
   if(Number(n?.n??0)>=500)throw new ApiFault(429,{code:'INVENTORY_PHOTO_STAGE_LIMIT',message:'Too many pending inventory photos. Confirm the current entry or let unused photos expire.'});
   const until=new Date(+now+30*60*1000);
   // created_at comes from the DB default; the app role cannot set it.
   await tx('inventory_photo').insert({id:stageId,actor_id:actor,location_id:locationId,storage_ref:storageRef,sha256:image.sha256,content_type:image.contentType,byte_size:image.bytes.length,expires_at:until});
   return until;
  });
  try{await this.images.write(storageRef,image.bytes);}catch(e){return imageError(e);}
  // This random stage reference has never been returned to a client. On finalization failure
  // it cannot legitimately be bound; remove the unexposed file even if expiry cleanup raced a delayed write.
  try{await this.auth.authorize(req.token,opts,async(tx,a)=>{
   await stageLocation(tx,a,locationId);if(a.user.id!==actor)throw denied();
   const row=await tx<InventoryPhotoStage>('inventory_photo').where({id:stageId,actor_id:actor,location_id:locationId}).forUpdate().first(),now=await clock(tx);
   if(!row||row.stored_at!==null||row.unit_id!==null||row.bound_at!==null||row.delete_claimed_at!==null||row.deleted_at!==null||row.expires_at<=now)throw badStage();
   if(await tx('inventory_photo').where({id:stageId}).whereNull('stored_at').whereNull('delete_claimed_at').update({stored_at:now})!==1)throw badStage();
   await tx('inventory_audit').insert({id:randomUUID(),actor_id:actor,action_key:UPLOAD,location_id:locationId,source_ref:stageId,request_key:stageId,safe_changes:JSON.stringify({event:'staged',policyVersion:a.policyVersion})});
  });}catch(e){
   try{await this.images.remove(storageRef);}catch{operationDiagnostic('error','INVENTORY_PHOTO_UNEXPOSED_CLEANUP_UNAVAILABLE');}
   throw e;
  }
  return {stageId,expiresAt:expires.toISOString()};
 }
}
