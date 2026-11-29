/** Discount owner public transaction contract. No HTTP route or sales dependency. */
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {createHash,randomUUID} from 'node:crypto';
import {ApiFault} from '../../platform/http-fault.ts';
import {id,requireActions,denied,invalid,prefixPattern} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {prepareDiscountPriceLines,prepareSalePriceLines,prepareEstimatePriceLines,saleDiscountEligibleSkuRefs,estimateDiscountEligibleSkuRefs} from '../products/public.ts';
import {APPLY,normalizeCoupon,positive} from './discount-input.ts';
import {evaluateDiscountQuote} from './discount-quote.ts';
import type {QuoteInput,QuoteRule,QuoteCoupon,QuoteResult} from './discount-quote.ts';
import {cappedUses} from './discount-usage-count.ts';
export type {QuoteResult,QuoteAmounts} from './discount-quote.ts';
export type DiscountSelection={lines:readonly {lineKey:string;skuId:string;unitId:string;qty:string;selectedItemRuleRef?:string;requestedUnitPriceMinor?:string}[];selectedBillRuleRef?:string;couponCode?:string;expectedFingerprint?:string};
type RuleRoot={id:string;active:boolean;current_revision:string};
type Revision={rule_id:string;revision:string;application:'ITEM'|'BILL';value_kind:'FIXED_MINOR'|'PERCENT_BPS';value:string;valid_from:Date;valid_to:Date|null;all_skus:boolean;all_roles:boolean};
type Coupon={id:string;rule_id:string;code_key:string;active:boolean;version:string;valid_from:Date;valid_to:Date|null;usage_limit:string|null};
const deniedQuote=():Exclude<QuoteResult,{status:'OK'}>=>({status:'DENIED',message:'You are not authorized to apply discounts at this location.'});
const changed=():QuoteResult=>({status:'STALE',message:'The selected discount or price has changed. Review it again.'});
/** Caller must hold the actual current identity authorization guard in the same UoW.
 * For completion take exclusive coupon row lock after product and sorted rule locks.
 * No usage mutation, even when invoked for completion re-evaluation. */
export function quoteDiscount(actor:AuthorizedIdentity,branchValue:string,selection:DiscountSelection,tx:Tx,completion=false):Promise<QuoteResult>{
 return quoteDiscountFor(actor,branchValue,selection,tx,completion,'DISCOUNT');
}
/** BE13 preview: ordinary no-discount quote does not require discount authority.
 * Explicit rules/coupon require both the POS and discount owner grants. */
