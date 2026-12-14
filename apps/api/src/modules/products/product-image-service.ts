import {operationDiagnostic} from '../../platform/request-observability.ts';
import {randomUUID} from 'node:crypto';
import {isAbsolute,relative,resolve} from 'node:path';
import {FirebaseInventoryImages} from '../../platform/firebase-inventory-images.ts';
import {PrivateImages,ImageFault,decodePrivateImage} from '../../platform/private-image.ts';
import type {PrivateImageStore} from '../../platform/private-image.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {absent,denied,id,invalid,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {P} from './product-master-service.ts';
import {ProductInputError} from './product-identity.ts';
import {parseImageLinks,usableStage,currentOwnedImage} from './product-image-policy.ts';
import type {ImageState} from './product-image-policy.ts';
export const PI=Object.freeze({upload:'products.image.upload',view:'products.image.view'});
type Req={token:unknown;csrf?:unknown};
type Row=ImageState&{storage_ref:string;byte_size:number;sha256:Buffer;content_type:'image/jpeg'|'image/png'};
type Receipt={actor_id:string;action_key:string;request_key:string;context_id:string|null;target_ref:string;target_version:string;digest:Buffer};
const LINK=[P.view,P.edit,PI.upload],READ=[P.view,PI.view];
const unavailable=()=>new ApiFault(503,{code:'PRODUCT_IMAGE_UNAVAILABLE',message:'Private product image storage is unavailable. Try again later.'});
const badStage=()=>new ApiFault(409,{code:'PRODUCT_IMAGE_STAGE_UNAVAILABLE',field:'images',message:'One or more selected images are no longer available. Refresh or upload the image again.'});
function imageError(e:unknown):never{if(e instanceof ImageFault){if(e.kind==='INVALID')throw invalid('images','Select a valid JPEG or PNG image, up to 5 MB.');if(e.kind==='BUSY')throw new ApiFault(429,{code:'IMAGE_BUSY',message:'Image processing is busy. Try again shortly.'});throw unavailable();}throw e;}
async function clock(tx:Tx):Promise<Date>{const r=await tx.raw('SELECT clock_timestamp() AS now');return r.rows[0].now as Date;}
function stageAccess(a:AuthorizedIdentity){if(!a.actions.includes(P.create)&&!a.actions.includes(P.edit))throw denied();}
async function lockSku(tx:Tx,sku:string,write:boolean){
 const hint=await tx('products_sku').where({id:sku}).first('family_id');if(!hint)throw absent();
 const fq=tx('products_family').where({id:hint.family_id});
 const family=await (write?fq.forUpdate():fq.forShare()).first('id');if(!family)throw absent();
 const sq=tx('products_sku').where({id:sku,family_id:family.id});
 const row=await (write?sq.forUpdate():sq.forShare()).first('id','version');if(!row)throw absent();return {id:String(row.id),version:String(row.version)};
}
async function receipt(tx:Tx,a:AuthorizedIdentity,key:string){return tx<Receipt>('products_operation').where({actor_id:a.user.id,action_key:PI.upload,request_key:key}).first();}
function confirmed(op:Receipt){if(op.context_id!==null)throw denied();return {state:'CONFIRMED' as const,resultRef:op.target_ref,resultVersion:String(op.target_version)};}
function nested(a:string,b:string){const r=relative(resolve(a),resolve(b));return r===''||(!r.startsWith('../')&&r!=='..'&&!isAbsolute(r));}
export function productImageStorage(env:Readonly<Record<string,string|undefined>>):PrivateImageStore{
 if(env.BEAHA_PRODUCT_IMAGES_ENABLED!=='true')return new PrivateImages(undefined,false);
 const provider=env.BEAHA_PRODUCT_STORAGE_PROVIDER??'firebase';
 if(provider==='firebase')return new FirebaseInventoryImages(env,fetch,'products');
 if(provider!=='local'||env.NODE_ENV==='production')return new PrivateImages(undefined,false);
 const dir=env.BEAHA_PRODUCT_PRIVATE_DIR;
 const other=[env.BEAHA_ATTENDANCE_PRIVATE_DIR,env.BEAHA_INVENTORY_PRIVATE_DIR,env.BEAHA_DELIVERY_PRIVATE_DIR].filter((v):v is string=>!!v);
 // Never share another module's volume, even if the config strings differ only by path normalization.
 const enabled=!!dir&&!other.some(v=>nested(v,dir)||nested(dir,v));
 return new PrivateImages(dir,enabled);
}
export class ProductImageService{
 readonly images:PrivateImageStore;
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){
  this.auth=auth;this.env=env;this.images=productImageStorage(env);
 }
 async stage(req:Req,body:unknown,contentType:unknown){
  const opts={actions:[PI.upload],mutation:true,csrf:req.csrf};
  const actor=await this.auth.authorize(req.token,opts,async(_tx,a)=>{stageAccess(a);return a.user.id;});
  if(!Buffer.isBuffer(body))throw invalid('images','Select a valid JPEG or PNG image, up to 5 MB.');
  let image;try{await this.images.ready();image=await decodePrivateImage(body,contentType);}catch(e){return imageError(e);}
  const stageId=randomUUID(),storageRef=this.images.newRef();
  const expires=await this.auth.authorize(req.token,opts,async(tx,a)=>{
   stageAccess(a);if(a.user.id!==actor)throw denied();
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['product-image-stage|'+actor]);
   const now=await clock(tx),n=await tx('products_image').where({actor_id:actor}).whereNull('bound_at').whereNull('deleted_at').where('expires_at','>',now).count('* as n').first();
   if(Number(n?.n??0)>=12)throw new ApiFault(429,{code:'PRODUCT_IMAGE_STAGE_LIMIT',message:'Too many pending product images. Use the existing selections or try again later.'});
   const until=new Date(+now+30*60*1000);
   await tx('products_image').insert({id:stageId,actor_id:actor,storage_ref:storageRef,sha256:image.sha256,content_type:image.contentType,byte_size:image.bytes.length,created_at:now,expires_at:until});return until;
  });
  try{await this.images.write(storageRef,image.bytes);}catch(e){return imageError(e);}
  try{await this.auth.authorize(req.token,opts,async(tx,a)=>{
   stageAccess(a);if(a.user.id!==actor)throw denied();
   const row=await tx<Row>('products_image').where({id:stageId,actor_id:actor}).forUpdate().first(),now=await clock(tx);
   if(!row||row.stored_at||row.bound_at||row.delete_claimed_at||row.deleted_at||row.expires_at<=now)throw badStage();
   if(await tx('products_image').where({id:stageId}).whereNull('stored_at').whereNull('delete_claimed_at').update({stored_at:now})!==1)throw badStage();
  });}catch(e){try{await this.images.remove(storageRef);}catch{operationDiagnostic('error','PRODUCT_IMAGE_UNEXPOSED_CLEANUP_UNAVAILABLE');}throw e;}
  return {stageId,expiresAt:expires.toISOString()};
 }
 async link(req:Req,skuValue:unknown,body:unknown){
  const sku=id(skuValue);let x;try{x=parseImageLinks(body);}catch(e){if(e instanceof ProductInputError)throw invalid(e.field,e.message);throw e;}
  const digest=changeDigest(requireAdminKeys(this.env).operation,PI.upload,sku,x),opts={actions:LINK,mutation:true,csrf:req.csrf};
  const pre=await this.auth.authorize(req.token,opts,async(tx,a)=>{
   // Same lock order as commit: a concurrent same-key request may have already bound these stages.
   // Serialize the receipt check with that commit before interpreting any stage as unavailable.
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['products|'+a.user.id+'|'+PI.upload+'|'+x.requestKey]);
   const old=await receipt(tx,a,x.requestKey);if(old){assertSamePayload(old.digest,digest);return {old} as const;}
   await lockSku(tx,sku,false);
   const rows=x.stageIds.length?await tx<Row>('products_image').whereIn('id',x.stageIds).where({actor_id:a.user.id}):[];
   const now=await clock(tx);if(rows.length!==x.stageIds.length||rows.some(r=>!usableStage(r,a.user.id,now)))throw badStage();return {rows} as const;
  });
  if('old'in pre&&pre.old)return confirmed(pre.old);
  for(const row of pre.rows??[]){try{await this.images.read(row.storage_ref,row.byte_size,row.sha256);}catch(e){if(e instanceof ImageFault)throw badStage();throw e;}}
  return this.auth.authorize(req.token,opts,async(tx,a)=>{
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['products|'+a.user.id+'|'+PI.upload+'|'+x.requestKey]);
   const old=await receipt(tx,a,x.requestKey);if(old){assertSamePayload(old.digest,digest);return confirmed(old);}
   const item=await lockSku(tx,sku,true);if(item.version!==x.expectedVersion)throw stale();
   const refs=[...x.existingOwnedRefs,...x.stageIds],rows=refs.length?await tx<Row>('products_image').whereIn('id',refs).orderBy('id').forUpdate():[];
   const byId=new Map(rows.map(row=>[row.id,row])),now=await clock(tx);
   if(rows.length!==refs.length||x.existingOwnedRefs.some(ref=>!currentOwnedImage(byId.get(ref)!,sku))||x.stageIds.some(ref=>!usableStage(byId.get(ref)!,a.user.id,now)))throw badStage();
   // Retire omitted current refs, preserve all committed bytes and reassign the requested order atomically.
   await tx('products_image').where({sku_id:sku}).whereNotNull('ordinal').update({ordinal:null});
   for(let i=0;i<refs.length;i++){const ref=refs[i]!,stage=x.stageIds.includes(ref);await tx('products_image').where({id:ref}).update({ordinal:i+1,...(stage?{sku_id:sku,bound_at:now}:{})});}
   const version=nextVersion(item.version);
   await tx('products_sku').where({id:sku}).update({version,updated_at:tx.fn.now()});
   await tx('products_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:PI.upload,target_kind:'sku',target_ref:sku,context_id:null,request_key:x.requestKey,safe_changes:JSON.stringify({fields:['images'],count:refs.length,version,policyVersion:a.policyVersion})});
   await tx('products_operation').insert({actor_id:a.user.id,action_key:PI.upload,request_key:x.requestKey,context_id:null,digest,target_kind:'sku',target_ref:sku,target_version:version});
   return {state:'CONFIRMED' as const,resultRef:sku,resultVersion:version};
  });
 }
 async operation(req:Req,keyValue:unknown){const key=id(keyValue,'requestKey');return this.auth.authorize(req.token,{actions:LINK,interactive:true},async(tx,a)=>{const op=await receipt(tx,a,key);if(!op)throw absent();return confirmed(op);});}
 async list(req:Req,skuValue:unknown){const sku=id(skuValue);return this.auth.authorize(req.token,{actions:[P.view],interactive:true},async(tx,a)=>{if(!a.actions.includes(PI.view)&&!(a.actions.includes(P.edit)&&a.actions.includes(PI.upload)))throw denied();await lockSku(tx,sku,false);const rows=await tx('products_image').where({sku_id:sku}).whereNotNull('ordinal').orderBy('ordinal').limit(6).select('id','ordinal');return {items:rows.map(r=>({id:String(r.id),ordinal:Number(r.ordinal)}))};});}
 private async metadata(tx:Tx,sku:string,imageId:string){await lockSku(tx,sku,false);const row=await tx<Row>('products_image').where({id:imageId,sku_id:sku}).whereNotNull('ordinal').first();if(!row||!currentOwnedImage(row,sku))throw absent();return row;}
 async image(req:Req,skuValue:unknown,imageValue:unknown){
  const sku=id(skuValue),imageId=id(imageValue),opts={actions:READ,interactive:true};
  const meta=await this.auth.authorize(req.token,opts,tx=>this.metadata(tx,sku,imageId));
  let bytes:Buffer;try{bytes=await this.images.read(meta.storage_ref,meta.byte_size,meta.sha256);}catch(e){return imageError(e);}
  await this.auth.authorize(req.token,opts,async tx=>{const current=await this.metadata(tx,sku,imageId);if(current.storage_ref!==meta.storage_ref||!current.sha256.equals(meta.sha256))throw absent();});
  return {bytes,contentType:meta.content_type};
 }
}
