import type {Knex} from 'knex';
/** Owner supplies an already authorized, classified line projection. No table names or client SQL here. */
export type TaxClass='GST'|'LAWFUL_NON_GST';
export type TaxInput={from:string;to:string;partyId?:string;skuId?:string};
export type TaxRow={id:string;reference:string;date:string;location:string;legalScope:string;taxable?:string;tax?:string;amount?:string;components?:readonly {label:string;amount:string}[]};
type Group={id:string;reference:string;date:string;location_id:string;legal_scope:string;taxable?:string;tax?:string;amount?:string};
export async function taxPage(tx:Knex.Transaction,lines:Knex.QueryBuilder,locations:ReadonlyMap<string,{name:string}>,money:boolean,limit:number,anchor?:readonly [string,string]){
 const missing=await tx.from(lines.clone().as('f')).whereNull('legal_scope').first('id');if(missing)throw new Error('Tax report historical legal scope unavailable');
 const groups=tx.from(lines.clone().as('f')).groupBy('id','reference','date','location_id','legal_scope').select('id','reference','date','location_id','legal_scope');
 if(money)groups.select(tx.raw('sum(taxable)::text AS taxable,sum(tax)::text AS tax,sum(amount)::text AS amount'));
 const totals=await tx.from(groups.clone().as('g')).select(tx.raw('count(*)::text AS total'+(money?',coalesce(sum(taxable::numeric),0)::text AS taxable,coalesce(sum(tax::numeric),0)::text AS tax,coalesce(sum(amount::numeric),0)::text AS amount':''))).first() as Record<string,string>|undefined;
 if(!totals)throw new Error('Tax report totals invariant');
 const q=tx.from(groups.as('g')).select('g.*');if(anchor)q.whereRaw('(g.date::date,g.id) < (?::date,?::uuid)',anchor);
 const rows=await q.orderByRaw('g.date::date DESC,g.id DESC').limit(limit+1) as Group[],page=rows.slice(0,limit);
 const components=new Map<string,{label:string;amount:string}[]>();
 if(money&&page.length){
  const f=lines.clone().toSQL();
  const result=await tx.raw("SELECT f.id,c.part->>'label' AS label,sum((c.part->>'amountMinor')::numeric)::text AS amount FROM ("+f.sql+") f CROSS JOIN LATERAL jsonb_array_elements(f.components) AS c(part) WHERE f.id=ANY(?::uuid[]) GROUP BY f.id,c.part->>'label' ORDER BY f.id,label",[...f.bindings,page.map(r=>r.id)]);
  for(const c of result.rows as {id:string;label:string;amount:string}[]){const a=components.get(c.id)??[];a.push({label:c.label,amount:c.amount});components.set(c.id,a);}
 }
 const mapped:TaxRow[]=page.map(r=>{const location=locations.get(r.location_id);if(!location||typeof r.legal_scope!=='string'||!r.legal_scope.trim())throw new Error('Tax report historical legal scope unavailable');const parts=components.get(r.id)??[];if(money&&parts.reduce((n,p)=>n+BigInt(p.amount),0n)!==BigInt(r.tax!))throw new Error('Tax component reconciliation invariant');return {id:r.id,reference:r.reference,date:r.date,location:location.name,legalScope:r.legal_scope,...(money?{taxable:r.taxable!,tax:r.tax!,amount:r.amount!,components:parts}:{})};});
 return {rows:mapped,totals,more:rows.length>limit};
}