export function quoteSaleDiscount(actor:AuthorizedIdentity,branchValue:string,selection:DiscountSelection,tx:Tx,completion=false):Promise<QuoteResult>{
 if(completion&&!actor.actions.includes('sales.pos.complete'))return Promise.resolve(deniedQuote());
 return quoteDiscountFor(actor,branchValue,selection,tx,completion,'SALE');
}
/** Purpose-limited estimate quote; no checkout coupon or usage authority. */
export function quoteEstimateDiscount(actor:AuthorizedIdentity,action:'estimates.create'|'estimates.edit',branchValue:string,selection:DiscountSelection,tx:Tx):Promise<QuoteResult>{
 if(action!=='estimates.create'&&action!=='estimates.edit'||selection.couponCode!==undefined)return Promise.resolve(deniedQuote());
 return quoteDiscountFor(actor,branchValue,selection,tx,false,'ESTIMATE',action);
}
async function quoteDiscountFor(actor:AuthorizedIdentity,branchValue:string,selection:DiscountSelection,tx:Tx,completion:boolean,purpose:'DISCOUNT'|'SALE'|'ESTIMATE',estimateAction?:'estimates.create'|'estimates.edit'):Promise<QuoteResult>{
 const sale=purpose==='SALE',estimate=purpose==='ESTIMATE';
 if(!actor.actions.includes('products.pricing.view')||!actor.user.active||!actor.role.active||actor.user.role_id!==actor.role.id)return deniedQuote();
 if(!Array.isArray(selection.lines)||!selection.lines.length||selection.lines.length>100)return changed();
 const applying=selection.selectedBillRuleRef!==undefined||selection.couponCode!==undefined||selection.lines.some(l=>l.selectedItemRuleRef!==undefined);
 if(sale){if(!actor.actions.includes('sales.pos.view')||!actor.actions.includes('sales.pos.quote')||applying&&(!actor.actions.includes(APPLY)||!actor.actions.includes('sales.pos.discount_apply')))return deniedQuote();}
 else if(estimate){if(!estimateAction||!actor.actions.includes(estimateAction)||selection.couponCode!==undefined||applying&&!actor.actions.includes(APPLY))return deniedQuote();}
 else if(!actor.actions.includes(APPLY)||selection.lines.some(l=>l.requestedUnitPriceMinor!==undefined))return deniedQuote();
 try{
 const branchId=id(branchValue,'branchId'),scope=await resolveScope(actor,sale?'sales.pos.quote':estimate?estimateAction!:APPLY,branchId,completion?'ACTIVE_WRITE':'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')return deniedQuote();
 if(!Array.isArray(selection.lines)||!selection.lines.length||selection.lines.length>100)return changed();
 const lines=selection.lines.map(l=>({lineKey:l.lineKey,skuId:id(l.skuId,'skuId'),unitId:id(l.unitId,'unitId'),qty:l.qty,requestedUnitPriceMinor:l.requestedUnitPriceMinor,selectedItemRuleRef:l.selectedItemRuleRef===undefined?undefined:id(l.selectedItemRuleRef,'discountRule')}));
 const bill=selection.selectedBillRuleRef===undefined?undefined:id(selection.selectedBillRuleRef,'billRule');
 const code=selection.couponCode===undefined?undefined:normalizeCoupon(selection.couponCode);
 // Product owner resolves exact quantity, rate, minimum and eligibility; caller never supplies these money facts.
 const priced=sale?await prepareSalePriceLines(actor,branchId,lines,tx):estimate?await prepareEstimatePriceLines(actor,estimateAction!,branchId,lines,tx):await prepareDiscountPriceLines(actor,branchId,lines,tx);
 if(!priced)return changed();
 const hint=code?await tx<Coupon>('discounts_coupon').where({code_key:code}).first('id','rule_id'):undefined;
 if(code&&!hint)return {status:'INELIGIBLE',message:'This coupon is unavailable. Check the code.'};
 const refs=[...new Set([...lines.flatMap(l=>l.selectedItemRuleRef?[l.selectedItemRuleRef]:[]),...(bill?[bill]:[]),...(hint?[hint.rule_id]:[])])].sort();
 const roots=refs.length?await tx<RuleRoot>('discounts_rule').whereIn('id',refs).orderBy('id').forShare():[];
 if(roots.length!==refs.length)return changed();
 const pairs=roots.map(r=>[r.id,r.current_revision]);
 const revisions=pairs.length?await tx<Revision>('discounts_rule_revision').whereIn(['rule_id','revision'],pairs):[];
 const skus=pairs.length?await tx('discounts_rule_sku').whereIn(['rule_id','revision'],pairs).select('rule_id','sku_id') as {rule_id:string;sku_id:string}[]:[];
 const roles=pairs.length?await tx('discounts_rule_role').whereIn(['rule_id','revision'],pairs).select('rule_id','role_id') as {rule_id:string;role_id:string}[]:[];
 const rm=new Map(revisions.map(r=>[r.rule_id,r])),rules:QuoteRule[]=[];
 for(const r of roots){const v=rm.get(r.id);if(!v)return changed();rules.push({id:r.id,revision:String(v.revision),active:r.active,application:v.application,valueKind:v.value_kind,value:String(v.value),validFrom:v.valid_from.toISOString(),validTo:v.valid_to?.toISOString()??null,allSkus:v.all_skus,skuIds:skus.filter(s=>s.rule_id===r.id).map(s=>s.sku_id),allRoles:v.all_roles,roleIds:roles.filter(s=>s.rule_id===r.id).map(s=>s.role_id)});}
 let coupon:QuoteCoupon|undefined;
 if(hint){const q=tx<Coupon>('discounts_coupon').where({id:hint.id});const c=await (completion?q.forUpdate():q.forShare()).first();if(!c||c.rule_id!==hint.rule_id||c.code_key!==code)return changed();
 const cap=c.usage_limit===null?null:String(c.usage_limit);coupon={id:c.id,ruleId:c.rule_id,version:String(c.version),active:c.active,validFrom:c.valid_from.toISOString(),validTo:c.valid_to?.toISOString()??null,usageLimit:cap,committedUses:await cappedUses(tx,c.id,cap)};}
 const now=await tx.raw('SELECT clock_timestamp() AS now'),at=new Date(now.rows[0].now).toISOString();
 const input:QuoteInput={actorId:actor.user.id,roleId:actor.role.id,branchId,authorized:true,at,lines:priced.map((p,i)=>({...p,lineKey:lines[i]!.lineKey,selectedItemRuleRef:lines[i]!.selectedItemRuleRef})),rules,selectedBillRuleRef:bill,coupon,expectedFingerprint:selection.expectedFingerprint};
 return evaluateDiscountQuote(input);
 }catch(e){if(e instanceof ApiFault){if(e.status===403||e.status===404)return deniedQuote();if(e.safe.code==='BELOW_MINIMUM')return {status:'BELOW_MINIMUM',message:e.safe.message};if(e.status===422)return changed();}throw e;}
}

