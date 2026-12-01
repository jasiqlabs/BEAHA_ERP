import { Catch, HttpException } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { ApiFault, safeHttpError, publicFault } from './http-fault.ts';
import { observeHttpFailure } from './request-observability.ts';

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
    if (exception instanceof ApiFault && mapped.status !== 500) mapped.body.error = publicFault(mapped.status,exception.safe);
    const http=host.switchToHttp();
    const supportRef=observeHttpFailure(http.getRequest(),mapped.status,mapped.body.error.code,exception);
    if(mapped.status>=500) mapped.body.error.supportRef=supportRef;
    const response = http.getResponse();
    // A stream or already-started response cannot be replaced with JSON.
    // The correlated operation still records the failure; terminate safely.
    if(adapter.isHeadersSent(response)){adapter.end(response);return;}
    adapter.setHeader(response, 'Cache-Control', 'no-store');
    if (mapped.body.error.retryAfterSeconds !== undefined) adapter.setHeader(response, 'Retry-After', String(mapped.body.error.retryAfterSeconds));
    adapter.reply(response, mapped.body, mapped.status);
  }
}
