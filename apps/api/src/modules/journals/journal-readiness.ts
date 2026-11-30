import type {Knex} from 'knex';
export async function journalsReady(db:Knex){
 if(!await db('knex_migrations').where({name:'108_journals_drafts.mjs'}).first('name')||!await db('knex_migrations').where({name:'109_journals_posting.mjs'}).first('name'))return false;
 const tables=['journals_account','journals_document','journals_line','journals_audit','journals_operation'];
 const table=await db.raw("SELECT count(*)::int AS present,coalesce(bool_and(NOT pg_has_role(tableowner,'MEMBER') AND has_table_privilege(format('%I.%I',schemaname,tablename),'SELECT') AND NOT has_table_privilege(format('%I.%I',schemaname,tablename),'TRUNCATE,INSERT,UPDATE') AND has_table_privilege(format('%I.%I',schemaname,tablename),'DELETE')=(tablename='journals_line')),false) AS restricted FROM pg_tables WHERE schemaname='public' AND tablename=ANY(?::text[])",[tables]);
 if(table.rows?.[0]?.present!==tables.length||table.rows[0].restricted!==true)return false;
 const expected:Record<string,string[]>={journals_account:['code','name','active','version','updated_at'],journals_document:['reference_date','narration','version','updated_at','state','number','posted_by','posted_at'],journals_line:['account_code_snapshot','account_name_snapshot'],journals_audit:[],journals_operation:[]};
 const columns=await db.raw("SELECT table_name,column_name,has_column_privilege(format('%I.%I',table_schema,table_name),column_name,'UPDATE') AS writable FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY(?::text[])",[tables]);
 if(!columns.rows?.length||columns.rows.some((r:{table_name:string;column_name:string;writable:boolean})=>r.writable!==(expected[r.table_name]?.includes(r.column_name)??false)))return false;
 const insert:Record<string,string[]>={journals_account:['id','code','name'],journals_document:['id','branch_id','reference_date','narration','created_by'],journals_line:['id','journal_id','ordinal','account_id','debit_minor','credit_minor','tag'],journals_audit:['id','actor_id','branch_id','action','target_kind','target_ref','version','request_key','redacted_changes'],journals_operation:['actor_id','action_key','request_key','branch_id','digest','result_kind','result_ref','result_version','additional_edit']};
 const ins=await db.raw("SELECT table_name,column_name,has_column_privilege(format('%I.%I',table_schema,table_name),column_name,'INSERT') AS writable FROM information_schema.columns WHERE table_schema='public' AND table_name=ANY(?::text[])",[tables]);
 if(!ins.rows?.length||ins.rows.some((r:{table_name:string;column_name:string;writable:boolean})=>r.writable!==(insert[r.table_name]?.includes(r.column_name)??false)))return false;
 const triggers=['journals_account_protect','journals_document_protect','journals_line_protect','journals_audit_insert_check','journals_audit_immutable','journals_operation_immutable','journals_account_reconciled','journals_document_reconciled','journals_document_totals','journals_line_totals'];
 const g=await db.raw("SELECT count(*)::int AS present FROM pg_trigger WHERE tgname=ANY(?::text[]) AND tgrelid IN (SELECT oid FROM pg_class WHERE relnamespace='public'::regnamespace AND relname=ANY(?::text[])) AND NOT tgisinternal AND tgenabled='O'",[triggers,tables]);
 if(g.rows?.[0]?.present!==triggers.length)return false;
 const sequence=await db.raw("SELECT has_sequence_privilege('public.journals_number_seq','USAGE') AS allowed");if(sequence.rows?.[0]?.allowed!==true)return false;
 const keys=['journals.accounts.view','journals.accounts.create','journals.accounts.edit','journals.accounts.change_status','journals.accounts.lookup','journals.view','journals.create','journals.edit','journals.post'];
 const rows=await db('identity_actions').where({module_key:'journals',delivered:true}).whereIn('action_key',keys).select('action_key','scope_kind');
 return keys.every(k=>rows.some(r=>r.action_key===k&&r.scope_kind===(k.startsWith('journals.accounts.')&&k!=='journals.accounts.lookup'?'organization':'location')));
}
