import type {Knex} from 'knex';
const retained=['products_brand','products_group','products_category','products_tag','products_unit','products_family','products_sku','products_image','products_operation','products_audit'];
const tables=[...retained,'products_family_tag','products_family_unit'];
const migrations=['020_products_master.mjs','021_products_image.mjs','022_products_master_actions.mjs'];
const actions=['products.master.view','products.master.create','products.master.edit','products.master.status','products.image.upload','products.image.view'];
/** Prefix readiness validates actual restricted application role and delivered master/image schema, not live storage activation. */
export async function productMasterReady(db:Knex):Promise<boolean>{
 const result=await db.raw("SELECT count(*)::int AS present, coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 const row=result.rows?.[0];if(row?.present!==tables.length||row.restricted!==true)return false;
 const rights=await db.raw("SELECT NOT EXISTS (SELECT 1 FROM unnest(?::text[]) AS t(name) WHERE has_table_privilege('public.'||t.name,'DELETE,TRUNCATE')) AND NOT has_any_column_privilege('public.products_audit','UPDATE') AND NOT has_any_column_privilege('public.products_operation','UPDATE') AND NOT has_column_privilege('public.products_sku','family_id','UPDATE') AND NOT has_column_privilege('public.products_image','storage_ref','UPDATE') AND NOT has_column_privilege('public.products_image','actor_id','UPDATE') AND has_column_privilege('public.products_family','id','INSERT') AND has_column_privilege('public.products_family','version','UPDATE') AND has_column_privilege('public.products_sku','id','INSERT') AND has_column_privilege('public.products_sku','version','UPDATE') AND has_table_privilege('public.products_family_tag','DELETE') AND has_table_privilege('public.products_family_unit','DELETE') AND has_column_privilege('public.products_image','id','INSERT') AND has_column_privilege('public.products_image','stored_at','UPDATE') AND has_column_privilege('public.products_image','bound_at','UPDATE') AND has_column_privilege('public.products_image','ordinal','UPDATE') AND has_column_privilege('public.products_image','delete_claimed_at','UPDATE') AND has_column_privilege('public.products_image','deleted_at','UPDATE') AND has_column_privilege('public.products_operation','request_key','INSERT') AND has_column_privilege('public.products_audit','id','INSERT') AS ready",[retained]);
 if(rights.rows?.[0]?.ready!==true)return false;
 const installed=await db('knex_migrations').whereIn('name',migrations).select('name');
 if(!migrations.every(name=>installed.some(r=>r.name===name)))return false;
 const delivered=await db('identity_actions').where({delivered:true,scope_kind:'organization'}).whereIn('action_key',actions).pluck('action_key');
 return delivered.length===actions.length;
}