type ConsumeInput={saleRef:string;requestKey:string;couponRef:string;ruleRevision:string;discountMinor:string;selection:DiscountSelection&{couponCode:string;expectedFingerprint:string}};
type UseRow={id:string;actor_id:string;request_key:string;source_sale_ref:string;branch_id:string;coupon_id:string;rule_revision:string;discount_minor:string;quote_fingerprint:string;request_digest:string};
function useConflict():never{throw new ApiFault(409,{code:'COUPON_USE_CONFLICT',message:'This sale or request already has a different coupon use. Review the original outcome.'});}
function consumeRejected(q:Exclude<QuoteResult,{status:'OK'}>):never{throw new ApiFault(q.status==='DENIED'?403:409,{code:'DISCOUNT_'+q.status,message:q.message});}
function useResult(row:UseRow){return {useRef:row.id,couponRef:row.coupon_id,ruleRevision:String(row.rule_revision),discountMinor:String(row.discount_minor),quoteFingerprint:row.quote_fingerprint};}
/** BE13 receiving contract: invoke only within its authorized sale transaction and
 * abort that transaction on any rejection. No route, reservation or separate commit.
 * Current price, quantity, role, eligibility, cap and fingerprint are all re-evaluated. */
export async function consumeCoupon(actor:AuthorizedIdentity,branchValue:string,input:ConsumeInput,tx:Tx){
 return consumeCouponFor(actor,branchValue,input,tx,false);
}
/** BE13 POS completion: preserve the exact authorized override in the locked
 * quote and in the idempotency digest. Call before wallet/stock/series locks. */
