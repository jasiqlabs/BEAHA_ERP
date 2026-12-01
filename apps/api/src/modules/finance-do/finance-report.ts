import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {id,invalid,requireActions} from '../identity/public.ts';
import {financeReportSaleFacts} from '../sales/public.ts';
import {validReportDate} from '../../platform/report-input.ts';
import {ApiFault} from '../../platform/http-fault.ts';
import {financeReportAmounts} from './finance-review-amounts.ts';

/** BE14 private receiving candidate for BE21 Q28. Read-only, with one row per
 * committed DO use, no provider calls, no live settlement inference, no
 * private sales table access. The existing report remains unavailable until
 * exact receiving/reference approval and verified BE14 facts. The receiving
 * attestation is deployment-owned, never a report request or admin toggle. */
export const FINANCE_REPORT_RECEIVING_REVISION='BE21_Q28_COMMITTED_V1';
export function financeReportReceivingApproved(env:Readonly<Record<string,string|undefined>>){return env.BEAHA_FINANCE_REPORT_RECEIVING_REVISION===FINANCE_REPORT_RECEIVING_REVISION;}
const unavailable=()=>new ApiFault(503,{code:'REPORT_UNAVAILABLE',message:'Finance DO reporting requires verified lender setup and receiving approval.'});
/** A verified historical provider revision remains reportable after disablement.
 * A draft, a raw email, or an absent protected policy is not configuration. */
