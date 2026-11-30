import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,invalid} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {validReportRange} from '../../platform/report-input.ts';
export async function transferReportChoices(tx:Tx,a:AuthorizedIdentity,key:string,field:string,refs:readonly string[],range:{from:string;to:string}){
 if(!["STOCK_TRANSFER"].includes(key))throw denied();
 await reportLocationSelection(tx,a,'reports.'+key.toLowerCase()+'.view',refs,false);
 if(!validReportRange(range.from,range.to))throw invalid('to','Choose a valid report period.');
 if(field!=='skuId')throw denied();return {query:tx('stock_transfers_document as d').join('stock_transfers_line as l','l.stn_id','d.id').where(function(){this.whereIn('d.source_id',[...refs]).orWhere(function(){this.whereNot('d.state','DRAFT').whereIn('d.destination_id',[...refs]);});}).whereRaw("d.created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.from]).whereRaw("d.created_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[range.to]).select('l.sku_id as id',tx.raw('NULL::text AS label'))};
}
