import type {Knex} from 'knex';
export async function complaintsReady(db:Knex){
 const migration='107_complaints_dashboard.mjs';
 if(!await db('knex_migrations').where({name:migration}).first('name')||!await db('knex_migrations').where({name:'106_complaints_lifecycle.mjs'}).first('name')||!await db('knex_migrations').where({name:'105_complaints_registration.mjs'}).first('name'))return false;
 const tables=['complaints_record','complaints_history','complaints_operation','complaints_resolution'];
 const t=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE,TRUNCATE,INSERT,UPDATE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(t.rows?.[0]?.present!==tables.length||t.rows[0].restricted!==true)return false;
 const mutable=['customer_id','customer_name','mobile_e164','address','sku_id','product_name','brand_name','company_name','category_name','unit_id','serial_display','imei_display','source_sale_id','complaint_kind','description','state','version','updated_at'];
 const columns=await db.raw("SELECT coalesce(bool_and(has_column_privilege(format('%I.%I',table_schema,table_name),column_name,'UPDATE')=(table_name='complaints_record' AND column_name=ANY(?::text[]))),false) AS restricted FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY(?::text[])",[mutable,tables]);
 if(columns.rows?.[0]?.restricted!==true)return false;
 const grants=await db.raw("SELECT has_column_privilege('public.complaints_record','id','INSERT') AND has_column_privilege('public.complaints_history','id','INSERT') AND has_column_privilege('public.complaints_operation','request_key','INSERT') AND has_column_privilege('public.complaints_operation','lookup_required','INSERT') AND has_column_privilege('public.complaints_operation','customer_lookup_required','INSERT') AND has_column_privilege('public.complaints_resolution','complaint_id','INSERT') AND has_column_privilege('public.complaints_resolution','branch_id','INSERT') AND has_column_privilege('public.complaints_resolution','notes','INSERT') AND has_column_privilege('public.complaints_resolution','resolved_by','INSERT') AND has_sequence_privilege('public.complaints_record_number_seq','USAGE') AS allowed");
 if(grants.rows?.[0]?.allowed!==true)return false;
 const triggers=['complaints_record_protect','complaints_history_immutable','complaints_operation_immutable','complaints_reconciled','complaints_history_insert_check','complaints_resolution_insert_check','complaints_resolution_immutable'];
 const g=await db.raw("SELECT count(*)::int AS present FROM pg_trigger WHERE tgname=ANY(?::text[]) AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY(?::text[])) AND NOT tgisinternal AND tgenabled='O'",[triggers,tables]);
 if(g.rows?.[0]?.present!==triggers.length)return false;
 const actions=['complaints.view','complaints.create','complaints.lookup','complaints.history','complaints.edit','complaints.resolve','complaints.dashboard.view'];
 const rows=await db('identity_actions').where({module_key:'complaints',delivered:true,scope_kind:'location'}).whereIn('action_key',actions).select('action_key');
 return actions.every(k=>rows.some(r=>r.action_key===k));
}
