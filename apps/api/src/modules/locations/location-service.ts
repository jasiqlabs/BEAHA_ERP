import {randomUUID} from 'node:crypto';
import {scopeTarget,actorLabels} from '../identity/public.ts';
import {checkObligations} from './location-obligations.ts';
import type {LocationObligationCheck} from './location-obligations.ts';
import {grantReview,applyGrants,parseGrants,contextOptions} from './location-grants.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {directorySummary} from '../../platform/directory-summary.ts';
import {IdentityAuthService,requireAdminKeys,changeDigest,bumpPolicy,id,requireActions,absent,denied,stale,invalid,nextVersion,cursorBinding,encodeCursor,decodeCursor,assertSamePayload} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {LocationInputError,parseLocationCreate,parseLocationPatch,parseRegistrationInput,parseRegistrationLink,parseDirectoryQuery,locationNamePrefix,parseLocationAssociation,associationPair,requireAssociationChange} from './location-input.ts';
import {L,limitLocations,limitRegistrations,scopedLocation,visibleRegistration,registrationManageContext,registrationManageContextForVisible,currentGrantContext,locationView,registrationView} from './location-policy.ts';
import type {LocationRow,RegistrationRow} from './location-policy.ts';

type Request={token:unknown;csrf?:unknown};
// Preserve earlier core location prefixes without touching an uninstalled enhancement table.
async function requireAssociationSchema(tx:Tx){
 if(!await tx('knex_migrations').where({name:'086_locations_associations.mjs'}).first('name'))throw new ApiFault(503,{code:'ASSOCIATIONS_UNAVAILABLE',message:'Related locations are not available yet. Contact your administrator.'});
}
type Kind='LOCATION'|'REGISTRATION'|'GRANTS';
type Receipt={actor_id:string;action_key:string;request_key:string;result_kind:Kind;result_ref:string;result_version:string;context_refs:string[];payload_digest:Buffer};
function validated<T>(fn:()=>T):T{try{return fn();}catch(e){if(e instanceof LocationInputError)throw invalid(e.field,e.message);throw e;}}
function mapWriteError(e:unknown):never{
 if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e){
  if(e.constraint==='locations_location_type_name_key')throw new ApiFault(409,{code:'NAME_IN_USE',field:'name',message:'This location name is already in use for the selected type. Choose another name.'});
  if(e.constraint==='locations_registration_gstin_key')throw new ApiFault(409,{code:'REGISTRATION_IN_USE',field:'gstin',message:'This registration is already configured. Ask an authorized administrator.'});
 }throw e;
}
async function receiptAccess(tx:Tx,actor:AuthorizedIdentity,action:string,op:Receipt){
 if(!op.context_refs.length&&!actor.role.protected)throw denied();
 if(!actor.role.protected&&op.context_refs.length){const granted=await tx('locations_user_grant').where({user_id:actor.user.id}).whereIn('location_id',op.context_refs).pluck('location_id') as string[];if(granted.length!==op.context_refs.length)throw denied();}
 if(action===L.associationManage)requireActions(actor,L.view,L.edit,L.associationManage);
 if(op.result_kind==='LOCATION'&&action===L.status)requireActions(actor,L.view,L.status);
 if(op.result_kind==='LOCATION'&&action!==L.create&&action!==L.status)requireActions(actor,L.view,L.edit);
 if(op.result_kind==='LOCATION'){requireActions(actor,L.view);return locationView(await scopedLocation(tx,actor,op.result_ref),actor);}
 if(op.result_kind==='GRANTS'){await scopeTarget(tx,actor,op.result_ref);return {userId:op.result_ref,revision:String(op.result_version)};}
 if(op.result_kind==='REGISTRATION'){if(action===L.registrationManage)await registrationManageContext(tx,actor,op.result_ref);return registrationView(await visibleRegistration(tx,actor,op.result_ref));}
 throw absent();
}
async function previous(tx:Tx,actor:AuthorizedIdentity,action:string,key:string,hash:Buffer){
 const op=await tx<Receipt>('locations_operation').where({actor_id:actor.user.id,action_key:action,request_key:key}).first();
 if(!op)return;assertSamePayload(op.payload_digest,hash);return op;
}
async function finish(tx:Tx,actor:AuthorizedIdentity,action:string,key:string,hash:Buffer,kind:Kind,ref:string,version:string,context:string[],changes:Record<string,unknown>){
 const policy=await bumpPolicy(tx);
 await tx('locations_audit').insert({id:randomUUID(),actor_id:actor.user.id,action_key:action,target_kind:kind,target_ref:ref,safe_changes:JSON.stringify(changes),policy_version:policy,request_key:key});
 await tx('locations_operation').insert({actor_id:actor.user.id,action_key:action,request_key:key,payload_digest:hash,result_kind:kind,result_ref:ref,result_version:version,context_refs:[...new Set(context)].sort()});
 return policy;
}
export class LocationService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 private readonly obligationChecks:readonly LocationObligationCheck[];
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,obligationChecks:readonly LocationObligationCheck[]){
  this.auth=auth;this.env=env;this.obligationChecks=obligationChecks;
 }
 async list(req:Request,input:unknown){
  const x=validated(()=>parseDirectoryQuery(input,'locations',true)),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{actions:[L.view],interactive:true},async(tx,actor)=>{
   const binding=cursorBinding(keys.cursor,actor,'locations',{...x,cursor:undefined}),anchor=decodeCursor(keys.cursor,binding,x.cursor);
   const q=limitLocations(tx<LocationRow>('locations_location as l').select('l.*'),tx,actor);
   if(x.associatedLocationId){
     if(!('type'in x)||!x.type)throw invalid('type','Choose a location type.');
     const other=await scopedLocation(tx,actor,x.associatedLocationId);
     if(other.type===x.type)throw invalid('associatedLocationId','Choose an associated location of the other type.');
     await requireAssociationSchema(tx);
     const own=x.type==='BRANCH'?'branch_id':'warehouse_id',related=x.type==='BRANCH'?'warehouse_id':'branch_id';
     q.whereIn('l.id',tx('locations_warehouse_association').where({[related]:other.id,linked:true}).select(own));
   }
   if(x.registrationLink){requireActions(actor,L.registrationView);if(x.registrationLink==='linked')q.whereNotNull('l.registration_id');else q.whereNull('l.registration_id');}
   if('type'in x&&x.type)q.where('l.type',x.type);if(x.status)q.where('l.active',x.status==='active');
   if(x.search)q.whereRaw("l.name_key LIKE lower(?) ESCAPE '!'",[locationNamePrefix(x.search)]);
   const totals=x.includeSummary?await directorySummary(tx,q,'l'):undefined;
   if(anchor)q.whereRaw(x.sort==='desc'?'(l.name_key,l.id) < (?,?::uuid)':'(l.name_key,l.id) > (?,?::uuid)',anchor);
   const rows=await q.orderBy('l.name_key',x.sort??'asc').orderBy('l.id',x.sort??'asc').limit(x.limit+1) as LocationRow[],last=rows.length>x.limit?rows[x.limit-1]:undefined;
   return {items:rows.slice(0,x.limit).map(row=>locationView(row,actor)),nextCursor:last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null,...(totals?{summary:totals}:{})};
  });
 }
 async detail(req:Request,value:unknown){
  const target=id(value);return this.auth.authorize(req.token,{actions:[L.view],interactive:true},async(tx,actor)=>locationView(await scopedLocation(tx,actor,target),actor));
 }
 async associations(req:Request,value:unknown,input:unknown){
  const target=id(value);
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>k!=='cursor'&&k!=='limit'))throw invalid('request','Review the related locations request.');
  const x=validated(()=>parseDirectoryQuery(input,'locations')),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[L.view],interactive:true},async(tx,actor)=>{
   const row=await scopedLocation(tx,actor,target);
   await requireAssociationSchema(tx);
   const binding=cursorBinding(key,actor,'location-associations',{target,limit:x.limit}),anchor=decodeCursor(key,binding,x.cursor);
   const own=row.type==='BRANCH'?'a.branch_id':'a.warehouse_id',other=row.type==='BRANCH'?'a.warehouse_id':'a.branch_id';
   const q=limitLocations(tx<LocationRow>('locations_location as l').join('locations_warehouse_association as a',other,'l.id').where(own,target).where('a.linked',true).select('l.id','l.name','l.type','l.active','l.version','l.name_key'),tx,actor);
   if(anchor)q.whereRaw('(l.name_key,l.id) > (?,?::uuid)',anchor);
   const rows=await q.orderBy('l.name_key').orderBy('l.id').limit(x.limit+1) as LocationRow[],last=rows.length>x.limit?rows[x.limit-1]:undefined;
   return {items:rows.slice(0,x.limit).map(r=>({id:r.id,name:r.name,type:r.type,active:r.active,version:String(r.version)})),nextCursor:last?encodeCursor(key,binding,[last.name_key,last.id]):null};
  });
 }
 async setAssociation(req:Request,value:unknown,otherValue:unknown,body:unknown){
  const target=id(value),other=id(otherValue,'otherLocation'),x=validated(()=>parseLocationAssociation(body)),action=L.associationManage;
  if(target===other)throw invalid('otherLocation','Choose a different location of the opposite type.');
  const hash=changeDigest(requireAdminKeys(this.env).operation,action,target,{...x,other});
  return this.auth.authorize(req.token,{actions:[L.view,L.edit,action],mutation:true,exclusive:true,csrf:req.csrf},async(tx,actor)=>{
   const old=await previous(tx,actor,action,x.requestKey,hash);if(old)return receiptAccess(tx,actor,action,old);
   await scopedLocation(tx,actor,target);await scopedLocation(tx,actor,other);
   const rows=await tx<LocationRow>('locations_location').whereIn('id',[target,other].sort()).orderBy('id').forUpdate().select('*');
   const a=rows.find(r=>r.id===target),z=rows.find(r=>r.id===other);if(!a||!z)throw absent();
   if(String(a.version)!==x.expectedVersion||String(z.version)!==x.otherExpectedVersion)throw stale();
   const pair=validated(()=>associationPair(a,z,x.linked));
   await requireAssociationSchema(tx);
   const prior=await tx('locations_warehouse_association').where(pair).first('linked') as {linked:boolean}|undefined;
   validated(()=>requireAssociationChange(prior?.linked===true,x.linked));
   if(prior){const changed=await tx('locations_warehouse_association').where({...pair,linked:prior.linked}).update({linked:x.linked});if(changed!==1)throw stale();}
   else await tx('locations_warehouse_association').insert({...pair,linked:true});
   // Both endpoints are locked and versioned; concurrent reviews cannot silently overwrite a changed pair.
   const updated=new Map<string,LocationRow>();
   for(const row of rows){
    const [saved]=await tx<LocationRow>('locations_location').where({id:row.id,version:row.version}).update({version:nextVersion(String(row.version)),updated_at:tx.fn.now()}).returning('*');
    if(!saved)throw stale();updated.set(row.id,saved);
   }
   const result=updated.get(target)!;
   const event=x.linked?'association_linked':'association_unlinked';
   const policy=await finish(tx,actor,action,x.requestKey,hash,'LOCATION',target,String(result.version),[target,other],{event,relatedLocationRef:other});
   await tx('locations_audit').insert({id:randomUUID(),actor_id:actor.user.id,action_key:action,target_kind:'LOCATION',target_ref:other,safe_changes:JSON.stringify({event,relatedLocationRef:target}),policy_version:policy,request_key:x.requestKey});
   return locationView(result,actor);
  });
 }
 async create(req:Request,body:unknown){
  const x=validated(()=>parseLocationCreate(body)),hash=changeDigest(requireAdminKeys(this.env).operation,L.create,null,x);
  try{return await this.auth.authorize(req.token,{actions:[L.create],mutation:true,exclusive:true,csrf:req.csrf},async(tx,actor)=>{
   const old=await previous(tx,actor,L.create,x.requestKey,hash);if(old)return receiptAccess(tx,actor,L.create,old);
   const [row]=await tx<LocationRow>('locations_location').insert({id:randomUUID(),type:x.type,name:x.name,name_key:tx.raw('lower(?)',[x.name]) as unknown as string,address:x.address}).returning('*');
   // Creating a location never grants the creator access. Replays reauthorize the resulting location.
   await finish(tx,actor,L.create,x.requestKey,hash,'LOCATION',row.id,String(row.version),[row.id],{event:'created',name:row.name,type:row.type});
   return locationView(row,actor,actor.role.protected);
  });}catch(e){mapWriteError(e);}
 }
 async edit(req:Request,value:unknown,body:unknown){
  const target=id(value),x=validated(()=>parseLocationPatch(body)),hash=changeDigest(requireAdminKeys(this.env).operation,L.edit,target,x);
  try{return await this.auth.authorize(req.token,{actions:[L.view,L.edit],mutation:true,exclusive:true,csrf:req.csrf},async(tx,actor)=>{
   const old=await previous(tx,actor,L.edit,x.requestKey,hash);if(old)return receiptAccess(tx,actor,L.edit,old);
   const row=await scopedLocation(tx,actor,target);if(String(row.version)!==x.expectedVersion)throw stale();
   const name=x.name??row.name,address=Object.hasOwn(x,'address')?x.address??null:row.address;
   if(name===row.name&&address===row.address)throw invalid('request','No changes to save.');
   const [updated]=await tx<LocationRow>('locations_location').where({id:target,version:row.version}).update({name,name_key:tx.raw('lower(?)',[name]) as unknown as string,address,version:nextVersion(String(row.version)),updated_at:tx.fn.now()}).returning('*');
   if(!updated)throw stale();
   await finish(tx,actor,L.edit,x.requestKey,hash,'LOCATION',target,String(updated.version),[target],{event:'edited',name:{before:row.name,after:name},addressChanged:address!==row.address});return locationView(updated,actor);
  });}catch(e){mapWriteError(e);}
 }
 async registrations(req:Request,input:unknown){
  const x=validated(()=>parseDirectoryQuery(input,'registrations',true)),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{interactive:true},async(tx,actor)=>{
   if(!actor.actions.includes(L.registrationView)&&!actor.actions.includes(L.registrationManage))throw denied();
   const binding=cursorBinding(keys.cursor,actor,'registrations',{...x,cursor:undefined}),anchor=decodeCursor(keys.cursor,binding,x.cursor);
   const q=limitRegistrations(tx<RegistrationRow>('locations_registration as r').select('r.*',tx.raw('lower(r.legal_name) AS sort_name')),tx,actor);
   if(x.gstStatus==='configured')q.whereNotNull('r.gstin');else if(x.gstStatus==='unconfigured')q.whereNull('r.gstin');if(x.stateCode)q.where('r.state_code',x.stateCode);
   if(x.status)q.where('r.active',x.status==='active');if(x.search)q.whereRaw("lower(r.legal_name) LIKE lower(?) ESCAPE '!'",[locationNamePrefix(x.search)]);
   const totals=x.includeSummary?await directorySummary(tx,q,'r'):undefined;
   if(anchor)q.whereRaw(x.sort==='desc'?'(lower(r.legal_name),r.id) < (?,?::uuid)':'(lower(r.legal_name),r.id) > (?,?::uuid)',anchor);
   const rows=await q.orderByRaw(x.sort==='desc'?'lower(r.legal_name) desc,r.id desc':'lower(r.legal_name),r.id').limit(x.limit+1) as Array<RegistrationRow&{sort_name:string}>,last=rows.length>x.limit?rows[x.limit-1]:undefined;
   const visible=rows.slice(0,x.limit);
   const manageIds=new Set<string>();
   if(x.includeSummary&&visible.length&&actor.actions.includes(L.registrationManage)){
     const counts=await tx('locations_location as l').leftJoin('locations_user_grant as g',function(){this.on('g.location_id','=','l.id').andOnVal('g.user_id','=',actor.user.id);}).whereIn('l.registration_id',visible.map(r=>r.id)).select('l.registration_id').count({linked:'l.id'}).count({granted:'g.location_id'}).groupBy('l.registration_id') as {registration_id:string;linked:string;granted:string}[];
     const byId=new Map(counts.map(c=>[c.registration_id,c]));
     let canManageUnlinked=actor.role.protected;
     if(!canManageUnlinked&&visible.some(r=>!byId.has(r.id))){try{await currentGrantContext(tx,actor);canManageUnlinked=true;}catch(e){if(!(e instanceof ApiFault)||e.status!==403)throw e;}}
     for(const row of visible){const c=byId.get(row.id);if(c?Number(c.linked)<=1000&&(actor.role.protected||Number(c.linked)===Number(c.granted)):canManageUnlinked)manageIds.add(row.id);}
   }
   return {items:visible.map(row=>({...registrationView(row),...(x.includeSummary?{allowedActions:[...(actor.actions.includes(L.registrationView)?[L.registrationView]:[]),...(manageIds.has(row.id)?[L.registrationManage]:[])]}:{})})),nextCursor:last?encodeCursor(keys.cursor,binding,[last.sort_name,last.id]):null,...(totals?{summary:totals}:{})};
  });
 }
 async registration(req:Request,value:unknown){
  const target=id(value);return this.auth.authorize(req.token,{interactive:true},async(tx,actor)=>{
   if(!actor.actions.includes(L.registrationView)&&!actor.actions.includes(L.registrationManage))throw denied();const row=await visibleRegistration(tx,actor,target);let manage=false;if(actor.actions.includes(L.registrationManage)){try{await registrationManageContextForVisible(tx,actor,row);manage=true;}catch(e){if(!(e instanceof ApiFault)||![403,404].includes(e.status))throw e;}}return {...registrationView(row),allowedActions:[...(actor.actions.includes(L.registrationView)?[L.registrationView]:[]),...(manage?[L.registrationManage]:[])]};
  });
 }
 async saveRegistration(req:Request,body:unknown,value?:unknown){
  const target=value===undefined?null:id(value),x=validated(()=>parseRegistrationInput(body,target!==null)),hash=changeDigest(requireAdminKeys(this.env).operation,L.registrationManage,target,x);
  try{return await this.auth.authorize(req.token,{actions:[L.registrationManage],mutation:true,exclusive:true,csrf:req.csrf},async(tx,actor)=>{
   const old=await previous(tx,actor,L.registrationManage,x.requestKey,hash);if(old)return receiptAccess(tx,actor,L.registrationManage,old);
   // D04 actual statutory configuration is not approved; never activate or infer exemption.
   if(x.active)throw invalid('active','Legal registration activation requires approved statutory configuration. Save as inactive.');
   const values={gstin:x.gstin,legal_name:x.legalName,registered_address:x.registeredAddress,state_code:x.stateCode,active:false};
   let row:RegistrationRow,context:string[];
   if(target){
    context=await registrationManageContext(tx,actor,target);
    const current=await visibleRegistration(tx,actor,target);if(String(current.version)!==x.expectedVersion)throw stale();if(current.active)throw invalid('active','Verified legal registrations cannot be changed through draft editing.');
    const [updated]=await tx<RegistrationRow>('locations_registration').where({id:target,version:current.version}).update({...values,version:nextVersion(String(current.version))}).returning('*');if(!updated)throw stale();row=updated;
   }else{context=await currentGrantContext(tx,actor);const [created]=await tx<RegistrationRow>('locations_registration').insert({id:randomUUID(),...values}).returning('*');row=created;}
   await finish(tx,actor,L.registrationManage,x.requestKey,hash,'REGISTRATION',row.id,String(row.version),context,{event:target?'edited':'created',legalName:row.legal_name,active:false});return registrationView(row);
  });}catch(e){mapWriteError(e);}
 }
 async link(req:Request,value:unknown,body:unknown){
  const target=id(value),x=validated(()=>parseRegistrationLink(body)),hash=changeDigest(requireAdminKeys(this.env).operation,L.registrationManage,target,x);
  return this.auth.authorize(req.token,{actions:[L.view,L.edit,L.registrationManage],mutation:true,exclusive:true,csrf:req.csrf},async(tx,actor)=>{
   const old=await previous(tx,actor,L.registrationManage,x.requestKey,hash);if(old)return receiptAccess(tx,actor,L.registrationManage,old);
   const row=await scopedLocation(tx,actor,target);if(String(row.version)!==x.expectedVersion)throw stale();
   if(x.registrationId)await visibleRegistration(tx,actor,x.registrationId);
   if(row.registration_id===x.registrationId)throw invalid('registrationId','No changes to save.');
   const [updated]=await tx<LocationRow>('locations_location').where({id:target,version:row.version}).update({registration_id:x.registrationId,version:nextVersion(String(row.version)),updated_at:tx.fn.now()}).returning('*');if(!updated)throw stale();
   await finish(tx,actor,L.registrationManage,x.requestKey,hash,'LOCATION',target,String(updated.version),[target],{event:x.registrationId?'registration_linked':'registration_unlinked'});return locationView(updated,actor);
  });
 }
 async grants(req:Request,value:unknown){
  const target=id(value);return this.auth.authorize(req.token,{actions:['identity.users.view',L.assign],interactive:true},async(tx,actor)=>(await grantReview(tx,actor,target,this.env)).view);
 }
 async saveGrants(req:Request,value:unknown,body:unknown){
  const target=id(value),x=parseGrants(body),hash=changeDigest(requireAdminKeys(this.env).operation,L.assign,target,x);
  return this.auth.authorize(req.token,{actions:['identity.users.view',L.assign],mutation:true,exclusive:true,csrf:req.csrf},async(tx,actor)=>{
   const old=await previous(tx,actor,L.assign,x.requestKey,hash);if(old){await receiptAccess(tx,actor,L.assign,old);return {userId:target,revision:String(old.result_version)};}
   const changed=await applyGrants(tx,actor,target,x,this.env);
   await finish(tx,actor,L.assign,x.requestKey,hash,'GRANTS',target,changed.revision,changed.context,changed.changes);
   return {userId:target,revision:changed.revision};
  });
 }
 async context(req:Request,input:unknown,reports=false){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>reports||k!=='locationId'))throw invalid('request','Choose a permitted location.');
  const q=input as {locationId?:unknown},selection=q.locationId===undefined?undefined:id(q.locationId,'locationId');
  return this.auth.authorize(req.token,{actions:[L.context],interactive:true},(tx,actor)=>contextOptions(tx,actor,selection,reports));
 }
 async status(req:Request,value:unknown,body:unknown){
  const target=id(value);
  if(!body||typeof body!=='object'||Array.isArray(body))throw invalid('request','Review the location status.');
  const b=body as Record<string,unknown>;
  if(Object.keys(b).length!==3||!Object.hasOwn(b,'active')||!Object.hasOwn(b,'expectedVersion')||!Object.hasOwn(b,'requestKey')||typeof b.active!=='boolean'||typeof b.expectedVersion!=='string'||!/^[1-9][0-9]{0,18}$/.test(b.expectedVersion)||BigInt(b.expectedVersion)>9223372036854775807n)throw invalid('request','Review the current location status.');
  const x={active:b.active,expectedVersion:b.expectedVersion,requestKey:id(b.requestKey,'requestKey')},hash=changeDigest(requireAdminKeys(this.env).operation,L.status,target,x);
  return this.auth.authorize(req.token,{actions:[L.view,L.status],mutation:true,exclusive:true,csrf:req.csrf},async(tx,actor)=>{
   const old=await previous(tx,actor,L.status,x.requestKey,hash);if(old)return receiptAccess(tx,actor,L.status,old);
   await scopedLocation(tx,actor,target);
   const row=await tx<LocationRow>('locations_location').where({id:target}).forUpdate().first();if(!row)throw absent();
   if(String(row.version)!==x.expectedVersion)throw stale();
   if(row.active===x.active)throw invalid('active','The location already has this status.');
   if(!x.active){
    const result=await checkObligations(target,tx,this.obligationChecks);
    if(result==='BLOCKED')throw new ApiFault(409,{code:'RESOLVE_OUTSTANDING',message:'Resolve outstanding location work before deactivation.'});
    if(result!=='CLEAR')throw new ApiFault(503,{code:'CHECK_STATUS',message:'Outstanding work could not be checked. The location remains active. Try again later.'});
   }
   const [updated]=await tx<LocationRow>('locations_location').where({id:target,version:row.version}).update({active:x.active,version:nextVersion(String(row.version)),updated_at:tx.fn.now()}).returning('*');if(!updated)throw stale();
   await finish(tx,actor,L.status,x.requestKey,hash,'LOCATION',target,String(updated.version),[target],{event:'status_changed',active:{before:row.active,after:updated.active}});
   return locationView(updated,actor);
  });
 }
 async history(req:Request,value:unknown,input:unknown){
  const target=id(value);
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>k!=='cursor'&&k!=='limit'))throw invalid('request','Review the history request.');
  const x=input as {cursor?:unknown;limit?:unknown},raw=x.limit??'25';
  if(typeof raw!=='string'||!/^[1-9][0-9]?$/.test(raw)||Number(raw)>50)throw invalid('limit','Choose up to 50 records per page.');
  if(x.cursor!==undefined&&(typeof x.cursor!=='string'||x.cursor.length>4096||!/^[A-Za-z0-9_-]+$/.test(x.cursor)))throw invalid('cursor','Refresh history.');
  const limit=Number(raw),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[L.view,L.history],interactive:true},async(tx,actor)=>{
   await scopedLocation(tx,actor,target);
   const binding=cursorBinding(key,actor,'location-history',{target,limit}),anchor=decodeCursor(key,binding,x.cursor as string|undefined);
   const q=tx('locations_audit as a').where({'a.target_kind':'LOCATION','a.target_ref':target}).select('a.id','a.actor_id','a.occurred_at','a.safe_changes',tx.raw('a.occurred_at::text AS sort_at'));
   if(!actor.role.protected)q.where(function(){this.whereNot('a.action_key',L.associationManage).orWhereExists(tx('locations_user_grant as g').select(tx.raw('1')).where('g.user_id',actor.user.id).whereRaw("g.location_id::text = (a.safe_changes->>'relatedLocationRef')"));});
   if(anchor)q.whereRaw('(a.occurred_at,a.id) < (?::timestamptz,?::uuid)',anchor);
   const rows=await q.orderBy('a.occurred_at','desc').orderBy('a.id','desc').limit(limit+1) as Array<{id:string;actor_id:string;occurred_at:Date;safe_changes:{event?:string;active?:{after:boolean};name?:{before?:string;after?:string}};sort_at:string}>;
   const labels=await actorLabels(tx,rows.slice(0,limit).map(r=>r.actor_id));
   const last=rows.length>limit?rows[limit-1]:undefined;
   const items=rows.slice(0,limit).map(r=>{
    const e=r.safe_changes.event,actionLabel=e==='created'?'Location created':e==='edited'?'Location details updated':e==='registration_linked'?'Registration linked':e==='registration_unlinked'?'Registration unlinked':e==='status_changed'?'Location status changed':e==='association_linked'?'Related location linked':e==='association_unlinked'?'Related location unlinked':'Location information changed';
    const summary=e==='status_changed'?(r.safe_changes.active?.after?'Activated':'Deactivated'):e==='edited'&&typeof r.safe_changes.name?.before==='string'&&typeof r.safe_changes.name?.after==='string'&&r.safe_changes.name.before!==r.safe_changes.name.after?'Business name updated: '+r.safe_changes.name.before+' → '+r.safe_changes.name.after:actionLabel;
    return {at:new Date(r.occurred_at).toISOString(),actorDisplay:labels.get(r.actor_id)??'Authorized operator',actionLabel,summary};
   });
   return {items,nextCursor:last?encodeCursor(key,binding,[last.sort_at,last.id]):null};
  });
 }
 async operation(req:Request,keyValue:unknown,query:unknown){
  const key=id(keyValue,'requestKey'),q=validated(()=>{if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).length!==1||!Object.hasOwn(query,'action'))throw invalid('action','Choose the original operation.');return query as {action:unknown};});
  if(typeof q.action!=='string'||!([L.create,L.edit,L.registrationManage,L.assign,L.status,L.associationManage] as readonly string[]).includes(q.action))throw absent();
  const action=q.action;
  return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,actor)=>{
   const op=await tx<Receipt>('locations_operation').where({actor_id:actor.user.id,action_key:action,request_key:key}).first();if(!op)throw absent();
   await receiptAccess(tx,actor,action,op);return {state:'CONFIRMED' as const,resultRef:op.result_ref,resultVersion:String(op.result_version)};
  });
 }
}
