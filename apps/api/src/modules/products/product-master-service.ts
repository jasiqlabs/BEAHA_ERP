import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {absent,denied,id,invalid,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,pageInput,searchText,queryActive,prefixPattern,cursorBinding,decodeCursor,encodeCursor} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {ProductInputError,variantAttributes,exactScannerMatch} from './product-identity.ts';
import type {MasterKind} from './product-identity.ts';
import {masterKind,parseMasterCreate,parseMasterPatch,parseFamilyCreate,parseFamilyPatch,parseSkuCreate,parseSkuPatch,parseProductStatus} from './product-input.ts';

export const P=Object.freeze({view:'products.master.view',create:'products.master.create',edit:'products.master.edit',status:'products.master.status'});
type Action=typeof P.create|typeof P.edit|typeof P.status;
type TargetKind=MasterKind|'family'|'sku';
type Request={token:unknown;csrf?:unknown};
type Master={id:string;name:string;name_key:string;abbreviation?:string;active:boolean;version:string};
type Family={id:string;name:string;kind:'GOODS'|'SERVICE';brand_id:string|null;group_id:string|null;category_id:string|null;base_unit_id:string;serialized:boolean;hsn:string|null;description:string|null;active:boolean;version:string};
type NamedFamily=Family&{brand_name:string|null;group_name:string|null;category_name:string|null;base_unit_name:string;name_key:string};
type Sku={id:string;family_id:string;attributes:Record<string,string>;attribute_key:string;item_code:string;item_code_key:string;barcode:string|null;active:boolean;version:string};
type Mapping={unitId:string;numerator:string;denominator:string};
type Receipt={actor_id:string;action_key:Action;request_key:string;context_id:string|null;target_ref:string;target_version:string;target_kind:TargetKind;digest:Buffer};
type Result={state:'CONFIRMED';resultRef:string;resultVersion:string};
type WorkResult={ref:string;version:string;fields:readonly string[]};
/** Later inventory may supply this real owner check; an unavailable registered check never clears identity changes. */
type DirectoryAvailability=(tx:Tx,a:AuthorizedIdentity,locationId:string,ids:readonly string[])=>Promise<Map<string,string>>;
export type FamilyIdentityChecker=(familyId:string,changedFields:readonly string[],tx:Tx)=>Promise<'CLEAR'|'BLOCKED'|'UNKNOWN'>;
const masterTable:Record<MasterKind,string>={brand:'products_brand',group:'products_group',category:'products_category',tag:'products_tag',unit:'products_unit'};
function parse<T>(f:()=>T):T{try{return f();}catch(e){if(e instanceof ProductInputError)throw invalid(e.field,e.message);throw e;}}
function object(body:unknown):Record<string,unknown>{if(!body||typeof body!=='object'||Array.isArray(body)||![Object.prototype,null].includes(Object.getPrototypeOf(body)))throw invalid('request','Review the product details.');return body as Record<string,unknown>;}
function actions(action:Action){return action===P.create?[action]:[P.view,action];}
function allowed(actor:AuthorizedIdentity){return [P.view,...[P.edit,P.status].filter(x=>actor.actions.includes(x))];}
function patchAction(body:unknown):Action{
 const x=object(body);
 if(!Object.hasOwn(x,'active'))return P.edit;
 if(Object.keys(x).some(k=>!['active','expectedVersion','requestKey'].includes(k)))throw invalid('active','Save the record changes separately from its status change.');
 return P.status;
}
function code(e:unknown){return e&&typeof e==='object'&&'code'in e?String(e.code):'';}
function constraint(e:unknown){return e&&typeof e==='object'&&'constraint'in e?String(e.constraint):'';}
function mapWriteError(e:unknown):never{
 if(code(e)==='23505'){
  const c=constraint(e);let field:string|undefined,message:string|undefined;
  if(Object.values(masterTable).some(t=>c===t+'_name_key_key')){field='name';message='This master name is already in use.';}
  else if(c==='products_sku_item_code_key_key'){field='itemCode';message='This item code is already in use.';}
  else if(c==='products_sku_barcode_key_key'){field='barcode';message='This barcode is already in use.';}
  else if(c==='products_sku_family_id_attribute_key_key'){field='attributes';message='This variant combination is already in use.';}
  if(field&&message)throw new ApiFault(409,{code:'DUPLICATE_PRODUCT_VALUE',field,message});
 }
 if(code(e)==='23514'&&constraint(e)==='products_sku_variant_key_size')throw invalid('attributes','Shorten the variant attribute names or values.');
 throw e;
}
function result(row:Receipt):Result{if(row.context_id!==null)throw denied();return {state:'CONFIRMED',resultRef:row.target_ref,resultVersion:String(row.target_version)};}
async function operation(tx:Tx,a:AuthorizedIdentity,action:Action,key:string){return tx<Receipt>('products_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
function masterView(r:Master,a:AuthorizedIdentity){return {id:r.id,name:r.name,...(r.abbreviation!==undefined?{abbreviation:r.abbreviation}:{}),active:r.active,version:String(r.version),allowedActions:allowed(a)};}
function skuView(r:Sku,a:AuthorizedIdentity,familyActive:boolean){return {id:r.id,attributes:r.attributes,itemCode:r.item_code,barcode:r.barcode,active:r.active,eligible:familyActive&&r.active,version:String(r.version),allowedActions:allowed(a)};}
function familyView(r:NamedFamily,a:AuthorizedIdentity){return {id:r.id,name:r.name,kind:r.kind,brandId:r.brand_id,brandName:r.brand_name,groupId:r.group_id,groupName:r.group_name,categoryId:r.category_id,categoryName:r.category_name,baseUnitId:r.base_unit_id,baseUnitName:r.base_unit_name,serialized:r.serialized,hsn:r.hsn,description:r.description,active:r.active,version:String(r.version),allowedActions:allowed(a)};}
function familyQuery(tx:Tx){
 return tx('products_family as f').leftJoin('products_brand as b','b.id','f.brand_id').leftJoin('products_group as g','g.id','f.group_id').leftJoin('products_category as c','c.id','f.category_id').join('products_unit as u','u.id','f.base_unit_id')
 .select('f.id','f.name','f.kind','f.brand_id','f.group_id','f.category_id','f.base_unit_id','f.serialized','f.hsn','f.description','f.active','f.version','b.name as brand_name','g.name as group_name','c.name as category_name','u.name as base_unit_name',tx.raw('lower(f.name) AS name_key'));
}
async function lockFamily(tx:Tx,target:string):Promise<Family>{const row=await tx<Family>('products_family').where({id:target}).forUpdate().first();if(!row)throw absent();return row;}
async function lockSku(tx:Tx,family:string,target:string):Promise<Sku>{const row=await tx<Sku>('products_sku').where({id:target,family_id:family}).forUpdate().first();if(!row)throw absent();return row;}
async function activeRefs(tx:Tx,kind:MasterKind,refs:readonly string[],field:string){
 const unique=[...new Set(refs)].sort();if(!unique.length)return;
 const rows=await tx<Master>(masterTable[kind]).whereIn('id',unique).where({active:true}).orderBy('id').forShare().select('id');
 if(rows.length!==unique.length)throw invalid(field,'Select active, available product master values.');
}
async function insertSku(tx:Tx,family:string,x:ReturnType<typeof parseSkuCreate>|ReturnType<typeof parseFamilyCreate>['skus'][number]){
 const target=randomUUID();await tx('products_sku').insert({id:target,family_id:family,attributes:JSON.stringify(x.attributes),item_code:x.itemCode,barcode:x.barcode,active:x.active});return target;
}
async function addMappings(tx:Tx,family:string,mappings:readonly Mapping[]){
 if(mappings.length)await tx('products_family_unit').insert(mappings.map(m=>({family_id:family,unit_id:m.unitId,numerator:m.numerator,denominator:m.denominator})));
}
async function addTags(tx:Tx,family:string,tags:readonly string[]){if(tags.length)await tx('products_family_tag').insert(tags.map(tag_id=>({family_id:family,tag_id})));}
function optionalRef(v:unknown,field:string){return v===undefined?undefined:id(v,field);}
export class ProductMasterService{
 private readonly auth:IdentityAuthService;
 private readonly env:Readonly<Record<string,string|undefined>>;
 private readonly identityChecker:FamilyIdentityChecker|undefined;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,identityChecker?:FamilyIdentityChecker,private readonly familyAvailability?:DirectoryAvailability,private readonly skuAvailability?:DirectoryAvailability){this.auth=auth;this.env=env;this.identityChecker=identityChecker;}
 private async directoryStock(owner:DirectoryAvailability|undefined,tx:Tx,a:AuthorizedIdentity,locationId:string|undefined,ids:readonly string[]){
  if(!owner||!locationId||!a.actions.includes('inventory.stock.view'))return new Map<string,string>();
  try{return await owner(tx,a,locationId,ids);}catch(e){if(e instanceof ApiFault&&(e.status===403||e.status===404))return new Map<string,string>();throw e;}
 }
 private async identityChange(tx:Tx,family:string,changed:readonly string[]){
  if(!changed.length||!this.identityChecker)return;
  if(await this.identityChecker(family,changed,tx)!=='CLEAR')throw new ApiFault(409,{code:'PRODUCT_IDENTITY_LOCKED',message:'Existing stock history or an unavailable stock check prevents this identity change. Review the item configuration.'});
 }
 private async write(req:Request,action:Action,kind:TargetKind,target:string|null,body:unknown,work:(tx:Tx,a:AuthorizedIdentity)=>Promise<WorkResult>):Promise<Result>{
  const raw=object(body),key=id(raw.requestKey,'requestKey'),keys=requireAdminKeys(this.env);
  // Digest the submitted request, not fields merged from the current record after locking.
  const digest=changeDigest(keys.operation,action,target,{kind,requestKey:key,submitted:raw});
  try{return await this.auth.authorize(req.token,{actions:actions(action),mutation:true,csrf:req.csrf},async(tx,a)=>{
   // Serialize retries of this actor/action/key across sessions without locking all unrelated product operations.
   await tx.raw('SELECT pg_advisory_xact_lock(hashtextextended(?,0))',['products|'+a.user.id+'|'+action+'|'+key]);
   const prior=await operation(tx,a,action,key);
   if(prior){const receipt=result(prior);assertSamePayload(prior.digest,digest);return receipt;}
   const x=await work(tx,a);
   await tx('products_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,target_kind:kind,target_ref:x.ref,context_id:null,request_key:key,safe_changes:JSON.stringify({fields:x.fields,version:x.version,policyVersion:a.policyVersion})});
   await tx('products_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,context_id:null,digest,target_kind:kind,target_ref:x.ref,target_version:x.version});
 noteWorkspaceChange(tx,null,'master','catalog');
   return {state:'CONFIRMED',resultRef:x.ref,resultVersion:x.version};
  });}catch(e){return mapWriteError(e);}
 }
 async operationStatus(req:Request,keyValue:unknown,actionValue:unknown){
  const key=id(keyValue,'requestKey');if(actionValue!==P.create&&actionValue!==P.edit&&actionValue!==P.status)throw invalid('action','Choose a valid product action.');
  return this.auth.authorize(req.token,{actions:actions(actionValue),interactive:true},async(tx,a)=>{const row=await operation(tx,a,actionValue,key);if(!row)throw absent();return result(row);});
 }
 async listMasters(req:Request,kindValue:unknown,input:unknown){
  const kind=parse(()=>masterKind(kindValue)),{q,limit,cursor}=pageInput(input,['search','active']),search=searchText(q.search),active=queryActive(q.active),keys=requireAdminKeys(this.env);
  return this.auth.authorize(req.token,{interactive:true},async(tx,a)=>{
   if(!a.actions.includes(P.view)&&(!a.actions.includes(P.create)||active!==true))throw denied();
   const binding=cursorBinding(keys.cursor,a,'product-master-'+kind,{search,active,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=tx<Master>(masterTable[kind]).select('id','name','name_key','active','version',...(kind==='unit'?['abbreviation']:[]));
   if(search)query.whereRaw("name_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(active!==undefined)query.where({active});if(anchor)query.whereRaw('(name_key,id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('name_key').orderBy('id').limit(limit+1) as Master[];const last=rows[limit-1];
   return {items:rows.slice(0,limit).map(r=>a.actions.includes(P.view)?masterView(r,a):{...masterView(r,a),allowedActions:[]}),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null};
  });
 }
 async createMaster(req:Request,kindValue:unknown,body:unknown){
  const kind=parse(()=>masterKind(kindValue)),x=parse(()=>parseMasterCreate(kind,body));
  return this.write(req,P.create,kind,null,body,async(tx)=>{const target=randomUUID();await tx(masterTable[kind]).insert({id:target,name:x.name,...(kind==='unit'?{abbreviation:x.abbreviation}:{})});return {ref:target,version:'1',fields:['name',...(kind==='unit'?['abbreviation']:[])]};});
 }
 async patchMaster(req:Request,kindValue:unknown,targetValue:unknown,body:unknown){
  const kind=parse(()=>masterKind(kindValue)),target=id(targetValue),action=patchAction(body),x=parse(()=>parseMasterPatch(kind,body));
  return this.write(req,action,kind,target,body,async(tx)=>{
   const row=await tx<Master>(masterTable[kind]).where({id:target}).forUpdate().first();if(!row)throw absent();if(String(row.version)!==x.expectedVersion)throw stale();
   const version=nextVersion(String(row.version));const changes:Record<string,unknown>={...(x.name!==undefined?{name:x.name}:{}),...(x.abbreviation!==undefined?{abbreviation:x.abbreviation}:{}),...(x.active!==undefined?{active:x.active}:{})};
   await tx(masterTable[kind]).where({id:target}).update({...changes,version,updated_at:tx.fn.now()});return {ref:target,version,fields:Object.keys(changes)};
  });
 }
 async listFamilies(req:Request,input:unknown){
  const {q,limit,cursor}=pageInput(input,['search','kind','brandId','groupId','categoryId','active','locationId']),locationId=optionalRef(q.locationId,'locationId'),search=searchText(q.search),active=queryActive(q.active),keys=requireAdminKeys(this.env);
  const kind=q.kind===undefined?undefined:q.kind==='GOODS'||q.kind==='SERVICE'?q.kind:null;if(kind===null)throw invalid('kind','Choose goods or services.');
  const brandId=optionalRef(q.brandId,'brandId'),groupId=optionalRef(q.groupId,'groupId'),categoryId=optionalRef(q.categoryId,'categoryId');
  return this.auth.authorize(req.token,{actions:[P.view],interactive:true},async(tx,a)=>{
   const binding=cursorBinding(keys.cursor,a,'products-family',{search,kind,brandId,groupId,categoryId,active,limit,...(locationId?{locationId}:{})}),anchor=decodeCursor(keys.cursor,binding,cursor),query=familyQuery(tx);
   if(kind)query.where('f.kind',kind);if(brandId)query.where('f.brand_id',brandId);if(groupId)query.where('f.group_id',groupId);if(categoryId)query.where('f.category_id',categoryId);if(active!==undefined)query.where('f.active',active);
   if(search)query.where(function(){this.whereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhereExists(tx('products_sku as s').select(tx.raw('1')).whereRaw('s.family_id=f.id').where(function(){this.whereRaw("s.item_code_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]).orWhere('s.barcode_key',search);}));});
   if(anchor)query.whereRaw('(lower(f.name),f.id) > (?,?::uuid)',anchor);
   const rows=await query.orderByRaw('lower(f.name), f.id').limit(limit+1) as NamedFamily[],last=rows[limit-1];
   const page=rows.slice(0,limit),familyIds=page.map(r=>r.id);
   const counts=familyIds.length?await tx('products_sku').whereIn('family_id',familyIds).groupBy('family_id').select('family_id').count('* as count'):[];const countByFamily=new Map(counts.map(r=>[String(r.family_id),Number(r.count)]));
   const stock=await this.directoryStock(this.familyAvailability,tx,a,locationId,page.filter(r=>r.kind==='GOODS'&&r.active).map(r=>r.id));
   return {items:page.map(r=>({...familyView(r,a),variantCount:countByFamily.get(r.id)??0,...(stock.has(r.id)?{availableQty:stock.get(r.id)}:{})})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.name_key,last.id]):null,identifierMatch:await this.exactIdentifiers(tx,search)};
  });
 }
 async skuStatus(req:Request,familyValue:unknown,skuValue:unknown,body:unknown){
  // Separate status endpoint may not carry edits.
  const input=parse(()=>parseProductStatus(body));
  return this.patchSku(req,familyValue,skuValue,input);
 }
 private async exactIdentifiers(tx:Tx,search:string){
  if(!search)return {kind:'NONE' as const};
  const rows=await tx('products_sku as s').join('products_family as f','f.id','s.family_id')
   .where(function(){this.whereRaw('s.item_code_key=lower(?)',[search]).orWhere('s.barcode_key',search);})
   .select('s.id as sku_id','s.family_id','s.attributes','s.item_code','s.barcode','f.name','f.active as family_active','s.active as sku_active',tx.raw('s.item_code_key=lower(?) AS code_match',[search]),tx.raw('coalesce(s.barcode_key=?,false) AS barcode_match',[search])).limit(2);
  const toMatch=(row:typeof rows[number])=>({skuId:String(row.sku_id),familyId:String(row.family_id),name:String(row.name),attributes:row.attributes as Record<string,string>,itemCode:String(row.item_code),barcode:row.barcode as string|null,active:Boolean(row.family_active&&row.sku_active)});
  const code=rows.find(r=>r.code_match===true),barcode=rows.find(r=>r.barcode_match===true);
  return exactScannerMatch(code?toMatch(code):null,barcode?toMatch(barcode):null);
 }
 private async skuPage(tx:Tx,a:AuthorizedIdentity,family:{id:string;active:boolean;kind?:'GOODS'|'SERVICE'},limit:number,cursor:string|undefined,locationId?:string,directory=false){
  const keys=requireAdminKeys(this.env),binding=cursorBinding(keys.cursor,a,'products-skus',{family:family.id,limit,...(locationId?{locationId}:{})}),anchor=decodeCursor(keys.cursor,binding,cursor);
  const q=tx<Sku>('products_sku').where({family_id:family.id});if(anchor)q.whereRaw('(item_code_key,id) > (?,?::uuid)',anchor);
  const rows=await q.orderBy('item_code_key').orderBy('id').limit(limit+1),last=rows[limit-1];
  const page=rows.slice(0,limit),stock=directory?await this.directoryStock(this.skuAvailability,tx,a,locationId,family.active&&family.kind==='GOODS'?page.filter(r=>r.active).map(r=>r.id):[]):new Map<string,string>();
  const priceAllowed=directory&&a.actions.includes('products.pricing.view');
  const rates=priceAllowed&&page.length?await tx('products_rate').whereIn('sku_id',page.map(r=>r.id)).select('sku_id','sale_minor') as {sku_id:string;sale_minor:string|null}[]:[];
  const rateBySku=new Map(rates.map(r=>[r.sku_id,r.sale_minor!==null&&BigInt(r.sale_minor)>0n?String(r.sale_minor):null]));
  return {items:page.map(r=>({...skuView(r,a,family.active),...(stock.has(r.id)?{availableQty:stock.get(r.id)}:{}),...(priceAllowed?{sellingPriceMinor:rateBySku.get(r.id)??null}:{})})),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.item_code_key,last.id]):null};
 }
 async familyDetail(req:Request,value:unknown){
  const target=id(value);
  return this.auth.authorize(req.token,{actions:[P.view],interactive:true},async(tx,a)=>{
   const guard=await tx<Family>('products_family').where({id:target}).forShare().first();if(!guard)throw absent();
   const row=await familyQuery(tx).where('f.id',target).first() as NamedFamily|undefined;if(!row)throw absent();
   const tags=await tx('products_family_tag as ft').join('products_tag as t','t.id','ft.tag_id').where('ft.family_id',target).orderBy('t.name_key').orderBy('t.id').select('t.id','t.name','t.active');
   const units=await tx('products_family_unit as fu').join('products_unit as u','u.id','fu.unit_id').where('fu.family_id',target).orderBy('u.name_key').orderBy('u.id').select('u.id','u.name','u.active','fu.numerator','fu.denominator');
   return {...familyView(row,a),tags,unitMappings:units.map(u=>({unitId:u.id,unitName:u.name,active:u.active,numerator:String(u.numerator),denominator:String(u.denominator)})),skus:await this.skuPage(tx,a,row,25,undefined)};
  });
 }
 async skuDetail(req:Request,familyValue:unknown,skuValue:unknown){
  const family=id(familyValue),sku=id(skuValue);
  return this.auth.authorize(req.token,{actions:[P.view],interactive:true},async(tx,a)=>{
   const row=await tx<Family>('products_family').where({id:family}).forShare().first();if(!row)throw absent();
   const item=await tx<Sku>('products_sku').where({id:sku,family_id:family}).forShare().first();if(!item)throw absent();
   return skuView(item,a,row.active);
  });
 }
 async listSkus(req:Request,value:unknown,input:unknown){
  const family=id(value),{q,limit,cursor}=pageInput(input,['locationId']),locationId=optionalRef(q.locationId,'locationId');
  return this.auth.authorize(req.token,{actions:[P.view],interactive:true},async(tx,a)=>{const row=await tx<Family>('products_family').where({id:family}).forShare().first();if(!row)throw absent();return this.skuPage(tx,a,row,limit,cursor,locationId,true);});
 }
 async createFamily(req:Request,body:unknown){
  const x=parse(()=>parseFamilyCreate(body));
  return this.write(req,P.create,'family',null,body,async(tx)=>{
   await activeRefs(tx,'brand',x.brandId?[x.brandId]:[],'brandId');await activeRefs(tx,'group',x.groupId?[x.groupId]:[],'groupId');await activeRefs(tx,'category',x.categoryId?[x.categoryId]:[],'categoryId');await activeRefs(tx,'tag',x.tagIds,'tagIds');await activeRefs(tx,'unit',x.unitMappings.map(m=>m.unitId),'unitMappings');
   const target=randomUUID();await tx('products_family').insert({id:target,name:x.name,kind:x.kind,brand_id:x.brandId,group_id:x.groupId,category_id:x.categoryId,base_unit_id:x.baseUnitId,serialized:x.serialized,hsn:x.hsn,description:x.description});
   await addTags(tx,target,x.tagIds);await addMappings(tx,target,x.unitMappings);
   // One batch insert under the same UoW; a single duplicate/invalid SKU rolls the entire family back.
   await tx('products_sku').insert(x.skus.map(s=>({id:randomUUID(),family_id:target,attributes:JSON.stringify(s.attributes),item_code:s.itemCode,barcode:s.barcode,active:s.active})));
   return {ref:target,version:'1',fields:['family','tags','unitMappings','skus']};
  });
 }
 async patchFamily(req:Request,value:unknown,body:unknown){
  const target=id(value);
  return this.write(req,P.edit,'family',target,body,async(tx)=>{
   const row=await lockFamily(tx,target),x=parse(()=>parseFamilyPatch(body,{kind:row.kind,serialized:row.serialized,baseUnitId:row.base_unit_id}));if(String(row.version)!==x.expectedVersion)throw stale();
   const previousUnits=x.unitMappings?await tx('products_family_unit').where({family_id:target}).select('unit_id','numerator','denominator'):undefined;
   const previousTags=x.tagIds?await tx('products_family_tag').where({family_id:target}).pluck('tag_id') as string[]:undefined;
   const changed:string[]=[];if(x.kind!==row.kind)changed.push('kind');if(x.serialized!==row.serialized)changed.push('serialized');if(x.baseUnitId!==row.base_unit_id)changed.push('baseUnitId');
   const oldRatios=new Map((previousUnits??[]).map(m=>[String(m.unit_id),String(m.numerator)+'/'+String(m.denominator)]));
   if(x.unitMappings&&(x.unitMappings.length!==oldRatios.size||x.unitMappings.some(m=>oldRatios.get(m.unitId)!==m.numerator+'/'+m.denominator)))changed.push('unitMappings');
   if(changed.length){await tx('products_sku').where({family_id:target}).orderBy('id').forUpdate().select('id');await this.identityChange(tx,target,changed);}
   await activeRefs(tx,'brand',x.brandId&&x.brandId!==row.brand_id?[x.brandId]:[],'brandId');
   await activeRefs(tx,'group',x.groupId&&x.groupId!==row.group_id?[x.groupId]:[],'groupId');
   await activeRefs(tx,'category',x.categoryId&&x.categoryId!==row.category_id?[x.categoryId]:[],'categoryId');
   await activeRefs(tx,'tag',x.tagIds?.filter(t=>!previousTags?.includes(t))??[],'tagIds');
   await activeRefs(tx,'unit',[...(x.baseUnitId!==row.base_unit_id?[x.baseUnitId]:[]),...(x.unitMappings?.filter(m=>oldRatios.get(m.unitId)!==m.numerator+'/'+m.denominator).map(m=>m.unitId)??[])],'unitMappings');
   const patch:Record<string,unknown>={kind:x.kind,serialized:x.serialized,base_unit_id:x.baseUnitId,...(x.name!==undefined?{name:x.name}:{}),...(x.brandId!==undefined?{brand_id:x.brandId}:{}),...(x.groupId!==undefined?{group_id:x.groupId}:{}),...(x.categoryId!==undefined?{category_id:x.categoryId}:{}),...(x.hsn!==undefined?{hsn:x.hsn}:{}),...(x.description!==undefined?{description:x.description}:{})};
   const version=nextVersion(String(row.version));await tx('products_family').where({id:target}).update({...patch,version,updated_at:tx.fn.now()});
   if(x.tagIds){await tx('products_family_tag').where({family_id:target}).delete();await addTags(tx,target,x.tagIds);}
   if(x.unitMappings){await tx('products_family_unit').where({family_id:target}).delete();await addMappings(tx,target,x.unitMappings);}
   return {ref:target,version,fields:[...Object.keys(patch),...(x.tagIds?['tagIds']:[]),...(x.unitMappings?['unitMappings']:[])]};
  });
 }
 async familyStatus(req:Request,value:unknown,body:unknown){
  const target=id(value),x=parse(()=>parseProductStatus(body));
  return this.write(req,P.status,'family',target,body,async(tx)=>{const row=await lockFamily(tx,target);if(String(row.version)!==x.expectedVersion)throw stale();const version=nextVersion(String(row.version));await tx('products_family').where({id:target}).update({active:x.active,version,updated_at:tx.fn.now()});return {ref:target,version,fields:['active']};});
 }
 async createSku(req:Request,familyValue:unknown,body:unknown){
  const family=id(familyValue),x=parse(()=>parseSkuCreate(body));
  return this.write(req,P.create,'sku',family,body,async(tx)=>{await lockFamily(tx,family);const target=await insertSku(tx,family,x);return {ref:target,version:'1',fields:['attributes','itemCode','barcode','active']};});
 }
 async patchSku(req:Request,familyValue:unknown,skuValue:unknown,body:unknown){
  const family=id(familyValue),sku=id(skuValue),action=patchAction(body);
  // The globally unique SKU ID binds the operation; the family path must also match, including on replay.
  const raw=object(body);return this.write(req,action,'sku',sku,{...raw,productFamilyScope:family},async(tx)=>{
   await lockFamily(tx,family);const row=await lockSku(tx,family,sku),x=parse(()=>parseSkuPatch(raw,{attributes:row.attributes,itemCode:row.item_code,barcode:row.barcode,active:row.active}));
   if(String(row.version)!==x.expectedVersion)throw stale();
   const changed:string[]=[];if(variantAttributes(row.attributes).attributeKey!==x.attributeKey)changed.push('attributes');if(row.item_code!==x.itemCode)changed.push('itemCode');if(row.barcode!==x.barcode)changed.push('barcode');
   await this.identityChange(tx,family,changed);
   const version=nextVersion(String(row.version));await tx('products_sku').where({id:sku,family_id:family}).update({attributes:JSON.stringify(x.attributes),item_code:x.itemCode,barcode:x.barcode,active:x.active,version,updated_at:tx.fn.now()});
   return {ref:sku,version,fields:[...changed,...(row.active!==x.active?['active']:[])]};
  });
 }
}
