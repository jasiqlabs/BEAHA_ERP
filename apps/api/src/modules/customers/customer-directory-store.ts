import type {Knex} from 'knex';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {cursorBinding,decodeCursor,encodeCursor,denied,invalid} from '../identity/public.ts';
import {containsPattern} from './customer-input.ts';
import type {parseCustomerDirectory} from './customer-input.ts';
import {directoryCustomer} from './customer-policy.ts';
import type {CustomerRow} from './customer-policy.ts';

/** Later owners are composed at bootstrap, not imported by the customer owner.
 * Both queries must return distinct, non-null authorized customer_id values only. */
export type CustomerDirectorySources={
 purchasing:(tx:Tx,a:AuthorizedIdentity)=>Knex.QueryBuilder;
 credit:(tx:Tx,a:AuthorizedIdentity,branchId:string)=>Promise<{ids:Knex.QueryBuilder}>;
};
type Input=ReturnType<typeof parseCustomerDirectory>;
type Row=Pick<CustomerRow,'id'|'name'|'mobile_e164'|'address'>&{name_key:string;created_at:Date|string};
type Counts={total:string;new_this_month:string;purchasing?:string;credit?:string};
export function customerMonthBounds(now=new Date()){
 const local=new Date(now.getTime()+19800000),year=local.getUTCFullYear(),month=local.getUTCMonth();
 const start=(offset:number)=>new Date(Date.UTC(year,month+offset,1)-19800000).toISOString();
 return {previous:start(-1),current:start(0),next:start(1)};
}
function count(value:unknown){
 if(typeof value!=='string'||!/^\d+$/.test(value)||!Number.isSafeInteger(Number(value)))throw invalid('search','The customer totals could not be confirmed.');
 return Number(value);
}
export function applyCustomerDirectoryMatch(q:Knex.QueryBuilder,match:Input['match'],tableAlias=''){
 const col=(name:string)=>tableAlias?`${tableAlias}.${name}`:name;
 if(match.kind==='exactMobile')q.where(col('mobile_e164'),match.value);
 else if(match.kind==='partial'){
  const nameLike=containsPattern(match.value);
  if(match.mobileDigits)q.whereRaw(`(lower(${col('name')}) LIKE lower(?) ESCAPE '!' OR ${col('mobile_e164')} LIKE ? ESCAPE '!')`,[nameLike,containsPattern(match.mobileDigits)]);
  else q.whereRaw(`lower(${col('name')}) LIKE lower(?) ESCAPE '!'`,[nameLike]);
 }
}
/** All filters apply before cursor and page limit. Count once, never count a page.
 * Caller has verified customers.view and the current working branch in this transaction. */
export async function customerDirectoryPage(tx:Tx,a:AuthorizedIdentity,branchId:string,x:Input,key:Buffer,sources?:CustomerDirectorySources){
 const f=x.directory;if(!f)throw invalid('search','Choose valid customer filters.');
 const purchaseAllowed=!!sources&&a.actions.includes('sales.history.view');
 const creditAllowed=!!sources&&a.actions.includes('customers.lookup')&&a.actions.includes('wallet.balance_view');
 if((f.purchaseActivity&&!purchaseAllowed)||(f.storeCredit&&!creditAllowed))throw denied();
 const months=customerMonthBounds();
 const binding=cursorBinding(key,a,'customers-directory-filtered',{locationId:branchId,match:x.match,limit:x.limit,createdPeriod:f.createdPeriod,purchaseActivity:f.purchaseActivity,storeCredit:f.storeCredit,...(f.createdPeriod?{month:months.current}:{})});
 const anchor=decodeCursor(key,binding,x.cursor);
 const q=tx('customers_customer as c');
 applyCustomerDirectoryMatch(q,x.match,'c');
 if(f.createdPeriod)q.where('c.created_at','>=',f.createdPeriod==='this_month'?months.current:months.previous).where('c.created_at','<',f.createdPeriod==='this_month'?months.next:months.current);
 const includePurchases=purchaseAllowed&&(f.includeSummary||!!f.purchaseActivity);
 const includeCredit=creditAllowed&&(f.includeSummary||!!f.storeCredit);
 if(sources&&includePurchases)q.leftJoin(sources.purchasing(tx,a).as('purchase_match'),'purchase_match.customer_id','c.id');
 if(sources&&includeCredit){const {ids}=await sources.credit(tx,a,branchId);q.leftJoin(ids.as('credit_match'),'credit_match.customer_id','c.id');}
 if(f.purchaseActivity==='purchased')q.whereNotNull('purchase_match.customer_id');
 if(f.purchaseActivity==='not_purchased')q.whereNull('purchase_match.customer_id');
 if(f.storeCredit==='positive')q.whereNotNull('credit_match.customer_id');
 if(f.storeCredit==='none')q.whereNull('credit_match.customer_id');
 let summary:{total:number;newThisMonth:number;purchasingCustomers?:number;storeCreditCustomers?:number}|undefined;
 if(f.includeSummary){
  const aggregate=q.clone().select(tx.raw('count(*)::text AS total'),tx.raw('count(*) FILTER (WHERE c.created_at >= ?::timestamptz AND c.created_at < ?::timestamptz)::text AS new_this_month',[months.current,months.next]));
  if(includePurchases)aggregate.select(tx.raw('count(*) FILTER (WHERE purchase_match.customer_id IS NOT NULL)::text AS purchasing'));
  if(includeCredit)aggregate.select(tx.raw('count(*) FILTER (WHERE credit_match.customer_id IS NOT NULL)::text AS credit'));
  const result=await aggregate.first() as Counts|undefined;
  if(!result)throw invalid('search','The customer totals could not be confirmed.');
  summary={total:count(result.total),newThisMonth:count(result.new_this_month),...(includePurchases?{purchasingCustomers:count(result.purchasing)}:{}),...(includeCredit?{storeCreditCustomers:count(result.credit)}:{})};
  if(summary.newThisMonth>summary.total||(summary.purchasingCustomers??0)>summary.total||(summary.storeCreditCustomers??0)>summary.total)throw invalid('search','The customer totals could not be confirmed.');
 }
 if(anchor)q.whereRaw('(lower(c.name),c.id) > (?,?::uuid)',anchor);
 const rows=await q.select('c.id','c.name','c.mobile_e164','c.address','c.created_at',tx.raw('lower(c.name) AS name_key')).orderByRaw('lower(c.name) ASC').orderBy('c.id').limit(x.limit+1) as Row[];
 const last=rows[x.limit-1];
 return {items:rows.slice(0,x.limit).map(directoryCustomer),nextCursor:rows.length>x.limit&&last?encodeCursor(key,binding,[last.name_key,last.id]):null,...(summary?{summary}:{})};
}
