import type {Knex} from 'knex';
export async function purchaseReturnReady(db:Knex){
 const migrations=['096_purchase_returns_eligibility.mjs','097_purchase_returns_review_actions.mjs','098_purchase_returns_completion.mjs','099_purchase_returns_history.mjs'];
 const installed=await db('knex_migrations').whereIn('name',migrations).pluck('name');if(!migrations.every(n=>installed.includes(n)))return false;
 const tables=['purchase_returns_document','purchase_returns_line','purchase_returns_settlement','purchase_returns_operation','purchase_returns_audit','purchase_returns_verified_authority','purchase_returns_posting_authority'];
 const r=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE,DELETE,INSERT,UPDATE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(r.rows?.[0]?.present!==tables.length||r.rows[0].restricted!==true)return false;
 const permissions=await db.raw("SELECT coalesce(bool_and(CASE WHEN table_name IN ('purchase_returns_verified_authority','purchase_returns_posting_authority') THEN NOT has_column_privilege(format('%I.%I',table_schema,table_name),column_name,'INSERT,UPDATE') ELSE (has_column_privilege(format('%I.%I',table_schema,table_name),column_name,'UPDATE')=(table_name='purchase_returns_document' AND column_name='assembly_state')) END),false) AS restricted FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY(?::text[])",[tables]);
 if(permissions.rows?.[0]?.restricted!==true)return false;
 const grants=await db.raw("SELECT has_column_privilege('public.purchase_returns_document','id','INSERT') AND has_column_privilege('public.purchase_returns_line','id','INSERT') AND has_column_privilege('public.purchase_returns_settlement','id','INSERT') AND has_column_privilege('public.purchase_returns_operation','request_key','INSERT') AND has_column_privilege('public.purchase_returns_audit','id','INSERT') AND has_sequence_privilege('public.purchase_returns_document_number_seq','USAGE') AS allowed");
 if(grants.rows?.[0]?.allowed!==true)return false;
 const triggers=['purchase_returns_document_immutable','purchase_returns_line_immutable','purchase_returns_settlement_protect','purchase_returns_operation_protect','purchase_returns_audit_protect','purchase_returns_line_tax_components','purchase_returns_reconciled','purchase_returns_verified_authority_guard','purchase_returns_posting_authority_guard'];
 const guard=await db.raw("SELECT count(*)::int AS present FROM pg_trigger WHERE tgname=ANY(?::text[]) AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY(?::text[])) AND tgenabled='O' AND NOT tgisinternal",[triggers,tables]);if(guard.rows?.[0]?.present!==triggers.length)return false;
 const actions=['purchase_returns.view','purchase_returns.lookup','purchase_returns.quote','purchase_returns.complete','purchase_returns.refund_record','purchase_returns.credit_record','purchase_returns.history'];
 const rows=await db('identity_actions').where({module_key:'purchase_returns',delivered:true,scope_kind:'location'}).whereIn('action_key',actions).select('action_key');
 return actions.every(k=>rows.some(r=>r.action_key===k));
}
