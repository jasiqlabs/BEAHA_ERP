import {absent,denied,id,invalid,pageInput,searchText,prefixPattern,queryActive,cursorBinding,encodeCursor,decodeCursor,requireAdminKeys,actorLabels} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {deliveryBranches} from '../locations/public.ts';
import {deliveryDate} from './delivery-input.ts';
import {D,input} from './delivery-service.ts';
import type {DeliveryReq,BookingRow,TypeRow} from './delivery-service.ts';
type Env=Readonly<Record<string,string|undefined>>;
type ReadRow=BookingRow&{branch_name:string;branch_active:boolean;date_display:string};
function branches(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('branchIds','Choose up to 100 assigned branches.');const ids=v.split(',').map(x=>id(x,'branchIds'));if(ids.length>100||new Set(ids).size!==ids.length)throw invalid('branchIds','Choose distinct assigned branches.');return ids.sort();}
function date(v:unknown){return v===undefined?undefined:input(()=>deliveryDate(v));}
function summary(a:AuthorizedIdentity,b:ReadRow){
 const actions=[D.view,...(b.state==='PENDING'&&b.branch_active&&a.actions.includes(D.edit)?[D.edit]:[]),...(b.state==='PENDING'&&b.branch_active&&a.actions.includes(D.dispatch)?[D.dispatch]:[]),...(b.state==='DISPATCHED'&&b.branch_active&&a.actions.includes(D.deliver)?[D.deliver]:[]),...(a.actions.includes(D.history)?[D.history]:[]),...(b.photo_id&&a.actions.includes(D.photoView)?[D.photoView]:[])];
 return {id:b.id,number:'DB-'+String(b.number),branchName:b.branch_name,customerName:b.customer_name,mobileDisplay:'+91 ••••••'+b.mobile_e164.slice(-4),address:b.address,deliveryDate:b.date_display,typeName:b.type_name_snapshot,state:b.state,version:String(b.version),allowedActions:actions};
}
async function filteredBranches(tx:Tx,a:AuthorizedIdentity,action:string,refs:string[]|undefined){
 const q=deliveryBranches(tx,a,action);
 if(refs){const allowed=await q.clone().whereIn('l.id',refs).clearSelect().select('l.id');if(allowed.length!==refs.length)throw denied();q.whereIn('l.id',refs);}
 // QueryBuilder is thenable: return inside a plain object, never await it.
 return {query:q};
}
function bookingQuery(tx:Tx,scope:ReturnType<typeof deliveryBranches>,detail=false){
 const q=tx('delivery_booking as b').join(scope.as('s'),'s.id','b.branch_id').select('b.id','b.number','b.branch_id','b.customer_name','b.mobile_e164','b.address','b.type_name_snapshot','b.photo_id','b.state','b.version','s.name as branch_name','s.active as branch_active',tx.raw("to_char(b.delivery_date,'YYYY-MM-DD') AS date_display"));
 if(detail)q.select('b.customer_id','b.type_id','b.instructions');return q;
}
function dateScope<T extends {where:(...args:any[])=>any}>(b:T,from:string|undefined,to:string|undefined){if(from)b.where('b.delivery_date','>=',from);if(to)b.where('b.delivery_date','<=',to);return b;}
export class DeliveryRead{
 private readonly auth:IdentityAuthService;
 private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.env=env;}
 types(req:DeliveryReq,raw:unknown){
  const {q,limit,cursor}=pageInput(raw,['search','active']),search=searchText(q.search),requested=queryActive(q.active),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{interactive:true},async(tx,a)=>{
   const full=a.actions.includes(D.typeView);
   if(!full&&!(requested===true&&(a.actions.includes(D.create)||a.actions.includes(D.edit)||a.actions.includes('sales.pos.complete')&&a.actions.includes('sales.pos.quote'))))throw denied();
   const b=tx('delivery_type').select('id','name','active','version','name_key');
   if(requested!==undefined)b.where('active',requested);
   if(search)b.whereRaw("name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   const bind=cursorBinding(key,a,'delivery-types',{search,active:requested??null,limit,full}),anchor=decodeCursor(key,bind,cursor);
   if(anchor)b.whereRaw('(name_key,id) > (?,?::uuid)',anchor);
   const rows=await b.orderBy('name_key').orderBy('id').limit(limit+1) as (TypeRow&{name_key:string})[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(x=>({id:x.id,name:x.name,...(full?{active:x.active,version:String(x.version),allowedActions:[D.typeView,...(a.role.protected&&a.actions.includes(D.typeManage)?[D.typeManage]:[])]}:{})})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.name_key,last.id]):null};
  });
 }
 branches(req:DeliveryReq,raw:unknown){
  const {q,limit,cursor}=pageInput(raw,['action','search']),action=q.action,search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  if(action!==D.view&&action!==D.create&&action!==D.edit&&action!==D.dashboard)throw denied();
  return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{
   const b=deliveryBranches(tx,a,action,action===D.create||action===D.edit).select(tx.raw('lower(l.name) AS sort_name'));
   if(search)b.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   const bind=cursorBinding(key,a,'delivery-branches',{action,search,limit}),anchor=decodeCursor(key,bind,cursor);if(anchor)b.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await b.orderByRaw('lower(l.name)').orderBy('l.id').limit(limit+1) as {id:string;name:string;active:boolean;sort_name:string}[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(x=>({id:x.id,name:x.name,active:x.active})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_name,last.id]):null};
  });
 }
 list(req:DeliveryReq,raw:unknown){
  const {q,limit,cursor}=pageInput(raw,['branchIds','from','to','state','search','scheduled']),refs=branches(q.branchIds),from=date(q.from),to=date(q.to),search=searchText(q.search),state=q.state,scheduled=queryActive(q.scheduled),key=requireAdminKeys(this.env).cursor;
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start.');
  if(scheduled===true&&state!==undefined&&state!=='PENDING')throw invalid('state','Scheduled bookings must be pending.');
  if(state!==undefined&&state!=='PENDING'&&state!=='DISPATCHED'&&state!=='DELIVERED')throw invalid('state','Choose a delivery status.');
  return this.auth.authorize(req.token,{actions:[D.view],interactive:true},async(tx,a)=>{
   const {query:scope}=await filteredBranches(tx,a,D.view,refs);
   const b=bookingQuery(tx,scope);
   dateScope(b,from,to);if(state)b.where('b.state',state);if(scheduled===true)b.where('b.state','PENDING').whereRaw("b.delivery_date > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date");
   if(search)b.where(function(){this.whereRaw("lower(b.customer_name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereRaw("('DB-'||b.number::text) LIKE upper(?) ESCAPE '!'",[prefixPattern(search)]);});
   const bind=cursorBinding(key,a,'delivery-bookings',{refs:refs??null,from:from??null,to:to??null,state:state??null,scheduled:scheduled??null,search,limit}),anchor=decodeCursor(key,bind,cursor);
   if(anchor){input(()=>deliveryDate(anchor[0]));b.whereRaw('(b.delivery_date,b.id) < (?::date,?::uuid)',anchor);}
   const rows=await b.orderBy('b.delivery_date','desc').orderBy('b.id','desc').limit(limit+1) as ReadRow[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(x=>summary(a,x)),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.date_display,last.id]):null};
  });
 }
 dashboard(req:DeliveryReq,raw:unknown){
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!['branchIds','from','to'].includes(k)))throw invalid('request','Review the dashboard filters.');
  const q=raw as Record<string,unknown>,refs=branches(q.branchIds),from=date(q.from),to=date(q.to);
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start.');
  return this.auth.authorize(req.token,{actions:[D.dashboard],interactive:true},async(tx,a)=>{
   const {query:scope}=await filteredBranches(tx,a,D.dashboard,refs);
   const b=dateScope(tx('delivery_booking as b').join(scope.as('s'),'s.id','b.branch_id'),from,to);
   const row=await b.select(tx.raw("count(*)::text AS total, count(*) FILTER (WHERE b.state='PENDING')::text AS pending, count(*) FILTER (WHERE b.state='DISPATCHED')::text AS dispatched, count(*) FILTER (WHERE b.state='DELIVERED')::text AS completed, count(*) FILTER (WHERE b.state='PENDING' AND b.delivery_date > (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date)::text AS scheduled")).first() as {total:string;pending:string;dispatched:string;completed:string;scheduled:string};
   return row;
  });
 }
 detail(req:DeliveryReq,value:unknown){
  const target=id(value,'bookingId');
  return this.auth.authorize(req.token,{actions:[D.view],interactive:true},async(tx,a)=>{
   const b=await bookingQuery(tx,deliveryBranches(tx,a,D.view),true).where('b.id',target).first() as ReadRow|undefined;if(!b)throw absent();
   return {...summary(a,b),branchId:b.branch_id,customerId:b.customer_id,mobile:b.mobile_e164,address:b.address,typeId:b.type_id,instructions:b.instructions,photoAvailable:!!b.photo_id&&a.actions.includes(D.photoView),...(a.actions.includes(D.photoView)||b.state==='PENDING'&&a.actions.includes(D.edit)&&a.actions.includes(D.photoUpload)?{photoAttached:!!b.photo_id}:{})};
  });
 }
 history(req:DeliveryReq,value:unknown){
  const target=id(value,'bookingId');
  return this.auth.authorize(req.token,{actions:[D.view,D.history],interactive:true},async(tx,a)=>{
   const b=await tx('delivery_booking').where({id:target}).whereIn('branch_id',deliveryBranches(tx,a,D.view).clearSelect().select('l.id')).first('id');if(!b)throw absent();
   const rows=await tx('delivery_status_history').where({booking_id:target}).orderBy('at').orderBy('id').limit(4).select('actor_id','from_state','to_state','at') as {actor_id:string;from_state:string|null;to_state:string;at:Date}[];
   if(rows.length>3)throw Error('Invalid delivery history');
   const names=await actorLabels(tx,rows.map(x=>x.actor_id));
   return {items:rows.map(x=>({at:x.at.toISOString(),actorDisplay:names.get(x.actor_id)??'Former staff',fromState:x.from_state,toState:x.to_state}))};
  });
 }
}
