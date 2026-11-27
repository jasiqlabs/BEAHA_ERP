import knex from 'knex';
import type { Knex } from 'knex';

export const DATABASE = Symbol('BEAHA_DATABASE');
export function createDatabase(connectionString: string, max = 8): Knex {
  return knex({
    client: 'pg',
    searchPath: ['public'],
    connection: { connectionString, statement_timeout: 3000, query_timeout: 4000 },
    pool: { min: 0, max },
    acquireConnectionTimeout: 5000,
  });
}
