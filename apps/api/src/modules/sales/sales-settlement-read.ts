import type {Knex} from 'knex';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions,pageInput,searchText,prefixPattern,cursorBinding,encodeCursor,decodeCursor,requireAdminKeys} from '../identity/public.ts';
import {saleReadBranches} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {settlementAggregate,settlementDateRange,settlementDocumentSummary,settlementHistoryEvent,settlementHistoryOrdinal,statementAnchor} from '../../platform/settlement-read-policy.ts';
import type {SettlementAggregateRow,SettlementDocumentRow,SettlementHistoryRow} from '../../platform/settlement-read-policy.ts';
/** Return owner supplies a source-ref query, not a foreign-module write or
 * unrestricted projection. The owner read below intersects it with scoped invoices. */
export type SaleReturnRefs=(tx:Tx,endExclusive:string)=>Knex.QueryBuilder;
type Filter=Readonly<{documentId?:string;partyId?:string;locationIds?:readonly string[];asOf?:string}>;
function strictId(value:unknown,field:string){if(typeof value!=='string'||value!==value.trim())throw invalid(field,'Choose a valid record.');return id(value,field);}
function locations(raw:readonly string[]|undefined){if(raw===undefined)return undefined;if(!Array.isArray(raw)||!raw.length||raw.length>100)throw invalid('locations','Choose up to 100 assigned locations.');const values=raw.map(v=>strictId(v,'locations'));if(new Set(values).size!==values.length)throw invalid('locations','Choose distinct assigned locations.');return values;}
/** Single statement after current identity authorization. All invoice and
 * allocation joins are restricted to the current owner scope before sums. */
export async function salesSettlementFactsQuery(tx:Tx,a:AuthorizedIdentity,filter:Filter,returnRefs?:SaleReturnRefs,snapshotAt?:string){
 requireActions(a,'sales.history.view','sales.invoice.view','sales.settlement.view');
 if(filter.partyId!==undefined)requireActions(a,'customers.view');
 if(!returnRefs)throw new ApiFault(409,{code:'SETTLEMENT_CONFIG_REQUIRED',message:'Payment history verification is not available. Contact your administrator.'});
 const range=settlementDateRange(filter.asOf),selected=locations(filter.locationIds);
 const cutoff=snapshotAt&&Date.parse(snapshotAt)<Date.parse(range.endExclusive)?snapshotAt:range.endExclusive;
 const scope=saleReadBranches(tx,a,'sales.history.view');
 if(selected){const permitted=await scope.clone().whereIn('l.id',selected).clearSelect().select('l.id');if(permitted.length!==selected.length)throw denied();}
 const scoped=tx('sales_document as d').join(scope.as('allowed'),'allowed.id','d.branch_id')
  .where('d.assembly_state','COMPLETED').where('d.completed_at','<',cutoff)
  .select('d.id','d.branch_id as location_id','d.customer_id as party_id','d.invoice_display as invoice_display','d.completed_at','d.payable_minor','d.paid_minor',tx.raw("d.expected_finance_minor AS expected_minor"))
  .select('d.finance_receipt_ref','d.finance_receipt_display').select(tx.raw("d.registration_snapshot->>'branchName' AS location_name"));
 if(filter.documentId!==undefined)scoped.where('d.id',strictId(filter.documentId,'invoice'));
 if(filter.partyId!==undefined)scoped.where('d.customer_id',strictId(filter.partyId,'party'));
 if(selected)scoped.whereIn('d.branch_id',selected);
 const scopeSql=scoped.toSQL(),returnsSql=returnRefs(tx,cutoff).toSQL();
 const financePermitted=a.actions.includes('finance.do.lookup')&&a.actions.includes('sales.pos.payment_record');
 // Original-at-issue and current/as-of facts remain distinct. An initial row
 // is eligible only after the original document has actually completed.
 const sql=`WITH scoped AS (${scopeSql.sql}),
 return_refs AS (${returnsSql.sql}),
 initial AS (
  SELECT p.sale_id AS document_id,coalesce(sum(p.amount_minor::numeric),0) AS paid_total,
         count(*)::numeric AS payment_count,coalesce(max(p.ordinal),0)::numeric AS max_ordinal
         ,coalesce(sum(p.amount_minor::numeric) FILTER(WHERE p.mode<>'WALLET'),0) AS external_total
  FROM sales_allocation p JOIN scoped s ON s.id=p.sale_id
  GROUP BY p.sale_id
 ),
 later AS (
  SELECT e.document_id,coalesce(sum(CASE e.kind WHEN 'RECORD' THEN e.amount_minor::numeric ELSE -e.amount_minor::numeric END),0) AS net
  FROM sales_later_settlement e JOIN scoped s ON s.id=e.document_id
  WHERE e.recorded_at<?::timestamptz GROUP BY e.document_id
 ),
 amounts AS (
  SELECT s.*,coalesce(i.paid_total,0) AS initial_paid,coalesce(i.payment_count,0) AS initial_count,
    coalesce(i.max_ordinal,0) AS initial_max,coalesce(l.net,0) AS later_net,
    s.paid_minor::numeric+coalesce(l.net,0) AS settled,
    s.payable_minor::numeric-s.expected_minor-s.paid_minor-coalesce(l.net,0) AS due
    ,coalesce(i.external_total,0)+coalesce(l.net,0) AS external_total,
    EXISTS(SELECT 1 FROM return_refs r WHERE r.document_id=s.id) AS has_return
  FROM scoped s LEFT JOIN initial i ON i.document_id=s.id LEFT JOIN later l ON l.document_id=s.id
 ),
 facts AS (
  SELECT *, (has_return OR payable_minor IS NULL OR paid_minor IS NULL OR expected_minor IS NULL OR initial_paid<>paid_minor
      OR initial_count<>initial_max OR later_net<0 OR due<0 OR settled<0 OR expected_minor<0
      OR (expected_minor>0 AND (NOT ?::boolean OR finance_receipt_ref IS NULL OR finance_receipt_display IS NULL))) AS review_required
  FROM amounts
 )`;
 return {sql,bindings:[...scopeSql.bindings,...returnsSql.bindings,cutoff,financePermitted],range,cutoff};
}
/** Read-only candidate; caller uses the current owner authorization transaction.
 * No partial financial total is represented as a complete party balance. */
