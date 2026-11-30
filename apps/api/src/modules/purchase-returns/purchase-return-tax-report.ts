import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
import {purchaseTaxSourceLabels} from '../purchases/public.ts';
import {taxPage} from '../../platform/tax-report-page.ts';
import type {TaxClass,TaxInput} from '../../platform/tax-report-page.ts';
/** Actual immutable classified line facts only; no current tax configuration or header settlement attribution. */
export async function purchaseReturnTaxReport(tx:Tx,a:AuthorizedIdentity,classification:TaxClass,refs:readonly string[],input:TaxInput,limit:number,anchor?:readonly [string,string]){
 if(classification!=='GST'&&classification!=='LAWFUL_NON_GST')throw denied();
 const allowed=await reportLocationSelection(tx,a,classification==='GST'?'reports.gst.view':'reports.non_gst.view',refs,false);
 if(!validReportRange(input.from,input.to)||!validReportPage(limit))throw invalid('to','Choose a valid report date range and page size.');
 if(anchor&&!validReportDate(anchor[0]))throw invalid('cursor','Refresh the report to continue.');
 const money=a.actions.includes('purchases.cost_view');
 const original=(await purchaseTaxSourceLabels(tx,a,classification,refs)).query;
 const q=tx('purchase_returns_document as d').join('purchase_returns_line as l','l.return_id','d.id').where('d.assembly_state','COMPLETED').whereIn('d.location_id',[...refs]).whereBetween('d.business_date',[input.from,input.to]).leftJoin(original.as('o'),function(){this.on('o.original_ref','=','d.original_purchase_id').andOn('o.original_location','=','d.location_id');});
 if(input.partyId)q.where('d.supplier_id',id(input.partyId,'supplierId'));
 if(input.skuId)q.whereRaw("l.original_line_snapshot->>'skuId' = ?",[id(input.skuId,'skuId')]);
 // Missing classification is not a lawful non-GST transaction. Fail closed instead of showing false zero.
 const missing=await q.clone().whereRaw("((l.original_line_snapshot->'financial'->>'classification') IS NULL OR (l.original_line_snapshot->'financial'->>'classification') NOT IN ('GST','LAWFUL_NON_GST'))").first('d.id');
 if(missing)throw new Error('Posted tax classification unavailable');
 q.whereRaw("l.original_line_snapshot->'financial'->>'classification' = ?",[classification]).select('d.id','d.location_id as location_id',tx.raw('d.number::text AS reference'),tx.raw('d.business_date::text AS date'),'o.legal_scope');
 if(money)q.select(tx.raw("l.allocated_taxable_minor AS taxable"),tx.raw("l.allocated_tax_minor AS tax"),tx.raw("l.allocated_total_minor AS amount"),tx.raw("l.allocated_tax_components AS components"));
 return taxPage(tx,q,allowed,money,limit,anchor);
}
