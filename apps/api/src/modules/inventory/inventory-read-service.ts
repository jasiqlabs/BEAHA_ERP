import {absent,denied,id,invalid,pageInput,searchText,prefixPattern,cursorBinding,decodeCursor,encodeCursor,requireAdminKeys,actorLabels} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {inventoryReadLocations,inventoryInwardLocation} from '../locations/public.ts';
import {inventoryStockProducts,inventoryInwardProducts,inventoryInwardUnits,inventoryMovementProducts} from '../products/public.ts';
import {permittedSerialUnit} from './inventory-serial-service.ts';
import {quantityText,quantityScaled} from './inventory-input.ts';
const STOCK='inventory.stock.view',MOVEMENT='inventory.movement.view',INWARD='inventory.inward',OUTWARD='inventory.outward';
type Req={token:unknown};
type Env=Readonly<Record<string,string|undefined>>;
type Action=typeof STOCK|typeof MOVEMENT;
type StockRow={sku_id:string;location_id:string;location_name:string;product_name:string;item_code:string;unit_label:string;available_qty:string;version:string|null;family_active:boolean;sku_active:boolean;serialized:boolean;anchor_key:string};
type MovementRow={id:string;sku_name:string;location_name:string;entry_number:string|null;kind:'INWARD'|'OUTWARD'|null;source_kind:'MANUAL_INWARD'|'MANUAL_OUTWARD'|'PURCHASE'|'STN_DISPATCH'|'STN_RECEIPT';actor_id:string;base_qty:string;available_delta:string;reason:string;to_state:string|null;occurred_at:Date;anchor_time:string};
function locations(value:unknown):string[]|undefined{
 if(value===undefined)return;
 if(typeof value!=='string'||value.length>3700)throw invalid('locationIds','Choose up to 100 assigned locations.');
 const refs=value.split(',').map(v=>id(v,'locationIds'));
 if(!refs.length||refs.length>100||new Set(refs).size!==refs.length)throw invalid('locationIds','Choose up to 100 distinct assigned locations.');
 return refs.sort();
}
async function permitted(tx:Tx,a:AuthorizedIdentity,action:Action,refs:string[]|undefined){
 const q=inventoryReadLocations(tx,a,action);
 if(refs){q.whereIn('l.id',refs);const rows=await q.clone();if(rows.length!==refs.length)throw denied();}
 return {scope:q};
}
function qty(v:string):string{return /^0(?:\.0{1,6})?$/.test(v)?'0':quantityText(quantityScaled(v));}
function signed(v:string):string{return v.startsWith('-')?'-'+qty(v.slice(1)):qty(v);}
function stockView(row:StockRow,a:AuthorizedIdentity){
 return {skuId:row.sku_id,locationId:row.location_id,locationName:row.location_name,productName:row.product_name+' · '+row.item_code,availableQty:qty(String(row.available_qty)),unitLabel:row.unit_label,version:row.version===null?'0':String(row.version),serialized:row.serialized,allowedActions:[STOCK,...(row.family_active&&row.sku_active&&a.actions.includes(INWARD)?[INWARD]:[]),...(row.family_active&&row.sku_active&&a.actions.includes(OUTWARD)?[OUTWARD]:[]),...(a.actions.includes(MOVEMENT)?[MOVEMENT]:[])]};
}
function dateOnly(value:unknown,field:string):string|undefined{
 if(value===undefined)return;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'||value>'9999-12-31')throw invalid(field,'Choose a valid date.');
 const d=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==value)throw invalid(field,'Choose a valid date.');
 return value;
}
/** US001 real stock and inward history. Later-owner state projections are not invented. */
export class InventoryReadService{
 private readonly auth:IdentityAuthService;private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.env=env;}
 async inwardOptions(req:Req,input:unknown){return this.entryOptions(req,input,INWARD);}
 async outwardOptions(req:Req,input:unknown){return this.entryOptions(req,input,OUTWARD);}
 private async entryOptions(req:Req,input:unknown,action:typeof INWARD|typeof OUTWARD){
  const {q,limit,cursor}=pageInput(input,['locationId','search']),locationId=id(q.locationId,'locationId'),search=searchText(q.search);
  const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{
   await inventoryInwardLocation(tx,a,locationId,action);
   const binding=cursorBinding(keys.cursor,a,action+'-options',{locationId,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=inventoryInwardProducts(a,tx,action);
   if(action===OUTWARD)query.join('inventory_balance as stock','stock.sku_id','s.id').where('stock.location_id',locationId).where('stock.available_qty','>',0).select('stock.available_qty');
   if(search){const pattern=prefixPattern(search);query.where(function(){this.whereRaw("s.item_code_key LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[pattern]).orWhere('s.barcode_key',search);});}
   if(anchor)query.whereRaw('(s.item_code_key,s.id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('s.item_code_key').orderBy('s.id').limit(limit+1) as {sku_id:string;family_id:string;item_code:string;item_code_key:string;product_name:string;serialized:boolean;available_qty?:string}[];
   const page=rows.slice(0,limit),last=page.at(-1),units=await inventoryInwardUnits(a,tx,page.map(r=>r.family_id),action);
   const byFamily=new Map<string,{unitId:string;name:string;numerator:string;denominator:string}[]>();
   for(const u of units){const list=byFamily.get(u.family_id)??[];list.push({unitId:u.unit_id,name:u.name,numerator:String(u.numerator),denominator:String(u.denominator)});byFamily.set(u.family_id,list);}
   return {items:page.map(r=>({skuId:r.sku_id,productName:r.product_name+' · '+r.item_code,serialized:r.serialized,units:byFamily.get(r.family_id)??[],...(action===OUTWARD?{availableQty:qty(String(r.available_qty))}:{})})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.item_code_key,last.sku_id]):null};
  });
 }
 async outwardUnits(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['locationId','skuId','search']),locationId=id(q.locationId,'locationId'),skuId=id(q.skuId,'skuId'),search=searchText(q.search);
  const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[OUTWARD],interactive:true},async(tx,a)=>{
   await inventoryInwardLocation(tx,a,locationId,OUTWARD);
   const product=await inventoryInwardProducts(a,tx,OUTWARD).where('s.id',skuId).first();
   if(!product||!product.serialized)throw absent();
   const binding=cursorBinding(keys.cursor,a,'inventory-outward-units',{locationId,skuId,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=tx('inventory_unit as u').where({'u.location_id':locationId,'u.sku_id':skuId,'u.state':'AVAILABLE'}).select('u.id','u.serial_display','u.serial_key');
   if(search)query.where(function(){this.where('u.serial_key',search.trim().toLowerCase());if(/^[0-9]{15}$/.test(search))this.orWhereExists(tx('inventory_imei as i').whereRaw('i.unit_id=u.id').where('i.imei',search).select('i.unit_id'));});
   if(anchor)query.whereRaw('(u.serial_key,u.id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('u.serial_key').orderBy('u.id').limit(limit+1) as {id:string;serial_display:string;serial_key:string}[],page=rows.slice(0,limit),last=page.at(-1);
   const imeis=page.length?await tx('inventory_imei').whereIn('unit_id',page.map(r=>r.id)).select('unit_id','imei').orderBy('imei') as {unit_id:string;imei:string}[]:[];
   return {items:page.map(r=>({unitRef:r.id,serialDisplay:r.serial_display,imeis:imeis.filter(i=>i.unit_id===r.id).map(i=>i.imei)})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.serial_key,last.id]):null};
  });
 }
 async stock(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['locationIds','skuId','search']),refs=locations(q.locationIds),skuId=q.skuId===undefined?undefined:id(q.skuId,'skuId'),search=searchText(q.search);
  const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[STOCK],interactive:true},async(tx,a)=>{
   const {scope}=await permitted(tx,a,STOCK,refs);
   const binding=cursorBinding(keys.cursor,a,'inventory-stock',{refs:refs??null,skuId:skuId??null,search,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const products=inventoryStockProducts(a,tx);
   if(skuId)products.where('s.id',skuId);
   if(search){const pattern=prefixPattern(search);products.where(function(){this.whereRaw("s.item_code_key LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[pattern]).orWhere('s.barcode_key',search);});}
   // Active goods without a movement are real known SKU/location pairs with zero
   // stock, not mock balances. Retain historical inactive goods with existing stock.
   const query=tx.from(scope.as('l')).crossJoin(products.as('p') as any).leftJoin('inventory_balance as b',function(){
    this.on('b.location_id','=','l.id').andOn('b.sku_id','=','p.sku_id');
   }).where(function(){this.where({'p.family_active':true,'p.sku_active':true}).orWhereNotNull('b.sku_id');})
    .select('p.sku_id','l.id as location_id','l.name as location_name','p.product_name','p.item_code','p.unit_label','p.serialized','p.family_active','p.sku_active','b.version')
    .select(tx.raw('coalesce(b.available_qty,0)::text AS available_qty'),tx.raw('l.id::text AS anchor_key'));
   if(anchor)query.whereRaw('(l.id,p.sku_id) > (?::uuid,?::uuid)',[id(anchor[0],'cursor'),anchor[1]]);
   const rows=await query.orderBy('l.id').orderBy('p.sku_id').limit(limit+1) as StockRow[],last=rows[limit-1];
   return {items:rows.slice(0,limit).map(row=>stockView(row,a)),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.anchor_key,last.sku_id]):null};
  });
 }
 async detail(req:Req,skuValue:unknown,input:unknown){
  const skuId=id(skuValue,'skuId'),{q}=pageInput(input,['locationId']);
  if(q.cursor!==undefined||q.limit!==undefined)throw invalid('request','Review the stock selection.');
  const locationId=id(q.locationId,'locationId');
  return this.auth.authorize(req.token,{actions:[STOCK],interactive:true},async(tx,a)=>{
   const {scope}=await permitted(tx,a,STOCK,[locationId]),loc=await scope.first() as {id:string;name:string}|undefined;
   if(!loc)throw denied();
   const product=await inventoryStockProducts(a,tx).where('s.id',skuId).first();
   if(!product)throw absent();
   const balance=await tx('inventory_balance').where({sku_id:skuId,location_id:locationId}).first('available_qty','version');
   return stockView({...product,sku_id:skuId,location_id:locationId,location_name:loc.name,available_qty:balance?.available_qty??'0',version:balance?.version??null,anchor_key:locationId},a);
  });
 }
 async movements(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['locationIds','skuId','from','to','unitRef']),refs=locations(q.locationIds),skuId=q.skuId===undefined?undefined:id(q.skuId,'skuId');
  const unitRef=q.unitRef===undefined?undefined:id(q.unitRef,'unitRef');
  const from=dateOnly(q.from,'from'),to=dateOnly(q.to,'to');
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
  const keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[MOVEMENT,...(unitRef?['inventory.serial.view']:[])],interactive:true},async(tx,a)=>{
   const {scope}=await permitted(tx,a,MOVEMENT,refs);
   if(unitRef){const unit=await permittedSerialUnit(tx,a,unitRef,refs);if(skuId&&unit.sku_id!==skuId)throw absent();}
   const binding=cursorBinding(keys.cursor,a,'inventory-movements',{refs:refs??null,unitRef:unitRef??null,skuId:skuId??null,from:from??null,to:to??null,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=tx('inventory_movement as m').join(scope.as('l'),'l.id','m.location_id')
    .leftJoin('inventory_entry as e','e.id','m.source_ref').leftJoin('inventory_entry_line as n',function(){this.on('n.id','=','m.line_ref').andOn('n.entry_id','=','e.id');})
    .leftJoin(inventoryMovementProducts(a,tx).as('p'),'p.sku_id','m.sku_id')
    .where(function(){this.whereIn('m.source_kind',['PURCHASE','STN_DISPATCH','STN_RECEIPT']).orWhere(function(){this.whereIn('m.source_kind',['MANUAL_INWARD','MANUAL_OUTWARD']).whereRaw("m.source_kind = 'MANUAL_' || e.kind").whereNotNull('n.id');});})
    .select('m.id',tx.raw("CASE WHEN m.source_kind IN ('PURCHASE','STN_DISPATCH','STN_RECEIPT') THEN coalesce(p.sku_label,'Product unavailable') ELSE n.sku_name END AS sku_name"),'l.name as location_name','e.number as entry_number','e.kind','m.source_kind','m.actor_id','m.base_qty','m.available_delta','m.reason','m.to_state','m.occurred_at')
    .select(tx.raw(`to_char(m.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS anchor_time`));
   if(skuId)query.where('m.sku_id',skuId);
   if(unitRef)query.where('m.unit_id',unitRef);
   if(from)query.whereRaw("m.occurred_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[from]);
   if(to)query.whereRaw("m.occurred_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[to]);
   if(anchor)query.whereRaw('(m.occurred_at < ?::timestamptz OR (m.occurred_at = ?::timestamptz AND m.id > ?::uuid))',[anchor[0],anchor[0],anchor[1]]);
   const rows=await query.orderBy('m.occurred_at','desc').orderBy('m.id').limit(limit+1) as MovementRow[],page=rows.slice(0,limit),last=page.at(-1);
   const names=await actorLabels(tx,page.map(r=>r.actor_id));
   return {items:page.map(r=>({businessRef:r.source_kind==='PURCHASE'?'Purchase receipt':r.source_kind==='STN_DISPATCH'||r.source_kind==='STN_RECEIPT'?(r.reason.match(/STN-[1-9][0-9]{0,18}$/)?.[0]??'Stock transfer'):(r.kind==='INWARD'?'SI-':'SO-')+String(r.entry_number),skuLabel:r.sku_name,qty:qty(String(r.base_qty)),availableDelta:signed(String(r.available_delta)),reason:r.reason,stateLabel:r.to_state==='AVAILABLE'?'Available':r.to_state==='UNAVAILABLE'?'Removed':r.to_state==='IN_TRANSIT'?'In transit':null,locationName:r.location_name,at:new Date(r.occurred_at).toISOString(),actorDisplay:names.get(r.actor_id)??'Unavailable'})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.anchor_time,last.id]):null};
  });
 }
}
