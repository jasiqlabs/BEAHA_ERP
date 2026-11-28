/** Discount owner public transaction contract. No HTTP route or sales dependency. */
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {id} from '../identity/public.ts';
import {resolveScope} from '../locations/public.ts';
import {prepareDiscountPriceLines} from '../products/public.ts';
import {APPLY,normalizeCoupon} from './discount-input.ts';
import {evaluateDiscountQuote} from './discount-quote.ts';
import type {QuoteInput,QuoteRule,QuoteCoupon,QuoteResult} from './discount-quote.ts';
import {cappedUses} from './discount-usage-count.ts';
export type {QuoteResult,QuoteAmounts} from './discount-quote.ts';
export type DiscountSelection={lines:readonly {lineKey:string;skuId:string;unitId:string;qty:string;selectedItemRuleRef?:string}[];selectedBillRuleRef?:string;couponCode?:string;expectedFingerprint?:string};
type RuleRoot={id:string;active:boolean;current_revision:string};
type Revision={rule_id:string;revision:string;application:'ITEM'|'BILL';value_kind:'FIXED_MINOR'|'PERCENT_BPS';value:string;valid_from:Date;valid_to:Date|null;all_skus:boolean;all_roles:boolean};
type Coupon={id:string;rule_id:string;code_key:string;active:boolean;version:string;valid_from:Date;valid_to:Date|null;usage_limit:string|null};
const deniedQuote=():QuoteResult=>({status:'DENIED',message:'You are not authorized to apply discounts at this location.'});
const changed=():QuoteResult=>({status:'STALE',message:'The selected discount or price has changed. Review it again.'});
/** Caller must hold the actual current identity authorization guard in the same UoW.
 * For completion take exclusive coupon row lock after product and sorted rule locks.
 * No usage mutation, even when invoked for completion re-evaluation. */
export async function quoteDiscount(actor:AuthorizedIdentity,branchValue:string,selection:DiscountSelection,tx:Tx,completion=false):Promise<QuoteResult>{
 if(!actor.actions.includes(APPLY)||!actor.actions.includes('products.pricing.view')||!actor.user.active||!actor.role.active||actor.user.role_id!==actor.role.id)return deniedQuote();
 try{
 const branchId=id(branchValue,'branchId'),scope=await resolveScope(actor,APPLY,branchId,completion?'ACTIVE_WRITE':'CURRENT_READ',tx);
 if(scope.type!=='BRANCH')return deniedQuote();
 if(!Array.isArray(selection.lines)||!selection.lines.length||selection.lines.length>100)return changed();
 const lines=selection.lines.map(l=>({lineKey:l.lineKey,skuId:id(l.skuId,'skuId'),unitId:id(l.unitId,'unitId'),qty:l.qty,selectedItemRuleRef:l.selectedItemRuleRef===undefined?undefined:id(l.selectedItemRuleRef,'discountRule')}));
 const bill=selection.selectedBillRuleRef===undefined?undefined:id(selection.selectedBillRuleRef,'billRule');
 const code=selection.couponCode===undefined?undefined:normalizeCoupon(selection.couponCode);
 // Product owner resolves exact quantity, rate, minimum and eligibility; caller never supplies these money facts.
 const priced=await prepareDiscountPriceLines(actor,branchId,lines,tx);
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
 }catch(e){if(e instanceof ApiFault){if(e.status===403||e.status===404)return deniedQuote();if(e.status===422)return changed();}throw e;}
}
