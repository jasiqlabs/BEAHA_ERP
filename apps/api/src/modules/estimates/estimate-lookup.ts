import {denied,id,invalid,pageInput,searchText,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor} from '../identity/public.ts';
import type {IdentityAuthService} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {estimateProductOptions} from '../products/public.ts';
import {estimateDiscountOptions} from '../discounts/public.ts';
type Req={token:unknown};
type Action='estimates.create'|'estimates.edit';
type Env=Readonly<Record<string,string|undefined>>;
export function estimateLookupAction(v:unknown):Action{if(v==='estimates.create'||v==='estimates.edit')return v;throw invalid('action','Choose create or edit estimate.');}
const grants=(action:Action)=>['estimates.view',action,'customers.lookup','products.pricing.view'];
/** Read-only selections: no inventory, serial allocation, coupon or checkout authority. */
export class EstimateLookup{
 private readonly auth:IdentityAuthService;private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.env=env;}
 products(req:Req,raw:unknown){
  const {q,limit,cursor}=pageInput(raw,['action','branchId','query','categoryId']);
  const action=estimateLookupAction(q.action),branchId=id(q.branchId,'branchId'),search=searchText(q.query),categoryId=q.categoryId===undefined?undefined:id(q.categoryId,'categoryId'),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:grants(action),interactive:true},async(tx,a)=>{
   const branch=await resolveScope(a,action,branchId,'CURRENT_READ',tx);if(branch.type!=='BRANCH')throw denied();
   const binding=cursorBinding(key,a,'estimate-products',{action,branchId,search,categoryId,limit}),anchor=decodeCursor(key,binding,cursor);
   const result=await estimateProductOptions(tx,a,action,branchId,search,categoryId,limit,anchor);
   return {items:result.items,nextCursor:result.nextAnchor?encodeCursor(key,binding,result.nextAnchor):null};
  });
 }
 discounts(req:Req,raw:unknown){
  const {q,limit,cursor}=pageInput(raw,['action','branchId','query','application','skuIds']);
  const action=estimateLookupAction(q.action),branchId=id(q.branchId,'branchId'),search=searchText(q.query),application=q.application;
  if(application!=='ITEM'&&application!=='BILL')throw invalid('application','Choose item or bill discount.');
  if(typeof q.skuIds!=='string'||q.skuIds.length>3699)throw invalid('skuIds','Review the estimate products.');
  const skuIds=[...new Set(q.skuIds.split(',').map(v=>id(v,'skuId')))].sort();
  if(!skuIds.length||skuIds.length>100||application==='ITEM'&&skuIds.length!==1)throw invalid('skuIds','Review the estimate products.');
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[...grants(action),'discounts.apply'],interactive:true},async(tx,a)=>{
   const branch=await resolveScope(a,action,branchId,'CURRENT_READ',tx);if(branch.type!=='BRANCH')throw denied();
   const binding=cursorBinding(key,a,'estimate-discounts',{action,branchId,search,application,skuIds,limit}),anchor=decodeCursor(key,binding,cursor);
   const result=await estimateDiscountOptions(a,action,branchId,skuIds,application,search,limit,anchor,tx);
   return {items:result.items,nextCursor:result.nextAnchor?encodeCursor(key,binding,result.nextAnchor):null};
  });
 }
}
