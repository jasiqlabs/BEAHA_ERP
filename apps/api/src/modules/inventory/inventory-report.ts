import type {AuthorizedIdentity,Tx} from '../identity/public.ts';
import {denied,id,invalid,prefixPattern} from '../identity/public.ts';
import {reportLocationSelection} from '../locations/public.ts';
import {reportStockProducts} from '../products/public.ts';
import {validReportPage} from '../../platform/report-input.ts';
type Key='PRODUCT_INVENTORY'|'BRANCH_STOCK'|'WAREHOUSE_STOCK';
type Row={location_id:string;sku_id:string;family_id:string;item_code:string;product_name:string;unit_label:string;available:string;damaged:string;transit:string};
/** Current materialized balances, retained damage and outstanding dispatch.
 * Transit is assigned to its dispatch location once; never available stock.
 * Destination-only participants use the transfer report for inbound transfers. */
export async function inventoryReport(tx:Tx,a:AuthorizedIdentity,kind:Key,refs:readonly string[],input:{skuId?:string;product?:string},limit:number,anchor?:readonly [string,string]){
 if(!['PRODUCT_INVENTORY','BRANCH_STOCK','WAREHOUSE_STOCK'].includes(kind))throw denied();
 const action='reports.'+kind.toLowerCase()+'.view',allowed=await reportLocationSelection(tx,a,action,refs,kind==='BRANCH_STOCK');
 if(kind==='WAREHOUSE_STOCK'&&refs.some(r=>allowed.get(r)?.type!=='WAREHOUSE'))throw denied();
 if(!validReportPage(limit))throw invalid('limit','Choose up to 50 records per page.');
 const sku=input.skuId===undefined?undefined:id(input.skuId,'skuId');
 const p=reportStockProducts(a,tx,action);
 if(sku)p.where('s.id',sku);
 if(input.product!==undefined){if(typeof input.product!=='string'||!input.product.trim()||[...input.product].length>120||/[\u0000-\u001f\u007f-\u009f\p{Surrogate}]/u.test(input.product))throw invalid('product','Choose a valid product filter.');const prefix=prefixPattern(input.product.trim());p.where(function(){this.whereRaw("lower(f.name) LIKE lower(?) ESCAPE '!'",[prefix]).orWhereRaw("lower(s.item_code) LIKE lower(?) ESCAPE '!'",[prefix]);});}
 const products=p.toSQL();
 const result=await tx.raw(`
 WITH products AS (${products.sql}),scope AS (SELECT unnest(?::uuid[]) AS id), facts AS (
  SELECT b.location_id,b.sku_id,b.available_qty AS available,0::numeric AS damaged,0::numeric AS transit FROM inventory_balance b JOIN scope l ON l.id=b.location_id JOIN products p ON p.sku_id=b.sku_id
  UNION ALL
  SELECT u.location_id,u.sku_id,0::numeric,count(*)::numeric,0::numeric FROM inventory_unit u JOIN scope l ON l.id=u.location_id JOIN products p ON p.sku_id=u.sku_id WHERE u.state='UNAVAILABLE' AND u.unavailable_reason='DAMAGED_RETURN' GROUP BY u.location_id,u.sku_id
  UNION ALL
  SELECT m.location_id,m.sku_id,0::numeric,sum(m.base_qty),0::numeric FROM inventory_movement m JOIN scope l ON l.id=m.location_id JOIN products p ON p.sku_id=m.sku_id WHERE m.source_kind='SALES_RETURN' AND m.unit_id IS NULL AND m.available_delta=0 GROUP BY m.location_id,m.sku_id
  UNION ALL
  SELECT m.location_id,m.sku_id,0::numeric,0::numeric,sum(m.base_qty) FROM inventory_movement m JOIN scope l ON l.id=m.location_id JOIN products p ON p.sku_id=m.sku_id WHERE m.source_kind='STN_DISPATCH' AND NOT EXISTS(SELECT 1 FROM inventory_movement r WHERE r.source_kind='STN_RECEIPT' AND r.source_ref=m.source_ref AND r.line_ref=m.line_ref AND r.unit_id IS NOT DISTINCT FROM m.unit_id) GROUP BY m.location_id,m.sku_id
 ), grouped AS (SELECT location_id,sku_id,sum(available) AS available,sum(damaged) AS damaged,sum(transit) AS transit FROM facts GROUP BY location_id,sku_id),
 totals AS (SELECT count(*)::text AS total${sku?',coalesce(sum(available),0)::text AS available,coalesce(sum(damaged),0)::text AS damaged,coalesce(sum(transit),0)::text AS transit':''} FROM grouped),
 page AS (SELECT g.location_id,g.sku_id,p.family_id,p.item_code,p.product_name,p.unit_label,g.available::text AS available,g.damaged::text AS damaged,g.transit::text AS transit FROM grouped g JOIN products p ON p.sku_id=g.sku_id WHERE (?::uuid IS NULL OR (g.location_id,g.sku_id) > (?::uuid,?::uuid)) ORDER BY g.location_id,g.sku_id LIMIT ?)
 SELECT totals.*,coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY location_id,sku_id) FROM page),'[]'::jsonb) AS rows FROM totals
 `,[...products.bindings,[...refs],anchor?.[0]??null,anchor?.[0]??null,anchor?.[1]??null,limit+1]);
 const summary=result.rows[0] as {total:string;available:string;damaged:string;transit:string;rows:Row[]}|undefined;
 if(!summary||!Array.isArray(summary.rows))throw new Error('Inventory report invariant');
 const rows=summary.rows,page=rows.slice(0,limit),last=page.at(-1),totals:Record<string,string>={total:summary.total};
 // Never aggregate quantities across incompatible SKU/base units for presentation.
 if(sku){totals.available=summary.available;totals.damaged=summary.damaged;totals.transit=summary.transit;}
 return {rows:page.map(r=>({id:r.sku_id,familyId:r.family_id,locationId:r.location_id,location:allowed.get(r.location_id)!.name,product:r.product_name,sku:r.item_code,unit:r.unit_label,available:r.available,damaged:r.damaged,outgoingTransit:r.transit})),totals,nextAnchor:rows.length>limit&&last?[last.location_id,last.sku_id] as [string,string]:undefined};
}