export async function salesOutstandingSummary(tx:Tx,a:AuthorizedIdentity,filter:Filter,returnRefs?:SaleReturnRefs){
 const {sql,bindings,range}=await salesSettlementFactsQuery(tx,a,filter,returnRefs);
 const result=await tx.raw(sql+`
 SELECT count(*)::text AS invoice_count,count(*) FILTER(WHERE review_required)::text AS unresolved_count,
 coalesce(sum(payable_minor::numeric),0)::text AS billed_minor,
 CASE WHEN bool_or(review_required) THEN NULL ELSE coalesce(sum(settled),0)::text END AS settled_minor,
 CASE WHEN bool_or(review_required) THEN NULL ELSE coalesce(sum(due),0)::text END AS due_minor,
 CASE WHEN bool_or(review_required) THEN NULL ELSE count(*) FILTER(WHERE due>0)::text END AS pending_count,
 CASE WHEN bool_or(review_required) THEN NULL ELSE coalesce(sum(expected_minor::numeric),0)::text END AS expected_minor
 ,CASE WHEN bool_or(review_required) THEN NULL ELSE coalesce(sum(external_total),0)::text END AS external_minor
 FROM facts`,bindings);
 const row=result.rows[0] as SettlementAggregateRow|undefined;
 if(!row)throw new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The recorded payment totals could not be confirmed.'});
 if(filter.documentId!==undefined&&row.invoice_count!=='1')throw absent();
 return settlementAggregate(row,range.asOf);
}

/** Internal candidate for the DLD single-invoice summary contract. The
 * receiving HTTP route and mutation actions remain gated. */
export async function salesDocumentSettlementSummary(tx:Tx,a:AuthorizedIdentity,documentValue:unknown,returnRefs?:SaleReturnRefs){
 const documentId=strictId(documentValue,'invoice');
 const {sql,bindings}=await salesSettlementFactsQuery(tx,a,{documentId},returnRefs,new Date().toISOString());
 const result=await tx.raw(sql+`
 SELECT payable_minor::text AS payable_minor,paid_minor::text AS paid_minor,later_net::text AS later_net,
 settled::text AS settled,due::text AS due,expected_minor::text AS expected_minor,review_required
 FROM facts`,bindings);
 const rows=result.rows as SettlementDocumentRow[];
 if(rows.length===0)throw absent();
 if(rows.length!==1)throw new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The recorded invoice payment totals could not be confirmed.'});
 return settlementDocumentSummary(rows[0], 'sales');
}

/** Later events only: original issue receipts/history remain on their existing
 * routes. Reauthorize and intersect current scoped documents on every page. */
