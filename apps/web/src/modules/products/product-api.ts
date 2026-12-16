import type {ProductMasterView,ProductMasterPage,ProductMasterCreate,ProductMasterPatch,ProductFamilyView,ProductFamilyPage,ProductFamilyDetail,ProductFamilyCreate,ProductFamilyPatch,ProductSkuView,ProductSkuPage,ProductSkuCreate,ProductSkuPatch,ProductStatus,ProductUnitView,ProductTagView,ProductIdentifierMatch,ProductIdentifierResult,ProductImageStage,ProductImageLinks,ProductImageList,OperationResult} from '@beaha/contracts';
import {record,string,boolean,array,page,params,segment,read,write,bad,number} from '../identity/admin-api.ts';
import {RequestFault} from '../../shared/api.ts';
export const P={view:'products.master.view',create:'products.master.create',edit:'products.master.edit',status:'products.master.status',imageView:'products.image.view',imageUpload:'products.image.upload'} as const;
export const masterKinds=['brand','group','category','tag','unit'] as const;
export type MasterKind=typeof masterKinds[number];
type Query=Record<string,string|number|boolean|undefined|null>;
function masterPath(kind:MasterKind){if(!masterKinds.includes(kind))return bad();return '/product-masters/'+kind;}
export function ref(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s.toLowerCase();}
function revision(v:unknown){const s=string(v);if(!/^[1-9][0-9]{0,18}$/.test(s)||BigInt(s)>9223372036854775807n)return bad();return s;}
function nullable(v:unknown){return v===null?null:string(v);}
function nullableRef(v:unknown){return v===null?null:ref(v);}
function actions(v:unknown){return array(v,string);}
function attrs(v:unknown):Record<string,string>{const x=record(v);if(Object.keys(x).length>10)return bad();return Object.fromEntries(Object.entries(x).map(([key,value])=>{if(!key.trim()||key!==key.trim()||typeof value!=='string'||!value.trim()||value!==value.trim())return bad();return [key,value];}));}
function bounded<T extends {id:string}>(v:unknown,parse:(x:unknown)=>T,max=50){const p=page(v,parse);if(p.items.length>max||new Set(p.items.map(r=>r.id)).size!==p.items.length)return bad();return p;}
function master(v:unknown):ProductMasterView{const x=record(v);return {id:ref(x.id),name:string(x.name),...(Object.hasOwn(x,'abbreviation')?{abbreviation:string(x.abbreviation)}:{}),active:boolean(x.active),version:revision(x.version),allowedActions:actions(x.allowedActions)};}
function stockQuantity(v:unknown){const s=string(v);if(!/^(0|[1-9][0-9]*)(\.[0-9]{1,6})?$/.test(s))return bad();return s;}
function family(v:unknown):ProductFamilyView{const x=record(v);if(x.kind!=='GOODS'&&x.kind!=='SERVICE')return bad();const serialized=boolean(x.serialized);if(x.kind==='SERVICE'&&serialized)return bad();const variantCount=Object.hasOwn(x,'variantCount')?number(x.variantCount):undefined,availableQty=Object.hasOwn(x,'availableQty')?stockQuantity(x.availableQty):undefined;if(variantCount!==undefined&&(!Number.isSafeInteger(variantCount)||variantCount<0)||availableQty!==undefined&&(x.kind!=='GOODS'||x.active!==true))return bad();return {...(variantCount!==undefined?{variantCount}:{}),...(availableQty!==undefined?{availableQty}:{}),id:ref(x.id),name:string(x.name),kind:x.kind,brandId:nullableRef(x.brandId),brandName:nullable(x.brandName),groupId:nullableRef(x.groupId),groupName:nullable(x.groupName),categoryId:nullableRef(x.categoryId),categoryName:nullable(x.categoryName),baseUnitId:ref(x.baseUnitId),baseUnitName:string(x.baseUnitName),serialized,hsn:nullable(x.hsn),description:nullable(x.description),active:boolean(x.active),version:revision(x.version),allowedActions:actions(x.allowedActions)};}
function sku(v:unknown):ProductSkuView{const x=record(v),active=boolean(x.active),eligible=boolean(x.eligible);if(!active&&eligible)return bad();const availableQty=Object.hasOwn(x,'availableQty')?stockQuantity(x.availableQty):undefined,sellingPriceMinor=Object.hasOwn(x,'sellingPriceMinor')?(x.sellingPriceMinor===null?null:revision(x.sellingPriceMinor)):undefined;if(availableQty!==undefined&&(!eligible||!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,6})?$/.test(availableQty)))return bad();return {...(availableQty!==undefined?{availableQty}:{}),...(sellingPriceMinor!==undefined?{sellingPriceMinor}:{}),id:ref(x.id),attributes:attrs(x.attributes),itemCode:string(x.itemCode),barcode:nullable(x.barcode),active,eligible,version:revision(x.version),allowedActions:actions(x.allowedActions)};}
function tag(v:unknown):ProductTagView{const x=record(v);return {id:ref(x.id),name:string(x.name),active:boolean(x.active)};}
function unit(v:unknown):ProductUnitView{const x=record(v);return {unitId:ref(x.unitId),unitName:string(x.unitName),active:boolean(x.active),numerator:revision(x.numerator),denominator:revision(x.denominator)};}
function match(v:unknown):ProductIdentifierMatch{const x=record(v);return {skuId:ref(x.skuId),familyId:ref(x.familyId),name:string(x.name),attributes:attrs(x.attributes),itemCode:string(x.itemCode),barcode:nullable(x.barcode),active:boolean(x.active)};}
function identifiers(v:unknown):ProductIdentifierResult{const x=record(v);if(x.kind==='NONE')return {kind:'NONE'};if(x.kind==='UNIQUE')return {kind:'UNIQUE',match:match(x.match)};if(x.kind==='AMBIGUOUS'){const matches=array(x.matches,match);if(matches.length!==2||matches[0]?.skuId===matches[1]?.skuId)return bad();return {kind:'AMBIGUOUS',matches};}return bad();}
function detail(v:unknown):ProductFamilyDetail{const x=record(v),f=family(x),tags=array(x.tags,tag),unitMappings=array(x.unitMappings,unit),skus=bounded(x.skus,sku);if(new Set(tags.map(t=>t.id)).size!==tags.length||new Set(unitMappings.map(m=>m.unitId)).size!==unitMappings.length||!unitMappings.some(m=>m.unitId===f.baseUnitId&&m.numerator==='1'&&m.denominator==='1')||(!f.active&&skus.items.some(s=>s.eligible)))return bad();return {...f,tags,unitMappings,skus};}
function receipt(v:unknown,expected?:string):OperationResult{const x=record(v);if(x.state!=='CONFIRMED')return bad();const resultRef=ref(x.resultRef);if(expected&&expected!==resultRef)return bad();return {state:'CONFIRMED',resultRef,resultVersion:revision(x.resultVersion)};}
export function variantLabel(a:Record<string,string>){return Object.entries(a).map(([k,v])=>k+': '+v).join(' · ')||'Default item';}
export function validProductImage(file:Blob){return ['image/jpeg','image/png'].includes(file.type)&&file.size>0&&file.size<=5*1024*1024;}
const skuPath=(family:string,id:string)=>'/products/'+segment(ref(family))+'/skus/'+segment(ref(id));
const imagePath=(id:string)=>'/products/skus/'+segment(ref(id))+'/images';
export const productApi={
 async masters(kind:MasterKind,q:Query):Promise<ProductMasterPage>{const p=bounded(await read(masterPath(kind)+params(q)),master);if(p.items.some(r=>kind==='unit'?!r.abbreviation:r.abbreviation!==undefined))return bad();return p;},
 async createMaster(kind:MasterKind,body:ProductMasterCreate,csrf:string){return receipt(await write(masterPath(kind),'POST',body,csrf));},
 async patchMaster(kind:MasterKind,id:string,body:ProductMasterPatch,csrf:string){return receipt(await write(masterPath(kind)+'/'+segment(ref(id)),'PATCH',body,csrf),id);},
 async families(q:Query):Promise<ProductFamilyPage>{const x=record(await read('/products'+params(q))),result=bounded(x,family);if(!q.locationId&&result.items.some(row=>row.availableQty!==undefined))return bad();return {...result,identifierMatch:identifiers(x.identifierMatch)};},
 async family(id:string){const d=detail(await read('/products/'+segment(ref(id))));if(d.id!==id)return bad();return d;},
 async createFamily(body:ProductFamilyCreate,csrf:string){return receipt(await write('/products','POST',body,csrf));},
 async patchFamily(id:string,body:ProductFamilyPatch,csrf:string){return receipt(await write('/products/'+segment(ref(id)),'PATCH',body,csrf),id);},
 async familyStatus(id:string,body:ProductStatus,csrf:string){return receipt(await write('/products/'+segment(ref(id))+'/status','POST',body,csrf),id);},
 async skus(id:string,q:Query):Promise<ProductSkuPage>{const result=bounded(await read('/products/'+segment(ref(id))+'/skus'+params(q)),sku);if(!q.locationId&&result.items.some(row=>row.availableQty!==undefined))return bad();return result;},
 async sku(family:string,id:string){const result=sku(await read(skuPath(family,id)));if(result.id!==id)return bad();return result;},
 async createSku(id:string,body:ProductSkuCreate,csrf:string){return receipt(await write('/products/'+segment(ref(id))+'/skus','POST',body,csrf));},
 async patchSku(family:string,id:string,body:ProductSkuPatch,csrf:string){return receipt(await write(skuPath(family,id),'PATCH',body,csrf),id);},
 async skuStatus(family:string,id:string,body:ProductStatus,csrf:string){return receipt(await write(skuPath(family,id)+'/status','POST',body,csrf),id);},
 async operation(key:string,action:string){if(![P.create,P.edit,P.status,P.imageUpload,'products.pricing.edit','products.pricing.minimum_edit','products.cost.edit','products.tax.manage'].some(a=>a===action))return bad();return receipt(await read('/products/operations/'+segment(ref(key))+params({action})));},
 async stage(file:Blob,csrf:string):Promise<ProductImageStage>{
  if(!validProductImage(file))throw new RequestFault(422,{code:'VALIDATION',field:'images',message:'Select a valid JPEG or PNG image, up to 5 MB.'});
  let response:Response;try{response=await fetch('/api/v1/products/images',{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{Accept:'application/json','Content-Type':file.type,'X-CSRF-Token':csrf},body:file,signal:AbortSignal.timeout(30000)});}catch{throw new RequestFault(0,{code:'NETWORK',message:'Image upload could not be confirmed. Select the image again.'});}
  let value:unknown;try{value=await response.json();}catch{value=undefined;}
  if(!response.ok){const e=value&&typeof value==='object'&&'error'in value?value.error:null;throw new RequestFault(response.status,e&&typeof e==='object'&&'code'in e&&'message'in e&&typeof e.code==='string'&&typeof e.message==='string'?{code:e.code,message:e.message}:{code:'UPLOAD_UNAVAILABLE',message:'The product image could not be uploaded. Try again.'});}
  const x=record(value),expiresAt=string(x.expiresAt);if(!Number.isFinite(Date.parse(expiresAt))||new Date(expiresAt).toISOString()!==expiresAt)return bad();return {stageId:ref(x.stageId),expiresAt};
 },
 async images(id:string):Promise<ProductImageList>{const x=record(await read(imagePath(id))),items=array(x.items,v=>{const y=record(v),ordinal=number(y.ordinal);if(ordinal<1||ordinal>6)return bad();return {id:ref(y.id),ordinal};});if(items.length>6||new Set(items.map(r=>r.id)).size!==items.length||new Set(items.map(r=>r.ordinal)).size!==items.length)return bad();return {items:items.sort((a,b)=>a.ordinal-b.ordinal)};},
 async linkImages(id:string,body:ProductImageLinks,csrf:string){return receipt(await write(imagePath(id),'PUT',body,csrf),id);},
 async image(id:string,imageId:string,signal:AbortSignal):Promise<Blob>{
  let response:Response;try{response=await fetch('/api/v1'+imagePath(id)+'/'+segment(ref(imageId)),{credentials:'same-origin',redirect:'error',cache:'no-store',signal});}catch{throw new RequestFault(0,{code:'NETWORK',message:'Could not load this image.'});}
  if(!response.ok)throw new RequestFault(response.status,{code:'IMAGE_UNAVAILABLE',message:'This image is unavailable with your current access.'});
  const declared=response.headers.get('Content-Length'),type=response.headers.get('Content-Type');
  if(!type||!['image/jpeg','image/png'].includes(type)||(declared!==null&&(!/^[0-9]+$/.test(declared)||Number(declared)>5*1024*1024)))return bad();
  const blob=await response.blob();if(!validProductImage(blob))return bad();return blob;
 }
};
