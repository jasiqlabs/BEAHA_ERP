import {ProductInputError} from './product-identity.ts';
const bad=():never=>{throw new ProductInputError('images','Select up to six distinct product images.');};
const uuid=(v:unknown):string=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v))return bad();return v.toLowerCase();};
export function parseImageLinks(body:unknown){
 if(!body||typeof body!=='object'||Array.isArray(body))return bad();
 const x=body as Record<string,unknown>,keys=['stageIds','existingOwnedRefs','expectedVersion','requestKey'];
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))return bad();
 if(!Array.isArray(x.stageIds)||!Array.isArray(x.existingOwnedRefs)||x.stageIds.length+x.existingOwnedRefs.length>6)return bad();
 const stageIds=x.stageIds.map(uuid),existingOwnedRefs=x.existingOwnedRefs.map(uuid);
 if(new Set([...stageIds,...existingOwnedRefs]).size!==stageIds.length+existingOwnedRefs.length)return bad();
 if(typeof x.expectedVersion!=='string'||!/^[1-9][0-9]{0,18}$/.test(x.expectedVersion)||BigInt(x.expectedVersion)>9223372036854775807n)throw new ProductInputError('expectedVersion','Refresh the item before saving images.');
 return {stageIds,existingOwnedRefs,expectedVersion:x.expectedVersion,requestKey:uuid(x.requestKey)};
}
export type ImageState={id:string;actor_id:string;sku_id:string|null;stored_at:Date|null;bound_at:Date|null;expires_at:Date;delete_claimed_at:Date|null;deleted_at:Date|null;ordinal:number|null};
export function usableStage(row:ImageState,actor:string,now:Date){return row.actor_id===actor&&row.sku_id===null&&row.bound_at===null&&row.stored_at!==null&&row.delete_claimed_at===null&&row.deleted_at===null&&row.expires_at>now;}
export function currentOwnedImage(row:ImageState,sku:string){return row.sku_id===sku&&row.bound_at!==null&&row.stored_at!==null&&row.ordinal!==null&&row.deleted_at===null;}
