import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
/** Minimal selector facts only from the same owner and authorized report locations. */
export async function purchaseReturnReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["PURCHASE_RETURN","GST","NON_GST"].includes(key)||!['supplierId','skuId'].includes(field))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,false);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 const q=tx('purchase_returns_document as d').whereIn('d.location_id',[...refs]).where('d.assembly_state','COMPLETED');
 q.whereBetween('d.business_date',[range.from,range.to]);
 if(field==='skuId'||key==='GST'||key==='NON_GST'){q.join('purchase_returns_line as l','l.return_id','d.id');}
 if(key==='GST'||key==='NON_GST')q.whereRaw("(l.original_line_snapshot->'financial'->>'classification') = ?",[key==='GST'?'GST':'LAWFUL_NON_GST']);
 if(field==='skuId')return {query:q.select(tx.raw("(l.original_line_snapshot->>'skuId')::uuid AS id"),tx.raw('NULL::text AS label'))};
 return {query:q.select('d.supplier_id as id',tx.raw("d.original_invoice_snapshot->>'supplierName' AS label"))};
}
