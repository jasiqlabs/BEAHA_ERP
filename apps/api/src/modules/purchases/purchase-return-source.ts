import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
type Header={id:string;location_id:string;supplier_id:string;supplier_invoice_display:string;invoice_date:string;supplier_snapshot:{name?:unknown};payable_minor?:string;paid_minor?:string};
type Line={id:string;ordinal:number;sku_id:string;unit_id:string;entered_qty:string;base_qty:string;numerator:string;denominator:string;price_tax_snapshot:{productName?:unknown;unitLabel?:unknown;kind?:unknown;serialized?:unknown;taxableMinor?:unknown;components?:unknown};classification?:string;unit_cost_minor?:string;discount_minor?:string;tax_minor?:string;payable_minor?:string};
type Acquisition={line_id:string;unit_id:string};
const actions={lookup:'purchase_returns.lookup',quote:'purchase_returns.quote',complete:'purchase_returns.complete'} as const;
function label(v:unknown,max=500):string{if(typeof v!=='string'||!v.trim()||[...v].length>max)throw absent();return v;}
function qty(v:unknown){const s=String(v);if(!/^(0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(s)||!/[1-9]/.test(s))throw absent();return s.includes('.')?s.replace(/0+$/,'').replace(/\.$/,''):s;}
function minor(v:unknown){const s=String(v);if(!/^(0|[1-9][0-9]{0,18})$/.test(s)||BigInt(s)>9223372036854775807n)throw absent();return s;}
async function scoped(tx:Tx,a:AuthorizedIdentity,locationValue:string,purpose:keyof typeof actions){
 const action=actions[purpose];if(!action)throw denied();
 requireActions(a,'purchase_returns.view',actions.lookup,action,...(purpose==='complete'?[actions.quote,'purchases.cost_view']:purpose==='quote'?['purchases.cost_view']:[]));
 const locationId=id(locationValue,'locationId'),scope=await resolveScope(a,action,locationId,'ACTIVE_WRITE',tx);
 if(scope.id!==locationId||scope.type!=='BRANCH'&&scope.type!=='WAREHOUSE')throw denied();
 return locationId;
}
/** Exact supplier invoice lookup, not arbitrary selection of the first matching supplier. */
export async function originalPurchaseCandidates(tx:Tx,a:AuthorizedIdentity,locationValue:string,invoiceValue:unknown){
 const locationId=await scoped(tx,a,locationValue,'lookup');
 if(typeof invoiceValue!=='string'||!invoiceValue.trim()||[...invoiceValue.trim()].length>120||/[\u0000-\u001f\u007f]/u.test(invoiceValue))throw invalid('invoiceSearch','Enter the original supplier invoice number.');
 const cost=a.actions.includes('purchases.cost_view');
 const q=tx('purchases_document').where({location_id:locationId,state:'COMPLETED',supplier_invoice_key:invoiceValue.trim().toLowerCase()}).select('id','supplier_invoice_display',tx.raw("to_char(invoice_date,'YYYY-MM-DD') AS invoice_date"),tx.raw("jsonb_build_object('name',supplier_snapshot->'name') AS supplier_snapshot")).orderBy('invoice_date','desc').orderBy('id').limit(51);
 if(cost)q.select('payable_minor');
 const rows=await q as Header[];if(rows.length>50)throw invalid('invoiceSearch','Too many matching invoices. Contact your administrator to identify the original purchase.');
 return rows.map(h=>({purchaseRef:h.id,invoiceDisplay:h.supplier_invoice_display,invoiceDate:h.invoice_date,supplierName:label(h.supplier_snapshot?.name,120),...(cost?{payableMinor:minor(h.payable_minor)}:{})}));
}
/** BE08-owned source projection. The complete purpose obtains the exclusive
 * original purchase lock before return history and stock locks. Original
 * purchase and acquisition rows are never mutated. Current catalog/rates are
 * not used. Explicit cost grant gates both SQL projection and result. */
export async function originalPurchaseEligibility(tx:Tx,a:AuthorizedIdentity,locationValue:string,purchaseValue:string,purpose:'lookup'|'quote'|'complete'){
 const locationId=await scoped(tx,a,locationValue,purpose),purchaseRef=id(purchaseValue,'originalPurchaseRef'),cost=a.actions.includes('purchases.cost_view');
 const q=tx('purchases_document').where({id:purchaseRef,location_id:locationId,state:'COMPLETED'}).select('id','location_id','supplier_id','supplier_invoice_display',tx.raw("to_char(invoice_date,'YYYY-MM-DD') AS invoice_date"),tx.raw("jsonb_build_object('name',supplier_snapshot->'name') AS supplier_snapshot"));
 if(cost)q.select('payable_minor','paid_minor');
 const h=await (purpose==='complete'?q.forUpdate():q.forShare()).first() as Header|undefined;if(!h)throw absent();
 const lineQuery=tx('purchases_line').where({document_id:purchaseRef}).select('id','ordinal','sku_id','unit_id','entered_qty','base_qty','numerator','denominator').orderBy('ordinal').limit(101);
 if(cost)lineQuery.select('price_tax_snapshot','classification','unit_cost_minor','discount_minor','tax_minor','payable_minor');
 else lineQuery.select(tx.raw("jsonb_build_object('productName',price_tax_snapshot->'productName','unitLabel',price_tax_snapshot->'unitLabel','kind',price_tax_snapshot->'kind','serialized',price_tax_snapshot->'serialized') AS price_tax_snapshot"));
 const lines=await lineQuery as Line[];if(!lines.length||lines.length>100)throw absent();
 const acquisitions=await tx('purchases_acquisition').whereIn('line_id',lines.map(l=>l.id)).select('line_id','unit_id').orderBy('unit_id').limit(501) as Acquisition[];
 if(acquisitions.length>500||new Set(acquisitions.map(x=>x.unit_id)).size!==acquisitions.length)throw absent();
 const byLine=new Map<string,string[]>();for(const u of acquisitions){const x=byLine.get(u.line_id)??[];x.push(u.unit_id);byLine.set(u.line_id,x);}
 const originalLines=lines.map((l,i)=>{
  const s=l.price_tax_snapshot,unitRefs=byLine.get(l.id)??[],baseQty=qty(l.base_qty),enteredQty=qty(l.entered_qty);
  if(l.ordinal!==i+1||!s||s.kind!=='GOODS'&&s.kind!=='SERVICE'||typeof s.serialized!=='boolean'||s.kind==='SERVICE'&&s.serialized||s.serialized!==Boolean(unitRefs.length)||s.serialized&&baseQty!==String(unitRefs.length))throw absent();
  let financial:undefined|{classification:'GST'|'LAWFUL_NON_GST';unitCostMinor:string;discountMinor:string;taxableMinor:string;taxMinor:string;payableMinor:string;components:{label:string;amountMinor:string}[]};
  if(cost){
   if(l.classification!=='GST'&&l.classification!=='LAWFUL_NON_GST'||!Array.isArray(s.components)||s.components.length>16)throw absent();
   const components=s.components.map(v=>{if(!v||typeof v!=='object')throw absent();return {label:label(v.label,80),amountMinor:minor(v.amountMinor)};});
   const taxableMinor=minor(s.taxableMinor),taxMinor=minor(l.tax_minor),payableMinor=minor(l.payable_minor);
   if(BigInt(taxableMinor)+BigInt(taxMinor)!==BigInt(payableMinor)||components.reduce((n,v)=>n+BigInt(v.amountMinor),0n)!==BigInt(taxMinor)||l.classification==='LAWFUL_NON_GST'&&taxMinor!=='0')throw absent();
   financial={classification:l.classification,unitCostMinor:minor(l.unit_cost_minor),discountMinor:minor(l.discount_minor),taxableMinor,taxMinor,payableMinor,components};
  }
  return {sourceLineId:l.id,skuId:l.sku_id,unitId:l.unit_id,productName:label(s.productName),unitLabel:label(s.unitLabel,80),kind:s.kind as 'GOODS'|'SERVICE',serialized:s.serialized,enteredQty,baseQty,numerator:String(l.numerator),denominator:String(l.denominator),unitRefs,...(financial?{financial}:{})};
 });
 const payableMinor=cost?minor(h.payable_minor):undefined,paidMinor=cost?minor(h.paid_minor):undefined;
 if(payableMinor!==undefined&&paidMinor!==undefined&&(BigInt(paidMinor)>BigInt(payableMinor)||originalLines.reduce((n,l)=>n+BigInt(l.financial!.payableMinor),0n)!==BigInt(payableMinor)))throw absent();
 return {purchaseRef:h.id,locationId:h.location_id,supplierId:h.supplier_id,supplierName:label(h.supplier_snapshot?.name,120),invoiceDisplay:h.supplier_invoice_display,invoiceDate:h.invoice_date,lines:originalLines,...(payableMinor!==undefined?{payableMinor,paidMinor}:{})};
}
