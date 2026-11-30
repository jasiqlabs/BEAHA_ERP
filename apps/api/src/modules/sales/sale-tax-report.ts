import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
import {taxPage} from '../../platform/tax-report-page.ts';
import type {TaxClass,TaxInput} from '../../platform/tax-report-page.ts';
/** Actual immutable classified line facts only; no current tax configuration or header settlement attribution. */
export async function saleTaxReport(tx:Tx,a:AuthorizedIdentity,classification:TaxClass,refs:readonly string[],input:TaxInput,limit:number,anchor?:readonly [string,string]){
 if(classification!=='GST'&&classification!=='LAWFUL_NON_GST')throw denied();
 const allowed=await reportLocationSelection(tx,a,classification==='GST'?'reports.gst.view':'reports.non_gst.view',refs,true);
 if(!validReportRange(input.from,input.to)||!validReportPage(limit))throw invalid('to','Choose a valid report date range and page size.');
 if(anchor&&!validReportDate(anchor[0]))throw invalid('cursor','Refresh the report to continue.');
 const money=true;
 const q=tx('sales_document as d').join('sales_line as l','l.sale_id','d.id').where('d.assembly_state','COMPLETED').whereIn('d.branch_id',[...refs]).whereBetween('d.business_date',[input.from,input.to]);
 if(input.partyId)q.where('d.customer_id',id(input.partyId,'customerId'));
 if(input.skuId)q.whereRaw("l.sku_id = ?",[id(input.skuId,'skuId')]);
 // Missing classification is not a lawful non-GST transaction. Fail closed instead of showing false zero.
 const missing=await q.clone().whereRaw("((d.classification) IS NULL OR (d.classification) NOT IN ('GST','LAWFUL_NON_GST'))").first('d.id');
 if(missing)throw new Error('Posted tax classification unavailable');
 q.whereRaw("d.classification = ?",[classification]).select('d.id','d.branch_id as location_id',tx.raw('d.invoice_display AS reference'),tx.raw('d.business_date::text AS date'),tx.raw("nullif(concat_ws(' · ',nullif(d.registration_snapshot->>'legalName',''),nullif(d.registration_snapshot->>'gstin','')),'') AS legal_scope"));
 if(money)q.select(tx.raw("l.taxable_minor AS taxable"),tx.raw("l.tax_total_minor AS tax"),tx.raw("l.line_payable_minor AS amount"),tx.raw("jsonb_build_array(jsonb_build_object('label','CGST','amountMinor',l.cgst_minor::text),jsonb_build_object('label','SGST','amountMinor',l.sgst_minor::text),jsonb_build_object('label','IGST','amountMinor',l.igst_minor::text)) AS components"));
 return taxPage(tx,q,allowed,money,limit,anchor);
}

/** Immutable legal label for a previously scoped return report's original document. */
export async function saleTaxSourceLabels(tx:Tx,a:AuthorizedIdentity,classification:TaxClass,refs:readonly string[]){
 if(classification!=='GST'&&classification!=='LAWFUL_NON_GST')throw denied();
 await reportLocationSelection(tx,a,classification==='GST'?'reports.gst.view':'reports.non_gst.view',refs,true);
 return {query:tx('sales_document as d').where('d.assembly_state','COMPLETED').whereIn('d.branch_id',[...refs]).select('d.id as original_ref','d.branch_id as original_location',tx.raw("nullif(concat_ws(' · ',nullif(d.registration_snapshot->>'legalName',''),nullif(d.registration_snapshot->>'gstin','')),'') AS legal_scope"))};
}
