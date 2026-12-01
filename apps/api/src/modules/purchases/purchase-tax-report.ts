import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportDate,validReportRange,validReportPage} from '../../platform/report-input.ts';
import {taxPage} from '../../platform/tax-report-page.ts';
import type {TaxClass,TaxInput} from '../../platform/tax-report-page.ts';
/** Actual immutable classified line facts only; no current tax configuration or header settlement attribution. */
export async function purchaseTaxReport(tx:Tx,a:AuthorizedIdentity,classification:TaxClass,refs:readonly string[],input:TaxInput,limit:number,anchor?:readonly [string,string]){
 if(classification!=='GST'&&classification!=='LAWFUL_NON_GST')throw denied();
 const allowed=await reportLocationSelection(tx,a,classification==='GST'?'reports.gst.view':'reports.non_gst.view',refs,false);
 if(!validReportRange(input.from,input.to)||!validReportPage(limit))throw invalid('to','Choose a valid report date range and page size.');
 if(anchor&&!validReportDate(anchor[0]))throw invalid('cursor','Refresh the report to continue.');
 const money=a.actions.includes('purchases.cost_view');
 const q=tx('purchases_document as d').join('purchases_line as l','l.document_id','d.id').where('d.state','COMPLETED').whereIn('d.location_id',[...refs]).whereBetween('d.invoice_date',[input.from,input.to]);
 if(input.partyId)q.where('d.supplier_id',id(input.partyId,'supplierId'));
 if(input.skuId)q.whereRaw("l.sku_id = ?",[id(input.skuId,'skuId')]);
 // Missing classification is not a lawful non-GST transaction. Fail closed instead of showing false zero.
 const missing=await q.clone().whereRaw("((l.classification) IS NULL OR (l.classification) NOT IN ('GST','LAWFUL_NON_GST'))").first('d.id');
 if(missing)throw new Error('Posted tax classification unavailable');
 q.whereRaw("l.classification = ?",[classification]).select('d.id','d.location_id as location_id',tx.raw('d.supplier_invoice_display AS reference'),tx.raw('d.invoice_date::text AS date'),tx.raw("CASE WHEN d.legal_scope_key LIKE 'registration:%' THEN nullif(concat_ws(' · ',nullif(d.registration_snapshot->'registration'->>'legalName',''),nullif(d.registration_snapshot->'registration'->>'gstin','')),'') WHEN d.legal_scope_key LIKE 'location:%' THEN nullif(d.registration_snapshot->>'locationName','') END AS legal_scope"));
 if(money)q.select(tx.raw("(l.price_tax_snapshot->>'taxableMinor')::numeric AS taxable"),tx.raw("l.tax_minor AS tax"),tx.raw("l.payable_minor AS amount"),tx.raw("l.price_tax_snapshot->'components' AS components"));
 return taxPage(tx,q,allowed,money,limit,anchor);
}

/** Immutable legal label for a previously scoped return report's original document. */
export async function purchaseTaxSourceLabels(tx:Tx,a:AuthorizedIdentity,classification:TaxClass,refs:readonly string[]){
 if(classification!=='GST'&&classification!=='LAWFUL_NON_GST')throw denied();
 await reportLocationSelection(tx,a,classification==='GST'?'reports.gst.view':'reports.non_gst.view',refs,false);
 return {query:tx('purchases_document as d').where('d.state','COMPLETED').whereIn('d.location_id',[...refs]).select('d.id as original_ref','d.location_id as original_location',tx.raw("CASE WHEN d.legal_scope_key LIKE 'registration:%' THEN nullif(concat_ws(' · ',nullif(d.registration_snapshot->'registration'->>'legalName',''),nullif(d.registration_snapshot->'registration'->>'gstin','')),'') WHEN d.legal_scope_key LIKE 'location:%' THEN nullif(d.registration_snapshot->>'locationName','') END AS legal_scope"))};
}
