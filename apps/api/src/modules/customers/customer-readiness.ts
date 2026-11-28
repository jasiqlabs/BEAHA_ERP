import type {Knex} from 'knex';
import {CUSTOMER_ACTION as A} from './customer-policy.ts';
const tables=['customers_customer','customers_operation','customers_audit','customers_lookup_window'];
const migrations=['026_customers_identity.mjs','027_customers_lookup_rate.mjs','028_customers_create_actions.mjs','029_customers_edit_actions.mjs'];
const actions=[A.view,A.lookup,A.create,A.edit,A.correct];
/** Verify restricted app role and actual delivered prefix, not a release or integrated QA claim. */
export async function customerReady(db:Knex):Promise<boolean>{
 const r=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE,TRUNCATE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 const row=r.rows?.[0];if(row?.present!==tables.length||row.restricted!==true)return false;
 const rights=await db.raw("SELECT NOT has_any_column_privilege('public.customers_operation','UPDATE') AND NOT has_any_column_privilege('public.customers_audit','UPDATE') AND NOT has_column_privilege('public.customers_customer','id','UPDATE') AND NOT has_column_privilege('public.customers_customer','created_at','UPDATE') AND NOT has_column_privilege('public.customers_customer','created_by','UPDATE') AND NOT has_column_privilege('public.customers_customer','created_location_id','UPDATE') AND has_column_privilege('public.customers_customer','name','UPDATE') AND has_column_privilege('public.customers_customer','address','UPDATE') AND has_column_privilege('public.customers_customer','mobile_e164','UPDATE') AND has_column_privilege('public.customers_customer','version','UPDATE') AND has_column_privilege('public.customers_customer','updated_at','UPDATE') AND NOT has_column_privilege('public.customers_lookup_window','scope_key','UPDATE') AND NOT has_column_privilege('public.customers_lookup_window','scope_kind','UPDATE') AND has_column_privilege('public.customers_customer','mobile_e164','INSERT') AND has_column_privilege('public.customers_operation','location_id','INSERT') AND has_column_privilege('public.customers_audit','id','INSERT') AND has_column_privilege('public.customers_lookup_window','scope_key','INSERT') AND has_column_privilege('public.customers_lookup_window','count','UPDATE') AND has_column_privilege('public.customers_lookup_window','window_start','UPDATE') AS ready");
 if(rights.rows?.[0]?.ready!==true)return false;
 const installed=await db('knex_migrations').whereIn('name',migrations).pluck('name');
 if(!migrations.every(name=>installed.includes(name)))return false;
 const delivered=await db('identity_actions').where({delivered:true,scope_kind:'location',module_key:'customers'}).whereIn('action_key',actions).pluck('action_key');
 return actions.every(k=>delivered.includes(k));
}
