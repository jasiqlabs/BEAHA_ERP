import {denied,id,invalid,pageInput,searchText,prefixPattern,cursorBinding,encodeCursor,decodeCursor,requireAdminKeys,actorLabels} from '../identity/public.ts';
import type {IdentityAuthService,AuthorizedIdentity,Tx} from '../identity/public.ts';
import {walletHistoryBranches} from '../locations/public.ts';
import {walletCustomer,walletDirectoryCustomers} from '../customers/public.ts';
import {HISTORY} from './wallet-input.ts';
type Req={token:unknown};type Env=Readonly<Record<string,string|undefined>>;
function dateOnly(v:unknown,f:string){if(v===undefined)return undefined;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01'||v>'9998-12-31')throw invalid(f,'Choose a valid date.');const d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v)throw invalid(f,'Choose a valid date.');return v;}
function locations(v:unknown){if(v===undefined)return undefined;if(typeof v!=='string'||v.length>3700)throw invalid('locationIds','Choose up to 100 assigned branches.');const refs=v.split(',').map(x=>id(x,'locationIds'));if(refs.length>100||new Set(refs).size!==refs.length)throw invalid('locationIds','Choose distinct assigned branches.');return refs.sort();}
type Row={id:string;kind:'CREDIT'|'DEBIT';amount_minor:string;source_kind:'MANUAL_CREDIT'|'SALE_DEBIT'|'RETURN_CREDIT';reference_display:string|null;occurred_at:Date;sort_at:string;location_name:string};
const labels={MANUAL_CREDIT:'Manual credit',SALE_DEBIT:'Sale debit',RETURN_CREDIT:'Return credit'} as const;
async function permittedContext(tx:Tx,a:AuthorizedIdentity,refs?:string[]){
 const b=walletHistoryBranches(tx,a);if(refs){const permitted=await b.whereIn('l.id',refs);if(permitted.length!==refs.length)throw denied();return permitted[0]!.id as string;}
 const first=await b.orderBy('l.id').first();if(!first)throw denied();return first.id as string;
}
export class WalletHistory{
 constructor(private readonly auth:IdentityAuthService,private readonly env:Env){}
 branches(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['search']),search=searchText(q.search),key=requireAdminKeys(this.env).cursor;
  return this.auth.authorize(req.token,{actions:[HISTORY,'customers.lookup'],interactive:true},async(tx,a)=>{
   const bind=cursorBinding(key,a,'wallet-history-branches',{search,limit}),anchor=decodeCursor(key,bind,cursor),b=walletHistoryBranches(tx,a).select(tx.raw('lower(l.name) AS sort_name'));
   if(search)b.whereRaw("lower(l.name) LIKE lower(?) ESCAPE '!'",[prefixPattern(search)]);
   if(anchor)b.whereRaw('(lower(l.name),l.id) > (?,?::uuid)',anchor);
   const rows=await b.orderByRaw('lower(l.name)').orderBy('l.id').limit(limit+1) as {id:string;name:string;sort_name:string}[],page=rows.slice(0,limit),last=page.at(-1);
   return {items:page.map(r=>({id:r.id,name:r.name})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_name,last.id]):null};
  });
 }
 entries(req:Req,value:unknown,input:unknown){
  const target=id(value,'customerId'),{q,limit,cursor}=pageInput(input,['locationIds','from','to']),refs=locations(q.locationIds),from=dateOnly(q.from,'from'),to=dateOnly(q.to,'to'),key=requireAdminKeys(this.env).cursor;
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start.');
  return this.auth.authorize(req.token,{actions:[HISTORY,'customers.lookup'],interactive:true},async(tx,a)=>{
   const context=await permittedContext(tx,a,refs);await walletCustomer(a,context,target,tx,HISTORY);
   const branches=walletHistoryBranches(tx,a);if(refs)branches.whereIn('l.id',refs);
   const b=tx('wallet_entry as e').join(branches.as('l'),'l.id','e.location_id').where('e.customer_id',target);
   if(from)b.whereRaw("e.occurred_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[from]);
   if(to)b.whereRaw("e.occurred_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[to]);
   const bind=cursorBinding(key,a,'wallet-history',{target,refs:refs??null,from:from??null,to:to??null,limit}),anchor=decodeCursor(key,bind,cursor);
   // Same SQL statement snapshot for net and page, without returning global balance or running balance.
   // A scalar subquery still returns a net for an empty page.
   const netQuery=b.clone().clearSelect().select(tx.raw("coalesce(sum(CASE WHEN e.kind='CREDIT' THEN e.amount_minor::numeric ELSE -e.amount_minor::numeric END),0)::text AS net"));
   const rowsQuery=b.clone().select('e.id','e.kind',tx.raw('e.amount_minor::text as amount_minor'),'e.source_kind','e.reference_display','e.occurred_at','l.name as location_name',tx.raw("to_char(e.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS sort_at"));
   if(anchor){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(anchor[0]))throw invalid('cursor','Refresh wallet history.');rowsQuery.whereRaw('(e.occurred_at,e.id) < (?::timestamptz,?::uuid)',anchor);}
   rowsQuery.orderBy('e.occurred_at','desc').orderBy('e.id','desc').limit(limit+1);
   const result=await tx.from(netQuery.as('n')).select('n.net',tx.raw("coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.sort_at DESC,p.id DESC) FROM (?) AS p),'[]'::jsonb) AS records",[rowsQuery])).first() as {net:string;records:(Omit<Row,'occurred_at'>&{occurred_at:string})[]}|undefined;
   if(!result||!Array.isArray(result.records)||!/^(-?[1-9][0-9]*|0)$/.test(result.net))throw Error('Wallet history projection unavailable');
   const rows=result.records,page=rows.slice(0,limit),last=page.at(-1);
   return {netMinor:result.net,items:page.map(r=>({entryRef:r.id,direction:r.kind,amountMinor:String(r.amount_minor),locationName:r.location_name,sourceLabel:labels[r.source_kind],referenceDisplay:r.reference_display,at:new Date(r.occurred_at).toISOString()})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_at,last.id]):null};
  });
 }
 /** Read-only transaction directory. Bulk identities require the existing customer-directory grant. */
 directory(req:Req,input:unknown){
  const {q,limit,cursor}=pageInput(input,['customerId','locationIds','from','to','direction','source']),target=q.customerId===undefined?undefined:id(q.customerId,'customerId'),refs=locations(q.locationIds),from=dateOnly(q.from,'from'),to=dateOnly(q.to,'to'),key=requireAdminKeys(this.env).cursor;
  const direction=q.direction??'CREDIT',source=q.source;
  if(direction!=='CREDIT'&&direction!=='DEBIT'&&direction!=='ALL')throw invalid('direction','Choose a transaction type.');
  if(source!==undefined&&source!=='MANUAL_CREDIT'&&source!=='RETURN_CREDIT'&&source!=='SALE_DEBIT')throw invalid('source','Choose a credit source.');
  if(from&&to&&from>to)throw invalid('to','Choose an end date on or after the start.');
  return this.auth.authorize(req.token,{actions:[HISTORY,'customers.lookup','customers.view'],interactive:true},async(tx,a)=>{
   const context=await permittedContext(tx,a,refs);if(target)await walletCustomer(a,context,target,tx,HISTORY);
   const branches=walletHistoryBranches(tx,a);if(refs)branches.whereIn('l.id',refs);
   const b=tx('wallet_entry as e').join(branches.as('l'),'l.id','e.location_id');
   if(target)b.where('e.customer_id',target);if(direction!=='ALL')b.where('e.kind',direction);if(source!==undefined)b.where('e.source_kind',source);
   if(from)b.whereRaw("e.occurred_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[from]);
   if(to)b.whereRaw("e.occurred_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[to]);
   const bind=cursorBinding(key,a,'wallet-credit-directory',{target:target??null,refs:refs??null,from:from??null,to:to??null,direction,source:source??null,limit}),anchor=decodeCursor(key,bind,cursor);
   const totals=b.clone().clearSelect().select(tx.raw("count(*) FILTER (WHERE e.kind='CREDIT')::text AS credit_count, count(DISTINCT e.customer_id) FILTER (WHERE e.kind='CREDIT')::text AS customer_count, coalesce(sum(e.amount_minor) FILTER (WHERE e.kind='CREDIT'),0)::text AS credit, coalesce(sum(e.amount_minor) FILTER (WHERE e.kind='DEBIT'),0)::text AS debit, coalesce(sum(CASE WHEN e.kind='CREDIT' THEN e.amount_minor::numeric ELSE -e.amount_minor::numeric END),0)::text AS net"));
   const rowsQuery=b.clone().select('e.id','e.customer_id','e.actor_id','e.kind',tx.raw('e.amount_minor::text AS amount_minor'),'e.source_kind','e.reference_display','e.occurred_at','l.name as location_name',tx.raw("to_char(e.occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS sort_at"));
   if(anchor){if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(anchor[0]))throw invalid('cursor','Refresh wallet transactions.');rowsQuery.whereRaw('(e.occurred_at,e.id) < (?::timestamptz,?::uuid)',anchor);}
   rowsQuery.orderBy('e.occurred_at','desc').orderBy('e.id','desc').limit(limit+1);
   type DirectoryRow=Omit<Row,'occurred_at'>&{occurred_at:string;customer_id:string;actor_id:string};
   const result=await tx.from(totals.as('n')).select('n.credit_count','n.customer_count','n.credit','n.debit','n.net',tx.raw("coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.sort_at DESC,p.id DESC) FROM (?) AS p),'[]'::jsonb) AS records",[rowsQuery])).first() as {credit_count:string;customer_count:string;credit:string;debit:string;net:string;records:DirectoryRow[]}|undefined;
   if(!result||!Array.isArray(result.records)||![result.credit_count,result.customer_count,result.credit,result.debit].every(v=>/^(0|[1-9][0-9]*)$/.test(v))||! /^(0|-?[1-9][0-9]*)$/.test(result.net))throw Error('Wallet directory projection unavailable');
   const rows=result.records,page=rows.slice(0,limit),last=page.at(-1);
   const customers=await walletDirectoryCustomers(tx,a,page.map(r=>r.customer_id)),actors=await actorLabels(tx,page.map(r=>r.actor_id));
   return {creditMinor:result.credit,debitMinor:result.debit,netMinor:result.net,creditCount:result.credit_count,customerCount:result.customer_count,items:page.map(r=>({entryRef:r.id,customer:customers.get(r.customer_id)!,actorDisplay:actors.get(r.actor_id)??'Former employee',direction:r.kind,amountMinor:String(r.amount_minor),locationName:r.location_name,sourceLabel:labels[r.source_kind],referenceDisplay:r.reference_display,at:new Date(r.occurred_at).toISOString()})),nextCursor:rows.length>limit&&last?encodeCursor(key,bind,[last.sort_at,last.id]):null};
  });
 }

}
