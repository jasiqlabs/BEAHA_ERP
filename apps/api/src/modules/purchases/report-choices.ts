import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
/** Minimal selector facts only from the same owner and authorized report locations. */
export async function purchaseReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["PURCHASE","SUPPLIER_PURCHASE","PAYMENT_MODE","GST","NON_GST"].includes(key)||!['supplierId','skuId'].includes(field))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,false);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 const q=tx('purchases_document as d').whereIn('d.location_id',[...refs]).where('d.state','COMPLETED');
 if(key==='PAYMENT_MODE'){if(field==='skuId')throw denied();q.join('purchases_payment as p','p.document_id','d.id').whereRaw("p.recorded_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.from]).whereRaw("p.recorded_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.to]);}else q.whereBetween('d.invoice_date',[range.from,range.to]);
 if(field==='skuId'||key==='GST'||key==='NON_GST'){q.join('purchases_line as l','l.document_id','d.id');}
 if(key==='GST'||key==='NON_GST')q.whereRaw("(l.classification) = ?",[key==='GST'?'GST':'LAWFUL_NON_GST']);
 if(field==='skuId')return {query:q.select(tx.raw("l.sku_id AS id"),tx.raw('NULL::text AS label'))};
 return {query:q.select('d.supplier_id as id',tx.raw("d.supplier_snapshot->>'name' AS label"))};
}
