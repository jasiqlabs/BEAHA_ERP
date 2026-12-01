import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
type Purpose='complaints.lookup'|'complaints.create'|'complaints.edit';
type Row={id:string;sku_id:string;serial_display:string;state:string;sold_sale_ref:string|null};
async function scope(tx:Tx,a:AuthorizedIdentity,branchId:string,purpose:Purpose){
 if(!['complaints.lookup','complaints.create','complaints.edit'].includes(purpose))throw denied();
 requireActions(a,'complaints.view','complaints.lookup',purpose);
 const s=await resolveScope(a,purpose,id(branchId,'branchId'),purpose==='complaints.lookup'?'CURRENT_READ':'ACTIVE_WRITE',tx);
 if(s.type!=='BRANCH')throw denied();return s.id;
}
async function project(tx:Tx,rows:Row[]){
 if(!rows.length)return [];
 const imeis=await tx('inventory_imei').whereIn('unit_id',rows.map(r=>r.id)).select('unit_id','imei').orderBy('imei') as {unit_id:string;imei:string}[];
 return rows.map(r=>({unitRef:r.id,skuId:r.sku_id,serialDisplay:r.serial_display,imeis:imeis.filter(i=>i.unit_id===r.id).map(i=>i.imei),soldSaleRef:r.state==='SOLD'?r.sold_sale_ref:null}));
}
/** Exact current branch only, no stock balances, price, photos or unrelated device history. */
export async function complaintPhysicalMatches(tx:Tx,a:AuthorizedIdentity,branchId:string,identifier:string){
 const location=await scope(tx,a,branchId,'complaints.lookup');
 if(typeof identifier!=='string'||!identifier.trim()||identifier.length>120)throw invalid('identifier','Enter a serial number or IMEI.');
 const q=tx('inventory_unit as u').where('u.location_id',location).select('u.id','u.sku_id','u.serial_display','u.state','u.sold_sale_ref');
 q.where(function(){this.whereRaw('u.serial_key=lower(?)',[identifier.trim()]);if(/^[0-9]{15}$/.test(identifier))this.orWhereExists(tx('inventory_imei as i').whereRaw('i.unit_id=u.id').where('i.imei',identifier).select('i.unit_id'));});
 const rows=await q.orderBy('u.id').limit(51) as Row[];
 if(rows.length>50)throw invalid('identifier','Enter a more specific device identifier.');
 return project(tx,rows);
}
export async function complaintPhysicalIdentity(tx:Tx,a:AuthorizedIdentity,branchId:string,unitId:string,purpose:'complaints.create'|'complaints.edit'){
 const location=await scope(tx,a,branchId,purpose);
 const r=await tx('inventory_unit').where({id:id(unitId,'unitId'),location_id:location}).select('id','sku_id','serial_display','state','sold_sale_ref').forShare().first() as Row|undefined;
 if(!r)throw denied();
 return (await project(tx,[r]))[0]!;
}
