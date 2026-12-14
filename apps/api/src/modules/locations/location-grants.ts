import {ApiFault} from '../../platform/http-fault.ts';
import {scopeTarget,requireAdminKeys,changeDigest,denied,id,invalid,stale} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {limitLocations,resolveScope,L} from './location-policy.ts';
import type {LocationRow} from './location-policy.ts';
import {grantPlan} from './grant-plan.ts';
type Env=Readonly<Record<string,string|undefined>>;
type RevisionRow={user_id:string;version:string};
export function parseGrants(input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input))throw invalid('request','Review the location assignments.');
 const x=input as Record<string,unknown>,keys=['locationIds','expectedRevision','expectedManageableFingerprint','requestKey'];
 if(Object.keys(x).length!==keys.length||keys.some(k=>!Object.hasOwn(x,k)))throw invalid('request','Review the location assignments.');
 if(!Array.isArray(x.locationIds)||x.locationIds.length>1000)throw invalid('locationIds','Select permitted locations.');
 const locationIds=x.locationIds.map(v=>id(v,'locationIds')).sort();
 if(new Set(locationIds).size!==locationIds.length)throw invalid('locationIds','Select each location once.');
 if(typeof x.expectedRevision!=='string'||!/^(0|[1-9][0-9]{0,18})$/.test(x.expectedRevision)||BigInt(x.expectedRevision)>9223372036854775807n)throw invalid('expectedRevision','Refresh the assignments.');
 if(typeof x.expectedManageableFingerprint!=='string'||!/^[0-9a-f]{64}$/.test(x.expectedManageableFingerprint))throw invalid('expectedManageableFingerprint','Refresh and review the available locations.');
 return {locationIds,expectedRevision:x.expectedRevision,expectedManageableFingerprint:x.expectedManageableFingerprint,requestKey:id(x.requestKey,'requestKey')};
}
async function boundedLocations(tx:Tx,actor:AuthorizedIdentity,activeOnly:boolean){
 const q=limitLocations(tx<LocationRow>('locations_location as l').select('l.*'),tx,actor);
 if(activeOnly)q.where('l.active',true);
 const rows=await q.orderBy('l.id').limit(1001) as LocationRow[];
 if(rows.length>1000)throw new ApiFault(409,{code:'SCOPE_LIMIT',message:'Too many locations to review safely. Contact your administrator.'});
 return rows;
}
async function revision(tx:Tx,user:string){const row=await tx<RevisionRow>('locations_scope_revision').where({user_id:user}).first();return row?String(row.version):'0';}
const option=(r:LocationRow)=>({id:r.id,name:r.name,type:r.type,active:r.active});
function group<T extends {type:string}>(rows:T[]){return {branches:rows.filter(x=>x.type==='BRANCH'),warehouses:rows.filter(x=>x.type==='WAREHOUSE')};}
export async function grantReview(tx:Tx,actor:AuthorizedIdentity,target:string,env:Env){
 const user=await scopeTarget(tx,actor,target),rows=await boundedLocations(tx,actor,false),rev=await revision(tx,target),managed=rows.map(r=>r.id);
 const current=managed.length?await tx('locations_user_grant').where({user_id:target}).whereIn('location_id',managed).pluck('location_id') as string[]:[];
 const fingerprint=changeDigest(requireAdminKeys(env).operation,'locations.manageable',target,{actor:actor.user.id,policyVersion:actor.policyVersion,actorScopeRevision:await revision(tx,actor.user.id),managed:rows.map(r=>[r.id,r.active])}).toString('hex');
 return {rows,current,view:{userId:user.id,userName:user.name,revision:rev,manageableFingerprint:fingerprint,...group(rows.filter(r=>r.active||current.includes(r.id)).map(r=>({...option(r),assigned:current.includes(r.id)})))}};
}
export async function applyGrants(tx:Tx,actor:AuthorizedIdentity,target:string,input:ReturnType<typeof parseGrants>,env:Env){
 const review=await grantReview(tx,actor,target,env);
 if(review.view.revision!==input.expectedRevision||review.view.manageableFingerprint!==input.expectedManageableFingerprint)throw stale();
 const plan=grantPlan(review.current,review.rows,input.locationIds);if(!plan)throw denied();
 if(!plan.add.length&&!plan.remove.length)throw invalid('locationIds','No assignment changes to save.');
 const next=BigInt(review.view.revision)+1n;if(next>9223372036854775807n)throw stale();
 const rev=next.toString();
 if(review.view.revision==='0')await tx('locations_scope_revision').insert({user_id:target,version:rev});
 else if(!await tx('locations_scope_revision').where({user_id:target,version:review.view.revision}).update({version:rev,updated_at:tx.fn.now()}))throw stale();
 if(plan.remove.length)await tx('locations_user_grant').where({user_id:target}).whereIn('location_id',plan.remove).del();
 if(plan.add.length)await tx('locations_user_grant').insert(plan.add.map(location_id=>({user_id:target,location_id,granted_by:actor.user.id})));
 const names=(ids:string[])=>review.rows.filter(r=>ids.includes(r.id)).map(r=>({name:r.name,type:r.type}));
 return {revision:rev,context:review.rows.map(r=>r.id),changes:{event:'grants_changed',added:names(plan.add),removed:names(plan.remove),addedRefs:plan.add,removedRefs:plan.remove}};
}
export async function contextOptions(tx:Tx,actor:AuthorizedIdentity,locationId?:string,reports=false){
 if(locationId)await resolveScope(actor,L.context,locationId,'CURRENT_READ',tx);
 const rows=await boundedLocations(tx,actor,!reports);
 const all=group(rows.map(option));return {...all,policyVersion:actor.policyVersion,scopeRevision:await revision(tx,actor.user.id),activeSelection:reports?null:locationId??(rows.length===1?rows[0].id:null),fixed:!reports&&rows.length===1};
}
