import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {invalid,id} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {reportStockProducts} from '../products/public.ts';
import {validReportRange,validReportPage} from '../../platform/report-input.ts';
type Row={id:string;number:string;source_id:string;destination_id:string;state:string;created_at:Date;dispatch_at:Date|null;receive_at:Date|null;anchor:string};
type Line={stn_id:string;sku_id:string;item_code:string;product_name:string;unit_label:string;quantity:string};
export async function stockTransferReport(tx:Tx,a:AuthorizedIdentity,refs:readonly string[],input:{from:string;to:string;skuId?:string;state?:string},limit:number,anchor?:readonly [string,string]){
 const allowed=await reportLocationSelection(tx,a,'reports.stock_transfer.view',refs,false);
 if(!validReportRange(input.from,input.to))throw invalid('to','Choose a date range of up to 366 days.');if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 const sku=input.skuId===undefined?undefined:id(input.skuId,'skuId');
 const q=tx('stock_transfers_document as d').where(function(){this.whereIn('d.source_id',[...refs]).orWhere(function(){this.whereNot('d.state','DRAFT').whereIn('d.destination_id',[...refs]);});}).whereRaw("d.created_at >= (?::date::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.from]).whereRaw("d.created_at < ((?::date+1)::timestamp AT TIME ZONE 'Asia/Kolkata')",[input.to]);
 if(input.state!==undefined){if(!['DRAFT','IN_TRANSIT','RECEIVED'].includes(input.state))throw invalid('state','Choose a valid transfer status.');q.where('d.state',input.state);}
 if(sku)q.whereExists(tx('stock_transfers_line as l').select('l.id').whereRaw('l.stn_id=d.id').where('l.sku_id',sku));
 const totals=await q.clone().select(tx.raw("count(*)::text AS total,count(*) FILTER (WHERE d.state='DRAFT')::text AS draft,count(*) FILTER (WHERE d.state='IN_TRANSIT')::text AS in_transit,count(*) FILTER (WHERE d.state='RECEIVED')::text AS received")).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Transfer report totals invariant');
 if(anchor)q.whereRaw('(d.created_at,d.id) < (?::timestamptz,?::uuid)',anchor);
 const rows=await q.select('d.id','d.number','d.source_id','d.destination_id','d.state','d.created_at','d.dispatch_at','d.receive_at',tx.raw("to_char(d.created_at AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI:SS.US') || '+00' AS anchor")).orderBy('d.created_at','desc').orderBy('d.id','desc').limit(limit+1) as Row[],page=rows.slice(0,limit),last=page.at(-1);
 const products=reportStockProducts(a,tx,'reports.stock_transfer.view');
 const lineQuery=tx('stock_transfers_line as l').join(products.as('p'),'p.sku_id','l.sku_id').whereIn('l.stn_id',page.map(r=>r.id)).groupBy('l.stn_id','l.sku_id','p.item_code','p.product_name','p.unit_label').select('l.stn_id','l.sku_id','p.item_code','p.product_name','p.unit_label',tx.raw('sum(l.base_qty)::text AS quantity')).orderBy('l.stn_id').orderBy('l.sku_id');
 if(sku)lineQuery.where('l.sku_id',sku);
 const lines=page.length?await lineQuery as Line[]:[];
 // Only authorized location labels; an unassigned counterpart is not a new grant.
 return {rows:page.map(r=>({id:r.id,reference:'STN-'+r.number,source:allowed.get(r.source_id)?.name??'Other location',destination:allowed.get(r.destination_id)?.name??'Other location',state:r.state,createdAt:r.created_at.toISOString(),dispatchedAt:r.dispatch_at?.toISOString()??null,receivedAt:r.receive_at?.toISOString()??null,quantities:lines.filter(l=>l.stn_id===r.id).map(l=>({product:l.product_name,sku:l.item_code,unit:l.unit_label,quantity:l.quantity,transit:r.state==='IN_TRANSIT'?l.quantity:'0'}))})),totals,nextAnchor:rows.length>limit&&last?[last.anchor,last.id] as [string,string]:undefined};
}
