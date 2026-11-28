import {absent,denied,id,invalid,pageInput,searchText,prefixPattern,cursorBinding,encodeCursor,decodeCursor,requireAdminKeys} from '../identity/public.ts';
import type {IdentityAuthService,Tx,AuthorizedIdentity} from '../identity/public.ts';
import {couponUsageBranches} from '../locations/public.ts';
import {COUPON_VIEW,COUPON_MANAGE,USAGE_VIEW} from './discount-input.ts';
type Req={token:unknown};type Env=Readonly<Record<string,string|undefined>>;
function dateOnly(v:unknown,f:string){if(v===undefined)return undefined;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'9998-12-31')throw invalid(f,'Choose a valid date.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(f,'Choose a valid date.');return v;}
function branchRefs(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('branchIds','Choose up to 100 assigned branches.');const ids=v.split(',').map(x=>id(x,'branchIds'));if(ids.length>100||new Set(ids).size!==ids.length)throw invalid('branchIds','Choose distinct assigned branches.');return ids.sort();}
const CAP=10000;
type Count={count:string;countCapped:boolean};
function countOf(n:unknown):Count{if(typeof n!=='number'&&(typeof n!=='string'||!/^(0|[1-9]\d*)$/.test(n)))throw Error('Invalid usage count');const v=Number(n);if(!Number.isSafeInteger(v)||v<0||v>CAP+1)throw Error('Invalid usage count');return {count:String(Math.min(v,CAP)),countCapped:v>CAP};}
type UsageRow={id:string;branch_id:string;discount_minor:string;rule_revision:string;occurred_at:Date;sort_at:string;branch_name:string};
function globalAllowed(a:AuthorizedIdentity){return a.actions.includes(COUPON_VIEW)&&a.actions.includes(COUPON_MANAGE);}
async function scopeCheck(tx:Tx,a:AuthorizedIdentity,refs:string[]|undefined){if(refs){const permitted=await couponUsageBranches(tx,a).whereIn('l.id',refs).clearSelect().select('l.id');if(permitted.length!==refs.length)throw denied();}}
export class DiscountUsageRead{
 private readonly auth:IdentityAuthService;
 private readonly env:Env;
 constructor(auth:IdentityAuthService,env:Env){this.auth=auth;this.env=env;}
 branches(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[USAGE_VIEW],interactive:true},async(tx,a)=>{
   const bind=cursorBinding(key,a,'discount-usage-branches',{search,limit}),anchor=decodeCursor(key,bind,cursor);
   const b=couponUsageBranches(tx,a).select(tx.raw('lower(l.name) AS sort_name'));
   if(search)b.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)b.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await b.orderByRaw('lower(l.name)').orderBy('l.id').limit(limit+1) as {id:string;name:string;sort_name:string}[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(r=>({id:r.id,name:r.name})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_name,last.id]):null};
  });
 }
 usage(req:Req,value:unknown,input:unknown){
  const target=id(value,'couponId'),{q,limit,cursor}=pageInput(input,['branchIds','from','to','global']),refs=branchRefs(q.branchIds),from=dateOnly(q.from,'from'),to=dateOnly(q.to,'to'),global=q.global==='true',key=requireAdminKeys(this.env).cursor;
  if(q.global!==undefined&&q.global!=='true'&&q.global!=='false')throw invalid('global','Choose a valid summary scope.');
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start.');
  return this.auth.authorize(req.token,{actions:[USAGE_VIEW],interactive:true},async(tx,a)=>{
   if(global&&!globalAllowed(a))throw denied();
   await scopeCheck(tx,a,refs);
   const branches=couponUsageBranches(tx,a);if(refs)branches.whereIn('l.id',refs);
   const scoped=tx('discounts_coupon_use as u').join(branches.as('b'),'b.id','u.branch_id').where('u.coupon_id',target);
   if(from)scoped.whereRaw("u.occurred_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[from]);
   if(to)scoped.whereRaw("u.occurred_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[to]);
   const bind=cursorBinding(key,a,'discount-usage',{target,refs:refs??null,from:from??null,to:to??null,global,limit}),anchor=decodeCursor(key,bind,cursor);
   // Count and rows must come from the same statement snapshot: a redemption may
   // commit while this read is in progress. Never show an empty/incorrect total
   // for a page that already contains that redemption.
   const countQuery=tx.from(scoped.clone().clearSelect().select(tx.raw('1')).limit(CAP+1).as('bounded')).count({n:'*'});
   // A usage-only viewer never receives coupon configuration or existence metadata from an empty scope.
   let code:string|null=null,usageLimit:string|null=null;
   if(a.actions.includes(COUPON_VIEW)){
    const coupon=await tx('discounts_coupon').where({id:target}).first('code','usage_limit');if(!coupon)throw absent();code=coupon.code;
    if(global)usageLimit=coupon.usage_limit===null?null:String(coupon.usage_limit);
   }
   const rowsQuery=scoped.clone().select('u.id','u.branch_id',tx.raw('u.discount_minor::text AS discount_minor'),tx.raw('u.rule_revision::text AS rule_revision'),'u.occurred_at','b.name as branch_name',tx.raw("to_char(u.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS sort_at"));
   if(anchor){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(anchor[0]))throw invalid('cursor','Refresh coupon usage.');rowsQuery.whereRaw('(u.occurred_at,u.id) < (?::timestamptz,?::uuid)',anchor);}
   rowsQuery.orderBy('u.occurred_at','desc').orderBy('u.id','desc').limit(limit+1);
   const snapshot=tx.from(countQuery.as('c')).select('c.n',tx.raw("coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.sort_at DESC,p.id DESC) FROM (?) AS p),'[]'::jsonb) AS records",[rowsQuery]));
   if(global){const globalCount=tx.from(tx('discounts_coupon_use').where({coupon_id:target}).select(tx.raw('1')).limit(CAP+1).as('bounded')).count({n:'*'});snapshot.select(tx.raw('(?) AS global_count',[globalCount]));}
   const data=await snapshot.first() as {n:string|number;records:(Omit<UsageRow,'occurred_at'>&{occurred_at:string})[];global_count?:string|number}|undefined;
   if(!data||!Array.isArray(data.records))throw Error('Coupon usage projection unavailable');
   const count=countOf(data.n),summary=global?{usageLimit,...countOf(data.global_count)}:null;
   const rows=data.records,page=rows.slice(0,limit),last=page.at(-1);
   return {code,scopeCount:count.count,scopeCountCapped:count.countCapped,globalSummary:summary,items:page.map(r=>({branchName:r.branch_name,discountMinor:String(r.discount_minor),at:new Date(r.occurred_at).toISOString(),ruleRevision:String(r.rule_revision)})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_at,last.id]):null};
  });
 }
}
