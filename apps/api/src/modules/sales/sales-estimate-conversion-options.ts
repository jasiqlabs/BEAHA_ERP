import {denied,id,invalid,requireActions} from '../identity/public.ts';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {resolveCustomer} from '../customers/public.ts';
import {saleProductScanLabels} from '../products/public.ts';
import {saleAvailability} from '../inventory/public.ts';
/** Read-only current sale context for the already-authorized estimate source. No stock/price promise. */
export async function estimateConversionOptions(tx:Tx,a:AuthorizedIdentity,branchId:string,customerId:string,skuRefs:readonly string[]){
 requireActions(a,'estimates.view','estimates.convert','sales.pos.view','sales.pos.quote','sales.pos.complete','customers.lookup','products.pricing.view');
 if(!skuRefs.length||skuRefs.length>100)throw invalid('lines','Review the saved estimate items.');
 const branch=await resolveScope(a,'sales.pos.quote',id(branchId,'branchId'),'CURRENT_READ',tx);if(branch.type!=='BRANCH'||branch.id!==branchId)throw denied();
 const ids=[...new Set(skuRefs.map(v=>id(v,'skuId')))];
 const customer=await resolveCustomer(a,branchId,customerId,tx,'sales.pos.quote');
 const products=[...await saleProductScanLabels(tx,a,branchId,ids.slice(0,50)),...(ids.length>50?await saleProductScanLabels(tx,a,branchId,ids.slice(50)):[])];
 const available=await saleAvailability(tx,a,branchId,products.filter(p=>p.kind==='GOODS').map(p=>p.skuId));
 return {customer,products:products.map(p=>({...p,...(p.kind==='GOODS'?{availableQty:available.get(p.skuId)??'0'}:{})}))};
}
