import type {Knex} from 'knex';
const actions=['sales.pos.view','sales.pos.quote','sales.pos.price_override','sales.pos.discount_apply','sales.pos.payment_record','sales.billing.manage'];
/** Technical preview readiness is not statutory billing activation. */
export async function salesPreviewReady(db:Knex){
 const migration=await db('knex_migrations').where({name:'058_sales_preview.mjs'}).first('name');
 if(!migration||!await db('knex_migrations').where({name:'059_sales_billing_series.mjs'}).first('name')||!await db('knex_migrations').where({name:'060_sales_verified_series_policy.mjs'}).first('name'))return false;
 const tables=['sales_verified_series_policy','sales_series','sales_series_binding','sales_billing_operation','sales_billing_audit'];
 const t=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(t.rows?.[0]?.present!==tables.length||t.rows[0].restricted!==true)return false;
 const p=await db.raw("SELECT NOT has_any_column_privilege('public.sales_verified_series_policy','INSERT') AND NOT has_any_column_privilege('public.sales_verified_series_policy','UPDATE') AND has_column_privilege('public.sales_series','active','UPDATE') AND NOT has_column_privilege('public.sales_series','next_number','UPDATE') AND NOT has_column_privilege('public.sales_series','prefix','UPDATE') AND has_column_privilege('public.sales_series','id','INSERT') AND has_column_privilege('public.sales_series_binding','series_id','UPDATE') AND NOT has_column_privilege('public.sales_series_binding','location_id','UPDATE') AND has_column_privilege('public.sales_billing_operation','request_key','INSERT') AND has_column_privilege('public.sales_billing_audit','id','INSERT') AND NOT has_any_column_privilege('public.sales_billing_operation','UPDATE') AND NOT has_any_column_privilege('public.sales_billing_audit','UPDATE') AS ready");if(p.rows?.[0]?.ready!==true)return false;
 const rows=await db('identity_actions').where({module_key:'sales',delivered:true,scope_kind:'location'}).whereIn('action_key',actions).select('action_key');
 return actions.every(key=>rows.some(row=>row.action_key===key));
}
