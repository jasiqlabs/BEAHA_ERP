import {purchaseDocumentSettlementSummary,purchaseDocumentSettlementHistory} from './purchase-settlement-read.ts';
import type {PurchaseReturnRefs} from './purchase-settlement-read.ts';
import {absent,denied,invalid,id,requireActions,pageInput,searchText,prefixPattern,cursorBinding,encodeCursor,decodeCursor,requireAdminKeys,actorLabels} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {resolveScope,purchaseReadLocations,purchaseDraftLegalLocation} from '../locations/public.ts';
import {purchaseDraftProducts,purchaseDraftUnits,purchaseDraftLabels,purchaseDraftLegalOptions} from '../products/public.ts';
import {purchaseStockContribution} from '../inventory/public.ts';
import {PurchaseInputError,parsePurchaseLegalOptions} from './purchase-draft-input.ts';
type Req={token:unknown};
type Supplier={id:string;name:string;mobile:string|null;address:string|null;active:boolean;version:string;name_key?:string};
type Summary={id:string;location_id:string;supplier_id:string;supplier_name:string;supplier_invoice_display:string;invoice_date:string;location_name:string;location_active:boolean;state:'DRAFT'|'COMPLETED';version:string;payable_minor?:string|null;paid_minor?:string|null;supplier_registration_display?:string|null;place_of_supply_code?:string|null};
type Line={id:string;sku_id:string;unit_id:string;entered_qty:string;base_qty:string;numerator:string;denominator:string;unit_cost_minor:string;discount_minor:string;classification?:'GST'|'LAWFUL_NON_GST';tax_minor?:string;payable_minor?:string;price_tax_snapshot?:{productName:string;unitLabel:string;kind:'GOODS'|'SERVICE';serialized:boolean;taxableMinor?:string;components?:{label:string;amountMinor:string}[]}};
type Serial={line_id:string;serial_display:string;imeis:string[]};
type Payment={document_id:string;amount_minor:string;mode_label:string;reference:string|null};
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
 return {id:r.id,supplierId:r.supplier_id,supplierName:r.supplier_name,invoiceDisplay:r.supplier_invoice_display,invoiceDate:r.invoice_date,locationId:r.location_id,locationName:r.location_name,state:r.state,version:String(r.version),...(r.state==='COMPLETED'&&a.actions.includes('purchases.cost_view')&&r.payable_minor!=null&&r.paid_minor!=null?{payableMinor:String(r.payable_minor),paidMinor:String(r.paid_minor),outstandingMinor:(BigInt(r.payable_minor)-BigInt(r.paid_minor)).toString()}:{}),allowedActions:['purchases.view',...(a.actions.includes('purchases.history')?['purchases.history']:[]),...(r.state==='DRAFT'&&r.location_active&&a.actions.includes('purchases.edit')&&a.actions.includes('purchases.cost_enter')&&a.actions.includes('purchases.cost_view')?['purchases.edit']:[]),...(r.state==='DRAFT'&&r.location_active&&a.actions.includes('purchases.complete')&&a.actions.includes('purchases.cost_enter')&&a.actions.includes('purchases.cost_view')?['purchases.complete']:[])]};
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
 const q=tx('purchases_document as d').join(purchaseReadLocations(tx,a).as('l'),'l.id','d.location_id').join('purchases_supplier as s','s.id','d.supplier_id')
 .select('d.id','d.location_id','d.supplier_id',tx.raw("CASE WHEN d.state='COMPLETED' THEN d.supplier_snapshot->>'name' ELSE s.name END AS supplier_name"),'d.supplier_invoice_display',tx.raw('d.invoice_date::text AS invoice_date'),tx.raw("CASE WHEN d.state='COMPLETED' THEN d.registration_snapshot->>'locationName' ELSE l.name END AS location_name"),'l.active as location_active','d.state','d.version');
 if(a.actions.includes('purchases.cost_view'))q.select('d.payable_minor','d.paid_minor');
 return q;
}
const quantity=(v:string)=>String(v).includes('.')?String(v).replace(/0+$/,'').replace(/\.$/,''):String(v);
/** Scoped draft-only reads. Cost and proposal projections require explicit cost_view. */
export class PurchaseDraftRead{
 private readonly auth:IdentityAuthService;private readonly env:Readonly<Record<string,string|undefined>>;
 constructor(auth:IdentityAuthService,env:Readonly<Record<string,string|undefined>>,private readonly settlementReturns?:PurchaseReturnRefs){this.auth=auth;this.env=env;}
 /** Candidate only; no HTTP registration or write action. */
 documentSettlementHistory(req:Req,value:unknown,input:unknown){
  return this.auth.authorize(req.token,{actions:['purchases.view','purchases.cost_view','purchases.settlement.view'],interactive:true},(tx,a)=>purchaseDocumentSettlementHistory(tx,a,value,input,this.env,this.settlementReturns));
 }
 /** Candidate only; no HTTP registration or write action. */
 documentSettlement(req:Req,value:unknown){
  return this.auth.authorize(req.token,{actions:['purchases.view','purchases.cost_view','purchases.settlement.view'],interactive:true},(tx,a)=>purchaseDocumentSettlementSummary(tx,a,value,this.settlementReturns));
 }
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
 async legalOptions(req:Req,query:unknown){
  let input:ReturnType<typeof parsePurchaseLegalOptions>;
  try{input=parsePurchaseLegalOptions(query);}catch(e){if(e instanceof PurchaseInputError)throw invalid(e.field,e.message);throw e;}
  return this.auth.authorize(req.token,{actions:[input.action,'purchases.cost_enter'],interactive:true},async(tx,a)=>{
   const location=await purchaseDraftLegalLocation(tx,a,input.action,input.locationId);
   return purchaseDraftLegalOptions(a,location,input.invoiceDate,tx,input.action);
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
  if(q.state!==undefined&&q.state!=='DRAFT'&&q.state!=='COMPLETED')throw invalid('state','Choose a valid purchase status.');
  const key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['purchases.view'],interactive:true},async(tx,a)=>{
   if(refs){const allowed=await purchaseReadLocations(tx,a).whereIn('l.id',refs);if(allowed.length!==refs.length)throw denied();}
   const binding=cursorBinding(key,a,'purchase-drafts',{refs,supplierId,from,to,search,state:q.state??null,limit}),anchor=decodeCursor(key,binding,cursor);
   const b=documents(tx,a);if(q.state)b.where('d.state',q.state);if(refs)b.whereIn('d.location_id',refs);if(supplierId)b.where('d.supplier_id',supplierId);if(from)b.where('d.invoice_date','>=',from);if(to)b.where('d.invoice_date','<=',to);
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
   const row=await documents(tx,a).where('d.id',target).select('d.supplier_registration_display','d.place_of_supply_code').forShare('d').first() as Summary|undefined;if(!row)throw absent();
   const visible=a.actions.includes('purchases.cost_view');
   if(row.state==='COMPLETED')return this.completedDetail(tx,a,row,visible);
   const q=tx('purchases_line').where({document_id:target}).orderBy('ordinal').select('id','sku_id','unit_id','entered_qty','base_qty','numerator','denominator');if(visible)q.select('unit_cost_minor','discount_minor');
   const lines=await q as Line[];
   const labels=await purchaseDraftLabels(a,tx,lines.map(l=>({skuId:l.sku_id,unitId:l.unit_id})));
   const serialRows=lines.length?await tx<Serial>('purchases_line_serial').whereIn('line_id',lines.map(l=>l.id)).orderBy('serial_display').select('line_id','serial_display','imeis'):[];
   const byLine=new Map<string,{serial:string;imeis:string[]}[]>();for(const s of serialRows){const list=byLine.get(s.line_id)??[];list.push({serial:s.serial_display,imeis:s.imeis});byLine.set(s.line_id,list);}
   const proposals=visible?await tx<Payment>('purchases_payment_draft').where({document_id:target}).orderBy('ordinal').select('amount_minor','mode_label','reference'):undefined;
   return {...summary(a,row),state:'DRAFT' as const,supplierRegistrationDisplay:row.supplier_registration_display??null,placeOfSupplyCode:row.place_of_supply_code??null,taxState:'REVIEW_REQUIRED' as const,taxMessage:'Review the saved purchase for current verified tax and totals. This draft has not posted stock or payments.',
    lines:lines.map(l=>{const p=labels.products.get(l.sku_id),u=labels.units.get(l.unit_id),serials=byLine.get(l.id)??[],baseQty=quantity(l.base_qty),whole=/^[1-9][0-9]*$/.test(baseQty),missing=p?.serialized&&whole?(BigInt(baseQty)>BigInt(serials.length)?(BigInt(baseQty)-BigInt(serials.length)).toString():'0'):null;
     return {skuId:l.sku_id,unitId:l.unit_id,productName:p?p.productName+' · '+p.itemCode:'Product unavailable',unitLabel:u?.name??'Unit unavailable',kind:p?.kind??null,serialized:p?.serialized??null,active:!!p?.skuActive&&!!p.familyActive&&!!u?.active,qty:quantity(l.entered_qty),baseQty,numerator:String(l.numerator),denominator:String(l.denominator),serials,missingUnits:missing,...(visible?{unitCostMinor:String(l.unit_cost_minor),discountMinor:String(l.discount_minor)}:{})};}),
    ...(proposals?{proposedPayments:proposals.map(p=>({amountMinor:String(p.amount_minor),modeLabel:p.mode_label,reference:p.reference}))}:{})};
  });
 }

