import {normalizeCustomerMobile,CustomerInputError} from '../customers/public.ts';
import {id,invalid,searchText} from '../identity/public.ts';

export const COMPLAINT_KINDS=['WARRANTY','SERVICE'] as const;
export type ComplaintKind=typeof COMPLAINT_KINDS[number];
function fields(raw:unknown,required:readonly string[],optional:readonly string[]=[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||![Object.prototype,null].includes(Object.getPrototypeOf(raw))||required.some(k=>!Object.hasOwn(raw,k))||Object.keys(raw).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('request','Review the complaint details.');
 return raw as Record<string,unknown>;
}
const fieldLabels:Readonly<Record<string,string>>={name:'customer name',address:'address',productName:'product name',brandName:'brand',companyName:'company',categoryName:'category',serial:'serial number',imei:'IMEI',description:'complaint description',identifier:'device identifier',notes:'resolution notes'};
function text(v:unknown,field:string,max:number,optional=false,multi=false){
 const label=fieldLabels[field]??'complaint details';
 if(optional&&(v===undefined||v===null||v===''))return null;
 if(typeof v!=='string'||(multi?/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\p{Surrogate}]/u:/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u).test(v))throw invalid(field,'Enter a valid '+label+'.');
 const s=v.trim();if(!s&&!optional)throw invalid(field,'Enter the '+label+'.');if([...s].length>max)throw invalid(field,'Enter a '+label+' of up to '+max+' characters.');
 return s||null;
}
function mobile(v:unknown){try{return normalizeCustomerMobile(v);}catch(e){if(e instanceof CustomerInputError)throw invalid('mobile',e.message);throw e;}}
function optionalRef(v:unknown,field:string){return v==null?null:id(v,field);}
/** Input validation only; supplied owner references are never proof of linkage. */
export function complaintVersion(v:unknown){
 if(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>9223372036854775807n)throw invalid('expectedVersion','Refresh the complaint and try again.');
 return v;
}
export type ComplaintContactBase={name:string;mobile:string;address:string;productName:string;kind:ComplaintKind;description:string;customerId:string|null;skuId:string|null;brandName:string|null;companyName:string|null;categoryName:string|null;unitId:string|null;serial:string|null;imei:string|null;sourceSaleId:string|null;requestKey:string};
export function complaintContact(raw:unknown,create:true):ComplaintContactBase&{branchId:string};
export function complaintContact(raw:unknown,create:false):ComplaintContactBase&{expectedVersion:string};
export function complaintContact(raw:unknown,create:boolean){
 const x=fields(raw,['name','mobile','address','productName','kind','description','requestKey',create?'branchId':'expectedVersion'],['customerId','skuId','brandName','companyName','categoryName','unitId','serial','imei','sourceSaleId']);
 if(!COMPLAINT_KINDS.some(k=>k===x.kind))throw invalid('kind','Choose Warranty or Service.');
 const imei=text(x.imei,'imei',15,true);
 if(imei&&!/^[0-9]{15}$/.test(imei))throw invalid('imei','Enter a valid 15-digit IMEI.');
 return {name:text(x.name,'name',120)!,mobile:mobile(x.mobile),address:text(x.address,'address',500,false,true)!,productName:text(x.productName,'productName',160)!,kind:x.kind as ComplaintKind,description:text(x.description,'description',2000,false,true)!,customerId:optionalRef(x.customerId,'customerId'),skuId:optionalRef(x.skuId,'skuId'),brandName:text(x.brandName,'brandName',120,true),companyName:text(x.companyName,'companyName',120,true),categoryName:text(x.categoryName,'categoryName',120,true),unitId:optionalRef(x.unitId,'unitId'),serial:text(x.serial,'serial',120,true),imei,sourceSaleId:optionalRef(x.sourceSaleId,'sourceSaleId'),requestKey:id(x.requestKey,'requestKey'),...(create?{branchId:id(x.branchId,'branchId')}:{expectedVersion:complaintVersion(x.expectedVersion)})};
}
export function complaintLookup(raw:unknown){
 const x=fields(raw,['branchId','type','identifier']);
 const branchId=id(x.branchId,'branchId');
 if(x.type==='CUSTOMER_MOBILE')return {branchId,type:x.type,identifier:mobile(x.identifier)} as const;
 if(x.type==='SERIAL_OR_IMEI')return {branchId,type:x.type,identifier:text(x.identifier,'identifier',120)!} as const;
 throw invalid('type','Choose customer mobile or serial / IMEI lookup.');
}

export function complaintResolution(raw:unknown){
 const x=fields(raw,['notes','expectedVersion','requestKey']);
 return {notes:text(x.notes,'notes',2000,false,true)!,expectedVersion:complaintVersion(x.expectedVersion),requestKey:id(x.requestKey,'requestKey')};
}

export const complaintFilterFields=['branchIds','from','to','state','search','skuId','product','brand','category','customerId'] as const;
function filterDate(v:unknown,field:string){
 if(v===undefined)return undefined;
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid(field,'Choose a valid date.');
 const date=new Date(v+'T00:00:00.000Z');if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid date.');
 return v;
}
export function complaintFilters(q:Record<string,unknown>){
 const from=filterDate(q.from,'from'),to=filterDate(q.to,'to');
 if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
 let branchIds:string[]|undefined;
 if(q.branchIds!==undefined){if(typeof q.branchIds!=='string'||q.branchIds.length>3700)throw invalid('branchIds','Choose up to 100 assigned branches.');branchIds=q.branchIds.split(',').map(x=>id(x,'branchIds')).sort();if(branchIds.length>100||new Set(branchIds).size!==branchIds.length)throw invalid('branchIds','Choose distinct assigned branches.');}
 const state=q.state;if(state!==undefined&&state!=='PENDING'&&state!=='RESOLVED')throw invalid('state','Choose Pending or Resolved.');
 const product=text(q.product,'productName',160,true),brand=text(q.brand,'brandName',120,true),category=text(q.category,'categoryName',120,true);
 return {branchIds,from,to,state,search:searchText(q.search),skuId:q.skuId===undefined?undefined:id(q.skuId,'skuId'),product,brand,category,...(q.customerId===undefined?{}:{customerId:id(q.customerId,'customerId')})};
}
