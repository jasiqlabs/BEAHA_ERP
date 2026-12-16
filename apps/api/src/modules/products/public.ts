/** Product-owned identity and exact conversion; callers supply their authorized transaction.
 * No inventory, sale, future persistence or raw rows exposed. */
import type {Tx} from '../identity/public.ts';
import {absent,invalid} from '../identity/public.ts';
import {baseQuantity,ProductInputError} from './product-identity.ts';
export async function getSkuIdentity(skuId:string,tx:Tx){
 const hint=await tx('products_sku').where({id:skuId}).first('family_id');if(!hint)throw absent();
 const family=await tx('products_family').where({id:hint.family_id}).forShare().first('id','kind','serialized','base_unit_id','active','version');if(!family)throw absent();
 const sku=await tx('products_sku').where({id:skuId,family_id:family.id}).forShare().first('id','active','version');if(!sku)throw absent();
 return {skuId:String(sku.id),familyId:String(family.id),kind:family.kind as 'GOODS'|'SERVICE',serialized:Boolean(family.serialized),baseUnitId:String(family.base_unit_id),active:Boolean(family.active&&sku.active),skuVersion:String(sku.version),familyVersion:String(family.version)};
}
export async function resolveUnitConversion(skuId:string,unitId:string,qty:string,tx:Tx){
 const identity=await getSkuIdentity(skuId,tx);if(!identity.active)throw invalid('product','Choose an active product.');
 const mapping=await tx('products_family_unit').where({family_id:identity.familyId,unit_id:unitId}).first('numerator','denominator');if(!mapping)throw invalid('unitId','Choose an available unit for this product.');
 const ratio={numerator:String(mapping.numerator),denominator:String(mapping.denominator)};
 try{return {baseQty:baseQuantity(qty,ratio.numerator,ratio.denominator,identity.serialized),ratio,version:identity.familyVersion};}
 catch(e){if(e instanceof ProductInputError)throw invalid(e.field,e.message);throw e;}
}


import {requireActions,denied,id} from '../identity/public.ts';
import type {AuthorizedIdentity} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {RATE_ACTION} from './product-pricing-policy.ts';
import {rateValues} from './product-pricing-service.ts';
/** Caller must supply current actor, transaction and authorized operational location.
 * Later receiving owners must validate their own purpose/action before using this internal snapshot. */
export async function getPricingSnapshot(actor:AuthorizedIdentity,purpose:'SELL'|'PURCHASE',skuValue:string,tx:Tx,locationValue:string){
 if(purpose!=='SELL'&&purpose!=='PURCHASE')throw denied();
 const action=purpose==='SELL'?RATE_ACTION.view:RATE_ACTION.costView;
 requireActions(actor,action);
 const scope=await resolveScope(actor,action,id(locationValue,'locationId'),'CURRENT_READ',tx);
 if(purpose==='SELL'&&scope.type!=='BRANCH')throw denied();
 const skuId=id(skuValue),identity=await getSkuIdentity(skuId,tx);
 if(!identity.active)return {state:'CONFIG_REQUIRED' as const,message:'Choose an active product.'};
 const row=await tx('products_rate').where({sku_id:skuId}).forShare().first(),v=rateValues(row);
 if(!row||(purpose==='SELL'?(v.saleMinor===null||v.minimumMinor===null):v.purchaseMinor===null))return {state:'CONFIG_REQUIRED' as const,message:purpose==='SELL'?'Selling price is not configured.':'Purchase cost is not configured.'};
 const common={state:'CONFIGURED' as const,rateVersion:String(row.version),taxClassId:v.taxClassId,costVisible:actor.actions.includes(RATE_ACTION.costView)};
 return purpose==='SELL'?{...common,purpose,saleMinor:v.saleMinor!,minimumMinor:v.minimumMinor!,discountApplicable:v.discountApplicable}:{...common,purpose,purchaseMinor:v.purchaseMinor!};
}
import {verifiedTaxSnapshot} from './product-verified-tax.ts';
/** Product-owner current effective policy. Drafts and incomplete evidence
 * remain CONFIG_REQUIRED; no missing tax is ever interpreted as exempt. */
export async function getTaxPolicy(classId:string|null,businessDate:string,tx:Tx){
 const missing={state:'CONFIG_REQUIRED' as const,message:'Applicable tax policy is not verified.',businessDate};
 if(!classId)return missing;
 const c=await tx('products_tax_class').where({id:id(classId)}).forShare().first('id','classification','active','current_policy_id','version');
 if(!c?.active||!c.current_policy_id)return missing;
 const p=await tx('products_tax_policy').where({id:c.current_policy_id,class_id:c.id}).select('id','class_id','revision','classification','active','rate_bps','cgst_bps','sgst_bps','igst_bps','basis','rounding_strategy_key','legal_basis_ref','verification_ref',tx.raw("to_char(effective_from,'YYYY-MM-DD') AS effective_from"),tx.raw("to_char(effective_to,'YYYY-MM-DD') AS effective_to")).first();
 const snapshot=verifiedTaxSnapshot(c,p,businessDate);
 return snapshot?{state:'CONFIGURED' as const,...snapshot}:missing;
}

