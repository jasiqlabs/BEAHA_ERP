import { Catch, HttpException } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { randomBytes } from 'node:crypto';
import { ApiFault, safeHttpError } from './http-fault.ts';

@Catch()
export class SafeHttpErrorFilter implements ExceptionFilter {
  private readonly adapterHost: HttpAdapterHost;
  constructor(adapterHost: HttpAdapterHost) {
    this.adapterHost = adapterHost;
  }
  catch(exception: unknown, host: ArgumentsHost): void {
    const adapter = this.adapterHost.httpAdapter;
    const mapped = safeHttpError(exception instanceof HttpException ? exception.getStatus() :
      exception instanceof ApiFault ? exception.status : 500);
    if (exception instanceof ApiFault && mapped.status !== 500) mapped.body.error = exception.safe;
    if (mapped.status === 500) {
      const supportRef = randomBytes(6).toString('hex').toUpperCase();
      console.error(JSON.stringify({ severity: 'error', category: 'UNEXPECTED_HTTP', supportRef }));
      mapped.body.error.supportRef = supportRef;
    }
    const response = host.switchToHttp().getResponse();
    adapter.setHeader(response, 'Cache-Control', 'no-store');
    if (mapped.body.error.retryAfterSeconds !== undefined) adapter.setHeader(response, 'Retry-After', String(mapped.body.error.retryAfterSeconds));
    adapter.reply(response, mapped.body, mapped.status);
  }
}
