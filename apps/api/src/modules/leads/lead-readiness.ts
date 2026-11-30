import type {Knex} from 'knex';
export async function leadsReady(db:Knex){
 const installed=await db('knex_migrations').where({name:'100_leads_inquiry.mjs'}).first('name');if(!installed)return false;
 const tables=['leads_inquiry','leads_history','leads_operation'];
 const r=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE,TRUNCATE,INSERT,UPDATE') AND NOT has_any_column_privilege(format('%I.%I',schemaname,tablename),'UPDATE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(r.rows?.[0]?.present!==tables.length||r.rows[0].restricted!==true)return false;
 const grants=await db.raw("SELECT has_column_privilege('public.leads_inquiry','id','INSERT') AND has_column_privilege('public.leads_history','id','INSERT') AND has_column_privilege('public.leads_operation','request_key','INSERT') AS allowed");
 if(grants.rows?.[0]?.allowed!==true)return false;
 const triggers=['leads_inquiry_protect','leads_history_immutable','leads_operation_immutable','leads_reconciled'];
 const g=await db.raw("SELECT count(*)::int AS present FROM pg_trigger WHERE tgname=ANY(?::text[]) AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY(?::text[])) AND NOT tgisinternal AND tgenabled='O'",[triggers,tables]);if(g.rows?.[0]?.present!==triggers.length)return false;
 const actions=['leads.view','leads.create','leads.history'];
 const rows=await db('identity_actions').where({module_key:'leads',delivered:true,scope_kind:'location'}).whereIn('action_key',actions).select('action_key');
 return actions.every(k=>rows.some(r=>r.action_key===k));
}
