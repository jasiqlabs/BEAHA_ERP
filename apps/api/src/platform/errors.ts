import { Catch, HttpException } from '@nestjs/common';
import type { ArgumentsHost, ExceptionFilter } from '@nestjs/common';
import type { HttpAdapterHost } from '@nestjs/core';
import { randomUUID } from 'node:crypto';

const messages: Record<number, string> = {
  400: 'Check the request and try again.',
  401: 'Sign in to continue.',
  403: 'You do not have permission for this action.',
  404: 'This page or record is unavailable.',
  405: 'This action is unavailable.',
  408: 'The request timed out. Try again.',
  409: 'This information has changed. Refresh and try again.',
  413: 'The request is too large.',
  415: 'This request format is unsupported.',
  422: 'Check the entered information and try again.',
  429: 'Too many requests. Wait before trying again.',
  503: 'Service is temporarily unavailable. Please try again later.',
};

@Catch()
export class SafeHttpErrorFilter implements ExceptionFilter {
  constructor(private readonly adapterHost: HttpAdapterHost) {}
  catch(exception: unknown, host: ArgumentsHost): void {
    const adapter = this.adapterHost.httpAdapter;
    const status = exception instanceof HttpException ? exception.getStatus() : 500;
    const safeStatus = Object.hasOwn(messages, status) ? status : 500;
    if (safeStatus === 500) {
      // Only safe technical metadata; never raw exceptions, URLs, headers or request bodies.
      console.error(JSON.stringify({ severity: 'error', category: 'UNEXPECTED_HTTP', correlation: randomUUID() }));
    }
    const response = host.switchToHttp().getResponse();
    adapter.setHeader(response, 'Cache-Control', 'no-store');
    adapter.reply(response, {
      code: safeStatus === 500 ? 'UNEXPECTED' : 'HTTP_' + safeStatus,
      message: messages[safeStatus] ?? 'Something went wrong. Please try again later.',
    }, safeStatus);
  }
}
