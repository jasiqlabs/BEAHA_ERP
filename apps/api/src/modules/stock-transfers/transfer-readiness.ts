import type {Knex} from 'knex';
const tables=['stock_transfers_document','stock_transfers_line','stock_transfers_unit','stock_transfers_operation','stock_transfers_history'];
const immutable=['stock_transfers_operation','stock_transfers_history'];
const migrations=['044_stock_transfers.mjs','045_stock_transfers_dispatch_actions.mjs'];
const actions=['stock_transfers.view','stock_transfers.create','stock_transfers.edit','stock_transfers.dispatch'];
export async function stockTransfersReady(db:Knex):Promise<boolean>{
 const tablesResult=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(tablesResult.rows?.[0]?.present!==tables.length||tablesResult.rows[0].restricted!==true)return false;
 const rights=await db.raw("SELECT NOT EXISTS(SELECT 1 FROM unnest(?::text[]) t(name) WHERE has_any_column_privilege('public.'||t.name,'UPDATE') OR has_table_privilege('public.'||t.name,'DELETE')) AND NOT has_table_privilege('public.stock_transfers_document','DELETE') AND NOT has_column_privilege('public.stock_transfers_document','source_id','UPDATE') AND NOT has_column_privilege('public.stock_transfers_document','destination_id','UPDATE') AND NOT has_column_privilege('public.stock_transfers_document','number','UPDATE') AND NOT has_any_column_privilege('public.stock_transfers_line','UPDATE') AND NOT has_any_column_privilege('public.stock_transfers_unit','UPDATE') AND has_column_privilege('public.stock_transfers_document','dispatch_at','UPDATE') AND NOT has_column_privilege('public.stock_transfers_document','receive_at','UPDATE') AND has_column_privilege('public.stock_transfers_document','id','INSERT') AND has_column_privilege('public.stock_transfers_line','id','INSERT') AND has_column_privilege('public.stock_transfers_unit','unit_id','INSERT') AND has_column_privilege('public.stock_transfers_history','id','INSERT') AND has_column_privilege('public.stock_transfers_operation','request_key','INSERT') AND has_table_privilege('public.stock_transfers_line','DELETE') AND has_table_privilege('public.stock_transfers_unit','DELETE') AND has_sequence_privilege('public.stock_transfers_document_number_seq','USAGE') AS ready",[immutable]);
 if(rights.rows?.[0]?.ready!==true)return false;
 const installed=await db('knex_migrations').whereIn('name',migrations).pluck('name');
 if(!migrations.every(x=>installed.includes(x)))return false;
 const delivered=await db('identity_actions').where({delivered:true,scope_kind:'location',module_key:'stock_transfers'}).whereIn('action_key',actions).pluck('action_key');
 return actions.every(x=>delivered.includes(x));
}