/** BE07: lock all product families, then all SKUs, in deterministic order before stock locks.
 * A caller holds the actual identity policy guard and authorized location scope.
 * No private product row or cost is returned to the inventory owner.
 */
export async function prepareInventoryInward(actor:AuthorizedIdentity,lines:readonly {skuId:string;unitId:string;qty:string}[],tx:Tx,action:'inventory.inward'|'inventory.outward'|'purchases.complete'='inventory.inward'){
 if(action!=='inventory.inward'&&action!=='inventory.outward'&&action!=='purchases.complete')throw denied();requireActions(actor,action);
 return prepareOperationalLines(lines,tx,false);
}
/** BE08 draft validation: no stock or price authority; both goods and services use exact owner conversion. */
export async function preparePurchaseDraftLines(actor:AuthorizedIdentity,lines:readonly {skuId:string;unitId:string;qty:string}[],tx:Tx,action:'purchases.create'|'purchases.edit'|'purchases.complete'){
 if(action!=='purchases.create'&&action!=='purchases.edit'&&action!=='purchases.complete')throw denied();
 requireActions(actor,action,'purchases.cost_enter');
 return prepareOperationalLines(lines,tx,true);
}
async function prepareOperationalLines(lines:readonly {skuId:string;unitId:string;qty:string}[],tx:Tx,allowServices:boolean){
 if(!lines.length||lines.length>100)throw invalid('lines','Add between 1 and 100 stock lines.');
 const ids=[...new Set(lines.map(l=>id(l.skuId,'skuId')))].sort();
 const hints=await tx('products_sku').whereIn('id',ids).select('id','family_id') as {id:string;family_id:string}[];
 if(hints.length!==ids.length)throw invalid('product','Select an available product.');
 const families=[...new Set(hints.map(h=>h.family_id))].sort();
 const lockedFamilies=await tx('products_family').whereIn('id',families).orderBy('id').forShare().select('id','name','kind','serialized','base_unit_id','active','version','hsn') as {hsn:string|null;id:string;name:string;kind:'GOODS'|'SERVICE';serialized:boolean;base_unit_id:string;active:boolean;version:string}[];
 const lockedSkus=await tx('products_sku').whereIn('id',ids).orderBy('id').forShare().select('id','family_id','item_code','active','version') as {id:string;family_id:string;item_code:string;active:boolean;version:string}[];
 if(lockedFamilies.length!==families.length||lockedSkus.length!==ids.length)throw invalid('product','Select an available product.');
 const fm=new Map(lockedFamilies.map(f=>[f.id,f])),sm=new Map(lockedSkus.map(s=>[s.id,s]));
 const pairs=lines.map(l=>[sm.get(id(l.skuId,'skuId'))!.family_id,id(l.unitId,'unitId')]);
 const unitIds=[...new Set(pairs.map(p=>p[1]))].sort();
 const units=await tx('products_unit').whereIn('id',unitIds).orderBy('id').forShare().select('id','name','active') as {id:string;name:string;active:boolean}[];
 const um=new Map(units.filter(u=>u.active).map(u=>[u.id,u.name]));
 const ratios=await tx('products_family_unit as m').whereIn(['m.family_id','m.unit_id'],pairs).select('m.family_id','m.unit_id','m.numerator','m.denominator') as {family_id:string;unit_id:string;numerator:string;denominator:string}[];
 const rm=new Map(ratios.map(r=>[r.family_id+'|'+r.unit_id,r]));
 return lines.map((line,index)=>{
  const sku=sm.get(id(line.skuId,'skuId')),family=sku&&fm.get(sku.family_id),ratio=rm.get(pairs[index].join('|')),unitLabel=um.get(pairs[index][1]);
  if(!sku||!family||!sku.active||!family.active)throw invalid('product','Choose an active product.');
  if(!allowServices&&family.kind!=='GOODS')throw invalid('product','Services do not require physical stock.');
  if(!ratio||!unitLabel)throw invalid('unitId','Choose an available unit for this product.');
  const numerator=String(ratio.numerator),denominator=String(ratio.denominator);
  try{return {skuId:sku.id,familyId:family.id,kind:family.kind,active:true,serialized:family.serialized,
   skuName:family.name+' · '+sku.item_code,itemCode:sku.item_code,hsn:family.hsn,unitLabel,baseQty:baseQuantity(line.qty,numerator,denominator,family.serialized),
   numerator,denominator,skuVersion:String(sku.version),familyVersion:String(family.version)};}
  catch(e){if(e instanceof ProductInputError)throw invalid(e.field,e.message);throw e;}
 });
}
/** Only for BE07's installed identity checker while BE05 holds the family write lock.
 * Composable reference selector, not a cross-owner private repository or broad projection. */
