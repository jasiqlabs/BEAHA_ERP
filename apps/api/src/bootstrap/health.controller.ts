import { Controller, Get, Header, Inject, ServiceUnavailableException } from '@nestjs/common';
import type { Knex } from 'knex';
import { DATABASE, identityFoundationReady } from '../platform/database.ts';

@Controller('health')
export class HealthController {
  constructor(@Inject(DATABASE) private readonly db: Knex) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  live() { return { status: 'alive' }; }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  async ready() {
    try {
      if (await identityFoundationReady(this.db)) return { status: 'ready' };
    } catch {
      // Readiness may be polled. Do not publish driver errors or connection details.
    }
    throw new ServiceUnavailableException();
  }
}
