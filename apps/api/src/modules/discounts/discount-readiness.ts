import type {Knex} from 'knex';
const tables=['discounts_rule','discounts_rule_revision','discounts_rule_sku','discounts_rule_role','discounts_coupon','discounts_operation','discounts_audit','discounts_coupon_use'];
const immutable=['discounts_rule_revision','discounts_rule_sku','discounts_rule_role','discounts_operation','discounts_audit','discounts_coupon_use'];
const actions=['discounts.rules.view','discounts.rules.manage','discounts.coupons.view','discounts.coupons.manage'];
const migrations=['048_discounts_configuration.mjs','049_discount_quote_usage_basis.mjs','050_discount_coupon_consumption.mjs'];
export async function discountsReady(db:Knex){
 const t=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(t.rows?.[0]?.present!==tables.length||t.rows[0].restricted!==true)return false;
 const p=await db.raw("SELECT NOT EXISTS(SELECT 1 FROM unnest(?::text[]) t(name) WHERE has_any_column_privilege('public.'||t.name,'UPDATE')) AND NOT EXISTS(SELECT 1 FROM unnest(?::text[]) t(name) WHERE NOT has_table_privilege('public.'||t.name,'INSERT')) AND has_column_privilege('public.discounts_rule','current_revision','UPDATE') AND has_column_privilege('public.discounts_coupon','version','UPDATE') AND NOT has_column_privilege('public.discounts_rule','id','UPDATE') AND NOT has_column_privilege('public.discounts_coupon','id','UPDATE') AS ready",[immutable,tables]);
 if(p.rows?.[0]?.ready!==true)return false;
 const m=await db('knex_migrations').whereIn('name',migrations).pluck('name');
 if(!migrations.every(x=>m.includes(x)))return false;
 const a=await db('identity_actions').where({delivered:true,module_key:'discounts',scope_kind:'organization'}).whereIn('action_key',actions).pluck('action_key');if(!actions.every(x=>a.includes(x)))return false;
 const u=await db('identity_actions').where({action_key:'discounts.coupons.usage_view',delivered:true,module_key:'discounts',scope_kind:'location'}).first('action_key');return !!u;
}
