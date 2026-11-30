import type {Knex} from 'knex';
import {REPORTS,reportAction} from './report-policy.ts';
import type {ReportKey} from './report-policy.ts';
export async function reportingReady(db:Knex){
 if(!await db('knex_migrations').where({name:'111_reports_actions.mjs'}).first('name'))return false;
 if(!await db('knex_migrations').where({name:'112_reports_workforce_actions.mjs'}).first('name'))return false;
 const keys=(Object.keys(REPORTS) as ReportKey[]).map(reportAction);
 const rows=await db('identity_actions').where({module_key:'reporting',delivered:true,scope_kind:'location',kind:'view'}).whereIn('action_key',keys).select('action_key');
 return rows.length===keys.length&&keys.every(k=>rows.some(r=>r.action_key===k));
}
