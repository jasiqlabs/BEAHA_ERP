import type {Knex} from 'knex';
const actions=['sales.pos.view','sales.pos.quote','sales.pos.price_override','sales.pos.discount_apply','sales.pos.payment_record'];
/** Technical preview readiness is not statutory billing activation. */
export async function salesPreviewReady(db:Knex){
 const migration=await db('knex_migrations').where({name:'058_sales_preview.mjs'}).first('name');
 if(!migration)return false;
 const rows=await db('identity_actions').where({module_key:'sales',delivered:true,scope_kind:'location'}).whereIn('action_key',actions).select('action_key');
 return actions.every(key=>rows.some(row=>row.action_key===key));
}
