import type {CustomerPurchasedProduct,CustomerPurchasedProductPage,CustomerSalesSummary} from '@beaha/contracts';
import {array,bad,params,read,record,segment,string} from '../identity/admin-api.ts';
function decimal(v:unknown){const s=string(v);return /^(0|[1-9][0-9]{0,39})$/.test(s)?s:bad();}
function day(v:unknown){const s=string(v),d=new Date(s+'T00:00:00Z');return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(+d)&&d.toISOString().slice(0,10)===s?s:bad();}
function label(v:unknown,max=500){const s=string(v);return s.trim()&&[...s].length<=max?s:bad();}
function ref(v:unknown){const s=string(v);return /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s)?s:bad();}
function cursor(v:unknown){if(v===null)return null;const s=string(v);return /^[A-Za-z0-9_-]{1,4096}$/.test(s)?s:bad();}
export function parseCustomerSalesSummary(v:unknown):CustomerSalesSummary{
 const x=record(v),invoiceCount=decimal(x.invoiceCount),totalMinor=decimal(x.totalMinor),lastPurchaseDate=x.lastPurchaseDate===null?null:day(x.lastPurchaseDate);
 if((invoiceCount==='0')!==(lastPurchaseDate===null)||invoiceCount==='0'&&totalMinor!=='0')return bad();
 return {invoiceCount,totalMinor,lastPurchaseDate};
}
function product(v:unknown):CustomerPurchasedProduct{
 const x=record(v),id=label(x.id,73),quantity=string(x.quantity),serial=x.serial===null?null:label(x.serial,120);
 const parts=id.split(':');if(parts.length!==2)return bad();ref(parts[0]);if(parts[1]!=='00000000-0000-0000-0000-000000000000')ref(parts[1]);
 if((parts[1]==='00000000-0000-0000-0000-000000000000')!==(serial===null)||!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(quantity)||/^0(?:\.0+)?$/.test(quantity))return bad();
 const imeis=array(x.imeis,v=>{const s=string(v);return /^[0-9]{15}$/.test(s)?s:bad();});
 if(new Set(imeis).size!==imeis.length||serial===null&&imeis.length>0||serial!==null&&quantity!=='1')return bad();
 return {id,saleId:ref(x.saleId),invoiceDisplay:label(x.invoiceDisplay,160),branchName:label(x.branchName,160),businessDate:day(x.businessDate),productLabel:label(x.productLabel),quantity,unitLabel:label(x.unitLabel,80),serial,imeis};
}
export function parseCustomerPurchasedProducts(v:unknown):CustomerPurchasedProductPage{
 const x=record(v),items=array(x.items,product),nextCursor=cursor(x.nextCursor);
 if(items.length>25||new Set(items.map(x=>x.id)).size!==items.length||nextCursor&&!items.length)return bad();
 return {items,nextCursor};
}
export const customer360Api={
 summary(customerId:string){return read('/sales/customer/'+segment(customerId)+'/summary').then(parseCustomerSalesSummary);},
 products(customerId:string,cursor:string|null){return read('/sales/customer/'+segment(customerId)+'/products'+params({cursor,limit:25})).then(parseCustomerPurchasedProducts);}
};
