import {noteWorkspaceChange} from '../../platform/workspace-changes.ts';
import {cappedUses} from './discount-usage-count.ts';
import {randomUUID} from 'node:crypto';
import {absent,denied,invalid,id,stale,nextVersion,requireAdminKeys,changeDigest,assertSamePayload,pageInput,searchText,prefixPattern,cursorBinding,encodeCursor,decodeCursor,discountRoleOptions,queryActive} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {discountSkuOptions} from '../products/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {RULE_VIEW,RULE_MANAGE,COUPON_VIEW,COUPON_MANAGE,USAGE_VIEW,ruleInput,couponInput,fields} from './discount-input.ts';
type Req={token:unknown;csrf?:unknown};
type Kind='rule'|'coupon';
type Opt={id:string;name:string};
type Receipt={actor_id:string;action_key:string;request_key:string;digest:Buffer;result_ref:string;result_version:string};
type Root={id:string;name:string;active:boolean;current_revision:string};
type Coupon={id:string;code:string;rule_id:string;active:boolean;valid_from:Date;valid_to:Date|null;usage_limit:string|null;version:string};
type Revision={rule_id:string;revision:string;application:'ITEM'|'BILL';value_kind:'FIXED_MINOR'|'PERCENT_BPS';value:string;valid_from:Date;valid_to:Date|null;all_skus:boolean;all_roles:boolean};
const policy=(kind:Kind)=>kind==='rule'?{view:RULE_VIEW,manage:RULE_MANAGE,table:'discounts_rule',version:'current_revision',label:'name'}:{view:COUPON_VIEW,manage:COUPON_MANAGE,table:'discounts_coupon',version:'version',label:'code'};
async function ruleViews(tx:Tx,a:AuthorizedIdentity,roots:Root[]){
 if(!roots.length)return [];
 const pairs=roots.map(r=>[r.id,r.current_revision]);
 const revs=await tx<Revision>('discounts_rule_revision').whereIn(['rule_id','revision'],pairs);
 const sku=await tx('discounts_rule_sku').whereIn(['rule_id','revision'],pairs).select('rule_id','sku_id') as {rule_id:string;sku_id:string}[];
 const roles=await tx('discounts_rule_role').whereIn(['rule_id','revision'],pairs).select('rule_id','role_id') as {rule_id:string;role_id:string}[];
 const sl=sku.length?await discountSkuOptions(tx,a).whereIn('s.id',[...new Set(sku.map(s=>s.sku_id))]) as Opt[]:[];
 const rl=roles.length?await discountRoleOptions(tx,a).whereIn('r.id',[...new Set(roles.map(s=>s.role_id))]) as Opt[]:[];
 const sm=new Map(sl.map(x=>[x.id,x.name])),rm=new Map(rl.map(x=>[x.id,x.name])),rv=new Map(revs.map(x=>[x.rule_id,x]));
 return roots.map(r=>{const v=rv.get(r.id);if(!v)throw absent();return {id:r.id,name:r.name,active:r.active,revision:String(r.current_revision),application:v.application,valueKind:v.value_kind,value:String(v.value),validFrom:v.valid_from.toISOString(),validTo:v.valid_to?.toISOString()??null,allSkus:v.all_skus,allRoles:v.all_roles,eligibleSkuLabels:sku.filter(s=>s.rule_id===r.id).map(s=>({id:s.sku_id,name:sm.get(s.sku_id)??'Retired product'})),eligibleRoleLabels:roles.filter(s=>s.rule_id===r.id).map(s=>({id:s.role_id,name:rm.get(s.role_id)??'Retired role'})),allowedActions:[RULE_VIEW,...(a.actions.includes(RULE_MANAGE)?[RULE_MANAGE]:[])]};});
}
async function couponViews(tx:Tx,a:AuthorizedIdentity,rows:Coupon[]){
 if(!rows.length)return [];
 const names=await tx<Root>('discounts_rule').whereIn('id',[...new Set(rows.map(x=>x.rule_id))]).select('id','name'),labels=new Map(names.map(x=>[x.id,x.name]));
 return rows.map(x=>({id:x.id,code:x.code,ruleId:x.rule_id,ruleName:labels.get(x.rule_id)??'Unavailable rule',active:x.active,validFrom:x.valid_from.toISOString(),validTo:x.valid_to?.toISOString()??null,usageLimit:x.usage_limit===null?null:String(x.usage_limit),version:String(x.version),allowedActions:[COUPON_VIEW,...(a.actions.includes(COUPON_MANAGE)?[COUPON_MANAGE]:[]),...(a.actions.includes(USAGE_VIEW)?[USAGE_VIEW]:[])]}));
}
async function previous(tx:Tx,a:AuthorizedIdentity,action:string,key:string){return tx<Receipt>('discounts_operation').where({actor_id:a.user.id,action_key:action,request_key:key}).first();}
function result(p:Receipt){return {state:'CONFIRMED' as const,resultRef:p.result_ref,resultVersion:String(p.result_version)};}
async function record(tx:Tx,a:AuthorizedIdentity,action:string,key:string,hash:Buffer,target:string,version:string,changes:object){
 await tx('discounts_audit').insert({id:randomUUID(),actor_id:a.user.id,action_key:action,target_id:target,version,request_key:key,safe_changes:JSON.stringify(changes)});
 await tx('discounts_operation').insert({actor_id:a.user.id,action_key:action,request_key:key,digest:hash,result_ref:target,result_version:version});
 noteWorkspaceChange(tx,null,action===RULE_MANAGE?'discountRules':'coupons');
 return {state:'CONFIRMED' as const,resultRef:target,resultVersion:version};
}
export class DiscountService{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Readonly<Record<string,string|undefined>>){}
 list(req:Req,kind:Kind,input:unknown){
  const {q,limit,cursor}=pageInput(input,kind==='rule'?['search','application','active']:['search','active']),search=searchText(q.search),p=policy(kind),key=requireAdminKeys(this.env).cursor,active=queryActive(q.active),application=q.application;
  if(application!==undefined&&application!=='ITEM'&&application!=='BILL')throw invalid('application','Choose item or bill discount.');
  return this.auth.authorize(req.token,{actions:[p.view],interactive:true},async(tx,a)=>{
   const bind=cursorBinding(key,a,'discount-'+kind,{search,limit,active:active??null,application:application??null}),anchor=decodeCursor(key,bind,cursor),b=tx(p.table);
   const name=kind==='rule'?'lower(name)':'lower(code)';
   if(search)b.whereRaw(name+" LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(active!==undefined)b.where('active',active);
   if(application!==undefined)b.whereExists(function(){this.select('r.rule_id').from('discounts_rule_revision as r').whereRaw('r.rule_id=discounts_rule.id AND r.revision=discounts_rule.current_revision').where('r.application',application);});
   if(anchor)b.whereRaw('('+name+',id) > (?,?::uuid)',anchor);
   const rows=await b.select('*',tx.raw(name+' AS sort_name')).orderByRaw(name).orderBy('id').limit(limit+1),page=rows.slice(0,limit),last=page.at(-1);
   return {items:kind==='rule'?await ruleViews(tx,a,page):await couponViews(tx,a,page),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_name,last.id]):null};
  });
 }
 detail(req:Req,kind:Kind,value:unknown){
  const target=id(value),p=policy(kind);
  return this.auth.authorize(req.token,{actions:[p.view],interactive:true},async(tx,a)=>{
   const row=await tx(p.table).where({id:target}).first();if(!row)throw absent();
   if(kind==='rule')return (await ruleViews(tx,a,[row]))[0]!;
   const coupon=(await couponViews(tx,a,[row]))[0]!;
   if(!a.actions.includes(COUPON_MANAGE)||!a.actions.includes(USAGE_VIEW))return coupon;
   const n=BigInt(await cappedUses(tx,coupon.id,'10001'));
   return {...coupon,committedUseSummary:{usageLimit:coupon.usageLimit,count:String(n>10000n?10000n:n),countCapped:n>10000n}};
  });
 }
 options(req:Req,kind:'sku'|'role'|'rule',input:unknown){
  const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:kind==='rule'?[COUPON_VIEW,COUPON_MANAGE]:[RULE_VIEW,RULE_MANAGE],interactive:true},async(tx,a)=>{
   const base=kind==='sku'?discountSkuOptions(tx,a,true):kind==='role'?discountRoleOptions(tx,a,true):tx('discounts_rule').where('active',true).select('id','name');
   const b=tx.from(base.as('o')).select('o.id','o.name',tx.raw('lower(o.name) AS sort_name'));
   if(search)b.whereRaw("lower(o.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   const bind=cursorBinding(key,a,'discount-options-'+kind,{search,limit}),anchor=decodeCursor(key,bind,cursor);
   if(anchor)b.whereRaw('(lower(o.name),o.id) > (?,?::uuid)',anchor);
   const rows=await b.orderByRaw('lower(o.name)').orderBy('o.id').limit(limit+1),page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(x=>({id:x.id,name:x.name})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_name,last.id]):null};
  });
 }
 async saveRule(req:Req,value:unknown,body:unknown){
  const target=value===null?null:id(value),x=ruleInput(body,!!target),action=RULE_MANAGE,hash=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  return this.auth.authorize(req.token,{actions:[RULE_VIEW,action],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const old=await previous(tx,a,action,x.requestKey);if(old){assertSamePayload(old.digest,hash);return result(old);}
   // The exclusive identity guard also serializes changes to roles and catalog policy.
   const skus=x.skuIds.length?await discountSkuOptions(tx,a,true).whereIn('s.id',x.skuIds):[],roles=x.roleIds.length?await discountRoleOptions(tx,a,true).whereIn('r.id',x.roleIds):[];
   if(skus.length!==x.skuIds.length)throw invalid('skuIds','Select available products.');if(roles.length!==x.roleIds.length)throw invalid('roleIds','Select available roles.');
   const ref=target??randomUUID(),row=target?await tx<Root>('discounts_rule').where({id:target}).forUpdate().first():undefined;
   if(target&&!row)throw absent();if(row&&String(row.current_revision)!==x.expectedVersion)throw stale();
   const version=row?nextVersion(String(row.current_revision)):'1';
   if(row){if(await tx('discounts_rule').where({id:ref,current_revision:row.current_revision}).update({name:x.name,active:x.active,current_revision:version,updated_at:tx.raw('clock_timestamp()')})!==1)throw stale();}
   else await tx('discounts_rule').insert({id:ref,name:x.name,active:x.active,current_revision:version});
   await tx('discounts_rule_revision').insert({rule_id:ref,revision:version,application:x.application,value_kind:x.valueKind,value:x.value,valid_from:x.validFrom,valid_to:x.validTo,all_skus:x.allSkus,all_roles:x.allRoles,created_by:a.user.id});
   if(x.skuIds.length)await tx('discounts_rule_sku').insert(x.skuIds.map(sku_id=>({rule_id:ref,revision:version,sku_id})));
   if(x.roleIds.length)await tx('discounts_rule_role').insert(x.roleIds.map(role_id=>({rule_id:ref,revision:version,role_id})));
   return record(tx,a,action,x.requestKey,hash,ref,version,{name:x.name,active:x.active,application:x.application,valueKind:x.valueKind,value:x.value,validFrom:x.validFrom,validTo:x.validTo,allSkus:x.allSkus,allRoles:x.allRoles,skuCount:x.skuIds.length,roleCount:x.roleIds.length});
  });
 }
 async saveCoupon(req:Req,value:unknown,body:unknown){
  const target=value===null?null:id(value),x=couponInput(body,!!target),action=COUPON_MANAGE,hash=changeDigest(requireAdminKeys(this.env).operation,action,target,x);
  try{return await this.auth.authorize(req.token,{actions:[COUPON_VIEW,action],mutation:true,exclusive:true,csrf:req.csrf},async(tx,a)=>{
   const old=await previous(tx,a,action,x.requestKey);if(old){assertSamePayload(old.digest,hash);return result(old);}
   const rule=await tx<Root>('discounts_rule').where({id:x.ruleId}).forShare().first();if(!rule)throw invalid('ruleId','Choose an available discount rule.');
   const ref=target??randomUUID(),row=target?await tx<Coupon>('discounts_coupon').where({id:target}).forUpdate().first():undefined;
   if(target&&!row)throw absent();if(row&&String(row.version)!==x.expectedVersion)throw stale();
   if(row&&x.usageLimit!==null&&BigInt(x.usageLimit)<9223372036854775807n&&BigInt(await cappedUses(tx,ref,(BigInt(x.usageLimit)+1n).toString()))>BigInt(x.usageLimit))throw new ApiFault(409,{code:'COUPON_CAP_BELOW_USES',field:'usageLimit',message:'The limit cannot be lower than committed coupon uses. Choose a higher limit.'});
   if(!rule.active&&(!row||row.rule_id!==x.ruleId||x.active))throw invalid('ruleId','Choose an active discount rule before activating this coupon.');
   const version=row?nextVersion(String(row.version)):'1',data={code:x.code,rule_id:x.ruleId,active:x.active,valid_from:x.validFrom,valid_to:x.validTo,usage_limit:x.usageLimit,version};
   if(row){if(await tx('discounts_coupon').where({id:ref,version:row.version}).update({...data,updated_at:tx.raw('clock_timestamp()')})!==1)throw stale();}
   else await tx('discounts_coupon').insert({id:ref,...data});
   return record(tx,a,action,x.requestKey,hash,ref,version,{code:x.code,active:x.active,validFrom:x.validFrom,validTo:x.validTo,usageLimit:x.usageLimit});
  });}catch(e){if(e&&typeof e==='object'&&'constraint'in e&&e.constraint==='discounts_coupon_cap_guard')throw new ApiFault(409,{code:'COUPON_CAP_BELOW_USES',field:'usageLimit',message:'The limit cannot be lower than committed coupon uses. Choose a higher limit.'});if(e&&typeof e==='object'&&'code'in e&&e.code==='23505'&&'constraint'in e&&e.constraint==='discounts_coupon_code_key_key')throw new ApiFault(409,{code:'DUPLICATE_COUPON',field:'code',message:'This coupon code already exists. Choose a different code.'});throw e;}
 }
 operation(req:Req,keyValue:unknown,input:unknown){
  const key=id(keyValue,'requestKey'),q=fields(input,['action']),action=q.action;
  if(action!==RULE_MANAGE&&action!==COUPON_MANAGE)throw denied();
  return this.auth.authorize(req.token,{actions:[action,action===RULE_MANAGE?RULE_VIEW:COUPON_VIEW],interactive:true},async(tx,a)=>{const p=await previous(tx,a,action,key);if(!p)throw absent();return result(p);});
 }
}