export function skuRefsForStockIdentityGuard(familyId:string,tx:Tx){
 return tx('products_sku').where({family_id:id(familyId,'productId')}).select('id');
}

/** Stock projection only: no cost, customer, pricing or other private product data.
 * Inventory owns location scope and balances; this facade owns SKU metadata. */
export function inventoryStockProducts(actor:AuthorizedIdentity,tx:Tx){
 requireActions(actor,'inventory.stock.view');
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id')
  .join('products_unit as u','u.id','f.base_unit_id').where('f.kind','GOODS')
  .select('s.id as sku_id','s.item_code','s.item_code_key','s.barcode_key','f.name as product_name','u.name as unit_label','f.serialized','f.active as family_active','s.active as sku_active');
}

/** Inward selection is distinct from catalog/stock/cost access. Return product-owned
 * identities and exact conversion options only, after inventory authorized location. */
export function inventoryInwardProducts(actor:AuthorizedIdentity,tx:Tx,action:'inventory.inward'|'inventory.outward'='inventory.inward'){
 if(action!=='inventory.inward'&&action!=='inventory.outward')throw denied();requireActions(actor,action);
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id')
  .where({'s.active':true,'f.active':true,'f.kind':'GOODS'})
  .select('s.id as sku_id','s.family_id','s.item_code','s.item_code_key','f.name as product_name','f.serialized');
}
export async function inventoryInwardUnits(actor:AuthorizedIdentity,tx:Tx,familyIds:readonly string[],action:'inventory.inward'|'inventory.outward'='inventory.inward'){
 if(action!=='inventory.inward'&&action!=='inventory.outward')throw denied();requireActions(actor,action);
 return operationalUnits(tx,familyIds);
}
async function operationalUnits(tx:Tx,familyIds:readonly string[]){
 if(familyIds.length>50)throw invalid('product','Choose fewer products.');
 if(!familyIds.length)return [];
 const rows=await tx('products_family_unit as m').join('products_unit as u','u.id','m.unit_id')
  .whereIn('m.family_id',[...new Set(familyIds)]).where('u.active',true)
  .select('m.family_id','m.unit_id','u.name','m.numerator','m.denominator').orderBy('m.family_id').orderBy('u.name').orderBy('m.unit_id').limit(5001) as {family_id:string;unit_id:string;name:string;numerator:string;denominator:string}[];
 if(rows.length>5000)throw invalid('product','Search for a more specific product before selecting its unit.');
 return rows;
}

/** Historical serial metadata only; never prices, costs or customer details. */
export function inventorySerialProducts(actor:AuthorizedIdentity,tx:Tx){
 requireActions(actor,'inventory.serial.view');
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id')
 .select('s.id as sku_id','s.item_code','s.barcode_key','f.name as product_name');
}

/** Purchase-specific selection: no product price or stock projection, both goods and services.
 * Caller has already checked the operational purchase location under the identity guard. */
export function purchaseDraftProducts(actor:AuthorizedIdentity,tx:Tx,action:'purchases.create'|'purchases.edit'){
 if(action!=='purchases.create'&&action!=='purchases.edit')throw denied();
 requireActions(actor,action,'purchases.cost_enter');
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id')
  .where({'s.active':true,'f.active':true})
  .select('s.id as sku_id','s.family_id','s.item_code','s.item_code_key','f.name as product_name','f.serialized','f.kind');
}
export async function purchaseDraftUnits(actor:AuthorizedIdentity,tx:Tx,familyIds:readonly string[],action:'purchases.create'|'purchases.edit'){
 if(action!=='purchases.create'&&action!=='purchases.edit')throw denied();
 requireActions(actor,action,'purchases.cost_enter');
 return operationalUnits(tx,familyIds);
}
/** Only for already scoped purchase line references, including inactive historic labels.
 * No catalog directory, costs or stock authority is returned. */