export async function consumeSaleCoupon(actor:AuthorizedIdentity,branchValue:string,input:ConsumeInput,tx:Tx){
 return consumeCouponFor(actor,branchValue,input,tx,true);
}
async function consumeCouponFor(actor:AuthorizedIdentity,branchValue:string,input:ConsumeInput,tx:Tx,sale:boolean){
 if(!actor.actions.includes(APPLY)||!actor.actions.includes('products.pricing.view')||!actor.user.active||!actor.role.active||actor.user.role_id!==actor.role.id)consumeRejected(deniedQuote());
 if(sale){
  requireActions(actor,'sales.pos.view','sales.pos.quote','sales.pos.complete','sales.pos.discount_apply');
 }
 const branchId=id(branchValue,'branchId'),scope=await resolveScope(actor,APPLY,branchId,'ACTIVE_WRITE',tx);
 if(sale&&(await resolveScope(actor,'sales.pos.complete',branchId,'ACTIVE_WRITE',tx)).type!=='BRANCH')consumeRejected(deniedQuote());
 if(scope.type!=='BRANCH')consumeRejected(deniedQuote());
 const saleRef=id(input.saleRef,'saleRef'),key=id(input.requestKey,'requestKey'),couponRef=id(input.couponRef,'couponRef'),revision=positive(input.ruleRevision,'ruleRevision'),amount=positive(input.discountMinor,'discountMinor');
 const selection=input.selection,fp=selection.expectedFingerprint;
 if(typeof fp!=='string'||!/^[0-9a-f]{64}$/.test(fp)||!Array.isArray(selection.lines)||selection.lines.length<1||selection.lines.length>100)throw new ApiFault(422,{code:'DISCOUNT_SELECTION_INVALID',message:'Review the current coupon quote before completing the sale.'});
 if(sale&&selection.lines.some(l=>l.requestedUnitPriceMinor!==undefined))requireActions(actor,'sales.pos.price_override');
 // The legacy consumer cannot re-evaluate a POS override; do not silently strip it.
 if(!sale&&selection.lines.some(l=>l.requestedUnitPriceMinor!==undefined))throw new ApiFault(422,{code:'DISCOUNT_SELECTION_INVALID',message:'Review the current coupon quote before completing the sale.'});
 const canonical:DiscountSelection&{couponCode:string;expectedFingerprint:string}={lines:selection.lines.map(l=>({lineKey:l.lineKey,skuId:id(l.skuId,'skuId'),unitId:id(l.unitId,'unitId'),qty:l.qty,...(l.selectedItemRuleRef===undefined?{}:{selectedItemRuleRef:id(l.selectedItemRuleRef,'discountRule')}),...(sale&&l.requestedUnitPriceMinor!==undefined?{requestedUnitPriceMinor:positive(l.requestedUnitPriceMinor,'requestedUnitPriceMinor')}:{})})),...(selection.selectedBillRuleRef===undefined?{}:{selectedBillRuleRef:id(selection.selectedBillRuleRef,'billRule')}),couponCode:normalizeCoupon(selection.couponCode),expectedFingerprint:fp};
 const digest=createHash('sha256').update(JSON.stringify([actor.user.id,branchId,saleRef,couponRef,revision,amount,canonical])).digest('hex');
 async function prior(){return tx<UseRow>('discounts_coupon_use').where({actor_id:actor.user.id,request_key:key}).first();}
 function replay(row:UseRow){if(row.branch_id!==branchId||row.source_sale_ref!==saleRef||row.request_digest!==digest)useConflict();return useResult(row);}
 const first=await prior();if(first)return replay(first);
 // Acquires the exclusive coupon lock. A same-key caller may have committed while waiting.
 const quote=await (sale?quoteSaleDiscount(actor,branchId,canonical,tx,true):quoteDiscount(actor,branchId,canonical,tx,true));
 const again=await prior();if(again)return replay(again);
 if(quote.status!=='OK')consumeRejected(quote);
 if(quote.couponRef!==couponRef||quote.couponRuleRevision!==revision||quote.couponDiscountMinor!==amount||quote.revisionFingerprint!==fp)throw new ApiFault(409,{code:'DISCOUNT_STALE',message:'The coupon quote has changed. Review the current discount before completing the sale.'});
 const c=await tx<Coupon>('discounts_coupon').where({id:couponRef}).first('id','rule_id','version');if(!c)useConflict();
 try{
 const rows=await tx('discounts_coupon_use').insert({id:randomUUID(),actor_id:actor.user.id,request_key:key,source_sale_ref:saleRef,branch_id:branchId,coupon_id:couponRef,coupon_version:c.version,rule_id:c.rule_id,rule_revision:revision,quote_fingerprint:fp,request_digest:digest,discount_minor:amount}).onConflict().ignore().returning('*') as UseRow[];
 if(rows.length!==1)useConflict();return useResult(rows[0]!);
 }catch(e){if(e&&typeof e==='object'&&'constraint'in e){if(e.constraint==='discounts_use_limit_guard')throw new ApiFault(409,{code:'DISCOUNT_LIMIT',message:'This coupon has reached its use limit.'});if(e.constraint==='discounts_use_current_guard')throw new ApiFault(409,{code:'DISCOUNT_STALE',message:'The coupon is no longer applicable. Review the current discount.'});}throw e;}
}

