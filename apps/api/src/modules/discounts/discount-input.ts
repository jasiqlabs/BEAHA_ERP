import {id,invalid} from '../identity/public.ts';
export const RULE_VIEW='discounts.rules.view',RULE_MANAGE='discounts.rules.manage',COUPON_VIEW='discounts.coupons.view',COUPON_MANAGE='discounts.coupons.manage',USAGE_VIEW='discounts.coupons.usage_view',APPLY='discounts.apply';
export const MAX_BIGINT=9223372036854775807n;
export function fields(value:unknown,required:string[],optional:string[]=[]):Record<string,unknown>{
 if(!value||typeof value!=='object'||Array.isArray(value))throw invalid('body','Review the entered information.');
 const v=value as Record<string,unknown>;if(required.some(k=>!Object.hasOwn(v,k))||Object.keys(v).some(k=>!required.includes(k)&&!optional.includes(k)))throw invalid('body','Review the entered information.');return v;
}
function bool(v:unknown,f:string){if(typeof v!=='boolean')throw invalid(f,'Choose an option.');return v;}
function label(v:unknown,f:string,max:number){if(typeof v!=='string'||!v.trim()||v.trim().length>max||/[\u0000-\u001f\u007f]/.test(v))throw invalid(f,'Enter a valid '+f+'.');return v.trim();}
export function positive(v:unknown,f:string,max=MAX_BIGINT){if(typeof v!=='string'||!/^[1-9][0-9]{0,18}$/.test(v)||BigInt(v)>max)throw invalid(f,'Enter a positive valid amount.');return v;}
function instant(v:unknown,f:string){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(v))throw invalid(f,'Choose a valid date and time.');const d=new Date(v);if(!Number.isFinite(+d)||d.toISOString().replace('.000Z','Z')!==v.replace('.000Z','Z'))throw invalid(f,'Choose a valid date and time.');return d.toISOString();}
function validity(x:Record<string,unknown>){const validFrom=instant(x.validFrom,'validFrom'),validTo=x.validTo==null?null:instant(x.validTo,'validTo');if(validTo&&validTo<=validFrom)throw invalid('validTo','End must be after the start.');return {validFrom,validTo};}
function refs(v:unknown,f:string,all:boolean){if(!Array.isArray(v)||v.length>500)throw invalid(f,'Choose up to 500 eligible entries.');const ids=v.map(x=>id(x,f)).sort();if(new Set(ids).size!==ids.length||all!==!ids.length)throw invalid(f,'Choose all or select specific eligible entries.');return ids;}
export function normalizeCoupon(v:unknown){const code=label(v,'code',80).toUpperCase();if(code.length>80||!/^[A-Z0-9_-]+$/.test(code))throw invalid('code','Use letters, numbers, hyphens or underscores.');return code;}
export function ruleInput(v:unknown,edit:boolean){const x=fields(v,['name','application','valueKind','value','validFrom','allSkus','skuIds','allRoles','roleIds','active','requestKey',...(edit?['expectedVersion']:[])],['validTo']);
 if(x.application!=='ITEM'&&x.application!=='BILL')throw invalid('application','Choose item or bill discount.');
 if(x.valueKind!=='FIXED_MINOR'&&x.valueKind!=='PERCENT_BPS')throw invalid('valueKind','Choose fixed amount or percentage.');
 const allSkus=bool(x.allSkus,'allSkus'),allRoles=bool(x.allRoles,'allRoles');
 return {name:label(x.name,'name',120),application:x.application,valueKind:x.valueKind,value:positive(x.value,'value',x.valueKind==='PERCENT_BPS'?10000n:MAX_BIGINT),...validity(x),allSkus,skuIds:refs(x.skuIds,'skuIds',allSkus),allRoles,roleIds:refs(x.roleIds,'roleIds',allRoles),active:bool(x.active,'active'),requestKey:id(x.requestKey,'requestKey'),expectedVersion:edit?positive(x.expectedVersion,'expectedVersion'):null};
}
export function couponInput(v:unknown,edit:boolean){const x=fields(v,['code','ruleId','active','validFrom','requestKey',...(edit?['expectedVersion']:[])],['validTo','usageLimit']);return {code:normalizeCoupon(x.code),ruleId:id(x.ruleId,'ruleId'),active:bool(x.active,'active'),...validity(x),usageLimit:x.usageLimit==null?null:positive(x.usageLimit,'usageLimit'),requestKey:id(x.requestKey,'requestKey'),expectedVersion:edit?positive(x.expectedVersion,'expectedVersion'):null};}