export async function purchaseDraftLabels(actor:AuthorizedIdentity,tx:Tx,lines:readonly {skuId:string;unitId:string}[]){
 requireActions(actor,'purchases.view');
 if(lines.length>100)throw invalid('lines','Review the purchase lines.');
 const skuIds=[...new Set(lines.map(l=>id(l.skuId,'skuId')))],unitIds=[...new Set(lines.map(l=>id(l.unitId,'unitId')))];
 const products=await tx('products_sku as s').join('products_family as f','f.id','s.family_id').whereIn('s.id',skuIds)
  .select('s.id as skuId','f.name as productName','s.item_code as itemCode','f.kind','f.serialized','s.active as skuActive','f.active as familyActive') as {skuId:string;productName:string;itemCode:string;kind:'GOODS'|'SERVICE';serialized:boolean;skuActive:boolean;familyActive:boolean}[];
 const units=await tx('products_unit').whereIn('id',unitIds).select('id','name','active') as {id:string;name:string;active:boolean}[];
 return {products:new Map(products.map(p=>[p.skuId,p])),units:new Map(units.map(u=>[u.id,u]))};
}

/** Purchase quote owner facts, no master cost exposure or price mutation. Existing D04 activation gate remains authoritative. */
import {readVerifiedPurchaseRule,readPurchaseLegalOptions,purchaseGstSetupBlocker} from './product-purchase-policy.ts';
import type {PurchaseLegalContext,PurchaseLegalLocation} from './product-purchase-policy.ts';
export async function purchaseTaxPolicies(actor:AuthorizedIdentity,skuIds:readonly string[],businessDate:string,tx:Tx,context?:PurchaseLegalContext){
 requireActions(actor,'purchases.complete','purchases.cost_view','purchases.cost_enter');
 const ids=[...new Set(skuIds.map(s=>id(s,'skuId')))].sort();if(!ids.length||ids.length>100)throw invalid('lines','Review purchase lines.');
 const rates=await tx('products_rate').whereIn('sku_id',ids).orderBy('sku_id').forShare().select('sku_id','tax_class_id') as {sku_id:string;tax_class_id:string|null}[];
 const classes=[...new Set(rates.map(r=>r.tax_class_id).filter((v):v is string=>v!==null))].sort();
 const missing=(message:string)=>({state:'CONFIG_REQUIRED' as const,message});
 if(!context)return missing('Verified purchase tax and registration setup is required before completion.');
 if(rates.length!==ids.length||rates.some(r=>!r.tax_class_id))return missing('Assign an applicable tax classification to every purchased item in Product Master before completing this purchase.');
 const policies=new Map<string,Extract<Awaited<ReturnType<typeof getTaxPolicy>>,{state:'CONFIGURED'}>>();
 for(const c of classes){
  const p=await getTaxPolicy(c,businessDate,tx);
  if(p.state!=='CONFIGURED')return missing('One or more assigned tax policies are not verified or effective on the supplier invoice date. Review Tax settings with your administrator.');
  policies.set(c,p);
 }
 if([...policies.values()].some(p=>p.classification==='GST')){
  const blocker=purchaseGstSetupBlocker(context);if(blocker)return missing(blocker);
 }
 const rules=new Map<string,NonNullable<Awaited<ReturnType<typeof readVerifiedPurchaseRule>>>>();
 for(const p of policies.values()){
  const rule=await readVerifiedPurchaseRule(tx,p,context,businessDate);
  if(!rule)return missing('No verified purchase tax rule matches the receiving location, current registration, supplier state, place of supply and invoice date. Ask your administrator to review purchase applicability in Tax settings.');
  rules.set(p.policyId,rule);
 }
 const lines=rates.map(r=>({skuId:r.sku_id,...rules.get(policies.get(r.tax_class_id!)!.policyId)!}));
 const scope=lines[0]?.scope;if(!scope||lines.some(l=>l.scope!==scope))return missing('The verified purchase rules do not share a compatible legal scope. Review the purchase configuration before completion.');
 return {state:'VERIFIED' as const,scope,lines,policySnapshot:{kind:'VERIFIED_PURCHASE_V1',businessDate,location:context.location,ruleRefs:[...rules.keys()].map(k=>rules.get(k)!.ruleRef),rules:[...rules.values()]}};
}
export async function purchaseDraftLegalOptions(actor:AuthorizedIdentity,location:PurchaseLegalLocation,businessDate:string,tx:Tx,action:'purchases.create'|'purchases.edit'){
 if(action!=='purchases.create'&&action!=='purchases.edit')throw denied();
 requireActions(actor,action,'purchases.cost_enter');
 return readPurchaseLegalOptions(tx,location,businessDate);
}

/** Movement labels only, never catalog rates or serial authority. */
export function inventoryMovementProducts(actor:AuthorizedIdentity,tx:Tx){
 requireActions(actor,'inventory.movement.view');
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id').select('s.id as sku_id',tx.raw("f.name || ' · ' || s.item_code AS sku_label"));
}

/** Approved transfer-only operational conversion, no cost or pricing projection. */
export async function prepareTransferLines(actor:AuthorizedIdentity,lines:readonly {skuId:string;unitId:string;qty:string}[],tx:Tx,action:'stock_transfers.create'|'stock_transfers.edit'|'stock_transfers.dispatch'){
 if(!['stock_transfers.create','stock_transfers.edit','stock_transfers.dispatch'].includes(action))throw denied();
 requireActions(actor,action);
 return prepareOperationalLines(lines,tx,false);
}

