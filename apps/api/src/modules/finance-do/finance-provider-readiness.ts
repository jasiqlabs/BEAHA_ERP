import type {Knex} from 'knex';
const tables=['finance_provider','finance_provider_revision','finance_provider_operation'];
const migrations=['066_finance_provider_drafts.mjs','067_finance_provider_layout_rules.mjs','068_finance_provider_admin_actions.mjs'];
const actions=[{action_key:'finance.providers.view',kind:'view',sensitive:false},{action_key:'finance.providers.manage',kind:'action',sensitive:true}];
/** Only standalone provider configuration readiness; never lender activation. */
export async function financeProviderReady(db:Knex){
 const installed=await db('knex_migrations').whereIn('name',migrations).pluck('name');if(!migrations.every(n=>installed.includes(n)))return false;
 const t=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(t.rows?.[0]?.present!==tables.length||t.rows[0].restricted!==true)return false;
 const p=await db.raw("SELECT has_column_privilege('public.finance_provider','current_revision','UPDATE') AND NOT has_column_privilege('public.finance_provider','id','UPDATE') AND NOT has_column_privilege('public.finance_provider','code','UPDATE') AND NOT has_any_column_privilege('public.finance_provider_revision','UPDATE') AND NOT has_any_column_privilege('public.finance_provider_operation','UPDATE') AND NOT has_column_privilege('public.finance_provider_revision','created_at','INSERT') AND NOT has_column_privilege('public.finance_provider_operation','created_at','INSERT') AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['id','code','current_revision']) c(name) WHERE NOT has_column_privilege('public.finance_provider',c.name,'INSERT')) AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['provider_id','revision','name','status','format_labels','layout_rules','created_by']) c(name) WHERE NOT has_column_privilege('public.finance_provider_revision',c.name,'INSERT')) AND NOT EXISTS (SELECT 1 FROM unnest(ARRAY['actor_id','action_key','request_key','provider_id','result_revision','payload_digest','event']) c(name) WHERE NOT has_column_privilege('public.finance_provider_operation',c.name,'INSERT')) AS ready");
 if(p.rows?.[0]?.ready!==true)return false;
 const rows=await db('identity_actions').where({module_key:'finance-do',delivered:true,scope_kind:'organization'}).whereIn('action_key',actions.map(a=>a.action_key)).select('action_key','kind','sensitive');
 return actions.every(a=>rows.some(r=>r.action_key===a.action_key&&r.kind===a.kind&&r.sensitive===a.sensitive));
}
