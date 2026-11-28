import {ProductInputError,masterName,draftSkus,familyClassification,unitRatio} from './product-identity.ts';
import type {MasterKind} from './product-identity.ts';
const KINDS=['brand','group','category','tag','unit'] as const;
const fail=(field:string,message='Review the product details.'):never=>{throw new ProductInputError(field,message);};
function fields(body:unknown,required:readonly string[],optional:readonly string[]=[]):Record<string,unknown>{
 if(!body||typeof body!=='object'||Array.isArray(body)||![Object.prototype,null].includes(Object.getPrototypeOf(body)))return fail('request');
 const x=body as Record<string,unknown>;
 if(required.some(k=>!Object.hasOwn(x,k))||Object.keys(x).some(k=>!required.includes(k)&&!optional.includes(k)))return fail('request');return x;
}
function text(value:unknown,field:string,max:number):string{
 if(typeof value!=='string')return fail(field,'Enter a valid value.');const s=value.trim();
 if(!s||[...s].length>max||/[\u0000-\u001f\u007f]/.test(s))return fail(field,'Enter a valid value within the allowed length.');return s;
}
function ref(value:unknown,field:string):string{
 if(typeof value!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value))return fail(field,'Select a valid record or refresh and try again.');return value.toLowerCase();
}
function version(value:unknown):string{
 if(typeof value!=='string'||!/^[1-9][0-9]{0,18}$/.test(value)||BigInt(value)>9223372036854775807n)return fail('expectedVersion','Refresh the record before saving.');return value;
}
function bool(value:unknown,field:string):boolean{if(typeof value!=='boolean')return fail(field,'Choose a valid option.');return value;}
export function masterKind(value:unknown):MasterKind{if(typeof value!=='string'||!KINDS.some(k=>k===value))return fail('kind','Choose an available product master.');return value as MasterKind;}
export function parseMasterCreate(kind:MasterKind,body:unknown){
 const x=fields(body,['name','requestKey',...(kind==='unit'?['abbreviation']:[]) ]);
 return {...masterName(kind,x.name),...(kind==='unit'?{abbreviation:text(x.abbreviation,'abbreviation',16)}:{}),requestKey:ref(x.requestKey,'requestKey')};
}
export function parseMasterPatch(kind:MasterKind,body:unknown){
 const x=fields(body,['expectedVersion','requestKey'],['name','active',...(kind==='unit'?['abbreviation']:[])]);
 if(Object.keys(x).length===2)return fail('request','Enter a change before saving.');
 return {...(Object.hasOwn(x,'name')?masterName(kind,x.name):{}),...(Object.hasOwn(x,'abbreviation')?{abbreviation:text(x.abbreviation,'abbreviation',16)}:{}),...(Object.hasOwn(x,'active')?{active:bool(x.active,'active')}:{}),expectedVersion:version(x.expectedVersion),requestKey:ref(x.requestKey,'requestKey')};
}
export function parseProductStatus(body:unknown){const x=fields(body,['active','expectedVersion','requestKey']);return {active:bool(x.active,'active'),expectedVersion:version(x.expectedVersion),requestKey:ref(x.requestKey,'requestKey')};}
function nullableRef(value:unknown,field:string){return value===undefined||value===null?null:ref(value,field);}
function nullableText(value:unknown,field:string,max:number){return value===undefined||value===null?null:text(value,field,max);}
function descriptionText(value:unknown){
 if(value===undefined||value===null)return null;
 if(typeof value!=='string')return fail('description','Enter a valid description.');
 const s=value.replace(/\r\n?/g,'\n').trim();
 if(!s||[...s].length>10000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s))return fail('description','Enter a valid description within the allowed length.');
 return s;
}
function tags(value:unknown){if(!Array.isArray(value))return fail('tagIds','Choose valid tags.');const refs=value.map(v=>ref(v,'tagIds'));if(new Set(refs).size!==refs.length)return fail('tagIds','Select each tag only once.');return refs.sort();}
export function unitMappings(value:unknown,baseUnitId:string){
 if(!Array.isArray(value))return fail('unitMappings','Review the unit conversions.');
 const seen=new Set<string>();const result=value.map((v:unknown)=>{const x=fields(v,['unitId','numerator','denominator']),unitId=ref(x.unitId,'unitMappings');if(seen.has(unitId))return fail('unitMappings','Select each unit only once.');seen.add(unitId);const ratio=unitRatio(x.numerator,x.denominator);if(unitId===baseUnitId&&(ratio.numerator!=='1'||ratio.denominator!=='1'))return fail('unitMappings','The base unit must have a one-to-one conversion.');return {unitId,...ratio};});
 if(!seen.has(baseUnitId))result.push({unitId:baseUnitId,numerator:'1',denominator:'1'});return result.sort((a,b)=>a.unitId.localeCompare(b.unitId));
}
export function parseFamilyCreate(body:unknown){
 const x=fields(body,['name','kind','baseUnitId','serialized','tagIds','unitMappings','skus','requestKey'],['brandId','groupId','categoryId','hsn','description']);
 const baseUnitId=ref(x.baseUnitId,'baseUnitId');return {name:text(x.name,'name',160),...familyClassification(x.kind,x.serialized),brandId:nullableRef(x.brandId,'brandId'),groupId:nullableRef(x.groupId,'groupId'),categoryId:nullableRef(x.categoryId,'categoryId'),baseUnitId,hsn:nullableText(x.hsn,'hsn',16),description:descriptionText(x.description),tagIds:tags(x.tagIds),unitMappings:unitMappings(x.unitMappings,baseUnitId),skus:draftSkus(x.skus),requestKey:ref(x.requestKey,'requestKey')};
}
export function parseSkuCreate(body:unknown){const x=fields(body,['attributes','itemCode','active','requestKey'],['barcode']);const {requestKey,...sku}=x;return {...draftSkus([sku])[0]!,requestKey:ref(requestKey,'requestKey')};}
export function parseFamilyPatch(body:unknown,current:{kind:'GOODS'|'SERVICE';serialized:boolean;baseUnitId:string}){
 const x=fields(body,['expectedVersion','requestKey'],['name','kind','brandId','groupId','categoryId','baseUnitId','serialized','hsn','description','tagIds','unitMappings']);
 if(Object.keys(x).length===2)return fail('request','Enter a change before saving.');
 const classification=familyClassification(Object.hasOwn(x,'kind')?x.kind:current.kind,Object.hasOwn(x,'serialized')?x.serialized:current.serialized);
 const baseUnitId=Object.hasOwn(x,'baseUnitId')?ref(x.baseUnitId,'baseUnitId'):current.baseUnitId;
 if(baseUnitId!==current.baseUnitId&&!Object.hasOwn(x,'unitMappings'))return fail('unitMappings','Review all unit conversions when changing the base unit.');
 return {name:Object.hasOwn(x,'name')?text(x.name,'name',160):undefined,...classification,baseUnitId,
  brandId:Object.hasOwn(x,'brandId')?nullableRef(x.brandId,'brandId'):undefined,groupId:Object.hasOwn(x,'groupId')?nullableRef(x.groupId,'groupId'):undefined,categoryId:Object.hasOwn(x,'categoryId')?nullableRef(x.categoryId,'categoryId'):undefined,
  hsn:Object.hasOwn(x,'hsn')?nullableText(x.hsn,'hsn',16):undefined,description:Object.hasOwn(x,'description')?descriptionText(x.description):undefined,
  tagIds:Object.hasOwn(x,'tagIds')?tags(x.tagIds):undefined,unitMappings:Object.hasOwn(x,'unitMappings')?unitMappings(x.unitMappings,baseUnitId):undefined,expectedVersion:version(x.expectedVersion),requestKey:ref(x.requestKey,'requestKey')};
}
export function parseSkuPatch(body:unknown,current:{attributes:Record<string,string>;itemCode:string;barcode:string|null;active:boolean}){
 const x=fields(body,['expectedVersion','requestKey'],['attributes','itemCode','barcode','active']);
 if(Object.keys(x).length===2)return fail('request','Enter a change before saving.');
 const [sku]=draftSkus([{attributes:Object.hasOwn(x,'attributes')?x.attributes:current.attributes,itemCode:Object.hasOwn(x,'itemCode')?x.itemCode:current.itemCode,barcode:Object.hasOwn(x,'barcode')?x.barcode:current.barcode,active:Object.hasOwn(x,'active')?x.active:current.active}]);
 return {...sku!,expectedVersion:version(x.expectedVersion),requestKey:ref(x.requestKey,'requestKey')};
}
