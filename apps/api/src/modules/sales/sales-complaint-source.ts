import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
type Purpose='complaints.lookup'|'complaints.create'|'complaints.edit';
/** Completed original sale identity only. Never returns monetary amounts, allocation, tax or finance facts. */
export async function complaintSaleIdentity(tx:Tx,a:AuthorizedIdentity,branchValue:string,saleValue:string,skuValue:string,unitValue:string|null,purpose:Purpose){
 if(!['complaints.lookup','complaints.create','complaints.edit'].includes(purpose))throw denied();
 requireActions(a,'complaints.view','complaints.lookup',purpose,'customers.lookup');
 const scope=await resolveScope(a,purpose,id(branchValue,'branchId'),purpose==='complaints.lookup'?'CURRENT_READ':'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH')throw denied();
 const saleRef=id(saleValue,'sourceSaleId'),skuId=id(skuValue,'skuId');
 const row=await tx('sales_document').where({id:saleRef,branch_id:scope.id,assembly_state:'COMPLETED'}).select('id','customer_id','invoice_display').forShare().first() as {id:string;customer_id:string;invoice_display:string}|undefined;
 if(!row)throw denied();
 const line=unitValue===null?await tx('sales_line').where({sale_id:saleRef,sku_id:skuId}).first('id'):await tx('sales_line_unit').where({sale_id:saleRef,sku_id:skuId,unit_id:id(unitValue,'unitId')}).first('line_id');
 if(!line)throw invalid('sourceSaleId','Review the selected original sale and product.');
 return {saleRef:row.id,customerId:row.customer_id,invoiceLabel:row.invoice_display};
}
