import {absent,denied,invalid,id,requireActions,pageInput,searchText,prefixPattern,cursorBinding,encodeCursor,decodeCursor,requireAdminKeys} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope,purchaseReadLocations} from '../locations/public.ts';
import {purchaseDraftProducts,purchaseDraftUnits,purchaseDraftLabels} from '../products/public.ts';
type Req={token:unknown};
type Supplier={id:string;name:string;mobile:string|null;address:string|null;active:boolean;version:string;name_key?:string};
type Summary={id:string;location_id:string;supplier_id:string;supplier_name:string;supplier_invoice_display:string;invoice_date:string;location_name:string;location_active:boolean;state:'DRAFT';version:string};
type Line={id:string;sku_id:string;unit_id:string;entered_qty:string;base_qty:string;numerator:string;denominator:string;unit_cost_minor:string;discount_minor:string};
type Serial={line_id:string;serial_display:string;imeis:string[]};
type Payment={amount_minor:string;mode_label:string;reference:string|null};
function queryScope(v:unknown){return v===undefined?null:id(v,'locationId');}
async function supplierContext(tx:Tx,a:AuthorizedIdentity,action:'suppliers.view'|'suppliers.lookup',location:string|null){
 requireActions(a,action);
 if(location===null){if(action==='suppliers.lookup'||!a.role.protected)throw denied();return;}
 await resolveScope(a,action,location,'CURRENT_READ',tx);
}
function supplierView(a:AuthorizedIdentity,r:Supplier){
 return {id:r.id,name:r.name,mobile:r.mobile,address:r.address,active:r.active,version:String(r.version),allowedActions:['suppliers.view','suppliers.edit','suppliers.status'].filter(k=>a.actions.includes(k))};
}
function summary(a:AuthorizedIdentity,r:Summary){
 return {id:r.id,supplierId:r.supplier_id,supplierName:r.supplier_name,invoiceDisplay:r.supplier_invoice_display,invoiceDate:r.invoice_date,locationId:r.location_id,locationName:r.location_name,state:r.state,version:String(r.version),allowedActions:['purchases.view',...(r.state==='DRAFT'&&r.location_active&&a.actions.includes('purchases.edit')&&a.actions.includes('purchases.cost_enter')&&a.actions.includes('purchases.cost_view')?['purchases.edit']:[]),...(r.state==='DRAFT'&&r.location_active&&a.actions.includes('purchases.complete')&&a.actions.includes('purchases.cost_enter')&&a.actions.includes('purchases.cost_view')?['purchases.complete']:[])]};
}
function dateOnly(value:unknown,field:string):string|undefined{
 if(value===undefined)return;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'0001-01-01'||value>'9999-12-31')throw invalid(field,'Choose a valid date.');
 const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==value)throw invalid(field,'Choose a valid date.');return value;
}
function scopeRefs(v:unknown):string[]|undefined{
 if(v===undefined)return;
 if(typeof v!=='string'||v.length>3700)throw invalid('locationIds','Choose up to 100 assigned locations.');
 const values=v.split(',').map(x=>id(x,'locationIds'));if(values.length>100||new Set(values).size!==values.length)throw invalid('locationIds','Choose distinct assigned locations.');return values.sort();
}
function documents(tx:Tx,a:AuthorizedIdentity){
 return tx('purchases_document as d').join(purchaseReadLocations(tx,a).as('l'),'l.id','d.location_id').join('purchases_supplier as s','s.id','d.supplier_id')
 .select('d.id','d.location_id','d.supplier_id','s.name as supplier_name','d.supplier_invoice_display',tx.raw('d.invoice_date::text AS invoice_date'),'l.name as location_name','l.active as location_active','d.state','d.version');
}
const quantity=(v:string)=>String(v).includes('.')?String(v).replace(/0+$/,'').replace(/\.$/,''):String(v);
/** Scoped draft-only reads. Cost and proposal projections require explicit cost_view. */
export class PurchaseDraftRead{
 private readonly auth:IdentityAuthService;private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>){this.auth=auth;this.env=env;}
 async suppliers(req:Req,query:unknown,minimal=false){
  const {q,limit,cursor}=pageInput(query,['locationId','search']),location=queryScope(q.locationId),search=searchText(q.search),key=requireAdminKeys(this.env).cursor,action=minimal?'suppliers.lookup':'suppliers.view';
  return this.auth.authorize(req.token,{actions:[action],interactive:true},async(tx,a)=>{
   await supplierContext(tx,a,action,location);
   const binding=cursorBinding(key,a,action,{location,search,limit}),anchor=decodeCursor(key,binding,cursor);
   const b=tx('purchases_supplier').select('id','name',tx.raw('lower(name) AS name_key'));
   if(minimal)b.where('active',true);else b.select('mobile','address','active','version');
   if(search)b.whereRaw("lower(name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)b.whereRaw('(lower(name),id) > (?,?::uuid)',anchor);
   const rows=await b.orderByRaw('lower(name)').orderBy('id').limit(limit+1) as Supplier[];
   const page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(r=>minimal?{id:r.id,name:r.name}:supplierView(a,r)),nextCursor:rows.length>limit&&last?.name_key!==undefined?encodeCursor(key,binding,[last.name_key,last.id]):null};
  });
 }
 async supplier(req:Req,targetValue:unknown,query:unknown){
  const target=id(targetValue,'supplierId');if(!query||typeof query!=='object'||Array.isArray(query)||Object.keys(query).some(k=>k!=='locationId'))throw invalid('request','Choose a permitted location.');
  const location=queryScope((query as {locationId?:unknown}).locationId);
  return this.auth.authorize(req.token,{actions:['suppliers.view'],interactive:true},async(tx,a)=>{
   await supplierContext(tx,a,'suppliers.view',location);
   const row=await tx<Supplier>('purchases_supplier').where({id:target}).first();if(!row)throw absent();return supplierView(a,row);
  });
 }
 async products(req:Req,query:unknown){
  const {q,limit,cursor}=pageInput(query,['locationId','search','action']),location=id(q.locationId,'locationId'),search=searchText(q.search);
  const action=q.action==='purchases.create'||q.action==='purchases.edit'?q.action:null;if(!action)throw invalid('action','Choose a valid purchase action.');
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[action,'purchases.cost_enter'],interactive:true},async(tx,a)=>{
   await resolveScope(a,action,location,'CURRENT_READ',tx);
   const binding=cursorBinding(key,a,'purchase-product-options',{location,search,limit,action}),anchor=decodeCursor(key,binding,cursor);
   const b=purchaseDraftProducts(a,tx,action);
   if(search){const pattern=prefixPattern(search);b.where(function(){this.whereRaw("s.item_code_key LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[pattern]).orWhere('s.barcode_key',search);});}
   if(anchor)b.whereRaw('(s.item_code_key,s.id) > (?,?::uuid)',anchor);
   const rows=await b.orderBy('s.item_code_key').orderBy('s.id').limit(limit+1) as {sku_id:string;family_id:string;item_code:string;item_code_key:string;product_name:string;serialized:boolean;kind:'GOODS'|'SERVICE'}[];
   const page=rows.slice(0,limit),last=page.at(-1),units=await purchaseDraftUnits(a,tx,page.map(r=>r.family_id),action);
   const byFamily=new Map<string,{unitId:string;name:string;numerator:string;denominator:string}[]>();
   for(const u of units){const list=byFamily.get(u.family_id)??[];list.push({unitId:u.unit_id,name:u.name,numerator:String(u.numerator),denominator:String(u.denominator)});byFamily.set(u.family_id,list);}
   return {items:page.map(r=>({skuId:r.sku_id,productName:r.product_name+' · '+r.item_code,kind:r.kind,serialized:r.serialized,units:byFamily.get(r.family_id)??[]})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.item_code_key,last.sku_id]):null};
  });
 }
 async list(req:Req,query:unknown){
  const {q,limit,cursor}=pageInput(query,['locationIds','supplierId','from','to','state','invoiceSearch']),refs=scopeRefs(q.locationIds),supplierId=q.supplierId===undefined?undefined:id(q.supplierId,'supplierId'),from=dateOnly(q.from,'from'),to=dateOnly(q.to,'to'),search=searchText(q.invoiceSearch);
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start date.');
  if(q.state!==undefined&&q.state!=='DRAFT')throw invalid('state','Choose the available purchase status.');
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['purchases.view'],interactive:true},async(tx,a)=>{
   if(refs){const allowed=await purchaseReadLocations(tx,a).whereIn('l.id',refs);if(allowed.length!==refs.length)throw denied();}
   const binding=cursorBinding(key,a,'purchase-drafts',{refs,supplierId,from,to,search,limit}),anchor=decodeCursor(key,binding,cursor);
   const b=documents(tx,a).where('d.state','DRAFT');if(refs)b.whereIn('d.location_id',refs);if(supplierId)b.where('d.supplier_id',supplierId);if(from)b.where('d.invoice_date','>=',from);if(to)b.where('d.invoice_date','<=',to);
   if(search)b.whereRaw("d.supplier_invoice_key LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)b.whereRaw('(d.invoice_date,d.id) < (?::date,?::uuid)',anchor);
   const rows=await b.orderBy('d.invoice_date','desc').orderBy('d.id','desc').limit(limit+1) as Summary[];
   const page=rows.slice(0,limit),last=page.at(-1);return {items:page.map(r=>summary(a,r)),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.invoice_date,last.id]):null};
  });
 }
 async detail(req:Req,targetValue:unknown){
  const target=id(targetValue,'purchaseId');
  return this.auth.authorize(req.token,{actions:['purchases.view'],interactive:true},async(tx,a)=>{
   // Scope at the document join, then share-lock the header before reading children,
   // preventing a draft edit from mixing old header and new line revisions.
   const row=await documents(tx,a).where('d.id',target).where('d.state','DRAFT').forShare('d').first() as Summary|undefined;if(!row)throw absent();
   const visible=a.actions.includes('purchases.cost_view');
   const q=tx('purchases_line').where({document_id:target}).orderBy('ordinal').select('id','sku_id','unit_id','entered_qty','base_qty','numerator','denominator');if(visible)q.select('unit_cost_minor','discount_minor');
   const lines=await q as Line[];
   const labels=await purchaseDraftLabels(a,tx,lines.map(l=>({skuId:l.sku_id,unitId:l.unit_id})));
   const serialRows=lines.length?await tx<Serial>('purchases_line_serial').whereIn('line_id',lines.map(l=>l.id)).orderBy('serial_display').select('line_id','serial_display','imeis'):[];
   const byLine=new Map<string,{serial:string;imeis:string[]}[]>();for(const s of serialRows){const list=byLine.get(s.line_id)??[];list.push({serial:s.serial_display,imeis:s.imeis});byLine.set(s.line_id,list);}
   const proposals=visible?await tx<Payment>('purchases_payment_draft').where({document_id:target}).orderBy('ordinal').select('amount_minor','mode_label','reference'):undefined;
   return {...summary(a,row),taxState:'CONFIG_REQUIRED' as const,taxMessage:'Applicable purchase tax policy is not verified. This draft has not posted stock or payments.',
    lines:lines.map(l=>{const p=labels.products.get(l.sku_id),u=labels.units.get(l.unit_id),serials=byLine.get(l.id)??[],baseQty=quantity(l.base_qty),whole=/^[1-9][0-9]*$/.test(baseQty),missing=p?.serialized&&whole?(BigInt(baseQty)>BigInt(serials.length)?(BigInt(baseQty)-BigInt(serials.length)).toString():'0'):null;
     return {skuId:l.sku_id,unitId:l.unit_id,productName:p?p.productName+' · '+p.itemCode:'Product unavailable',unitLabel:u?.name??'Unit unavailable',kind:p?.kind??null,serialized:p?.serialized??null,active:!!p?.skuActive&&!!p.familyActive&&!!u?.active,qty:quantity(l.entered_qty),baseQty,numerator:String(l.numerator),denominator:String(l.denominator),serials,missingUnits:missing,...(visible?{unitCostMinor:String(l.unit_cost_minor),discountMinor:String(l.discount_minor)}:{})};}),
    ...(proposals?{proposedPayments:proposals.map(p=>({amountMinor:String(p.amount_minor),modeLabel:p.mode_label,reference:p.reference}))}:{})};
  });
 }
}
