import type {Knex} from 'knex';
const tables=['locations_registration','locations_location','locations_scope_revision','locations_user_grant','locations_operation','locations_audit'];
const migrations=['007_locations_master.mjs','008_locations_master_actions.mjs','009_locations_scope_actions.mjs','010_locations_lifecycle_actions.mjs'];
export async function locationReady(db:Knex):Promise<boolean>{
 const result=await db.raw(`SELECT
   count(*)::int AS present,
   coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT')),false) AS restricted
   FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])`,[tables]);
 const row=result.rows?.[0];if(row?.present!==tables.length||row.restricted!==true)return false;
 const rights=await db.raw(`SELECT NOT has_table_privilege('public.locations_audit','UPDATE,DELETE,TRUNCATE')
 AND NOT has_table_privilege('public.locations_operation','UPDATE,DELETE,TRUNCATE')
 AND has_column_privilege('public.locations_location','name','UPDATE')
 AND has_column_privilege('public.locations_location','id','INSERT')
 AND has_column_privilege('public.locations_audit','id','INSERT')
 AND has_column_privilege('public.locations_operation','actor_id','INSERT')
 AND has_column_privilege('public.locations_scope_revision','version','UPDATE')
 AND has_column_privilege('public.locations_user_grant','location_id','INSERT')
 AND has_table_privilege('public.locations_user_grant','DELETE')
 AND has_column_privilege('public.locations_location','active','UPDATE') AS ready`);
 if(rights.rows?.[0]?.ready!==true)return false;
 const installed=await db('knex_migrations').whereIn('name',migrations).select('name');return migrations.every(name=>installed.some(row=>row.name===name));
}
