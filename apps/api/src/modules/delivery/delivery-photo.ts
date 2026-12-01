import {operationDiagnostic} from '../../platform/request-observability.ts';
import {randomUUID} from 'node:crypto';
import {resolve,relative,isAbsolute} from 'node:path';
import {PrivateImages,ImageFault,decodePrivateImage} from '../../platform/private-image.ts';
import type {PrivateImageStore} from '../../platform/private-image.ts';
import {FirebaseInventoryImages} from '../../platform/firebase-inventory-images.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {denied,id,invalid} from '../identity/public.ts';
import type {IdentityAuthService,Tx,AuthorizedIdentity} from '../identity/public.ts';
import {deliveryBranch,deliveryBranches} from '../locations/public.ts';
import {D,clock} from './delivery-service.ts';
import type {DeliveryReq} from './delivery-service.ts';
type Env=Readonly<Record<string,string|undefined>>;
type Photo={id:string;actor_id:string;branch_id:string;stored_at:Date|null;bound_at:Date|null;bound_booking_id:string|null;deletion_claimed_at:Date|null;deleted_at:Date|null;expires_at:Date;storage_ref:string;content_sha256:Buffer;content_type:'image/jpeg'|'image/png';byte_size:number};
const unavailable=()=>new ApiFault(503,{code:'DELIVERY_PHOTO_STORAGE_UNAVAILABLE',message:'Private delivery photo storage is unavailable. Try again later.'});
const stageError=()=>new ApiFault(409,{code:'DELIVERY_PHOTO_UNAVAILABLE',field:'photoStageId',message:'The selected photo is unavailable. Upload it again.'});
function imageError(e:unknown):never{
 if(e instanceof ImageFault){if(e.kind==='INVALID')throw invalid('photo','Choose a valid JPEG or PNG image, up to 5 MB.');if(e.kind==='BUSY')throw new ApiFault(429,{code:'IMAGE_BUSY',message:'Image processing is busy. Try again shortly.'});throw unavailable();}
 throw e;
}
function nested(a:string,b:string){const r=relative(resolve(a),resolve(b));return r===''||(!r.startsWith('../')&&r!=='..'&&!isAbsolute(r));}
export function deliveryPhotoStorage(env:Env):PrivateImageStore{
 if(env.BEAHA_DELIVERY_IMAGES_ENABLED!=='true')return new PrivateImages(undefined,false);
 const provider=env.BEAHA_DELIVERY_STORAGE_PROVIDER??'firebase';
 if(provider==='firebase')return new FirebaseInventoryImages(env,fetch,'delivery');
 if(provider!=='local'||env.NODE_ENV==='production')return new PrivateImages(undefined,false);
 const dir=env.BEAHA_DELIVERY_PRIVATE_DIR,other=[env.BEAHA_PRODUCT_PRIVATE_DIR,env.BEAHA_ATTENDANCE_PRIVATE_DIR,env.BEAHA_INVENTORY_PRIVATE_DIR].filter((v):v is string=>!!v);
 return new PrivateImages(dir,!!dir&&!other.some(v=>nested(v,dir)||nested(dir,v)));
}
async function stageScope(tx:Tx,a:AuthorizedIdentity,branch:string){
 if(!a.actions.includes(D.create)&&!a.actions.includes(D.edit)&&!(a.actions.includes('sales.pos.complete')&&a.actions.includes('sales.pos.quote')))throw denied();
 await deliveryBranch(tx,a,D.photoUpload,branch,true);
}
export class DeliveryPhotoService{
 readonly images:PrivateImageStore;
 private readonly auth:IdentityAuthService;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.images=deliveryPhotoStorage(env);}
 async stage(req:DeliveryReq,branchValue:unknown,body:unknown,contentType:unknown){
  const branch=id(branchValue,'branchId'),opts={actions:[D.photoUpload],mutation:true,csrf:req.csrf};
  const actor=await this.auth.authorize(req.token,opts,async(tx,a)=>{await stageScope(tx,a,branch);return a.user.id;});
  if(!Buffer.isBuffer(body))throw invalid('photo','Choose a valid JPEG or PNG image, up to 5 MB.');
  let image;try{await this.images.ready();image=await decodePrivateImage(body,contentType);}catch(e){return imageError(e);}
  const stageId=randomUUID(),storageRef=this.images.newRef();
  const expires=await this.auth.authorize(req.token,opts,async(tx,a)=>{
   await stageScope(tx,a,branch);if(a.user.id!==actor)throw denied();
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['delivery-photo-stage|'+actor]);
   const now=await clock(tx),n=await tx('delivery_photo').where({actor_id:actor}).whereNull('bound_at').whereNull('deleted_at').where('expires_at','>',now).count('* as n').first();
   if(Number(n?.n??0)>=50)throw new ApiFault(429,{code:'DELIVERY_PHOTO_STAGE_LIMIT',message:'Too many pending delivery photos. Confirm your bookings or let unused photos expire.'});
   const until=new Date(+now+30*60*1000);
   await tx('delivery_photo').insert({id:stageId,actor_id:actor,branch_id:branch,storage_ref:storageRef,content_sha256:image.sha256,content_type:image.contentType,byte_size:image.bytes.length,expires_at:until});return until;
  });
  try{await this.images.write(storageRef,image.bytes);}catch(e){return imageError(e);}
  try{await this.auth.authorize(req.token,opts,async(tx,a)=>{
   await stageScope(tx,a,branch);if(a.user.id!==actor)throw denied();
   const row=await tx<Photo>('delivery_photo').where({id:stageId,actor_id:actor,branch_id:branch}).forUpdate().first(),now=await clock(tx);
   if(!row||row.stored_at!==null||row.bound_at!==null||row.bound_booking_id!==null||row.deletion_claimed_at!==null||row.deleted_at!==null||row.expires_at<=now)throw stageError();
   if(await tx('delivery_photo').where({id:stageId}).whereNull('stored_at').whereNull('deletion_claimed_at').update({stored_at:now})!==1)throw stageError();
   await tx('delivery_audit').insert({id:randomUUID(),actor_id:actor,action_key:D.photoUpload,target_kind:'PHOTO',target_ref:stageId,branch_id:branch,request_key:stageId,redacted_changes:JSON.stringify({event:'staged'})});
  });}catch(e){try{await this.images.remove(storageRef);}catch{operationDiagnostic('error','DELIVERY_PHOTO_UNEXPOSED_CLEANUP_UNAVAILABLE');}throw e;}
  return {stageId,expiresAt:expires.toISOString()};
 }
 async current(req:DeliveryReq,targetValue:unknown){
  const target=id(targetValue,'bookingId');
  const metadata=await this.auth.authorize(req.token,{actions:[D.view,D.photoView],interactive:true},async(tx,a)=>{
   const row=await tx('delivery_booking as b').join('delivery_photo as p','p.id','b.photo_id').where('b.id',target).whereRaw('p.bound_booking_id=b.id AND p.branch_id=b.branch_id').whereIn('b.branch_id',deliveryBranches(tx,a,D.view).clearSelect().select('l.id')).whereNotNull('p.bound_at').whereNull('p.deleted_at').first('p.id','p.storage_ref','p.content_sha256','p.byte_size','p.content_type') as Pick<Photo,'id'|'storage_ref'|'content_sha256'|'byte_size'|'content_type'>|undefined;
   if(!row)throw denied();return row;
  });
  let bytes:Buffer;try{bytes=await this.images.read(metadata.storage_ref,metadata.byte_size,metadata.content_sha256);}catch(e){return imageError(e);}
  // Recheck current permission and binding after provider I/O; no stale image on replacement or revocation.
  await this.auth.authorize(req.token,{actions:[D.view,D.photoView],interactive:true},async(tx,a)=>{
   const row=await tx('delivery_booking').where({id:target,photo_id:metadata.id}).whereIn('branch_id',deliveryBranches(tx,a,D.view).clearSelect().select('l.id')).first('id');if(!row)throw denied();
  });
  return {bytes,contentType:metadata.content_type};
 }
}