/** Transfer-scoped product options, no rate/cost projection. */
export function transferProducts(a:AuthorizedIdentity,tx:Tx,action:'stock_transfers.create'|'stock_transfers.edit'){
 if(action!=='stock_transfers.create'&&action!=='stock_transfers.edit')throw denied();requireActions(a,action);
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id').where({'s.active':true,'f.active':true,'f.kind':'GOODS'})
 .select('s.id as sku_id','s.family_id','s.item_code','s.item_code_key','f.name as product_name','f.serialized');
}
export async function transferProductUnits(a:AuthorizedIdentity,tx:Tx,familyIds:readonly string[],action:'stock_transfers.create'|'stock_transfers.edit'){
 if(action!=='stock_transfers.create'&&action!=='stock_transfers.edit')throw denied();requireActions(a,action);
 return operationalUnits(tx,familyIds);
}
/** Historical labels of already scoped transfer lines; no arbitrary catalog directory. */
export async function transferLineLabels(a:AuthorizedIdentity,tx:Tx,lines:readonly {skuId:string;unitId:string}[]){
 requireActions(a,'stock_transfers.view');if(lines.length>100)throw invalid('lines','Review the transfer lines.');
 const skuIds=[...new Set(lines.map(l=>id(l.skuId,'skuId')))],unitIds=[...new Set(lines.map(l=>id(l.unitId,'unitId')))];
 const products=await tx('products_sku as s').join('products_family as f','f.id','s.family_id').whereIn('s.id',skuIds).select('s.id as skuId','f.name as productName','s.item_code as itemCode','f.serialized') as {skuId:string;productName:string;itemCode:string;serialized:boolean}[];
 const units=await tx('products_unit').whereIn('id',unitIds).select('id','name') as {id:string;name:string}[];
 return {products:new Map(products.map(x=>[x.skuId,x])),units:new Map(units.map(x=>[x.id,x.name]))};
}

/** Discount configuration: SKU identity only, no price, stock or cost data. */
export function discountSkuOptions(tx:Tx,a:AuthorizedIdentity,manage=false){
 requireActions(a,'discounts.rules.view',...(manage?['discounts.rules.manage']:[]));
 const q=tx('products_sku as s').join('products_family as f','f.id','s.family_id').select('s.id',tx.raw("concat(f.name,' · ',s.item_code) as name"));
 if(manage)q.where({'s.active':true,'f.active':true});
 return q;
}

/** BE10 scoped authoritative quote pricing. Reuse existing exact conversion and sorted family/SKU locks.
 * No purchase cost, tax calculation or client-controlled discount eligibility. */
