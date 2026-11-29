import type {AuthorizedIdentity,IdentityAuthService,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,pageInput,requireAdminKeys,cursorBinding,decodeCursor,encodeCursor,searchText,prefixPattern} from '../identity/public.ts';
import {estimateConversionOptions,estimateInvoiceLink} from '../sales/public.ts';
import {estimateReadBranches} from '../locations/public.ts';
import {ESTIMATE_TEMPLATE} from './estimate-save-service.ts';
import {renderEstimatePdf} from './estimate-print.ts';
type Req={token:unknown};
type Env=Readonly<Record<string,string|undefined>>;
type Header={id:string;number:string;branch_id:string;customer_id:string;completed_sale_ref:string|null;branch_active:boolean;branch_name:string;customer_name:string;estimate_date:string;state:'OPEN'|'CONVERTED';total_minor:string;version:string;template_revision:string;notes:string|null;gross_minor:string;discount_minor:string;tax_minor:string;rounding_minor:string;price_policy_snapshot?:{quoteInput?:Record<string,unknown>}};
type Line={ordinal:number;sku_id:string;unit_id:string;product_label:string;unit_label:string;qty:string;base_qty:string;unit_price_minor:string;gross_minor:string;item_discount_minor:string;bill_discount_minor:string;post_tax_discount_minor:string;taxable_minor:string;cgst_minor:string;sgst_minor:string;igst_minor:string;tax_minor:string;line_total_minor:string};
function date(v:unknown,field:string){if(v===undefined)return undefined;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v.startsWith('0000-'))throw invalid(field,'Choose a valid date.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(field,'Choose a valid date.');return v;}
function branches(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('branchIds','Choose up to 100 assigned branches.');const ids=v.split(',').map(x=>id(x,'branchIds'));if(!ids.length||ids.length>100||new Set(ids).size!==ids.length)throw invalid('branchIds','Choose distinct assigned branches.');return ids.sort();}
function summary(h:Header,a:AuthorizedIdentity){
 if(!h.branch_name||!h.customer_name||!['OPEN','CONVERTED'].includes(h.state)||!/^\d+$/.test(String(h.number)))throw invalid('estimate','The recorded estimate could not be confirmed.');
 const edit=h.state==='OPEN'&&h.branch_active&&['estimates.edit','customers.lookup','products.pricing.view'].every(k=>a.actions.includes(k));
 const convert=h.state==='OPEN'&&h.branch_active&&['estimates.convert','sales.pos.view','sales.pos.quote','sales.pos.complete','products.pricing.view','customers.lookup','locations.context'].every(k=>a.actions.includes(k));
 const allowedActions=['estimates.view',...(convert?['estimates.convert']:[]),...(edit?['estimates.edit']:[]),...(h.template_revision===ESTIMATE_TEMPLATE&&a.actions.includes('estimates.print')?['estimates.print']:[])];
 return {id:h.id,numberDisplay:'EST-'+h.number,customerName:h.customer_name,branchName:h.branch_name,date:h.estimate_date,state:h.state,totalMinor:String(h.total_minor),version:String(h.version),allowedActions};
}
function query(tx:Tx,a:AuthorizedIdentity,action:'estimates.view'|'estimates.history'='estimates.view'){return tx('estimates_document as e').join(estimateReadBranches(tx,a,action).as('b'),'b.id','e.branch_id').select('e.id','e.number','e.branch_id','e.customer_id','e.completed_sale_ref','b.active as branch_active','e.state','e.total_minor','e.version','e.template_revision','e.notes','e.gross_minor','e.discount_minor','e.tax_minor','e.rounding_minor',tx.raw("to_char(e.estimate_date,'YYYY-MM-DD') AS estimate_date"),tx.raw("e.branch_snapshot->>'name' AS branch_name"),tx.raw("e.customer_snapshot->>'name' AS customer_name"));}
/** Saved facts only; explicit conversion context and separately authorized immutable invoice link are owner reads. */
export class EstimateReadStore{
 private readonly auth:IdentityAuthService;private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.env=env;}
 list(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['branchIds','from','to','customerId','numberSearch','state']);
  const selected=branches(q.branchIds),from=date(q.from,'from'),to=date(q.to,'to'),customerId=q.customerId===undefined?undefined:id(q.customerId,'customerId'),search=searchText(q.numberSearch),state=q.state;
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');if(state!==undefined&&state!=='OPEN'&&state!=='CONVERTED')throw invalid('state','Choose a valid estimate status.');
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['estimates.view'],interactive:true},async(tx,a)=>{
   const history=a.actions.includes('estimates.history'),action=history?'estimates.history':'estimates.view';
   if(state==='CONVERTED'&&!history)throw denied();
   if(selected){const authorized=await estimateReadBranches(tx,a,action).whereIn('l.id',selected);if(authorized.length!==selected.length)throw denied();}
   const binding=cursorBinding(key,a,'estimates-list',{selected,from,to,customerId,search,state,limit,history}),anchor=decodeCursor(key,binding,cursor),rows=query(tx,a,action);
   if(!history)rows.where('e.state','OPEN');
   if(selected)rows.whereIn('e.branch_id',selected);if(from)rows.where('e.estimate_date','>=',from);if(to)rows.where('e.estimate_date','<=',to);if(customerId)rows.where('e.customer_id',customerId);if(state)rows.where('e.state',state);
   if(search)rows.whereRaw("('EST-' || e.number::text) LIKE ? ESCAPE '!'",[prefixPattern(search.toUpperCase())]);if(anchor)rows.whereRaw('(e.estimate_date,e.id) < (?::date,?::uuid)',anchor);
   const all=await rows.orderBy('e.estimate_date','desc').orderBy('e.id','desc').limit(limit+1) as Header[],page=all.slice(0,limit),last=page.at(-1);
   return {items:page.map(h=>summary(h,a)),nextCursor:all.length>limit&&last?encodeCursor(key,binding,[last.estimate_date,last.id]):null};
  });
 }
 detail(req:Req,value:unknown,purpose?:unknown){if(purpose!==undefined&&purpose!=='conversion')throw invalid('purpose','Choose a valid estimate view.');const ref=id(value,'estimateId');return this.auth.authorize(req.token,{actions:purpose==='conversion'?['estimates.view','estimates.convert','sales.pos.view','sales.pos.quote','sales.pos.complete','customers.lookup','products.pricing.view','locations.context']:['estimates.view'],interactive:true},async(tx,a)=>{
  // Share lock on the same header every edit locks before replacing lines, so no mixed revisions.
  const h=await query(tx,a).where('e.id',ref).select('e.price_policy_snapshot').forShare('e').first() as Header|undefined;if(!h)throw absent();
  const rows=await tx('estimates_line').where({estimate_id:h.id}).orderBy('ordinal').limit(101).select('ordinal','sku_id','unit_id','qty','base_qty','unit_price_minor','gross_minor','item_discount_minor','bill_discount_minor','post_tax_discount_minor','taxable_minor','cgst_minor','sgst_minor','igst_minor','tax_minor','line_total_minor',tx.raw("product_snapshot->>'label' AS product_label"),tx.raw("product_snapshot->>'unitLabel' AS unit_label")) as Line[];
  if(!rows.length||rows.length>100||rows.some(l=>!l.product_label||!l.unit_label))throw invalid('estimate','The stored estimate details could not be confirmed.');
  const base=summary(h,a),editable=base.allowedActions.includes('estimates.edit');
  const conversion=purpose==='conversion'?(base.allowedActions.includes('estimates.convert')?{branchId:h.branch_id,sourceLines:rows.map(l=>({skuId:l.sku_id,unitId:l.unit_id,qty:String(l.qty)})),...await estimateConversionOptions(tx,a,h.branch_id,h.customer_id,rows.map(l=>l.sku_id))}:null):undefined;
  if(purpose==='conversion'&&!conversion)throw denied();
  const linkedInvoice=h.state==='CONVERTED'&&h.completed_sale_ref?await estimateInvoiceLink(tx,a,h.completed_sale_ref,h.branch_id,h.customer_id):undefined;
  return {...base,...(linkedInvoice?{linkedInvoice}:{}),notes:h.notes,grossMinor:String(h.gross_minor),discountMinor:String(h.discount_minor),taxMinor:String(h.tax_minor),roundingMinor:String(h.rounding_minor),lines:rows.map(l=>({ordinal:l.ordinal,productLabel:l.product_label,unitLabel:l.unit_label,qty:String(l.qty),baseQty:String(l.base_qty),unitPriceMinor:String(l.unit_price_minor),grossMinor:String(l.gross_minor),itemDiscountMinor:String(l.item_discount_minor),billDiscountMinor:String(l.bill_discount_minor),postTaxDiscountMinor:String(l.post_tax_discount_minor),taxableMinor:String(l.taxable_minor),cgstMinor:String(l.cgst_minor),sgstMinor:String(l.sgst_minor),igstMinor:String(l.igst_minor),taxMinor:String(l.tax_minor),lineTotalMinor:String(l.line_total_minor)})),...(editable?{quoteInput:h.price_policy_snapshot?.quoteInput}: {}),...(conversion?{conversionContext:conversion}:{})};
 });}
 async print(req:Req,value:unknown){const ref=id(value,'estimateId');const saved=await this.auth.authorize(req.token,{actions:['estimates.print'],interactive:true},async(tx,a)=>{
  const h=await tx('estimates_document as e').join(estimateReadBranches(tx,a,'estimates.print').as('b'),'b.id','e.branch_id').where('e.id',ref).select('e.*',tx.raw("to_char(e.estimate_date,'YYYY-MM-DD') AS estimate_date")).forShare('e').first();if(!h)throw absent();
  const lines=await tx('estimates_line').where({estimate_id:ref}).orderBy('ordinal').limit(101);
  return {h,lines};
 });return renderEstimatePdf(saved.h,saved.lines);}

}