export async function salesDocumentSettlementHistory(tx:Tx,a:AuthorizedIdentity,documentValue:unknown,input:unknown,env:Readonly<Record<string,string|undefined>>,returnRefs?:SaleReturnRefs){
 const documentId=strictId(documentValue,'invoice'),{limit,cursor}=pageInput(input,[]);
 const key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'sales-document-settlement-history',{documentId,limit});
 const anchor=decodeCursor(key,binding,cursor),ordinal=anchor?settlementHistoryOrdinal(anchor[0]):null;
 const {sql,bindings,cutoff}=await salesSettlementFactsQuery(tx,a,{documentId},returnRefs,new Date().toISOString());
 const result=await tx.raw(sql+`,
 event_page AS (
 SELECT e.id,e.kind,e.document_display,e.amount_minor,e.before_due_minor,e.after_due_minor,e.recorded_at,e.mode,e.ordinal
 FROM sales_later_settlement e JOIN facts f ON f.id=e.document_id
 WHERE NOT f.review_required AND e.recorded_at<?::timestamptz
 AND (?::bigint IS NULL OR (e.ordinal,e.id)<(?::bigint,?::uuid))
 ORDER BY e.ordinal DESC,e.id DESC LIMIT ?
 )
 SELECT f.review_required,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'kind',kind,'display',document_display,'amountMinor',amount_minor::text,'beforeOutstandingMinor',before_due_minor::text,'afterOutstandingMinor',after_due_minor::text,'recordedAt',to_char(recorded_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'mode',mode,'ordinal',ordinal::text) ORDER BY ordinal DESC,id DESC) FROM event_page),'[]'::jsonb) AS events
 FROM facts f`,[...bindings,cutoff,ordinal,ordinal,anchor?.[1]??null,limit+1]);
 const rows=result.rows as {review_required:boolean;events:SettlementHistoryRow[]}[];
 if(rows.length===0)throw absent();
 const row=rows[0];
 if(rows.length!==1||typeof row.review_required!=='boolean'||!Array.isArray(row.events)||row.events.length>limit+1)throw new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The recorded payment history could not be confirmed.'});
 if(row.review_required)return {state:'REVIEW_REQUIRED' as const,message:'Payment history needs verification before later payments can be shown.',rows:[],nextCursor:null};
 const items=row.events.slice(0,limit),last=items.at(-1);
 const views=items.map(settlementHistoryEvent);
 return {state:'AVAILABLE' as const,rows:views,nextCursor:row.events.length>limit&&last?encodeCursor(key,binding,[last.ordinal,last.id]):null};
}

type StatementRow={id:string;documentId:string;occurredAt:string;priority:number;kind:string;display:string;locationName:string;sourceDisplay:string;debitMinor:string;creditMinor:string;runningMinor:string;mode:string|null};
type StatementResult={unresolved:boolean;opening_minor:string;closing_minor:string;expected_closing_minor:string;minimum_running_minor:string;rows:StatementRow[]};
/** Date window and search are applied AFTER the ordered running balance.
 * Frozen cutoff is carried inside the signed existing identity cursor. */