export async function prepareDiscountPriceLines(actor:AuthorizedIdentity,branchId:string,lines:readonly {skuId:string;unitId:string;qty:string}[],tx:Tx){
 requireActions(actor,'discounts.apply',RATE_ACTION.view);
 const scope=await resolveScope(actor,'discounts.apply',id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 const converted=await prepareOperationalLines(lines,tx,true);
 const ids=[...new Set(converted.map(x=>x.skuId))].sort();
 const rows=await tx('products_rate').whereIn('sku_id',ids).orderBy('sku_id').forShare();
 const bySku=new Map(rows.map(r=>[String(r.sku_id),r]));
 const result=[];
 for(const line of converted){const row=bySku.get(line.skuId),v=rateValues(row);
  if(!row||v.saleMinor===null||v.minimumMinor===null||v.discountApplicable===null)return null;
  result.push({skuId:line.skuId,baseQty:line.baseQty,unitPriceMinor:v.saleMinor,minimumPriceMinor:v.minimumMinor,discountApplicable:v.discountApplicable,priceVersion:String(row.version)});
 }
 return result;
}

/** POS read-only conversion, no price, cost, or stock reservation. Current branch and
 * permission checked before any product identity is resolved. */
export async function prepareSaleStockLines(actor:AuthorizedIdentity,branchId:string,lines:readonly {skuId:string;unitId:string;qty:string}[],tx:Tx){
 requireActions(actor,'sales.pos.view','sales.pos.quote');
 const scope=await resolveScope(actor,'sales.pos.quote',id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 return prepareOperationalLines(lines,tx,true);
}

import {SalePriceError,selectSalePrice} from './product-sale-price.ts';
import {ApiFault} from '../../platform/http-fault.ts';
/** Sale-specific rate/conversion facts. These are protected internal facts, not
 * an HTTP projection. No cost, private product row, tax calculation or mutation. */
export async function prepareSalePriceLines(actor:AuthorizedIdentity,branchId:string,lines:readonly {skuId:string;unitId:string;qty:string;requestedUnitPriceMinor?:string}[],tx:Tx){
 requireActions(actor,'sales.pos.view','sales.pos.quote',RATE_ACTION.view);
 const converted=await prepareSaleStockLines(actor,branchId,lines,tx);
 return pricesForConverted(actor,lines,converted,tx);
}
/** Estimate purpose uses exact product conversion/rate owner, never stock or sale-completion authority.
 * A requested override still requires the explicitly granted existing price-override action. */
export async function prepareEstimatePriceLines(actor:AuthorizedIdentity,action:'estimates.create'|'estimates.edit',branchId:string,lines:readonly {skuId:string;unitId:string;qty:string;requestedUnitPriceMinor?:string}[],tx:Tx){
 if(action!=='estimates.create'&&action!=='estimates.edit')throw denied();
 requireActions(actor,action,RATE_ACTION.view);
 const scope=await resolveScope(actor,action,id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 return pricesForConverted(actor,lines,await prepareOperationalLines(lines,tx,true),tx);
}
async function pricesForConverted(actor:AuthorizedIdentity,lines:readonly {requestedUnitPriceMinor?:string}[],converted:Awaited<ReturnType<typeof prepareOperationalLines>>,tx:Tx){
 const ids=[...new Set(converted.map(x=>x.skuId))].sort();
 const rows=await tx('products_rate').whereIn('sku_id',ids).orderBy('sku_id').forShare();
 const bySku=new Map(rows.map(r=>[String(r.sku_id),r]));
 const result=[];
 for(const [i,line] of converted.entries()){
  const row=bySku.get(line.skuId),v=rateValues(row);
  if(!row||v.saleMinor===null||v.minimumMinor===null||v.discountApplicable===null)return null;
  const requested=lines[i]!.requestedUnitPriceMinor;
  try{
   const price=selectSalePrice(v.saleMinor,v.minimumMinor,requested,actor.actions.includes('sales.pos.price_override'));
   result.push({...line,unitPriceMinor:price,minimumPriceMinor:v.minimumMinor,discountApplicable:v.discountApplicable,priceVersion:String(row.version),taxClassId:v.taxClassId});
  }catch(e){
   if(e instanceof SalePriceError){
    if(e.reason==='DENIED')throw denied();
    if(e.reason==='BELOW_MINIMUM')throw new ApiFault(409,{code:'BELOW_MINIMUM',field:'requestedUnitPriceMinor',message:e.message});
    throw invalid('requestedUnitPriceMinor',e.message);
   }
   throw e;
  }
 }
 return result;
}

import {prefixPattern} from '../identity/public.ts';
type SaleOptionRow={sku_id:string;family_id:string;product_name:string;item_code:string;item_code_key:string;barcode:string|null;category_id:string|null;category_name:string|null;kind:'GOODS'|'SERVICE';serialized:boolean;base_unit_id:string;sale_minor:string|null};
async function saleOptionsScope(tx:Tx,a:AuthorizedIdentity,branchId:string){
 requireActions(a,'sales.pos.view','sales.pos.quote',RATE_ACTION.view);
 const scope=await resolveScope(a,'sales.pos.quote',id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
}
function saleOptionsQuery(tx:Tx,categoryId?:string){
 const q=tx('products_sku as s').join('products_family as f','f.id','s.family_id').join('products_unit as u','u.id','f.base_unit_id')
 .leftJoin('products_category as c','c.id','f.category_id').leftJoin('products_rate as r','r.sku_id','s.id')
 .where({'s.active':true,'f.active':true,'u.active':true})
 .select('s.id as sku_id','s.family_id','f.name as product_name','s.item_code','s.item_code_key','s.barcode','f.category_id','c.name as category_name','f.kind','f.serialized','f.base_unit_id','r.sale_minor');
 if(categoryId)q.where('f.category_id',id(categoryId,'categoryId'));return q;
}
async function projectSaleOptions(tx:Tx,rows:SaleOptionRow[]){
 const options=await operationalUnits(tx,[...new Set(rows.map(x=>x.family_id))]);
 const byFamily=new Map<string,{unitId:string;name:string;numerator:string;denominator:string}[]>();
 for(const u of options){const list=byFamily.get(u.family_id)??[];list.push({unitId:u.unit_id,name:u.name,numerator:String(u.numerator),denominator:String(u.denominator)});byFamily.set(u.family_id,list);}
 return rows.map(x=>({skuId:x.sku_id,productName:x.product_name+' · '+x.item_code,itemCode:x.item_code,barcode:x.barcode,categoryId:x.category_id,categoryName:x.category_name,kind:x.kind,serialized:x.serialized,baseUnitId:x.base_unit_id,units:byFamily.get(x.family_id)??[],sellingPriceMinor:x.sale_minor!==null&&BigInt(x.sale_minor)>0n?String(x.sale_minor):null}));
}
/** Product owner search and exact item-code/barcode matches independently of the page. */
export async function saleProductOptions(tx:Tx,a:AuthorizedIdentity,branchId:string,search:string,categoryId:string|undefined,limit:number,anchor:[string,string]|undefined){
 await saleOptionsScope(tx,a,branchId);
 return findProductOptions(tx,search,categoryId,limit,anchor);
}
async function estimateOptionsScope(tx:Tx,a:AuthorizedIdentity,action:'estimates.create'|'estimates.edit',branchId:string){
 if(action!=='estimates.create'&&action!=='estimates.edit')throw denied();
 requireActions(a,'estimates.view',action,'customers.lookup',RATE_ACTION.view);
 const scope=await resolveScope(a,action,id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
}
/** Estimate catalog selection uses the same product owner query without stock access. */
export async function estimateProductOptions(tx:Tx,a:AuthorizedIdentity,action:'estimates.create'|'estimates.edit',branchId:string,search:string,categoryId:string|undefined,limit:number,anchor:[string,string]|undefined){
 await estimateOptionsScope(tx,a,action,branchId);
 return findProductOptions(tx,search,categoryId,limit,anchor);
}
async function findProductOptions(tx:Tx,search:string,categoryId:string|undefined,limit:number,anchor:[string,string]|undefined){
 if(!Number.isInteger(limit)||limit<1||limit>50)throw invalid('limit','Choose up to 50 products.');
 const q=saleOptionsQuery(tx,categoryId);
 if(search){const pattern=prefixPattern(search);q.where(function(){this.whereRaw("s.item_code_key LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[pattern]).orWhereRaw("s.barcode_key LIKE ? ESCAPE '!'",[pattern]);});}
 if(anchor)q.whereRaw('(s.item_code_key,s.id) > (?,?::uuid)',anchor);
 const rows=await q.orderBy('s.item_code_key').orderBy('s.id').limit(limit+1) as SaleOptionRow[];
 const exact=search?await saleOptionsQuery(tx,categoryId).where(function(){this.whereRaw('s.item_code_key=lower(?)',[search]).orWhere('s.barcode_key',search);}).orderBy('s.item_code_key').orderBy('s.id').limit(51) as SaleOptionRow[]:[];
 const page=rows.slice(0,limit),last=page.at(-1);
 return {items:await projectSaleOptions(tx,page),exact:await projectSaleOptions(tx,exact.slice(0,50)),exactTruncated:exact.length>50,nextAnchor:rows.length>limit&&last?[last.item_code_key,last.sku_id] as [string,string]:null};
}
/** Only bounded SKU references selected by inventory's scoped scanner. */
export async function saleProductScanLabels(tx:Tx,a:AuthorizedIdentity,branchId:string,skuIds:readonly string[],categoryId?:string){
 await saleOptionsScope(tx,a,branchId);if(skuIds.length>50)throw invalid('search','Use a more specific product identifier.');
 if(!skuIds.length)return [];
 const rows=await saleOptionsQuery(tx,categoryId).whereIn('s.id',[...new Set(skuIds.map(x=>id(x,'skuId')))]).orderBy('s.id') as SaleOptionRow[];
 return projectSaleOptions(tx,rows);
}

/** D04 remains unconfigured. Never interpret a draft tax class as a verified policy. */
export async function saleTaxReadiness(actor:AuthorizedIdentity,branchId:string,classIds:readonly (string|null)[],businessDate:string,tx:Tx){
 await saleOptionsScope(tx,actor,branchId);
 if(!classIds.length||classIds.length>100)throw invalid('lines','Review the bill items.');
 for(const c of [...new Set(classIds.filter((v):v is string=>v!==null))].sort())await getTaxPolicy(c,businessDate,tx);
 return {status:'CONFIG_REQUIRED' as const};
}

/** Estimate-specific tax readiness, no inferred sale grant or tax rule. */
export async function estimateTaxReadiness(actor:AuthorizedIdentity,action:'estimates.create'|'estimates.edit',branchId:string,classIds:readonly (string|null)[],businessDate:string,tx:Tx){
 if(action!=='estimates.create'&&action!=='estimates.edit')throw denied();
 requireActions(actor,action,RATE_ACTION.view);
 const scope=await resolveScope(actor,action,id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 if(!classIds.length||classIds.length>100)throw invalid('lines','Review the estimate items.');
 for(const c of [...new Set(classIds.filter((v):v is string=>v!==null))].sort())await getTaxPolicy(c,businessDate,tx);
 return {status:'CONFIG_REQUIRED' as const};
}

/** POS discount discovery receives only the bounded SKU set already in the cart. */
export async function saleDiscountEligibleSkuRefs(tx:Tx,a:AuthorizedIdentity,branchId:string,skuIds:readonly string[]){
 await saleOptionsScope(tx,a,branchId);
 requireActions(a,'sales.pos.discount_apply','discounts.apply');
 return eligibleDiscountSkuRefs(tx,skuIds);
}
/** Estimate discovery needs only estimate and discount grants, not checkout. */
export async function estimateDiscountEligibleSkuRefs(tx:Tx,a:AuthorizedIdentity,action:'estimates.create'|'estimates.edit',branchId:string,skuIds:readonly string[]){
 await estimateOptionsScope(tx,a,action,branchId);
 requireActions(a,'discounts.apply');
 return eligibleDiscountSkuRefs(tx,skuIds);
}
async function eligibleDiscountSkuRefs(tx:Tx,skuIds:readonly string[]){
 if(!skuIds.length||skuIds.length>100)throw invalid('skuIds','Choose between 1 and 100 products.');
 const ids=[...new Set(skuIds.map(x=>id(x,'skuId')))];
 const rows=await saleOptionsQuery(tx).clearSelect().whereIn('s.id',ids).where('r.discount_applicable',true).whereNotNull('r.minimum_minor').where('r.sale_minor','>',0).select('s.id as skuId') as {skuId:string}[];
 return rows.map(row=>row.skuId);
}

/** BE18 purpose-bound active SKU identity only, no valuation or stock. */
export function leadInterestProducts(a:AuthorizedIdentity,tx:Tx,action:'leads.create'|'leads.edit'){
 if(action!=='leads.create'&&action!=='leads.edit')throw denied();requireActions(a,'leads.view',action);
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id').where({'s.active':true,'f.active':true}).select('s.id','s.item_code as itemCode','f.name as productName');
}

/** BE19 scoped product identity, not a price, tax or unrestricted master projection. */
export async function complaintProductIdentity(tx:Tx,a:AuthorizedIdentity,branchValue:string,skuValue:string,purpose:'complaints.lookup'|'complaints.create'|'complaints.edit'){
 if(!['complaints.lookup','complaints.create','complaints.edit'].includes(purpose))throw denied();
 requireActions(a,'complaints.view','complaints.lookup',purpose);
 const scope=await resolveScope(a,purpose,id(branchValue,'branchId'),purpose==='complaints.lookup'?'CURRENT_READ':'ACTIVE_WRITE',tx);
 if(scope.type!=='BRANCH')throw denied();
 const skuId=id(skuValue,'skuId');
 const hint=await tx('products_sku').where({id:skuId}).first('family_id');if(!hint)throw absent();
 const f=await tx('products_family').where({id:hint.family_id}).select('id','name','brand_id','category_id').forShare().first();if(!f)throw absent();
 const s=await tx('products_sku').where({id:skuId,family_id:f.id}).select('id').forShare().first();if(!s)throw absent();
 const brand=f.brand_id?await tx('products_brand').where({id:f.brand_id}).first('name'):null;
 const category=f.category_id?await tx('products_category').where({id:f.category_id}).first('name'):null;
 return {skuId:String(s.id),productName:String(f.name),brandName:brand?String(brand.name):null,categoryName:category?String(category.name):null};
}

/** Report-only labels for actual inventory/transfer owner facts. No price or cost projection. */
export function reportStockProducts(actor:AuthorizedIdentity,tx:Tx,action:string){
 if(!['reports.product_inventory.view','reports.branch_stock.view','reports.warehouse_stock.view','reports.stock_transfer.view'].includes(action))throw denied();requireActions(actor,action);
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id').join('products_unit as u','u.id','f.base_unit_id').where('f.kind','GOODS').select('s.id as sku_id','f.id as family_id','s.item_code','f.name as product_name','u.name as unit_label');
}

/** Names/item codes for already report-scoped SKU references, no pricing/stock or standalone catalog grant. */
export function reportSkuChoiceNames(tx:Tx,a:AuthorizedIdentity,action:string,ids:ReturnType<Tx['queryBuilder']>){
 if(!['reports.sales.view','reports.customer_sales.view','reports.purchase.view','reports.supplier_purchase.view','reports.sales_return.view','reports.purchase_return.view','reports.product_inventory.view','reports.branch_stock.view','reports.warehouse_stock.view','reports.stock_transfer.view','reports.gst.view','reports.non_gst.view','reports.estimate.view','reports.complaints.view'].includes(action))throw denied();
 requireActions(a,action);
 return tx('products_sku as s').join('products_family as f','f.id','s.family_id').whereIn('s.id',ids).select('s.id',tx.raw("concat_ws(' · ',f.name,s.item_code) AS label"));
}
