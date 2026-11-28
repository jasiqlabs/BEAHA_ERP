import type {Knex} from 'knex';
const tables=['wallet_account','wallet_entry','wallet_operation','wallet_audit'];
const immutable=['wallet_entry','wallet_operation','wallet_audit'];
const actions=['wallet.credit','wallet.balance_view','wallet.history_view'];
const migrations=['051_wallet_manual_credit.mjs','052_wallet_history_action.mjs','053_wallet_owner_movements.mjs'];
export async function walletReady(db:Knex){
 const t=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(t.rows?.[0]?.present!==tables.length||t.rows[0].restricted!==true)return false;
 const p=await db.raw("SELECT NOT EXISTS(SELECT 1 FROM unnest(?::text[]) t(name) WHERE has_any_column_privilege('public.'||t.name,'UPDATE')) AND NOT EXISTS(SELECT 1 FROM unnest(?::text[]) t(name) WHERE NOT has_table_privilege('public.'||t.name,'INSERT')) AND has_column_privilege('public.wallet_account','balance_minor','UPDATE') AND has_column_privilege('public.wallet_account','version','UPDATE') AND NOT has_column_privilege('public.wallet_account','customer_id','UPDATE') AS ready",[immutable,tables]);
 if(p.rows?.[0]?.ready!==true)return false;
 const m=await db('knex_migrations').whereIn('name',migrations).pluck('name');if(!migrations.every(x=>m.includes(x)))return false;
 const a=await db('identity_actions').where({delivered:true,module_key:'wallet',scope_kind:'location'}).whereIn('action_key',actions).pluck('action_key');return actions.every(x=>a.includes(x));
}
