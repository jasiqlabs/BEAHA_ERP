import type {Knex} from 'knex';
export async function complaintsReady(db:Knex){
 const migration='105_complaints_registration.mjs';
 if(!await db('knex_migrations').where({name:migration}).first('name'))return false;
 const tables=['complaints_record','complaints_history','complaints_operation'];
 const t=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE,TRUNCATE,INSERT,UPDATE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(t.rows?.[0]?.present!==tables.length||t.rows[0].restricted!==true)return false;
 const columns=await db.raw("SELECT coalesce(bool_and(NOT has_column_privilege(format('%I.%I',table_schema,table_name),column_name,'UPDATE')),false) AS restricted FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY(?::text[])",[tables]);
 if(columns.rows?.[0]?.restricted!==true)return false;
 const grants=await db.raw("SELECT has_column_privilege('public.complaints_record','id','INSERT') AND has_column_privilege('public.complaints_history','id','INSERT') AND has_column_privilege('public.complaints_operation','request_key','INSERT') AND has_column_privilege('public.complaints_operation','lookup_required','INSERT') AND has_column_privilege('public.complaints_operation','customer_lookup_required','INSERT') AND has_sequence_privilege('public.complaints_record_number_seq','USAGE') AS allowed");
 if(grants.rows?.[0]?.allowed!==true)return false;
 const triggers=['complaints_record_protect','complaints_history_immutable','complaints_operation_immutable','complaints_reconciled','complaints_history_insert_check'];
 const g=await db.raw("SELECT count(*)::int AS present FROM pg_trigger WHERE tgname=ANY(?::text[]) AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY(?::text[])) AND NOT tgisinternal AND tgenabled='O'",[triggers,tables]);
 if(g.rows?.[0]?.present!==triggers.length)return false;
 const actions=['complaints.view','complaints.create','complaints.lookup','complaints.history'];
 const rows=await db('identity_actions').where({module_key:'complaints',delivered:true,scope_kind:'location'}).whereIn('action_key',actions).select('action_key');
 return actions.every(k=>rows.some(r=>r.action_key===k));
}
