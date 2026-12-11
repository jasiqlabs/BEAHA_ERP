import type {LocationContext,LocationOption} from '@beaha/contracts';

const key='beaha-working-location-preference-v1';
type StoragePort=Pick<Storage,'getItem'|'setItem'|'removeItem'>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function browserStorage():StoragePort|undefined{try{return typeof window==='undefined'?undefined:window.sessionStorage;}catch{return undefined;}}
/** A tab-local, actor-bound preference only. Never a name, permission, token or record. */
export function clearWorkingLocationPreference(storage=browserStorage()){try{storage?.removeItem(key);}catch{/* selection remains usable */}}
export function readWorkingLocationPreference(actor:string,storage=browserStorage()):string|undefined{
 try{
  const raw=storage?.getItem(key);if(!raw)return;
  const v=JSON.parse(raw);
  if(!v||v.actor!==actor||typeof v.locationId!=='string'||!uuid.test(v.locationId)){clearWorkingLocationPreference(storage);return;}
  return v.locationId;
 }catch{clearWorkingLocationPreference(storage);return;}
}
export function rememberWorkingLocation(actor:string,locationId:string,storage=browserStorage()){
 if(!uuid.test(actor)||!uuid.test(locationId))return;
 try{storage?.setItem(key,JSON.stringify({actor,locationId}));}catch{/* selection remains usable */}
}
/** The existing server-validated context must confirm the exact requested or sole fixed location. */
export function confirmedWorkingLocation(context:LocationContext,policyVersion:string,requestedId?:string):LocationOption|undefined{
 if(context.policyVersion!==policyVersion)return;
 const id=requestedId??(context.fixed?context.activeSelection:undefined);
 if(!id||context.activeSelection!==id)return;
 return [...context.branches,...context.warehouses].find(row=>row.id===id&&row.active);
}
/** Do not move a live/unknown operation. A generic inherited interruption allows
 * establishing the first read context to inspect the old record; mutation recovery
 * continues to block new submissions until the original outcome is acknowledged. */
export function locationChangeBlocked(pending:boolean,interrupted:boolean,currentId?:string,requestedId?:string){
 return pending||(interrupted&&!!currentId&&currentId!==requestedId);
}
