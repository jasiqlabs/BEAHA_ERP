import type {Knex} from 'knex';
import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {absent,denied,id,invalid,requireActions} from '../identity/public.ts';
import {saleReadBranches} from '../locations/public.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {settlementAggregate,settlementDateRange} from '../../platform/settlement-read-policy.ts';
import type {SettlementAggregateRow} from '../../platform/settlement-read-policy.ts';
/** Return owner supplies a source-ref query, not a foreign-module write or
 * unrestricted projection. The owner read below intersects it with scoped invoices. */
export type SaleReturnRefs=(tx:Tx,endExclusive:string)=>Knex.QueryBuilder;
type Filter=Readonly<{documentId?:string;partyId?:string;locationIds?:readonly string[];asOf?:string}>;
function strictId(value:unknown,field:string){if(typeof value!=='string'||value!==value.trim())throw invalid(field,'Choose a valid record.');return id(value,field);}
function locations(raw:readonly string[]|undefined){if(raw===undefined)return undefined;if(!Array.isArray(raw)||!raw.length||raw.length>100)throw invalid('locations','Choose up to 100 assigned locations.');const values=raw.map(v=>strictId(v,'locations'));if(new Set(values).size!==values.length)throw invalid('locations','Choose distinct assigned locations.');return values;}
/** Single statement after current identity authorization. All invoice and
 * allocation joins are restricted to the current owner scope before sums. */
export async function salesSettlementFactsQuery(tx:Tx,a:AuthorizedIdentity,filter:Filter,returnRefs?:SaleReturnRefs){
 requireActions(a,'sales.history.view','sales.invoice.view','sales.settlement.view');
 if(filter.partyId!==undefined)requireActions(a,'customers.view');
 if(!returnRefs)throw new ApiFault(409,{code:'SETTLEMENT_CONFIG_REQUIRED',message:'Payment history verification is not available. Contact your administrator.'});
 const range=settlementDateRange(filter.asOf),selected=locations(filter.locationIds);
 const scope=saleReadBranches(tx,a,'sales.history.view');
 if(selected){const permitted=await scope.clone().whereIn('l.id',selected).clearSelect().select('l.id');if(permitted.length!==selected.length)throw denied();}
 const scoped=tx('sales_document as d').join(scope.as('allowed'),'allowed.id','d.branch_id')
  .where('d.assembly_state','COMPLETED').where('d.completed_at','<',range.endExclusive)
  .select('d.id','d.branch_id as location_id','d.customer_id as party_id','d.invoice_display as invoice_display','d.completed_at','d.payable_minor','d.paid_minor',tx.raw("d.expected_finance_minor AS expected_minor"))
  .select(tx.raw("d.registration_snapshot->>'branchName' AS location_name"));
 if(filter.documentId!==undefined)scoped.where('d.id',strictId(filter.documentId,'invoice'));
 if(filter.partyId!==undefined)scoped.where('d.customer_id',strictId(filter.partyId,'party'));
 if(selected)scoped.whereIn('d.branch_id',selected);
 const scopeSql=scoped.toSQL(),returnsSql=returnRefs(tx,range.endExclusive).toSQL();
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
      OR (expected_minor>0 AND NOT ?::boolean)) AS review_required
  FROM amounts
 )`;
 return {sql,bindings:[...scopeSql.bindings,...returnsSql.bindings,range.endExclusive,financePermitted],range};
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
 CASE WHEN bool_or(review_required) THEN NULL ELSE count(*) FILTER(WHERE due>0)::text END AS pending_count
 ,CASE WHEN bool_or(review_required) THEN NULL ELSE coalesce(sum(external_total),0)::text END AS external_minor
 FROM facts`,bindings);
 const row=result.rows[0] as SettlementAggregateRow|undefined;
 if(!row)throw new ApiFault(409,{code:'SETTLEMENT_REVIEW_REQUIRED',message:'The recorded payment totals could not be confirmed.'});
 if(filter.documentId!==undefined&&row.invoice_count!=='1')throw absent();
 return settlementAggregate(row,range.asOf);
}