 private async completedDetail(tx:Tx,a:AuthorizedIdentity,row:Summary,visible:boolean){
  const q=tx('purchases_line').where({document_id:row.id}).orderBy('ordinal').select('id','sku_id','unit_id','entered_qty','base_qty','numerator','denominator','classification');
  if(visible)q.select('price_tax_snapshot','unit_cost_minor','discount_minor','tax_minor','payable_minor');
  else q.select(tx.raw("jsonb_build_object('productName',price_tax_snapshot->'productName','unitLabel',price_tax_snapshot->'unitLabel','kind',price_tax_snapshot->'kind','serialized',price_tax_snapshot->'serialized') AS price_tax_snapshot"));
  const lines=await q as Line[];
  const serialRows=await tx<Serial>('purchases_line_serial').whereIn('line_id',lines.map(l=>l.id)).orderBy('serial_display').select('line_id','serial_display','imeis');
  const byLine=new Map<string,{serial:string;imeis:string[]}[]>();for(const s of serialRows){const list=byLine.get(s.line_id)??[];list.push({serial:s.serial_display,imeis:s.imeis});byLine.set(s.line_id,list);}
  const contribution=a.actions.includes('inventory.movement.view')?await purchaseStockContribution(tx,a,row.id,row.location_id,lines.map(l=>l.id)):undefined;
  const payments=visible?await tx('purchases_payment').where({document_id:row.id}).orderBy('ordinal').select('amount_minor','mode_label','recorded_reference','recorded_at') as {amount_minor:string;mode_label:string;recorded_reference:string|null;recorded_at:Date}[]:undefined;
  return {...summary(a,row),state:'COMPLETED' as const,lines:lines.map(l=>{
   const snap=l.price_tax_snapshot,stock=contribution?.get(l.id);if(!snap||!snap.productName||!snap.unitLabel||!l.classification||(visible&&(snap.taxableMinor===undefined||!Array.isArray(snap.components)))||(contribution&&snap.kind==='GOODS'&&(!stock||stock.quantity!==quantity(l.base_qty)||stock.movementRefs.length!==stock.movementCount||(snap.serialized?(String(stock.unitCount)!==quantity(l.base_qty)||stock.movementCount!==stock.unitCount):(stock.unitCount!==0||stock.movementCount!==1))))||(contribution&&snap.kind==='SERVICE'&&stock))throw new Error('Invalid stored purchase facts');
   return {skuId:l.sku_id,unitId:l.unit_id,productName:snap.productName,unitLabel:snap.unitLabel,kind:snap.kind,serialized:snap.serialized,qty:quantity(l.entered_qty),baseQty:quantity(l.base_qty),numerator:String(l.numerator),denominator:String(l.denominator),serials:byLine.get(l.id)??[],...(visible?{classification:l.classification,unitCostMinor:String(l.unit_cost_minor),discountMinor:String(l.discount_minor),taxableMinor:snap.taxableMinor,taxMinor:String(l.tax_minor),payableMinor:String(l.payable_minor),components:snap.components}:{}),...(stock?{stockContribution:stock}:{})};
  }),...(payments?{recordedPayments:payments.map(p=>({amountMinor:String(p.amount_minor),modeLabel:p.mode_label,reference:p.recorded_reference,recordedAt:new Date(p.recorded_at).toISOString()}))}:{})};
 }
 async history(req:Req,targetValue:unknown,query:unknown){
  const target=id(targetValue,'purchaseId'),{limit,cursor}=pageInput(query),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['purchases.view','purchases.history'],interactive:true},async(tx,a)=>{
   const row=await documents(tx,a).where('d.id',target).first() as Summary|undefined;if(!row)throw absent();
   const binding=cursorBinding(key,a,'purchase-history',{target,location:row.location_id,limit}),anchor=decodeCursor(key,binding,cursor);
   const q=tx('purchases_audit').where({target_ref:target,location_id:row.location_id}).whereIn('action_key',['purchases.create','purchases.edit','purchases.complete']).select('id','actor_id','action_key','occurred_at',tx.raw("to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS anchor_time"));
   if(anchor)q.whereRaw('(occurred_at,id) < (?::timestamptz,?::uuid)',anchor);
   const rows=await q.orderBy('occurred_at','desc').orderBy('id','desc').limit(limit+1) as {id:string;actor_id:string;action_key:string;occurred_at:Date;anchor_time:string}[],page=rows.slice(0,limit),last=page.at(-1),names=await actorLabels(tx,page.map(r=>r.actor_id));
   const labels:Record<string,[string,string]>={'purchases.create':['Draft created','A purchase draft was saved.'],'purchases.edit':['Draft edited','The unposted purchase details were updated.'],'purchases.complete':['Purchase completed','The purchase was posted and completed facts retained.']};
   return {items:page.map(r=>({at:new Date(r.occurred_at).toISOString(),actorDisplay:names.get(r.actor_id)??'Unavailable',actionLabel:labels[r.action_key][0],summary:labels[r.action_key][1]})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.anchor_time,last.id]):null};
  });
 }
 async locations(req:Req,query:unknown){
  const {q,limit,cursor}=pageInput(query,['search']),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['purchases.view'],interactive:true},async(tx,a)=>{
   const binding=cursorBinding(key,a,'purchase-history-locations',{search,limit}),anchor=decodeCursor(key,binding,cursor),b=purchaseReadLocations(tx,a).select(tx.raw('lower(l.name) AS name_key'));
   if(search)b.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(anchor)b.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await b.orderByRaw('lower(l.name)').orderBy('l.id').limit(limit+1) as {id:string;name:string;active:boolean;name_key:string}[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(r=>({id:r.id,name:r.name,active:r.active})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.name_key,last.id]):null};
  });
 }
 async historySuppliers(req:Req,query:unknown){
  const {q,limit,cursor}=pageInput(query,['locationIds','search']),refs=scopeRefs(q.locationIds),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:['purchases.view'],interactive:true},async(tx,a)=>{
   if(refs){const allowed=await purchaseReadLocations(tx,a).whereIn('l.id',refs);if(allowed.length!==refs.length)throw denied();}
   const binding=cursorBinding(key,a,'purchase-history-suppliers',{refs,search,limit}),anchor=decodeCursor(key,binding,cursor);
   const docs=tx('purchases_document as d').join(purchaseReadLocations(tx,a).as('l'),'l.id','d.location_id').whereRaw('d.supplier_id=s.id').select('d.id');if(refs)docs.whereIn('d.location_id',refs);
   const b=tx('purchases_supplier as s').whereExists(docs).select('s.id','s.name',tx.raw('lower(s.name) AS name_key'));
   if(search)b.whereRaw("lower(s.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);if(anchor)b.whereRaw('(lower(s.name),s.id) > (?,?::uuid)',anchor);
   const rows=await b.orderByRaw('lower(s.name)').orderBy('s.id').limit(limit+1) as {id:string;name:string;name_key:string}[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(r=>({id:r.id,name:r.name})),nextCursor:rows.length>limit&&last?encodeCursor(key,binding,[last.name_key,last.id]):null};
  });
 }
}
