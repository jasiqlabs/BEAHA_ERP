import knex from 'knex';
import type { Knex } from 'knex';

export const DATABASE = Symbol('BEAHA_DATABASE');
export function createDatabase(connectionString: string, max = 8): Knex {
  return knex({
    client: 'pg',
    searchPath: ['public'],
    connection: { connectionString, statement_timeout: 8000, query_timeout: 10000 },
    // Allow all idle sockets to retire; do not retain a connection that the upstream may close.
    // Keep the existing connection budget and never replay transactions here.
    pool: { min: 0, max, idleTimeoutMillis: 30000 },
    acquireConnectionTimeout: 25000,
  });
}
