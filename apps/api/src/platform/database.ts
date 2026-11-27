import knex from 'knex';
import type { Knex } from 'knex';

export const DATABASE = Symbol('BEAHA_DATABASE');
export function createDatabase(connectionString: string, max = 8): Knex {
  return knex({
    client: 'pg',
    searchPath: ['public'],
    connection: { connectionString, statement_timeout: 8000, query_timeout: 10000 },
    pool: { min: 1, max },
    acquireConnectionTimeout: 25000,
  });
}
