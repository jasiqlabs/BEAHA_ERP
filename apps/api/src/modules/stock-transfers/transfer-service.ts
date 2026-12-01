import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,requireActions} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {transferEndpoints,resolveScope,transferReadLocations} from '../locations/public.ts';
import {reviewTransferStock,dispatchTransferStock,canonicalTransferReceipt,receiveTransferStock} from '../inventory/public.ts';
import type {TransferPrepared,TransferStockLine} from '../inventory/public.ts';
import {createTransfer,editTransfer,dispatchTransfer,receiveTransfer,exact} from './transfer-input.ts';
import {ApiFault} from '../../platform/http-fault.ts';
export const VIEW='stock_transfers.view',CREATE='stock_transfers.create',EDIT='stock_transfers.edit',DISPATCH='stock_transfers.dispatch',RECEIVE='stock_transfers.receive',HISTORY='stock_transfers.history';
type Action=typeof CREATE|typeof EDIT|typeof DISPATCH|typeof RECEIVE;
type Req={token:unknown;csrf?:unknown};
export type Document={id:string;number:string;source_id:string;destination_id:string;source_type:string;destination_type:string;state:'DRAFT'|'IN_TRANSIT'|'RECEIVED';version:string;created_at:Date;updated_at:Date;dispatch_at:Date|null;receive_at:Date|null};
type Receipt={actor_id:string;action_key:Action;request_key:string;result_ref:string;result_version:string;authorized_leg_location_id:string;digest:Buffer;completed_at:Date};
type Line={id:string;stn_id:string;ordinal:number;sku_id:string;unit_id:string;entered_qty:string;base_qty:string;numerator:string;denominator:string};
export function visibleTransfers(tx:Tx,a:AuthorizedIdentity){
 const allowed=transferReadLocations(tx,a,VIEW).clearSelect().select('l.id');
 return tx<Document>('stock_transfers_document').where(function(){this.whereIn('source_id',allowed.clone()).orWhere(function(){this.whereNot('state','DRAFT').whereIn('destination_id',allowed.clone());});});
}
async function current(tx:Tx,a:AuthorizedIdentity,target:string,lock=false){const q=visibleTransfers(tx,a).where('id',target);const row=await (lock?q.forUpdate():q).first();if(!row)throw absent();return row;}
async function replayScope(tx:Tx,a:AuthorizedIdentity,action:Action,d:Document){
 requireActions(a,VIEW,action);
 if(action!==RECEIVE)await resolveScope(a,action,d.source_id,'HISTORICAL_READ',tx);
 if(action!==DISPATCH)await resolveScope(a,action,d.destination_id,'HISTORICAL_READ',tx);
}
async function previous(tx:Tx,a:AuthorizedIdentity,action:Action,key:string){return tx<Receipt>('stock_transfers_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
async function keyLock(tx:Tx,a:AuthorizedIdentity,action:Action,key:string){await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['stock-transfers|'+a.user.id+'|'+action+'|'+key]);}
async function result(tx:Tx,a:AuthorizedIdentity,action:Action,p:Receipt,d:Document){
 await replayScope(tx,a,action,d);if(p.authorized_leg_location_id!==(action===RECEIVE?d.destination_id:d.source_id))throw denied();
 return {state:'CONFIRMED' as const,resultRef:d.id,resultVersion:String(p.result_version),numberDisplay:'STN-'+String(d.number),originalState:action===RECEIVE?'RECEIVED' as const:action===DISPATCH?'IN_TRANSIT' as const:'DRAFT' as const,confirmedAt:p.completed_at.toISOString(),currentState:d.state,currentVersion:String(d.version)};
}
async function record(tx:Tx,a:AuthorizedIdentity,action:Action,key:string,d:Document,hash:Buffer,safeChanges:object){
 const version=String(d.version),event=action===CREATE?'CREATE':action===EDIT?'EDIT':action===DISPATCH?'DISPATCH':'RECEIVE',leg=action===RECEIVE?d.destination_id:d.source_id;
 await tx('stock_transfers_history').insert({id:randomUUID(),stn_id:d.id,action:event,actor_id:a.user.id,authorized_leg_location_id:leg,version,request_key:key,safe_changes:JSON.stringify(safeChanges)});
 await tx('stock_transfers_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,authorized_leg_location_id:leg,digest:hash,result_ref:d.id,result_version:version});
 noteWorkspaceChange(tx,d.source_id,'transfer');noteWorkspaceChange(tx,d.destination_id,'transfer');if(action===DISPATCH||action===RECEIVE)noteWorkspaceChange(tx,leg,'stock');
 const p=await previous(tx,a,action,key);if(!p)throw new Error('Transfer operation not recorded');return result(tx,a,action,p,d);
}
async function insertLines(tx:Tx,target:string,lines:readonly TransferPrepared[]){
 const rows=lines.map((l,i)=>({id:randomUUID(),stn_id:target,ordinal:i+1,sku_id:l.skuId,unit_id:l.unitId,entered_qty:l.qty,base_qty:l.baseQty,numerator:l.numerator,denominator:l.denominator}));
 await tx('stock_transfers_line').insert(rows);
 const units=lines.flatMap((l,i)=>l.unitRefs.map(u=>({stn_id:target,line_id:rows[i]!.id,unit_id:u})));if(units.length)await tx('stock_transfers_unit').insert(units);
}
export async function storedTransferLines(tx:Tx,target:string):Promise<TransferStockLine[]>{
 const rows=await tx<Line>('stock_transfers_line').where({stn_id:target}).orderBy('ordinal');
 const units=await tx('stock_transfers_unit').where({stn_id:target}).orderBy('unit_id').select('line_id','unit_id') as {line_id:string;unit_id:string}[];
 if(!rows.length||rows.length>100||units.length>500)throw new ApiFault(409,{code:'TRANSFER_LINES_INVALID',message:'Review the transfer lines before continuing.'});
 const map=new Map<string,string[]>();for(const u of units){const v=map.get(u.line_id)??[];v.push(u.unit_id);map.set(u.line_id,v);}
 return rows.map(l=>({lineRef:l.id,skuId:l.sku_id,unitId:l.unit_id,qty:String(l.entered_qty),baseQty:String(l.base_qty),numerator:String(l.numerator),denominator:String(l.denominator),unitRefs:map.get(l.id)??[]}));
}
export async function transferLocationObligation(locationId:string,tx:Tx):Promise<'BLOCKED'|'CLEAR'>{
 const d=await tx('stock_transfers_document').where('state','IN_TRANSIT').where(function(){this.where('source_id',locationId).orWhere('destination_id',locationId);}).first('id');return d?'BLOCKED':'CLEAR';
}
export class TransferService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 async create(req:Req,body:unknown){
  const x=createTransfer(body),action=CREATE,keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,action,null,x);
  return this.auth.authorize(req.token,{actions:[VIEW,action],exclusive:true,mutation:true,csrf:req.csrf},async(tx,a)=>{
   // Exclusive identity guard serializes grant changes, location deactivation and STN posting.
   const prior=await previous(tx,a,action,x.requestKey);
   if(prior){const d=await current(tx,a,prior.result_ref);await replayScope(tx,a,action,d);assertSamePayload(prior.digest,hash);return result(tx,a,action,prior,d);}
   const endpoints=await transferEndpoints(tx,a,action,x.sourceId,x.destinationId);await keyLock(tx,a,action,x.requestKey);
   const lines=await reviewTransferStock(tx,a,action,x.sourceId,x.destinationId,x.requestKey,x.lines);
   const target=randomUUID();
   await tx('stock_transfers_document').insert({id:target,source_id:endpoints.source.id,source_type:endpoints.source.type,destination_id:endpoints.destination.id,destination_type:endpoints.destination.type,created_by:a.user.id});
   await insertLines(tx,target,lines);const d=await current(tx,a,target);return record(tx,a,action,x.requestKey,d,hash,{lines:lines.length,policyVersion:a.policyVersion});
  });
 }
 async edit(req:Req,value:unknown,body:unknown){
  const target=id(value,'transferId'),x=editTransfer(body),action=EDIT,hash=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  return this.auth.authorize(req.token,{actions:[VIEW,action],exclusive:true,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const hint=await current(tx,a,target),p=await previous(tx,a,action,x.requestKey);
   if(p){if(p.result_ref!==target)throw denied();await replayScope(tx,a,action,hint);assertSamePayload(p.digest,hash);return result(tx,a,action,p,hint);}
   await transferEndpoints(tx,a,action,hint.source_id,hint.destination_id);const d=await current(tx,a,target,true);await keyLock(tx,a,action,x.requestKey);
   if(d.state!=='DRAFT')throw invalid('transfer','Only a draft transfer may be edited.');if(String(d.version)!==x.expectedVersion)throw stale();
   const lines=await reviewTransferStock(tx,a,action,d.source_id,d.destination_id,x.requestKey,x.lines);
   await tx('stock_transfers_unit').where({stn_id:target}).delete();await tx('stock_transfers_line').where({stn_id:target}).delete();await insertLines(tx,target,lines);
   const version=nextVersion(String(d.version));if(await tx('stock_transfers_document').where({id:target,version:d.version,state:'DRAFT'}).update({version,updated_at:tx.raw('clock_timestamp()')})!==1)throw stale();
   return record(tx,a,action,x.requestKey,{...d,version},hash,{lines:lines.length,policyVersion:a.policyVersion});
  });
 }
 async dispatch(req:Req,value:unknown,body:unknown){
  const target=id(value,'transferId'),x=dispatchTransfer(body),action=DISPATCH,keys=requireAdminKeys(this.env),hash=changeDigest(keys.operation,action,target,x);
  return this.auth.authorize(req.token,{actions:[VIEW,action],exclusive:true,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const hint=await current(tx,a,target),p=await previous(tx,a,action,x.requestKey);
   if(p){if(p.result_ref!==target)throw denied();await replayScope(tx,a,action,hint);assertSamePayload(p.digest,hash);return result(tx,a,action,p,hint);}
   await transferEndpoints(tx,a,action,hint.source_id,hint.destination_id);const d=await current(tx,a,target,true);await keyLock(tx,a,action,x.requestKey);
   if(d.state!=='DRAFT')throw new ApiFault(409,{code:'TRANSFER_ALREADY_DISPATCHED',message:'This transfer has already been dispatched. Refresh its status.'});
   if(String(d.version)!==x.expectedVersion)throw stale();
   const lines=await storedTransferLines(tx,target),stock=await dispatchTransferStock(tx,a,{sourceRef:target,numberDisplay:'STN-'+String(d.number),sourceId:d.source_id,destinationId:d.destination_id,requestKey:x.requestKey,lines},keys.operation);
   const version=nextVersion(String(d.version)),now=(await tx.raw('SELECT clock_timestamp() AS now')).rows[0].now as Date;
   if(await tx('stock_transfers_document').where({id:target,version:d.version,state:'DRAFT'}).update({state:'IN_TRANSIT',version,dispatch_by:a.user.id,dispatch_at:now,updated_at:now})!==1)throw stale();
   return record(tx,a,action,x.requestKey,{...d,state:'IN_TRANSIT',version,dispatch_at:now},hash,{lines:stock.lines,policyVersion:a.policyVersion});
  });
 }
 async receive(req:Req,value:unknown,body:unknown){
  const target=id(value,'transferId'),x=receiveTransfer(body),action=RECEIVE,keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[VIEW,action],exclusive:true,mutation:true,csrf:req.csrf},async(tx,a)=>{
   const hint=await current(tx,a,target),p=await previous(tx,a,action,x.requestKey);
   if(p&&p.result_ref!==target)throw denied();
   if(p){
    await replayScope(tx,a,action,hint);
    const lines=await storedTransferLines(tx,target),matched=await canonicalTransferReceipt(tx,a,lines,x.lines);
    const hash=changeDigest(keys.operation,action,target,{expectedVersion:x.expectedVersion,lines:matched});
    assertSamePayload(p.digest,hash);return result(tx,a,action,p,hint);
   }
   await transferEndpoints(tx,a,action,hint.source_id,hint.destination_id);
   const d=await current(tx,a,target,true);await keyLock(tx,a,action,x.requestKey);
   if(d.state!=='IN_TRANSIT')throw new ApiFault(409,{code:d.state==='RECEIVED'?'TRANSFER_ALREADY_RECEIVED':'TRANSFER_NOT_DISPATCHED',message:d.state==='RECEIVED'?'This transfer has already been received. Refresh its status.':'Only a dispatched transfer can be received.'});
   if(String(d.version)!==x.expectedVersion)throw stale();
   const lines=await storedTransferLines(tx,target),matched=await canonicalTransferReceipt(tx,a,lines,x.lines);
   const hash=changeDigest(keys.operation,action,target,{expectedVersion:x.expectedVersion,lines:matched});
   const stock=await receiveTransferStock(tx,a,{sourceRef:target,numberDisplay:'STN-'+String(d.number),sourceId:d.source_id,destinationId:d.destination_id,lines,matched},keys.operation);
   const version=nextVersion(String(d.version)),now=(await tx.raw('SELECT clock_timestamp() AS now')).rows[0].now as Date;
   if(await tx('stock_transfers_document').where({id:target,version:d.version,state:'IN_TRANSIT'}).update({state:'RECEIVED',version,receive_by:a.user.id,receive_at:now,updated_at:now})!==1)throw stale();
   return record(tx,a,action,x.requestKey,{...d,state:'RECEIVED',version,receive_at:now},hash,{lines:stock.lines,policyVersion:a.policyVersion});
  });
 }
 async operation(req:Req,keyValue:unknown,query:unknown){
  const key=id(keyValue,'requestKey'),x=exact(query,['action']),action=x.action;
  if(action!==CREATE&&action!==EDIT&&action!==DISPATCH&&action!==RECEIVE)throw invalid('action','Choose a valid transfer action.');
  return this.auth.authorize(req.token,{actions:[VIEW,action],interactive:true},async(tx,a)=>{const p=await previous(tx,a,action,key);if(!p)throw absent();return result(tx,a,action,p,await current(tx,a,p.result_ref));});
 }
}