export async function salesSettlementStatement(tx:Tx,a:AuthorizedIdentity,partyValue:unknown,input:unknown,env:Readonly<Record<string,string|undefined>>,returnRefs?:SaleReturnRefs){
 const partyId=strictId(partyValue,'party'),{q,limit,cursor}=pageInput(input,['from','to','locationIds','search']);
 const range=settlementDateRange(q.to,q.from),search=searchText(q.search);
 const selected=q.locationIds===undefined?undefined:typeof q.locationIds==='string'?locations(q.locationIds.split(',')):undefined;
 if(q.locationIds!==undefined&&!selected)throw invalid('locations','Choose assigned locations.');
 const key=requireAdminKeys(env).cursor,binding=cursorBinding(key,a,'sales-settlement-statement',{partyId,from:range.from??null,to:range.asOf,search,selected:selected?.slice().sort()??null,limit});
 const anchor=decodeCursor(key,binding,cursor),decoded=anchor?statementAnchor(anchor[0]):undefined;
 const snapshot=decoded?.snapshot??new Date().toISOString();
 if(Date.parse(snapshot)>Date.now()+1000)throw invalid('cursor','Refresh the transaction statement.');
 const {sql,bindings,cutoff}=await salesSettlementFactsQuery(tx,a,{partyId,locationIds:selected,asOf:range.asOf},returnRefs,snapshot);
 const start=range.startInclusive??null,pattern=search?'%'+prefixPattern(search):null;
 const result=await tx.raw(sql+`,
 ledger(event_id,document_id,occurred_at,priority,kind,display,location_name,source_display,debit,credit,mode) AS (
 SELECT f.id,f.id,f.completed_at,0,'SALE_ISSUE',f.invoice_display,f.location_name,f.invoice_display,f.payable_minor::numeric,0::numeric,NULL::text
 FROM facts f WHERE NOT review_required
 
 UNION ALL
 SELECT f.finance_receipt_ref,f.id,f.completed_at,1,'EXPECTED_FINANCE_ALLOCATION',f.finance_receipt_display,f.location_name,f.invoice_display,0::numeric,f.expected_minor::numeric,NULL::text
 FROM facts f WHERE NOT review_required AND f.expected_minor>0

 UNION ALL
 SELECT p.id,f.id,greatest(p.recorded_at,f.completed_at),2,CASE WHEN p.mode='WALLET' THEN 'WALLET_ALLOCATION' ELSE 'INITIAL_RECEIPT' END,p.receipt_display,f.location_name,f.invoice_display,0::numeric,p.amount_minor::numeric,p.mode
 FROM sales_allocation p JOIN facts f ON f.id=p.sale_id WHERE NOT f.review_required
 UNION ALL
 SELECT e.id,f.id,e.recorded_at,3,CASE WHEN e.kind='REVERSE' THEN 'REVERSAL' ELSE 'LATER_RECEIPT' END,e.document_display,f.location_name,f.invoice_display,CASE WHEN e.kind='REVERSE' THEN e.amount_minor::numeric ELSE 0::numeric END,CASE WHEN e.kind='RECORD' THEN e.amount_minor::numeric ELSE 0::numeric END,e.mode
 FROM sales_later_settlement e JOIN facts f ON f.id=e.document_id WHERE NOT f.review_required AND e.recorded_at<?::timestamptz
 ),
 running AS (
 SELECT *,sum(debit-credit) OVER(ORDER BY occurred_at,priority,event_id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS balance
 FROM ledger
 ),
 page AS (
 SELECT * FROM running
 WHERE (?::timestamptz IS NULL OR occurred_at>=?::timestamptz)
 AND (?::text IS NULL OR display ILIKE ? ESCAPE '!' OR source_display ILIKE ? ESCAPE '!' OR kind ILIKE ? ESCAPE '!')
 AND (?::timestamptz IS NULL OR (occurred_at,priority,event_id)>(?::timestamptz,?::integer,?::uuid))
 ORDER BY occurred_at,priority,event_id LIMIT ?
 )
 SELECT EXISTS(SELECT 1 FROM facts WHERE review_required) AS unresolved,
 (SELECT coalesce(sum(debit-credit) FILTER(WHERE occurred_at<?::timestamptz),0)::text FROM ledger) AS opening_minor,
 (SELECT coalesce(sum(debit-credit),0)::text FROM ledger) AS closing_minor,
 (SELECT coalesce(sum(due),0)::text FROM facts WHERE NOT review_required) AS expected_closing_minor,
 (SELECT coalesce(min(balance),0)::text FROM running) AS minimum_running_minor,
 coalesce((SELECT jsonb_agg(jsonb_build_object('id',event_id,'documentId',document_id,'occurredAt',to_char(occurred_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),'priority',priority,'kind',kind,'display',display,'locationName',location_name,'sourceDisplay',source_display,'debitMinor',debit::text,'creditMinor',credit::text,'runningMinor',balance::text,'mode',mode) ORDER BY occurred_at,priority,event_id) FROM page),'[]'::jsonb) AS rows`,
 [...bindings,cutoff,start,start,pattern,pattern,pattern,pattern,decoded?.occurredAt??null,decoded?.occurredAt??null,decoded?.priority??0,anchor?.[1]??null,limit+1,start]);
 const row=result.rows[0] as StatementResult|undefined;
 if(!row||typeof row.unresolved!=='boolean'||!Array.isArray(row.rows)||row.rows.length>limit+1)throw new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The transaction statement could not be confirmed.'});
 const base={from:range.from??null,to:range.asOf,snapshotAt:snapshot};
 if(row.unresolved)return {...base,state:'REVIEW_REQUIRED' as const,message:'Payment history needs verification before a complete statement can be shown.',rows:[],nextCursor:null};
 const valid=(v:unknown):v is string=>typeof v==='string'&&/^(0|[1-9][0-9]*)$/.test(v)&&v===v.trim()&&v.length<=40;
 if(!valid(row.opening_minor)||!valid(row.closing_minor)||!valid(row.minimum_running_minor)||row.closing_minor!==row.expected_closing_minor||row.rows.some(v=>!valid(v.debitMinor)||!valid(v.creditMinor)||!valid(v.runningMinor)||!v.display||!v.locationName||!v.sourceDisplay))throw new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The transaction statement could not be reconciled.'});
 const items=row.rows.slice(0,limit),last=items.at(-1);
 return {...base,state:'AVAILABLE' as const,openingMinor:row.opening_minor,closingMinor:row.closing_minor,rows:items.map(({priority,...v})=>v),nextCursor:row.rows.length>limit&&last?encodeCursor(key,binding,[JSON.stringify([snapshot,last.occurredAt,last.priority]),last.id]):null};
}
