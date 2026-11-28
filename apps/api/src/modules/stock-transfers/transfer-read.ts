import {absent,denied,id,invalid,pageInput,searchText,prefixPattern,cursorBinding,encodeCursor,decodeCursor,requireAdminKeys,actorLabels} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {transferReadLocations,transferEndpointLabels,resolveScope} from '../locations/public.ts';
import {transferLineLabels} from '../products/public.ts';
import {transferDocumentUnits,transferStockOptions,transferUnitOptions} from '../inventory/public.ts';
import {VIEW,CREATE,EDIT,DISPATCH,RECEIVE,HISTORY,visibleTransfers,storedTransferLines} from './transfer-service.ts';
import type {Document} from './transfer-service.ts';
type Req={token:unknown};type Env=Readonly<Record<string,string|undefined>>;
function dateOnly(v:unknown,field:string){if(v===undefined)return undefined;if(typeof v!=='string'||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)||v<'1900-01-01'||v>'9998-12-31')throw invalid(field,'Choose a valid date.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid date.');return v;}
function filters(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('locationIds','Choose up to 100 assigned locations.');const ids=v.split(',').map(x=>id(x,'locationIds'));if(ids.length>100||new Set(ids).size!==ids.length)throw invalid('locationIds','Choose distinct assigned locations.');return ids.sort();}
function actionOf(v:unknown){if(v!==CREATE&&v!==EDIT)throw invalid('action','Choose a valid transfer action.');return v;}
const qty=(v:string)=>v.includes('.')?v.replace(/0+$/,'').replace(/\.$/,''):v;
async function summaries(tx:Tx,a:AuthorizedIdentity,rows:Document[]){
 const refs=[...new Set(rows.flatMap(d=>[d.source_id,d.destination_id]))],labels=await transferEndpointLabels(tx,a,refs);
 const permitted=refs.length?await transferReadLocations(tx,a,VIEW).whereIn('l.id',refs).clearSelect().select('l.id') as {id:string}[]:[],allowed=new Set(permitted.map(r=>r.id));
 return rows.map(d=>{const s=labels.get(d.source_id),t=labels.get(d.destination_id);if(!s||!t)throw absent();const draft=d.state==='DRAFT',source=allowed.has(d.source_id),destination=allowed.has(d.destination_id),active=s.active&&t.active;
 const allowedActions=[VIEW,...(draft&&active&&source&&destination&&a.actions.includes(EDIT)?[EDIT]:[]),...(draft&&active&&source&&a.actions.includes(DISPATCH)?[DISPATCH]:[]),...(d.state==='IN_TRANSIT'&&active&&destination&&a.actions.includes(RECEIVE)?[RECEIVE]:[]),...(a.actions.includes(HISTORY)?[HISTORY]:[])];
 return {id:d.id,numberDisplay:'STN-'+String(d.number),sourceId:s.id,sourceName:s.name,sourceType:s.type,destinationId:t.id,destinationName:t.name,destinationType:t.type,state:d.state,version:String(d.version),createdAt:d.created_at.toISOString(),dispatchAt:d.dispatch_at?.toISOString()??null,receiveAt:d.receive_at?.toISOString()??null,allowedActions};});
}
export class TransferRead{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Env){}
 list(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['locationIds','state','from','to','numberSearch']),refs=filters(q.locationIds),from=dateOnly(q.from,'from'),to=dateOnly(q.to,'to'),rawNumber=searchText(q.numberSearch).toUpperCase(),state=q.state;
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
  if(state!==undefined&&state!=='DRAFT'&&state!=='IN_TRANSIT'&&state!=='RECEIVED')throw invalid('state','Choose a valid transfer status.');
  if(rawNumber&&!/^(?:STN-?)?[0-9]{0,19}$/.test(rawNumber))throw invalid('numberSearch','Enter a valid STN number.');
  const number=rawNumber?('STN-'+rawNumber.replace(/^STN-?/,'')):'';
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[VIEW],interactive:true},async(tx,a)=>{
   if(refs){const permitted=await transferReadLocations(tx,a,VIEW).whereIn('l.id',refs);if(permitted.length!==refs.length)throw denied();}
   const binding=cursorBinding(key,a,'stock-transfers',{refs:refs??null,state:state??null,from:from??null,to:to??null,number,limit}),anchor=decodeCursor(key,binding,cursor);
   const b=visibleTransfers(tx,a);
   if(refs)b.where(function(){this.whereIn('source_id',refs).orWhere(function(){this.whereNot('state','DRAFT').whereIn('destination_id',refs);});});
   if(state)b.where('state',state);
   if(from)b.whereRaw("created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[from]);
   if(to)b.whereRaw("created_at < ((?::date + interval '1 day') AT TIME ZONE 'Asia/Kolkata')",[to]);
   if(number)b.whereRaw("('STN-' || number::text) LIKE ? ESCAPE '!'",[prefixPattern(number)]);
   if(anchor)b.whereRaw('(created_at,id) < (?::timestamptz,?::uuid)',anchor);
   const rows=await b.select('*',tx.raw("to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') || '+00' AS anchor_time")).orderBy('created_at','desc').orderBy('id','desc').limit(limit+1) as (Document&{anchor_time:string})[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:await summaries(tx,a,page),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.anchor_time,last.id]):null};
  });
 }
 detail(req:Req,value:unknown){
  const target=id(value,'transferId');
  return this.auth.authorize(req.token,{actions:[VIEW],interactive:true},async(tx,a)=>{
   const row=await visibleTransfers(tx,a).where('id',target).forShare().first();if(!row)throw absent();
   const summary=(await summaries(tx,a,[row]))[0]!,lines=await storedTransferLines(tx,target),labels=await transferLineLabels(a,tx,lines),units=await transferDocumentUnits(tx,a,lines.flatMap(l=>[...(l.unitRefs??[])]));
   return {...summary,lines:lines.map(l=>{const product=labels.products.get(l.skuId),unit=labels.units.get(l.unitId);if(!product||!unit)throw absent();return {lineId:l.lineRef,skuId:l.skuId,unitId:l.unitId,productName:product.productName+' · '+product.itemCode,unitLabel:unit,qty:qty(l.qty),baseQty:qty(l.baseQty),numerator:l.numerator,denominator:l.denominator,serialized:product.serialized,units:(l.unitRefs??[]).map(ref=>{const u=units.get(ref);if(!u)throw absent();return u;})};})};
  });
 }
 history(req:Req,value:unknown,input:unknown){
  const target=id(value,'transferId'),{limit,cursor}=pageInput(input),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[VIEW,HISTORY],interactive:true},async(tx,a)=>{
   const d=await visibleTransfers(tx,a).where('id',target).forShare().first();if(!d)throw absent();
   const binding=cursorBinding(key,a,'transfer-history',{target,limit}),anchor=decodeCursor(key,binding,cursor);
   const q=tx('stock_transfers_history').where({stn_id:target}).select('id','actor_id','authorized_leg_location_id','action','at','version');
   if(anchor){if(!/^[1-9][0-9]{0,18}$/.test(anchor[0])||BigInt(anchor[0])>9223372036854775807n)throw invalid('cursor','Refresh history.');q.whereRaw('(version,id) < (?::bigint,?::uuid)',anchor);}
   const rows=await q.orderBy('version','desc').orderBy('id','desc').limit(limit+1) as {id:string;actor_id:string;authorized_leg_location_id:string;action:'CREATE'|'EDIT'|'DISPATCH'|'RECEIVE';at:Date;version:string}[],page=rows.slice(0,limit),last=page.at(-1);
   const actors=await actorLabels(tx,page.map(r=>r.actor_id)),labels=await transferEndpointLabels(tx,a,[d.source_id,d.destination_id]);
   const items=page.map(r=>{
    const location=labels.get(r.authorized_leg_location_id),expected=r.action==='RECEIVE'?d.destination_id:d.source_id;
    if(!location||r.authorized_leg_location_id!==expected)throw absent();
    const actionLabel=r.action==='CREATE'?'Draft created':r.action==='EDIT'?'Draft edited':r.action==='DISPATCH'?'Dispatched':'Received';
    const summary=r.action==='CREATE'?'Draft created at '+location.name:r.action==='EDIT'?'Draft lines reviewed at '+location.name:r.action==='DISPATCH'?'Stock dispatched from '+location.name:'Full matching stock received at '+location.name;
    return {at:r.at.toISOString(),actorDisplay:actors.get(r.actor_id)??'Authorized operator',actionLabel,summary};
   });
   return {items,nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[String(last.version),last.id]):null};
  });
 }
 options(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['action','sourceId','search']),action=q.action===VIEW?VIEW:actionOf(q.action),sourceId=q.sourceId===undefined?null:id(q.sourceId,'sourceId'),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  if(action===VIEW&&sourceId)throw invalid('sourceId','Choose a location filter without a transfer source.');
  return this.auth.authorize(req.token,{actions:action===VIEW?[VIEW]:[VIEW,action],interactive:true},async(tx,a)=>{
   const b=transferReadLocations(tx,a,action);
   if(sourceId){const s=await resolveScope(a,action,sourceId,'CURRENT_READ',tx);b.whereNot('l.id',sourceId);if(s.type==='WAREHOUSE')b.where('l.type','BRANCH');}
   const binding=cursorBinding(key,a,'transfer-endpoints',{action,sourceId,search,limit}),anchor=decodeCursor(key,binding,cursor);
   if(search)b.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)b.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await b.select(tx.raw('lower(l.name) as name_key')).orderByRaw('lower(l.name)').orderBy('l.id').limit(limit+1) as {id:string;name:string;type:'BRANCH'|'WAREHOUSE';name_key:string}[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(x=>({id:x.id,name:x.name,type:x.type})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.name_key,last.id]):null};
  });
 }
 products(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['action','sourceId','destinationId','search']),action=actionOf(q.action),source=id(q.sourceId,'sourceId'),destination=id(q.destinationId,'destinationId'),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[VIEW,action],interactive:true},(tx,a)=>transferStockOptions(tx,a,action,source,destination,search,limit,cursor,key));
 }
 units(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['action','sourceId','destinationId','skuId','search']),action=actionOf(q.action),source=id(q.sourceId,'sourceId'),destination=id(q.destinationId,'destinationId'),skuId=id(q.skuId,'skuId'),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[VIEW,action],interactive:true},(tx,a)=>transferUnitOptions(tx,a,action,source,destination,skuId,search,limit,cursor,key));
 }
}