export async function financeReportAvailable(tx:Tx,a:AuthorizedIdentity,receivingApproved:boolean){
 requireActions(a,'reports.finance_do.view');if(!receivingApproved)return false;
 const proof=await tx('finance_provider_revision as r').join('finance_verified_policy as p',function(){this.on('p.provider_id','=','r.provider_id').andOn('p.policy_revision','=','r.finance_policy_revision');}).join('finance_provider_source_verification as v',function(){this.on('v.provider_id','=','r.provider_id').andOn('v.revision','=','r.source_review_revision');}).where('r.status','ENABLED').first('r.provider_id');
 return !!proof;
}
async function requireAvailable(tx:Tx,a:AuthorizedIdentity,receivingApproved:boolean){if(!await financeReportAvailable(tx,a,receivingApproved))throw unavailable();}
type Input={from:string;to:string;customerId?:string;lender?:string};
const states=['NOT_REQUIRED','PENDING','IN_FLIGHT','ACKNOWLEDGED','FAILED_NOT_SENT','UNKNOWN','SUPPRESSED','REVIEW_REQUIRED'];
function text(v:unknown,maxLength:number){if(typeof v!=='string'||!v.trim()||[...v].length>maxLength||/[\u0000-\u001f\u007f-\u009f]/u.test(v))throw new Error('Finance report historical label invariant');return v;}
async function financeQuery(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:Input,limit:number,receivingApproved:boolean){
 await requireAvailable(tx,a,receivingApproved);
 if(input.lender!==undefined&&(typeof input.lender!=='string'||!input.lender.trim()||[...input.lender.trim()].length>120||/[\u0000-\u001f\u007f-\u009f]/u.test(input.lender)))throw invalid('lender','Enter a valid lender name.');
 const sales=await financeReportSaleFacts(tx,a,refs,input,limit);
 const q=tx.from(sales.query.as('s')).leftJoin('finance_do_use as u','u.sale_id','s.id')
  .leftJoin('finance_do_evidence as e','e.id','u.evidence_id')
  .leftJoin('finance_provider_revision as r',function(){this.on('r.provider_id','=','e.provider_id').andOn('r.revision','=','e.provider_revision');})
  .leftJoin('finance_verified_policy as p',function(){this.on('p.provider_id','=','e.provider_id').andOn('p.policy_revision','=','e.policy_revision');})
  .leftJoin('finance_invoice_email_intent as m','m.sale_id','u.sale_id');
 // An incomplete owner projection is an error, not an empty report. Verify
 // stored immutable facts before applying the optional historical-name filter.
 const bad=await q.clone().whereRaw("(u.sale_id IS NULL OR e.id IS NULL OR r.provider_id IS NULL OR p.provider_id IS NULL OR r.status IS DISTINCT FROM 'ENABLED' OR r.finance_policy_revision IS DISTINCT FROM e.policy_revision OR u.provider_id IS DISTINCT FROM e.provider_id OR u.do_number IS DISTINCT FROM e.do_number OR s.branch_id IS DISTINCT FROM e.branch_id OR s.customer_id IS DISTINCT FROM e.customer_id OR s.expected_finance_minor IS DISTINCT FROM u.expected_finance_minor OR s.expected_finance_minor<=0 OR s.paid_minor<0 OR s.paid_minor::numeric+s.expected_finance_minor>s.payable_minor)").first('s.id');
 if(bad)throw new Error('Finance report committed source invariant');
 if(input.lender!==undefined)q.whereRaw('lower(r.name)=lower(?)',[input.lender.trim()]);
 return {q,allowed:sales.allowed};
}
export async function financeDoReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:Input,limit:number,anchor?:readonly [string,string],receivingApproved=false){
 const {q,allowed}=await financeQuery(tx,a,refs,input,limit,receivingApproved);
 const totals=await q.clone().select(tx.raw('count(*)::text AS total,coalesce(sum(s.payable_minor),0)::text AS "invoicePayable",coalesce(sum(u.expected_finance_minor),0)::text AS "expectedNet",coalesce(sum(s.payable_minor-u.expected_finance_minor),0)::text AS "customerDue",coalesce(sum(s.paid_minor),0)::text AS "actualCustomer",coalesce(sum(s.payable_minor-u.expected_finance_minor-s.paid_minor),0)::text AS "remainingCustomer"')).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Finance report totals invariant');
 if(anchor){if(!validReportDate(anchor[0]))throw invalid('cursor','Refresh the finance report.');q.whereRaw('(s.business_date,s.id) < (?::date,?::uuid)',[anchor[0],id(anchor[1],'cursor')]);}
 const rows=await q.select('s.id','s.branch_id','s.reference','s.customer','r.name as lender','u.do_number',tx.raw('s.business_date::text AS date'),tx.raw('s.payable_minor::text AS payable'),tx.raw('u.expected_finance_minor::text AS expected'),tx.raw('s.paid_minor::text AS actual'),tx.raw("e.fields->>'netDisbursement' AS raw_net"),tx.raw("coalesce(m.state,'NOT_REQUIRED') AS email_status")).orderBy('s.business_date','desc').orderBy('s.id','desc').limit(limit+1) as {id:string;branch_id:string;reference:string;customer:string;lender:string;do_number:string;date:string;payable:string;expected:string;actual:string;raw_net:string;email_status:string}[];
 const page=rows.slice(0,limit),last=page.at(-1);
 return {rows:page.map(row=>{
  const location=allowed.get(row.branch_id);if(!location||!states.includes(row.email_status)||!validReportDate(row.date)||typeof row.raw_net!=='string'||!/^(0|[1-9][0-9]{0,14})(?:\.[0-9]{1,6})?$/.test(row.raw_net))throw new Error('Finance report historical source invariant');
  return {id:row.id,reference:text(row.reference,120),date:row.date,location:location.name,customer:text(row.customer,120),lender:text(row.lender,120),doNumber:text(row.do_number,256),rawNetDisbursement:row.raw_net,...financeReportAmounts(row.payable,row.expected,row.actual),emailStatus:row.email_status};
 }),totals,amountMeaning:'EXPECTED_FINANCE_NOT_SETTLEMENT',nextAnchor:rows.length>limit&&last?[last.date,last.id] as [string,string]:undefined};
}

/** Selector returns only customers with the same scoped completed finance source. */
export async function financeDoReportChoices(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],range:{from:string;to:string},receivingApproved=false){
 const {q}=await financeQuery(tx,a,refs,range,50,receivingApproved);
 return {query:q.select('s.customer_id as id','s.customer as label')};
}
