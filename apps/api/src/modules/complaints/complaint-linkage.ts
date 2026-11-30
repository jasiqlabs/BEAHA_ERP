import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {customerSnapshot} from '../customers/public.ts';
import {complaintProductIdentity} from '../products/public.ts';
import {complaintPhysicalIdentity} from '../inventory/public.ts';
import {complaintSaleIdentity} from '../sales/public.ts';
import type {complaintContact} from './complaint-input.ts';
type Contact=ReturnType<typeof complaintContact>;
/** Validate refs and return safe complaint snapshots; caller holds current identity transaction.
 * Do not enable an HTTP write until the complaint owner transaction and audit exist. */
export async function verifyComplaintContact(tx:Tx,a:AuthorizedIdentity,branchId:string,x:Contact,purpose:'complaints.create'|'complaints.edit'){
 if(purpose!=='complaints.create'&&purpose!=='complaints.edit')throw denied();
 requireActions(a,'complaints.view',purpose);
 const scope=await resolveScope(a,purpose,branchId,'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH')throw denied();
 if(x.customerId||x.skuId||x.unitId||x.sourceSaleId)requireActions(a,'complaints.lookup');
 if((x.unitId&&!x.skuId)||(x.sourceSaleId&&(!x.skuId||!x.customerId)))throw invalid('sourceSaleId','Review the selected customer and product before linking the original sale.');
 // Original sale is checked first against current branch and its immutable line/unit relation.
 const sale=x.sourceSaleId&&x.skuId?await complaintSaleIdentity(tx,a,branchId,x.sourceSaleId,x.skuId,x.unitId,purpose):null;
 if(sale&&sale.customerId!==x.customerId)throw invalid('customerId','Review the customer and device match.');
 if(x.customerId){
  const customer=await customerSnapshot(a,branchId,x.customerId,tx,purpose);
  if(customer.name!==x.name||customer.mobile!==x.mobile)throw invalid('customerId','Review the selected customer contact or use manual registration.');
 }
 const product=x.skuId?await complaintProductIdentity(tx,a,branchId,x.skuId,purpose):null;
 if(product&&(product.productName!==x.productName||product.brandName!==x.brandName||product.categoryName!==x.categoryName))throw invalid('skuId','Review the selected product details.');
 if(x.unitId){
  const unit=await complaintPhysicalIdentity(tx,a,branchId,x.unitId,purpose);
  if(unit.skuId!==x.skuId||x.serial!==unit.serialDisplay||(x.imei!==null&&!unit.imeis.includes(x.imei))||(unit.soldSaleRef!==null&&unit.soldSaleRef!==x.sourceSaleId))throw invalid('unitId','Review the verified device and original sale or use manual registration.');
 }
 return {customer_id:x.customerId,customer_name:x.name,mobile_e164:x.mobile,address:x.address,sku_id:x.skuId,product_name:x.productName,brand_name:x.brandName,company_name:x.companyName,category_name:x.categoryName,unit_id:x.unitId,serial_display:x.serial,imei_display:x.imei,source_sale_id:x.sourceSaleId,complaint_kind:x.kind,description:x.description};
}
