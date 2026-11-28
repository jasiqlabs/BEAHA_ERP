import type {DiscountRuleView,DiscountCouponView,DiscountOption,DiscountRuleCreateInput,DiscountRuleEditInput,DiscountCouponCreateInput,DiscountCouponEditInput,OperationResult,DiscountUsagePage,DiscountUsageView,DiscountUsageSummary} from '@beaha/contracts';
import {record,string,boolean,array,bad,page,params,segment,read,write} from '../identity/admin-api.ts';
export const D={ruleView:'discounts.rules.view',ruleManage:'discounts.rules.manage',couponView:'discounts.coupons.view',couponManage:'discounts.coupons.manage',usageView:'discounts.coupons.usage_view'} as const;
const max=9223372036854775807n;
export function reference(v:unknown){const s=string(v);if(!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(s))return bad();return s;}
function positive(v:unknown,limit=max){const s=string(v);if(!/^[1-9][0-9]{0,18}$/.test(s)||BigInt(s)>limit)return bad();return s;}
function instant(v:unknown){const s=string(v),d=new Date(s);if(!Number.isFinite(+d)||d.toISOString()!==s)return bad();return s;}
function dates(x:Record<string,unknown>){const validFrom=instant(x.validFrom),validTo=x.validTo===null?null:instant(x.validTo);if(validTo&&validTo<=validFrom)return bad();return {validFrom,validTo};}
function unique<T>(v:T[],id:(x:T)=>string,limit:number){if(v.length>limit||new Set(v.map(id)).size!==v.length)return bad();return v;}
function option(v:unknown):DiscountOption{const x=record(v);return {id:reference(x.id),name:string(x.name)};}
function options(v:unknown){return unique(array(v,option),x=>x.id,500);}
function actions(v:unknown,view:string,manage:string){const a=array(v,string);if(!a.includes(view))return bad();return a.filter(x=>x===view||x===manage||x===D.usageView);}
export function ruleView(v:unknown):DiscountRuleView{const x=record(v);if(x.application!=='ITEM'&&x.application!=='BILL'||x.valueKind!=='FIXED_MINOR'&&x.valueKind!=='PERCENT_BPS')return bad();
 const allSkus=boolean(x.allSkus),allRoles=boolean(x.allRoles),eligibleSkuLabels=options(x.eligibleSkuLabels),eligibleRoleLabels=options(x.eligibleRoleLabels);
 if(allSkus!==!eligibleSkuLabels.length||allRoles!==!eligibleRoleLabels.length)return bad();
 return {id:reference(x.id),name:string(x.name),application:x.application,valueKind:x.valueKind,value:positive(x.value,x.valueKind==='PERCENT_BPS'?10000n:max),...dates(x),allSkus,allRoles,active:boolean(x.active),revision:positive(x.revision),eligibleSkuLabels,eligibleRoleLabels,allowedActions:actions(x.allowedActions,D.ruleView,D.ruleManage)};
}
export function couponView(v:unknown):DiscountCouponView{const x=record(v),code=string(x.code);if(!/^[A-Z0-9_-]{1,80}$/.test(code))return bad();const allowedActions=actions(x.allowedActions,D.couponView,D.couponManage);let committedUseSummary:DiscountUsageSummary|undefined;if(Object.hasOwn(x,'committedUseSummary')){if(!allowedActions.includes(D.couponManage)||!allowedActions.includes(D.usageView))return bad();const y=record(x.committedUseSummary),usageLimit=y.usageLimit===null?null:positive(y.usageLimit);if(usageLimit!==x.usageLimit)return bad();committedUseSummary={usageLimit,...usageCount(y.count,y.countCapped)};}return {id:reference(x.id),code,ruleId:reference(x.ruleId),ruleName:string(x.ruleName),active:boolean(x.active),...dates(x),usageLimit:x.usageLimit===null?null:positive(x.usageLimit),version:positive(x.version),allowedActions,...(committedUseSummary?{committedUseSummary}:{})};}
function bounded<T>(v:unknown,parse:(x:unknown)=>T,key:(x:T)=>string){const p=page(v,parse);unique(p.items,key,25);if(p.nextCursor!==null&&!/^[A-Za-z0-9_-]{1,4096}$/.test(p.nextCursor))return bad();return p;}
function receipt(v:unknown,target?:string):OperationResult{const x=record(v),resultRef=reference(x.resultRef);if(x.state!=='CONFIRMED'||target&&target!==resultRef)return bad();return {state:'CONFIRMED',resultRef,resultVersion:positive(x.resultVersion)};}
function exactReportFields(x:Record<string,unknown>,fields:readonly string[]){if(Object.keys(x).length!==fields.length||fields.some(k=>!Object.hasOwn(x,k)))return bad();}
function usageCount(v:unknown,capped:unknown){const count=string(v),countCapped=boolean(capped);if(!/^(0|[1-9][0-9]{0,4})$/.test(count)||Number(count)>10000||countCapped&&count!=='10000')return bad();return {count,countCapped};}
export function usagePage(v:unknown,global:boolean):DiscountUsagePage{
 const x=record(v);exactReportFields(x,['code','scopeCount','scopeCountCapped','globalSummary','items','nextCursor']);const p=page(v,raw=>{const r=record(raw);exactReportFields(r,['branchName','discountMinor','at','ruleRevision']);return {branchName:string(r.branchName),discountMinor:positive(r.discountMinor),at:instant(r.at),ruleRevision:positive(r.ruleRevision)} satisfies DiscountUsageView;});
 if(p.items.length>25||p.nextCursor!==null&&!/^[A-Za-z0-9_-]{1,4096}$/.test(p.nextCursor))return bad();
 const scope=usageCount(x.scopeCount,x.scopeCountCapped);if(Number(scope.count)<p.items.length||p.items.length===0&&p.nextCursor!==null)return bad();let globalSummary:DiscountUsageSummary|null=null;
 if(x.globalSummary!==null){if(!global)return bad();const s=record(x.globalSummary);exactReportFields(s,['usageLimit','count','countCapped']);globalSummary={usageLimit:s.usageLimit===null?null:positive(s.usageLimit),...usageCount(s.count,s.countCapped)};}else if(global)return bad();
 const code=x.code===null?null:string(x.code);if(code!==null&&!/^[A-Z0-9_-]{1,80}$/.test(code))return bad();
 return {...p,code,scopeCount:scope.count,scopeCountCapped:scope.countCapped,globalSummary};
}
export const discountApi={
 async rules(filters:{search?:string;application?:string;active?:string},cursor:string|null){return bounded(await read('/discounts'+params({...filters,cursor,limit:25})),ruleView,x=>x.id);},
 async coupons(filters:{search?:string;active?:string},cursor:string|null){return bounded(await read('/coupons'+params({...filters,cursor,limit:25})),couponView,x=>x.id);},
 async rule(id:string){const x=ruleView(await read('/discounts/'+segment(id)));return x.id===id?x:bad();},
 async coupon(id:string){const x=couponView(await read('/coupons/'+segment(id)));return x.id===id?x:bad();},
 async choices(kind:'sku'|'role'|'rule'|'branch',search:string,cursor:string|null){const route=kind==='rule'?'/coupons/rule-options':kind==='branch'?'/coupons/usage-branches':'/discounts/'+kind+'-options';return bounded(await read(route+params({search,cursor,limit:25})),option,x=>x.id);},
 async usage(id:string,filters:{branchIds?:string;from?:string;to?:string;global?:boolean},cursor:string|null){return usagePage(await read('/coupons/'+segment(id)+'/usage'+params({...filters,cursor,limit:25})),filters.global===true);},
 async saveRule(id:string|null,body:DiscountRuleCreateInput|DiscountRuleEditInput,csrf:string){return receipt(await write(id?'/discounts/'+segment(id):'/discounts',id?'PATCH':'POST',body,csrf),id??undefined);},
 async saveCoupon(id:string|null,body:DiscountCouponCreateInput|DiscountCouponEditInput,csrf:string){return receipt(await write(id?'/coupons/'+segment(id):'/coupons',id?'PATCH':'POST',body,csrf),id??undefined);},
 async operation(key:string,action:string,target?:string){if(action!==D.ruleManage&&action!==D.couponManage)return bad();return receipt(await read('/discounts/operations/'+segment(key)+params({action})),target);}
};
export function decimalMinor(value:string,limit=max):string|null{if(!/^(?:0|[1-9][0-9]{0,16})(?:\.[0-9]{1,2})?$/.test(value))return null;const [w,f='']=value.split('.'),n=BigInt(w)*100n+BigInt(f.padEnd(2,'0'));return n>0n&&n<=limit?n.toString():null;}
export function decimalText(value:string){const n=BigInt(value);return (n/100n).toString()+'.'+(n%100n).toString().padStart(2,'0');}
export function ruleAmount(v:Pick<DiscountRuleView,'application'|'valueKind'|'value'>){return v.valueKind==='PERCENT_BPS'?decimalText(v.value)+'%':'₹'+decimalText(v.value)+(v.application==='ITEM'?' per base unit':' per bill');}
const offset=19800000;
export function businessInput(iso:string){return new Date(Date.parse(iso)+offset).toISOString().slice(0,23).replace(/\.000$/,'').replace(/:00$/,'');}
export function businessInstant(input:string):string|null{
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?$/.test(input))return null;
 const normalized=input.length===16?input+':00.000':input.length===19?input+'.000':input.padEnd(23,'0');
 const t=new Date(normalized+'+05:30');
 if(!Number.isFinite(+t)||new Date(+t+offset).toISOString().slice(0,23)!==normalized)return null;return t.toISOString();
}
export function endOfDay(date:string):string|null{if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return null;const t=businessInstant(date+'T00:00');return t?new Date(Date.parse(t)+86400000).toISOString():null;}
export function localEnd(iso:string|null){if(!iso)return {day:'',exact:''};const local=new Date(Date.parse(iso)+offset).toISOString();return local.slice(11)==='00:00:00.000Z'?{day:new Date(Date.parse(local)-86400000).toISOString().slice(0,10),exact:''}:{day:'',exact:businessInput(iso)};}
export function dateLabel(iso:string){return new Date(iso).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'});}
