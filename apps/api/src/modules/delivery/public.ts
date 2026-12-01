/** BE12 receiving owner surface. No standalone sale endpoint or future owner import. */
export {prepareForSale,createForSale,saleDeliveryPreparationFacts} from './delivery-service.ts';
export type {SaleDeliveryInput,SaleDeliveryPreparation} from './delivery-service.ts';

export {reviewSaleDelivery} from './delivery-service.ts';

import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {id,denied,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
/** A completion-recovery caller supplies only its already authorized committed
 * sale identity. No booking/customer/contact/photo or delivery history disclosure. */
export async function saleDeliveryOutcome(tx:Tx,a:AuthorizedIdentity,branchValue:string,saleValue:string){
 requireActions(a,'sales.pos.complete');
 const branchId=id(branchValue,'branchId'),saleId=id(saleValue,'sale');
 const scope=await resolveScope(a,'sales.pos.complete',branchId,'HISTORICAL_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 const row=await tx('delivery_booking').where({source_sale_ref:saleId,branch_id:branchId}).first('id');
 return row?'CONFIRMED' as const:undefined;
}

export {deliveryReport} from './delivery-report.ts';
export {deliveryReportChoices} from './report-choices.ts';
