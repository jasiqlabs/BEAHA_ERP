import 'reflect-metadata';
import { Inject, Injectable, Module } from '@nestjs/common';
import type { INestApplication, OnApplicationShutdown } from '@nestjs/common';
import { NestFactory, HttpAdapterHost } from '@nestjs/core';
import type { Knex } from 'knex';
import { loadApiConfig, requireNode24, ConfigError } from '../platform/config.ts';
import { createDatabase, DATABASE } from '../platform/database.ts';
import { SafeHttpErrorFilter } from '../platform/errors.ts';
import { HealthController } from './health.controller.ts';

@Injectable()
class DatabaseShutdown implements OnApplicationShutdown {
  constructor(@Inject(DATABASE) private readonly db: Knex) {}
  async onApplicationShutdown() { await this.db.destroy(); }
}

async function main() {
  requireNode24(process.versions.node);
  const config = loadApiConfig(process.env);
  const db = createDatabase(config.databaseUrl);
  @Module({
    controllers: [HealthController],
    providers: [{ provide: DATABASE, useValue: db }, DatabaseShutdown],
  })
  class ApplicationModule {}
  let app: INestApplication | undefined;
  try {
    app = await NestFactory.create(ApplicationModule, { logger: false, abortOnError: false });
    app.getHttpAdapter().getInstance().disable('x-powered-by');
    app.setGlobalPrefix('api/v1');
    app.useGlobalFilters(new SafeHttpErrorFilter(app.get(HttpAdapterHost)));
    app.enableShutdownHooks();
    await app.listen(config.port, config.host);
    console.info(JSON.stringify({ category: 'API_STARTED' }));
  } catch (error) {
    if (app) await app.close();
    else await db.destroy();
    throw error;
  }
}
main().catch((error: unknown) => {
  console.error(error instanceof ConfigError ? error.message : 'API startup failed. Check the protected configuration and runtime.');
  process.exitCode = 1;
});
