import type {Knex} from 'knex';
export async function purchaseReturnReady(db:Knex){
 const migrations=['096_purchase_returns_eligibility.mjs','097_purchase_returns_review_actions.mjs'];
 const installed=await db('knex_migrations').whereIn('name',migrations).pluck('name');if(!migrations.every(n=>installed.includes(n)))return false;
 const r=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE,DELETE') AND NOT has_any_column_privilege(format('%I.%I',schemaname,tablename),'INSERT,UPDATE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[['purchase_returns_document','purchase_returns_line']]);
 if(r.rows?.[0]?.present!==2||r.rows[0].restricted!==true)return false;
 const guard=await db.raw("SELECT count(*)::int AS present FROM pg_trigger WHERE tgname IN ('purchase_returns_document_immutable','purchase_returns_line_immutable') AND tgrelid IN ('public.purchase_returns_document'::regclass,'public.purchase_returns_line'::regclass) AND tgenabled='O' AND NOT tgisinternal");
 if(guard.rows?.[0]?.present!==2)return false;
 const actions=['purchase_returns.view','purchase_returns.lookup','purchase_returns.quote'];
 const rows=await db('identity_actions').where({module_key:'purchase_returns',delivered:true,scope_kind:'location'}).whereIn('action_key',actions).select('action_key');
 return actions.every(k=>rows.some(r=>r.action_key===k));
}
