import type {Knex} from 'knex';
const tables=['products_rate','products_tax_class','products_tax_policy'];
const migrations=['023_products_pricing.mjs','024_products_pricing_actions.mjs'];
const actions=['products.pricing.view','products.pricing.edit','products.pricing.minimum_edit','products.cost.view','products.cost.edit','products.tax.view','products.tax.manage'];
export async function productPricingReady(db:Knex):Promise<boolean>{
 const result=await db.raw("SELECT count(*)::int AS present, coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE,TRUNCATE') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(result.rows?.[0]?.present!==tables.length||result.rows?.[0]?.restricted!==true)return false;
 const rights=await db.raw("SELECT has_column_privilege('public.products_rate','sku_id','INSERT') AND has_column_privilege('public.products_rate','version','UPDATE') AND NOT has_column_privilege('public.products_rate','sku_id','UPDATE') AND has_column_privilege('public.products_tax_class','id','INSERT') AND has_column_privilege('public.products_tax_class','current_policy_id','UPDATE') AND NOT has_column_privilege('public.products_tax_class','active','UPDATE') AND NOT has_column_privilege('public.products_tax_class','classification','UPDATE') AND has_column_privilege('public.products_tax_policy','id','INSERT') AND NOT has_column_privilege('public.products_tax_policy','verification_ref','INSERT') AND NOT has_column_privilege('public.products_tax_policy','legal_basis_ref','INSERT') AND NOT has_column_privilege('public.products_tax_policy','rounding_strategy_key','INSERT') AND NOT has_any_column_privilege('public.products_tax_policy','UPDATE') AS ready");
 if(rights.rows?.[0]?.ready!==true)return false;
 const installed=await db('knex_migrations').whereIn('name',migrations).select('name');
 if(!migrations.every(name=>installed.some(r=>r.name===name)))return false;
 const delivered=await db('identity_actions').where({delivered:true,scope_kind:'organization'}).whereIn('action_key',actions).pluck('action_key');
 return delivered.length===actions.length;
}
