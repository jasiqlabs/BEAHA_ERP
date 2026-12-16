import {absent,denied,id,invalid,pageInput,searchText,queryActive,prefixPattern,cursorBinding,decodeCursor,encodeCursor,requireAdminKeys} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {C,catalogProjection,catalogAction,canInspectInactive,catalogActiveMode,catalogImageRefsAllowed} from './product-catalog-policy.ts';
import type {CatalogRow} from './product-catalog-policy.ts';
type Req={token:unknown};
function optionalId(v:unknown,field:string){return v===undefined?undefined:id(v,field);}
type Filters={kind:'GOODS'|'SERVICE'|undefined;brandId:string|undefined;categoryId:string|undefined;groupId:string|undefined;active:boolean;familyId?:string};
function base(tx:Tx,filters:Filters){
 const q=tx('products_sku as s').join('products_family as f','f.id','s.family_id').join('products_unit as u','u.id','f.base_unit_id')
 .leftJoin('products_brand as b','b.id','f.brand_id').leftJoin('products_category as c','c.id','f.category_id').leftJoin('products_group as g','g.id','f.group_id')
 .leftJoin('products_rate as r','r.sku_id','s.id')
 .select('s.id as sku_id','s.family_id','f.name','s.attributes','s.item_code','s.item_code_key','s.barcode','f.kind','u.name as unit_name','f.serialized','f.active as family_active','s.active as sku_active','b.name as brand_name','g.name as group_name','c.name as category_name','r.sale_minor');
 if(filters.active)q.where({'s.active':true,'f.active':true});else q.where(function(){this.where('s.active',false).orWhere('f.active',false);});
 if(filters.familyId)q.where('f.id',filters.familyId);if(filters.kind)q.where('f.kind',filters.kind);if(filters.brandId)q.where('f.brand_id',filters.brandId);if(filters.categoryId)q.where('f.category_id',filters.categoryId);if(filters.groupId)q.where('f.group_id',filters.groupId);return q;
}
async function scope(tx:Tx,a:AuthorizedIdentity,action:string,locationId:string){
 const s=await resolveScope(a,action,locationId,'CURRENT_READ',tx);if(s.type!=='BRANCH')throw denied();return {locationId:s.id,locationName:s.name,policyVersion:a.policyVersion};
}
const noFilters=(active:boolean):Filters=>({kind:undefined,brandId:undefined,categoryId:undefined,groupId:undefined,active});
type Availability=(tx:Tx,a:AuthorizedIdentity,locationId:string,ids:readonly string[])=>Promise<Map<string,string>>;
export class ProductCatalogService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>,private readonly availability?:Availability){}
 private async imageRefs(tx:Tx,a:AuthorizedIdentity,rows:CatalogRow[],detail=false){
  const out=new Map<string,string[]>();if(!catalogImageRefsAllowed(a.actions))return out;
  const ids=[...new Set(rows.map(r=>r.sku_id))];for(const id of ids)out.set(id,[]);if(!ids.length)return out;
  const images=await tx('products_image').whereIn('sku_id',ids).whereNotNull('ordinal').whereNotNull('stored_at').whereNotNull('bound_at').whereNull('deleted_at').orderBy('sku_id').orderBy('ordinal').select('sku_id','id') as {sku_id:string;id:string}[];
  for(const row of images){const list=out.get(row.sku_id);if(list&&list.length<(detail?6:1))list.push(row.id);}return out;
 }
 private async stock(tx:Tx,a:AuthorizedIdentity,locationId:string,rows:CatalogRow[]){
  if(!this.availability||!a.actions.includes('inventory.stock.view'))return new Map<string,string>();
  try{return await this.availability(tx,a,locationId,[...new Set(rows.filter(r=>r.kind==='GOODS'&&r.family_active&&r.sku_active).map(r=>r.sku_id))]);}catch(e){if(e instanceof ApiFault&&(e.status===403||e.status===404))return new Map<string,string>();throw e;}
 }
 async list(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['locationId','search','kind','brandId','categoryId','groupId','active','familyId']),locationId=id(q.locationId,'locationId'),search=searchText(q.search),requested=queryActive(q.active),keys=requireAdminKeys(this.env);
    if(q.kind!==undefined&&q.kind!=='GOODS'&&q.kind!=='SERVICE')throw invalid('kind','Choose goods or services.');
   const kind=q.kind as 'GOODS'|'SERVICE'|undefined;
  const brandId=optionalId(q.brandId,'brandId'),categoryId=optionalId(q.categoryId,'categoryId'),groupId=optionalId(q.groupId,'groupId'),familyId=optionalId(q.familyId,'familyId');
  return this.auth.authorize(req.token,{interactive:true},async(tx,a)=>{
   const action=catalogAction(a.actions,search);if(!action)throw denied();const context=await scope(tx,a,action,locationId);
   const active=catalogActiveMode(a.actions,requested);if(active===null||groupId&&!a.actions.includes('products.master.view')||familyId&&!a.actions.includes(C.view))throw denied();
   const filters={kind,brandId,categoryId,groupId,active,...(familyId?{familyId}:{})},binding=cursorBinding(keys.cursor,a,'products-catalog',{locationId,search,...filters,limit}),anchor=decodeCursor(keys.cursor,binding,cursor);
   const query=base(tx,filters);
   if(search){const pattern=prefixPattern(search);query.where(function(){this.whereRaw("s.item_code_key LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("s.barcode_key LIKE ? ESCAPE '!'",[pattern]).orWhereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("b.name_key LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("c.name_key LIKE lower(?) ESCAPE '!'",[pattern]);});}
   if(anchor)query.whereRaw('(s.item_code_key,s.id) > (?,?::uuid)',anchor);
   const rows=await query.orderBy('s.item_code_key').orderBy('s.id').limit(limit+1) as CatalogRow[],last=rows[limit-1];
   // Exact scanner candidates use unique normalized identifiers, preserve leading zeros,
   // and are scoped and filtered independently from the current page.
   const matches=search?await base(tx,filters).where(function(){this.whereRaw('s.item_code_key=lower(?)',[search]).orWhere('s.barcode_key',search);})
    .select(tx.raw('s.item_code_key=lower(?) AS code_match',[search]),tx.raw('coalesce(s.barcode_key=?,false) AS barcode_match',[search])).orderBy('s.item_code_key').orderBy('s.id').limit(2) as (CatalogRow&{code_match:boolean;barcode_match:boolean})[]:[];
   const availability=await this.stock(tx,a,locationId,[...rows.slice(0,limit),...matches]);
   const images=await this.imageRefs(tx,a,[...rows.slice(0,limit),...matches]);
   const project=(row:CatalogRow)=>({...catalogProjection(row,a.actions,availability.get(row.sku_id)),...(images.has(row.sku_id)?{imageRefs:images.get(row.sku_id)}:{})});
   const identifierMatches=matches.map(row=>({...project(row),matchReason:row.code_match&&row.barcode_match?'BOTH' as const:row.code_match?'ITEM_CODE' as const:'BARCODE' as const}));
   return {...context,items:rows.slice(0,limit).map(project),nextCursor:rows.length>limit&&last?encodeCursor(keys.cursor,binding,[last.item_code_key,last.sku_id]):null,identifierMatches};
  });
 }
 async detail(req:Req,value:unknown,input:unknown){
  const skuId=id(value),{q}=pageInput(input,['locationId']);if(q.limit!==undefined||q.cursor!==undefined)throw invalid('request','Review the catalog selection.');
  const locationId=id(q.locationId,'locationId');
  return this.auth.authorize(req.token,{actions:[C.view],interactive:true},async(tx,a)=>{
   const context=await scope(tx,a,C.view,locationId);
   let row=await base(tx,noFilters(true)).where('s.id',skuId).first() as CatalogRow|undefined;
   if(!row&&canInspectInactive(a.actions))row=await base(tx,noFilters(false)).where('s.id',skuId).first() as CatalogRow|undefined;
   if(!row)throw absent();const availability=await this.stock(tx,a,locationId,[row]);const images=await this.imageRefs(tx,a,[row],true);return {...context,item:{...catalogProjection(row,a.actions,availability.get(row.sku_id)),...(images.has(row.sku_id)?{imageRefs:images.get(row.sku_id)}:{})}};
  });
 }
}
