import {denied,invalid,id,pageInput,searchText,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor} from '../identity/public.ts';
import type {IdentityAuthService} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {saleProductOptions,saleProductScanLabels} from '../products/public.ts';
import {saleAvailability,salePhysicalMatches} from '../inventory/public.ts';
import {saleDiscountOptions} from '../discounts/public.ts';
import {distinctScanCandidates,scanState} from './sales-search-policy.ts';
export class SalesLookup{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 async products(req:{token:unknown},input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchId','query','categoryId']);
  const branchId=id(q.branchId,'branchId'),search=searchText(q.query),categoryId=q.categoryId===undefined?undefined:id(q.categoryId,'categoryId'),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['sales.pos.view','sales.pos.quote','products.pricing.view'],interactive:true},async(tx,a)=>{
   const branch=await resolveScope(a,'sales.pos.quote',branchId,'CURRENT_READ',tx);if(branch.type!=='BRANCH')throw denied();
   const binding=cursorBinding(key,a,'pos-products',{branchId,search,categoryId,limit}),anchor=decodeCursor(key,binding,cursor);
   const result=await saleProductOptions(tx,a,branchId,search,categoryId,limit,anchor);
   const physical=await salePhysicalMatches(tx,a,branchId,search);
   const labels=await saleProductScanLabels(tx,a,branchId,[...new Set(physical.items.map(x=>x.skuId))],categoryId);
   const bySku=new Map(labels.map(x=>[x.skuId,x]));
   const all=[...result.items,...result.exact,...labels],available=await saleAvailability(tx,a,branchId,[...new Set(all.filter(p=>p.kind==='GOODS').map(p=>p.skuId))]);
   const project=(p:typeof all[number])=>({...p,...(p.kind==='GOODS'?{availableQty:available.get(p.skuId)??'0'}:{})});
   type Candidate={skuId:string;product:ReturnType<typeof project>;unitRef?:string;serialDisplay?:string};
   const direct:Candidate[]=result.exact.map(p=>({skuId:p.skuId,product:project(p)}));
   const scanned:Candidate[]=physical.items.flatMap(u=>{const p=bySku.get(u.skuId);return p&&p.kind==='GOODS'&&p.serialized?[{skuId:u.skuId,product:project(p),unitRef:u.unitRef,serialDisplay:u.serialDisplay}]:[];});
   const matches=distinctScanCandidates([...direct,...scanned]);
   const truncated=result.exactTruncated||physical.truncated||matches.length>50;
   return {items:result.items.map(project),identifierMatches:matches.slice(0,50),scanState:scanState(matches,truncated),matchesTruncated:truncated,nextCursor:result.nextAnchor?encodeCursor(key,binding,result.nextAnchor):null};
  });
 }
 async discounts(req:{token:unknown},input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchId','query','application','skuIds']);
  const branchId=id(q.branchId,'branchId'),search=searchText(q.query),application=q.application;
  if(application!=='ITEM'&&application!=='BILL')throw invalid('application','Choose item or bill discount.');
  if(typeof q.skuIds!=='string'||q.skuIds.length>3699)throw invalid('skuIds','Review the cart products.');
  const skuIds=[...new Set(q.skuIds.split(',').map(v=>id(v,'skuId')))].sort();
  if(!skuIds.length||skuIds.length>100||(application==='ITEM'&&skuIds.length!==1))throw invalid('skuIds','Review the cart products.');
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['sales.pos.view','sales.pos.quote','products.pricing.view','sales.pos.discount_apply','discounts.apply'],interactive:true},async(tx,a)=>{
   const binding=cursorBinding(key,a,'pos-discount-options',{branchId,search,application,skuIds,limit}),anchor=decodeCursor(key,binding,cursor);
   const result=await saleDiscountOptions(a,branchId,skuIds,application,search,limit,anchor,tx);
   return {items:result.items,nextCursor:result.nextAnchor?encodeCursor(key,binding,result.nextAnchor):null};
  });
 }
}
