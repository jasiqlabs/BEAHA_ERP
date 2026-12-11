import type {Knex} from 'knex';
import {ApiFault} from './http-fault.ts';

export type DirectorySummary={total:number;active:number;inactive:number};

export function parseSummaryFlag(value:unknown):boolean {
 if(value===undefined||value==='false')return false;
 if(value==='true')return true;
 throw new ApiFault(422,{code:'VALIDATION',field:'includeSummary',message:'Choose a valid summary option.'});
}

function count(value:unknown):number {
 const parsed=typeof value==='number'?value:typeof value==='string'&&/^(0|[1-9][0-9]*)$/.test(value)?Number(value):NaN;
 if(!Number.isSafeInteger(parsed)||parsed<0)throw new ApiFault(503,{code:'SUMMARY_UNAVAILABLE',message:'The directory totals could not be confirmed. Refresh and try again.'});
 return parsed;
}

export function parseDirectorySummary(row:unknown):DirectorySummary {
 if(!row||typeof row!=='object'||Array.isArray(row))throw new ApiFault(503,{code:'SUMMARY_UNAVAILABLE',message:'The directory totals could not be confirmed. Refresh and try again.'});
 const r=row as Record<string,unknown>,total=count(r.total),active=count(r.active),inactive=count(r.inactive);
 if(active+inactive!==total)throw new ApiFault(503,{code:'SUMMARY_UNAVAILABLE',message:'The directory totals could not be confirmed. Refresh and try again.'});
 return {total,active,inactive};
}

/** Call only with an already-authorized, filtered owner query before pagination.
 * Clone it; do not mutate the page query or allow caller-supplied column names. */
export async function directorySummary(tx:Knex.Transaction,query:Knex.QueryBuilder,alias:'u'|'r'|'l'):Promise<DirectorySummary>{
 const row=await query.clone().clearSelect().select(tx.raw('count(*) AS total, count(*) FILTER (WHERE ?? = true) AS active, count(*) FILTER (WHERE ?? = false) AS inactive',[alias+'.active',alias+'.active'])).first();
 return parseDirectorySummary(row);
}

/** Only the existing stable name order is reversible; never accept SQL expressions. */
export function parseDirectorySort(value:unknown):'asc'|'desc' {
 if(value===undefined||value==='asc')return 'asc';
 if(value==='desc')return 'desc';
 throw new ApiFault(422,{code:'VALIDATION',field:'sort',message:'Choose a valid name sort order.'});
}

/** Explicit IST calendar dates; never rely on DB or browser session timezone. */
export function directoryDate(value:unknown,field:'createdFrom'|'createdTo'):string|undefined{
 if(value===undefined)return undefined;
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value<'1900-01-01'){
  throw new ApiFault(422,{code:'VALIDATION',field,message:'Choose a valid created date.'});
 }
 const parsed=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==value)throw new ApiFault(422,{code:'VALIDATION',field,message:'Choose a valid created date.'});
 return value;
}
