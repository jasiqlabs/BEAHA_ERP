import {denied,invalid,requireActions} from '../identity/public.ts';
import type {IdentityAuthService} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {customerSnapshot} from '../customers/public.ts';
import {prepareSalePriceLines,saleTaxReadiness} from '../products/public.ts';
import {quoteSaleDiscount} from '../discounts/public.ts';
import {reviewSaleStock} from '../inventory/public.ts';
import {getBalance} from '../wallet/public.ts';
import {reviewSaleDelivery} from '../delivery/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {parseSaleQuote,SalesInputError} from './sales-quote-input.ts';
import {unconfiguredQuote} from './sales-unconfigured-quote.ts';
/** Commercial cart review only. Current D04 cannot issue a legally reviewed quote.
 * No invoice, stock reservation, coupon use, wallet debit, number or booking. */
export class SalesQuoteService{
 private readonly auth:IdentityAuthService;
 constructor(auth:IdentityAuthService){this.auth=auth;}
 async quote(req:{token:unknown;csrf?:unknown},body:unknown){
  let x:ReturnType<typeof parseSaleQuote>;
  try{x=parseSaleQuote(body);}catch(e){if(e instanceof SalesInputError)throw invalid(e.field,e.message);throw e;}
  return this.auth.authorize(req.token,{actions:['sales.pos.view','sales.pos.quote','products.pricing.view','customers.lookup'],mutation:true,csrf:req.csrf},async(tx,a)=>{
   const scope=await resolveScope(a,'sales.pos.quote',x.branchId,'CURRENT_READ',tx);if(scope.type!=='BRANCH')throw denied();
   await customerSnapshot(a,x.branchId,x.customerId,tx,'sales.pos.quote');
   if(x.payments.length)requireActions(a,'sales.pos.payment_record');
   const priced=await prepareSalePriceLines(a,x.branchId,x.lines,tx);
   if(!priced)throw new ApiFault(409,{code:'PRICE_CONFIG_REQUIRED',message:'Complete the selling price setup for the selected items.'});
   const date=await tx.raw("SELECT to_char(clock_timestamp() AT TIME ZONE 'Asia/Kolkata','YYYY-MM-DD') AS business_date");
   await saleTaxReadiness(a,x.branchId,priced.map(p=>p.taxClassId),String(date.rows[0].business_date),tx);
   if(x.deliveryRequired&&x.deliveryDetails)await reviewSaleDelivery(tx,a,x.branchId,x.deliveryDetails);
   const discounts=await quoteSaleDiscount(a,x.branchId,{lines:x.lines.map(l=>({lineKey:l.lineKey,skuId:l.skuId,unitId:l.unitId,qty:l.qty,selectedItemRuleRef:l.itemRuleRef,requestedUnitPriceMinor:l.requestedUnitPriceMinor})),selectedBillRuleRef:x.billRuleRef,couponCode:x.couponCode},tx);
   if(discounts.status!=='OK')throw new ApiFault(discounts.status==='DENIED'?403:409,{code:'DISCOUNT_'+discounts.status,message:discounts.message});
   const wallet=x.payments.find(p=>p.mode==='WALLET');
   if(wallet){const balance=await getBalance(a,x.branchId,x.customerId,tx);if(BigInt(wallet.amountMinor)>BigInt(balance.balanceMinor))throw new ApiFault(409,{code:'INSUFFICIENT_WALLET',field:'payments',message:'The customer wallet balance is insufficient. Review the payment.'});}
   const stock=await reviewSaleStock(tx,a,x.branchId,x.lines),byUnit=new Map(stock.units.map(u=>[u.unitRef,u]));
   const byLine=new Map(discounts.lines.map(l=>[l.lineKey,l]));
   const commercial=x.lines.map((l,i)=>{
    const p=priced[i]!,amounts=byLine.get(l.lineKey)!;
    return {lineKey:l.lineKey,productLabel:p.skuName,qty:l.qty,unitLabel:p.unitLabel,baseQty:p.baseQty,unitPriceMinor:p.unitPriceMinor,grossMinor:amounts.grossMinor,itemDiscountMinor:amounts.itemDiscountMinor,billDiscountMinor:amounts.billDiscountMinor,netInclusiveMinor:amounts.netInclusiveMinor,serials:l.serialUnitRefs.map(ref=>{const u=byUnit.get(ref)!;return {serialDisplay:u.serialDisplay,imeis:u.imeis};})};
   });
   return unconfiguredQuote(commercial,discounts,scope.registration!==null);
  });
 }
}
