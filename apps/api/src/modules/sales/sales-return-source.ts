import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';

type SourceHeader={id:string;branch_id:string;customer_id:string;customer_snapshot:{name?:unknown};invoice_display:string;business_date:string;classification:'GST'|'LAWFUL_NON_GST';rounding_adjustment_minor:string;payable_minor:string;paid_minor:string;expected_finance_minor:string};
type SourceLine={id:string;ordinal:number;sku_id:string;unit_id:string;entered_qty:string;base_qty:string;conversion_numerator:string;conversion_denominator:string;unit_price_minor:string;product_snapshot:{name?:unknown;unitLabel?:unknown;kind?:unknown;serialized?:unknown};price_basis:'INCLUSIVE'|'EXCLUSIVE';pre_discount_minor:string;item_discount_minor:string;bill_discount_minor:string;post_tax_discount_minor:string;taxable_minor:string;cgst_minor:string;sgst_minor:string;igst_minor:string;line_payable_minor:string};
type SourceUnit={line_id:string;sku_id:string;unit_id:string};
const actions={lookup:'sales_returns.lookup',quote:'sales_returns.quote',complete:'sales_returns.complete'} as const;
function label(v:unknown){if(typeof v!=='string'||!v.trim())throw absent();return v;}
async function scoped(tx:Tx,a:AuthorizedIdentity,branchValue:string,purpose:keyof typeof actions){
 const action=actions[purpose];requireActions(a,'sales_returns.view',actions.lookup,action,...(purpose==='complete'?[actions.quote]:[]));
 const branchId=id(branchValue,'branchId'),scope=await resolveScope(a,action,branchId,'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH'||scope.id!==branchId)throw denied();return branchId;
}
/** Exact original invoice lookup within an explicit active, authorized retail branch.
 * Invoice numbers can repeat across financial years; return distinct dated candidates,
 * never choose an arbitrary first invoice. No current catalog or payment-policy lookup. */
export async function originalSaleCandidates(tx:Tx,a:AuthorizedIdentity,branchValue:string,invoiceValue:unknown){
 const branchId=await scoped(tx,a,branchValue,'lookup');
 if(typeof invoiceValue!=='string'||!invoiceValue.trim()||invoiceValue.trim().length>120||/[\u0000-\u001f\u007f]/u.test(invoiceValue))throw invalid('invoiceSearch','Enter the original invoice number.');
 const rows=await tx('sales_document').where({branch_id:branchId,assembly_state:'COMPLETED',invoice_display:invoiceValue.trim()}).select('id','invoice_display',tx.raw("to_char(business_date,'YYYY-MM-DD') AS business_date"),'customer_snapshot','payable_minor').orderBy('business_date','desc').orderBy('id').limit(51) as SourceHeader[];
 if(rows.length>50)throw invalid('invoiceSearch','Too many matching invoices. Contact your administrator to identify the original invoice.');
 return rows.map(r=>({saleRef:r.id,invoiceDisplay:r.invoice_display,businessDate:r.business_date,customerName:label(r.customer_snapshot?.name),payableMinor:String(r.payable_minor)}));
}
/** Internal receiving-owner projection only. Call under the current identity guard
 * and original-location lock for completion. The immutable sale header is the
 * serialization point for all cumulative return checks; immutable child rows
 * need no UPDATE privilege. No original sale mutation or refund entitlement inferred. */
export async function originalSaleEligibility(tx:Tx,a:AuthorizedIdentity,branchValue:string,saleValue:string,purpose:'lookup'|'quote'|'complete'){
 if(!['lookup','quote','complete'].includes(purpose))throw denied();
 const branchId=await scoped(tx,a,branchValue,purpose),saleRef=id(saleValue,'originalSaleRef');
 const q=tx('sales_document').where({id:saleRef,branch_id:branchId,assembly_state:'COMPLETED'}).select('id','branch_id','customer_id','customer_snapshot','invoice_display',tx.raw("to_char(business_date,'YYYY-MM-DD') AS business_date"),'classification','rounding_adjustment_minor','payable_minor','paid_minor','expected_finance_minor');
 const h=await (purpose==='complete'?q.forUpdate():q.forShare()).first() as SourceHeader|undefined;if(!h)throw absent();
 const lines=await tx('sales_line').where({sale_id:saleRef}).select('id','ordinal','sku_id','unit_id','entered_qty','base_qty','conversion_numerator','conversion_denominator','unit_price_minor','product_snapshot','price_basis','pre_discount_minor','item_discount_minor','bill_discount_minor','post_tax_discount_minor','taxable_minor','cgst_minor','sgst_minor','igst_minor','line_payable_minor').orderBy('ordinal').limit(101) as SourceLine[];
 const units=await tx('sales_line_unit').where({sale_id:saleRef}).select('line_id','sku_id','unit_id').orderBy('unit_id').limit(501) as SourceUnit[];
 if(!lines.length||lines.length>100||units.length>500)throw absent();
 const byLine=new Map<string,SourceUnit[]>(),ids=new Set(lines.map(l=>l.id));
 for(const u of units){if(!ids.has(u.line_id))throw absent();const list=byLine.get(u.line_id)??[];list.push(u);byLine.set(u.line_id,list);}
 const originalLines=lines.map(l=>{
  const p=l.product_snapshot,physical=byLine.get(l.id)??[];
  if((p?.kind!=='GOODS'&&p?.kind!=='SERVICE')||typeof p.serialized!=='boolean'||physical.some(u=>u.sku_id!==l.sku_id)||p.kind==='SERVICE'&&p.serialized||p.serialized!==Boolean(physical.length))throw absent();
  return {sourceLineId:l.id,skuId:l.sku_id,unitId:l.unit_id,productName:label(p.name),unitLabel:label(p.unitLabel),kind:p.kind as 'GOODS'|'SERVICE',serialized:p.serialized,enteredQty:String(l.entered_qty),baseQty:String(l.base_qty),numerator:String(l.conversion_numerator),denominator:String(l.conversion_denominator),unitPriceMinor:String(l.unit_price_minor),unitRefs:physical.map(u=>u.unit_id),priceBasis:l.price_basis,preDiscountMinor:String(l.pre_discount_minor),itemDiscountMinor:String(l.item_discount_minor),billDiscountMinor:String(l.bill_discount_minor),postTaxDiscountMinor:String(l.post_tax_discount_minor),taxableMinor:String(l.taxable_minor),cgstMinor:String(l.cgst_minor),sgstMinor:String(l.sgst_minor),igstMinor:String(l.igst_minor),linePayableMinor:String(l.line_payable_minor)};
 });
 return {saleRef:h.id,branchId:h.branch_id,customerId:h.customer_id,customerName:label(h.customer_snapshot?.name),invoiceDisplay:h.invoice_display,businessDate:h.business_date,classification:h.classification,roundingAdjustmentMinor:String(h.rounding_adjustment_minor),payableMinor:String(h.payable_minor),paidMinor:String(h.paid_minor),expectedFinanceMinor:String(h.expected_finance_minor),lines:originalLines};
}

/** Return owner applies its existing branch/action guard to the outer return query.
 * This purpose-specific immutable reference subquery exposes no invoice data. */
export function returnCustomerSales(tx:Tx,a:AuthorizedIdentity,customerValue:unknown){
 requireActions(a,'customers.view','sales_returns.view','sales_returns.history');
 return tx('sales_document').where({customer_id:id(customerValue,'customerId'),assembly_state:'COMPLETED'}).select('id');
}