/** Discovery is advisory; the authoritative quote must recheck applicability and money. */
export async function saleDiscountOptions(actor:AuthorizedIdentity,branchId:string,skuIds:readonly string[],application:'ITEM'|'BILL',search:string,limit:number,anchor:[string,string]|undefined,tx:Tx){
 requireActions(actor,'sales.pos.view','sales.pos.quote','products.pricing.view','sales.pos.discount_apply',APPLY);
 const scope=await resolveScope(actor,'sales.pos.quote',id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 validateDiscovery(application,limit,skuIds);
 const eligible=await saleDiscountEligibleSkuRefs(tx,actor,branchId,skuIds);
 return discoverDiscounts(actor,eligible,application,search,limit,anchor,tx);
}
/** Estimate-only advisory discovery. Coupon and checkout grants are not inferred. */
export async function estimateDiscountOptions(actor:AuthorizedIdentity,action:'estimates.create'|'estimates.edit',branchId:string,skuIds:readonly string[],application:'ITEM'|'BILL',search:string,limit:number,anchor:[string,string]|undefined,tx:Tx){
 if(action!=='estimates.create'&&action!=='estimates.edit')throw denied();
 requireActions(actor,'estimates.view',action,'customers.lookup','products.pricing.view',APPLY);
 const scope=await resolveScope(actor,action,id(branchId,'branchId'),'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')throw denied();
 validateDiscovery(application,limit,skuIds);
 const eligible=await estimateDiscountEligibleSkuRefs(tx,actor,action,branchId,skuIds);
 return discoverDiscounts(actor,eligible,application,search,limit,anchor,tx);
}
function validateDiscovery(application:'ITEM'|'BILL',limit:number,skuIds:readonly string[]){
 if((application!=='ITEM'&&application!=='BILL')||!Number.isInteger(limit)||limit<1||limit>50||!skuIds.length||skuIds.length>100||(application==='ITEM'&&skuIds.length!==1))throw invalid('skuIds','Review the selected cart products.');
}
async function discoverDiscounts(actor:AuthorizedIdentity,eligible:readonly string[],application:'ITEM'|'BILL',search:string,limit:number,anchor:[string,string]|undefined,tx:Tx){
 if(!eligible.length)return {items:[],nextAnchor:null};
 const q=tx('discounts_rule as r').join('discounts_rule_revision as v',function(){this.on('v.rule_id','=','r.id').andOn('v.revision','=','r.current_revision');})
  .where({'r.active':true,'v.application':application})
  .whereRaw('v.valid_from <= statement_timestamp() AND (v.valid_to IS NULL OR v.valid_to > statement_timestamp())')
  .whereRaw('(v.all_roles OR EXISTS (SELECT 1 FROM discounts_rule_role rr WHERE rr.rule_id=r.id AND rr.revision=v.revision AND rr.role_id=?::uuid))',[actor.role.id])
  .whereRaw('(v.all_skus OR EXISTS (SELECT 1 FROM discounts_rule_sku rs WHERE rs.rule_id=r.id AND rs.revision=v.revision AND rs.sku_id=ANY(?::uuid[])))',[eligible as any]);
 if(search)q.whereRaw("lower(r.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
 if(anchor)q.whereRaw('(lower(r.name),r.id) > (?,?::uuid)',anchor);
 const rows=await q.select('r.id','r.name',tx.raw('lower(r.name) as name_key')).orderByRaw('lower(r.name),r.id').limit(limit+1) as {id:string;name:string;name_key:string}[];
 const page=rows.slice(0,limit),last=page.at(-1);
 return {items:page.map(({id,name})=>({id,name})),nextAnchor:rows.length>limit&&last?[last.name_key,last.id] as [string,string]:null};
}
